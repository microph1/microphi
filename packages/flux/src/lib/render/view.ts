/* eslint-disable @typescript-eslint/no-explicit-any */
import { isObservable } from 'rxjs';
import { FluxError } from '../errors';
import { CompiledExpression, Locals } from '../expression/expression';
import { getViewChildMetadata } from '../decorators/view-child.decorator';
import { devtools, reportError } from '../devtools-hook';
import { Claim, hydration } from './hydration';
import { collectReads } from './tracking';
import { BindingPlan, Part, Path, TemplatePlan } from './template-compiler';

/** what a view needs from the component that owns it */
export interface ViewHost {
  readonly controller: any;
  /**
   * re-evaluate every binding, e.g. after an event handler may have mutated
   * state in place; `reason` (e.g. `(click)`) is what the devtools report
   */
  requestUpdate(reason: string): void;
}

/**
 * `undefined` re-evaluates every binding; a set re-evaluates only the bindings
 * that read one of the names.
 */
export type Changed = ReadonlySet<string> | undefined;

interface LiveBinding {
  update(changed: Changed): void;
}

interface Block extends LiveBinding {
  /** the nodes the block currently renders, in DOM order, before its anchor */
  nodes(): readonly Node[];
}

/**
 * A live instance of a TemplatePlan. Nodes start in `fragment`; the owner
 * moves them into the DOM. Bindings keep the last value they applied and
 * touch the DOM only when it changes.
 */
export class View {
  readonly fragment: DocumentFragment;
  private readonly topLevel: Node[];
  private readonly bindings: LiveBinding[] = [];
  private readonly blocks = new Map<Node, Block>();

  /**
   * With a `claim`, the view adopts server markup (see hydration.ts) instead
   * of cloning the plan: its targets are the server's nodes, and its first
   * update leaves alone what the server already shows. `plan` is also read by
   * the devtools.
   */
  constructor(readonly plan: TemplatePlan, readonly host: ViewHost, public locals: Locals | undefined, claim?: Claim) {
    this.fragment = claim ? document.createDocumentFragment() : document.importNode(plan.fragment, true);

    // resolve every target first: blocks insert nodes, which shifts paths
    const targets = claim ? claim.targets : plan.bindings.map((binding) => resolvePath(this.fragment, binding.path));

    plan.bindings.forEach((binding, i) => {
      const live = createBinding(binding, targets[i], this, claim && (claim.content.get(i) ?? []));
      if (live) {
        this.bindings.push(live);
        if (binding.kind === 'for' || binding.kind === 'if' || binding.kind === 'let') {
          if (binding.path.length === 1) {
            this.blocks.set(targets[i], live as Block);
          }
        }
      }
    });

    this.topLevel = claim ? claim.topLevel : Array.from(this.fragment.childNodes);
  }

  update(changed?: Changed): void {
    for (const binding of this.bindings) {
      binding.update(changed);
    }
  }

  /** current top-level nodes, including what top-level blocks have rendered */
  nodes(): readonly Node[] {
    // no top-level block: the nodes never change, so no copy (callers only read it)
    if (this.blocks.size === 0) {
      return this.topLevel;
    }
    const nodes: Node[] = [];
    for (const node of this.topLevel) {
      const block = this.blocks.get(node);
      if (block) {
        nodes.push(...block.nodes());
      }
      nodes.push(node);
    }
    return nodes;
  }

  insertBefore(reference: Node): void {
    const parent = reference.parentNode!;
    for (const node of this.nodes()) {
      parent.insertBefore(node, reference);
    }
  }

  remove(): void {
    this.nodes().forEach(detach);
  }
}

function detach(node: Node): void {
  node.parentNode?.removeChild(node);
}

function resolvePath(root: Node, path: Path): Node {
  let node = root;
  for (const index of path) {
    node = node.childNodes[index];
  }
  return node;
}

function intersects(reads: ReadonlySet<string>, changed: Changed): boolean {
  if (!changed) {
    return true;
  }
  for (const name of changed) {
    if (reads.has(name)) {
      return true;
    }
  }
  return false;
}

function readsOf(expressions: (CompiledExpression | undefined)[]): Set<string> {
  const reads = new Set<string>();
  for (const expression of expressions) {
    expression?.reads.forEach((name) => reads.add(name));
  }
  return reads;
}

/**
 * Evaluates a non-event expression for a view. A name the component holds as
 * an Observable (a Subject, a store's select, any stream) reads as its latest
 * value, the `name$$` that addWatchers maintains, so `{{ users$ }}` renders the
 * users. Checked on every evaluation: a property can be assigned an Observable
 * after the view was built (in fxOnInit, or later).
 */
function evaluator(expression: CompiledExpression, view: View): () => unknown {
  return () => evaluateLatest(expression, view.host.controller, view.locals);
}

function evaluateLatest(expression: CompiledExpression, controller: any, given: Locals | undefined): unknown {
  let locals = given;
  for (const name of expression.reads) {
    if (isObservable(controller?.[name]) && !(given && Object.prototype.hasOwnProperty.call(given, name))) {
      locals = locals === given ? { ...given } : locals;
      (locals as Locals)[name] = controller[`${name}$$`];
    }
  }
  return expression.evaluate(controller, locals);
}

const UNSET = Symbol('unset');

/** evaluates on relevant changes and applies the value when it differs from the last one */
/**
 * What a binding depends on: the names its expression writes, plus the
 * component properties its last evaluation actually read (inside getters and
 * methods too), so `{{ open.length }}` follows `tasks` when the `open` getter
 * reads `this.tasks`. Re-collected on every evaluation, so branches stay right.
 */
class Dependencies {
  private current: ReadonlySet<string>;

  constructor(private readonly written: ReadonlySet<string>, private readonly owner: object) {
    this.current = written;
  }

  affectedBy(changed: Changed): boolean {
    return intersects(this.current, changed);
  }

  run<T>(fn: () => T): T {
    const { value, reads } = collectReads(this.owner, fn);
    this.current = reads.size === 0 ? this.written : new Set([...this.written, ...reads]);
    return value;
  }
}

/** `plan`, `node`, `last` and `dependencies` are also read by the devtools */
class ValueBinding implements LiveBinding {
  private last: unknown = UNSET;
  private readonly dependencies: Dependencies;
  private readonly controller: object;
  /** on a claimed view: whether the server markup already shows a value, checked on the first update only */
  seed?: (value: unknown) => boolean;

  constructor(
    view: View,
    readonly plan: BindingPlan,
    readonly node: Node,
    reads: ReadonlySet<string>,
    private readonly compute: () => unknown,
    private readonly apply: (value: unknown) => void,
  ) {
    this.controller = view.host.controller;
    this.dependencies = new Dependencies(reads, this.controller);
  }

  update(changed: Changed): void {
    if (this.last !== UNSET && !this.dependencies.affectedBy(changed)) {
      return;
    }

    let value: unknown;
    try {
      value = this.dependencies.run(this.compute);
    } catch (error) {
      // one broken binding must not stop the rest of the view from rendering
      reportError(error, this.controller, this.plan);
      return;
    }

    if (Object.is(value, this.last)) {
      return;
    }
    const shown = this.last === UNSET && this.seed?.(value);
    this.seed = undefined;
    this.last = value;
    // a value the prerendered markup already shows is not written: nor reported as applied
    if (!shown) {
      this.apply(value);
      devtools?.applied(this.controller, this.plan, value);
    }
  }
}

function partsComputer(parts: Part[], view: View): { reads: Set<string>; compute: () => unknown; single: boolean } {
  const expressions = parts.filter((part): part is CompiledExpression => typeof part !== 'string');
  const evaluators = parts.map((part) => typeof part === 'string' ? () => part : evaluator(part, view));
  const single = parts.length === 1 && expressions.length === 1;

  return {
    reads: readsOf(expressions),
    single,
    compute: single
      ? evaluators[0]
      : () => {
        // concatenated in a loop: this runs for every interpolated attribute and text on every update
        let text = '';
        for (const evaluate of evaluators) {
          const value = evaluate();
          text += value == null ? '' : String(value);
        }
        return text;
      },
  };
}

/** `content` is set when the view claims server markup: what a block rendered there */
function createBinding(plan: BindingPlan, node: Node, view: View, content?: Node[]): LiveBinding | null {
  const live = createLive(plan, node, view, content);
  if (content && live instanceof ValueBinding) {
    live.seed = (value) => hydration.hydrator!.shows(plan, node, value);
  }
  return live;
}

function createLive(plan: BindingPlan, node: Node, view: View, content?: Node[]): LiveBinding | null {
  switch (plan.kind) {
    case 'text': {
      const { reads, compute } = partsComputer(plan.parts, view);
      return new ValueBinding(view, plan, node, reads, compute, (value) => {
        (node as Text).data = value == null ? '' : String(value);
      });
    }

    case 'attr': {
      const element = node as Element;
      const { reads, compute, single } = partsComputer(plan.parts, view);
      // an ARIA state needs the literal "true"/"false": an absent aria-pressed means "not a toggle"
      const aria = plan.name.toLowerCase().startsWith('aria-');
      return new ValueBinding(view, plan, node, reads, compute, (value) => {
        if (aria && typeof value === 'boolean') {
          element.setAttribute(plan.name, String(value));
        } else if (single && (value == null || value === false)) {
          element.removeAttribute(plan.name);
        } else {
          element.setAttribute(plan.name, value === true ? '' : String(value));
        }
      });
    }

    case 'prop': {
      const element = node as any;
      const property = resolveProperty(element, plan.name);
      return new ValueBinding(view, plan, node, plan.expression.reads, evaluator(plan.expression, view), (value) => {
        element[property] = value;
      });
    }

    case 'class': {
      const element = node as Element;
      return new ValueBinding(view, plan, node, plan.expression.reads, evaluator(plan.expression, view), (value) => {
        element.classList.toggle(plan.name, !!value);
      });
    }

    case 'style': {
      const element = node as HTMLElement;
      return new ValueBinding(view, plan, node, plan.expression.reads, evaluator(plan.expression, view), (value) => {
        if (value == null || value === false) {
          element.style.removeProperty(plan.name);
        } else {
          element.style.setProperty(plan.name, String(value));
        }
      });
    }

    case 'event': {
      const { expression } = plan;
      node.addEventListener(plan.name, (event) => {
        // by default events bubble: handlers decide whether to stop them
        try {
          expression.evaluate(view.host.controller, { ...view.locals, $event: event });
        } catch (error) {
          // rethrown as before; recorded here, where the component and binding are known
          devtools?.error(error, view.host.controller, plan);
          throw error;
        }
        view.host.requestUpdate(`(${plan.name})`);
      });
      return null;
    }

    case 'ref': {
      // `#canvas` sets `canvas`, and every `@ViewChild('canvas') property`
      const controller = view.host.controller;
      controller[plan.name] = node;
      for (const child of getViewChildMetadata(controller.constructor) ?? []) {
        if (child.selector === plan.name) {
          controller[child.property] = node;
        }
      }
      return null;
    }

    case 'for':
      return new ForBlock(plan, node as Comment, view, content);

    case 'if':
      return new IfBlock(plan, node as Comment, view, content);

    case 'let':
      return new LetBlock(plan, node as Comment, view, content);
  }
}

/**
 * Renders its body once, with the fx-let names added to its owner's locals.
 * A name reads like a binding (an Observable as its latest value), so event
 * handlers in the body get the value too. The body re-renders in full when a
 * value changes, and otherwise passes changes through.
 */
class LetBlock implements Block {
  private view: View | null = null;
  private parentLocals: Locals | undefined;
  /** read by the devtools */
  values: unknown[] = [];
  private readonly dependencies: Dependencies;

  constructor(
    private readonly plan: Extract<BindingPlan, { kind: 'let' }>,
    private readonly anchor: Comment,
    private readonly owner: View,
    private content?: Node[],
  ) {
    this.dependencies = new Dependencies(readsOf(plan.names.map((name) => name.expression)), owner.host.controller);
  }

  /** the locals the body sees, as last computed; read by the devtools */
  get locals(): Locals | undefined {
    return this.view?.locals;
  }

  nodes(): readonly Node[] {
    return this.view ? this.view.nodes() : [];
  }

  update(changed: Changed): void {
    const localsChanged = this.owner.locals !== this.parentLocals;
    this.parentLocals = this.owner.locals;

    if (this.view && !localsChanged && !this.dependencies.affectedBy(changed)) {
      this.view.update(changed);
      return;
    }

    let computed: { locals: Locals; values: unknown[] };
    try {
      computed = this.dependencies.run(() => this.compute());
    } catch (error) {
      reportError(error, this.owner.host.controller, this.plan);
      return;
    }

    if (!this.view) {
      const { hydrator } = hydration;
      const claim = this.content && hydrator ? hydrator.claim(this.plan.body, this.content) : null;
      if (this.content && !claim) {
        this.content.forEach(detach);
      }
      this.content = undefined;

      this.values = computed.values;
      this.view = new View(this.plan.body, this.owner.host, computed.locals, claim || undefined);
      this.view.update(undefined);
      if (!claim) {
        this.view.insertBefore(this.anchor);
      }
      return;
    }

    const valuesChanged = computed.values.some((value, i) => !Object.is(value, this.values[i]));
    if (localsChanged || valuesChanged) {
      this.values = computed.values;
      this.view.locals = computed.locals;
      this.view.update(undefined);
    } else {
      this.view.update(changed);
    }
  }

  /** each name sees the ones before it */
  private compute(): { locals: Locals; values: unknown[] } {
    const controller = this.owner.host.controller;
    let locals: Locals = { ...this.owner.locals };
    const values = this.plan.names.map(({ name, expression }) => {
      const value = evaluateLatest(expression, controller, locals);
      locals = { ...locals, [name]: value };
      return value;
    });
    return { locals, values };
  }
}

interface Row {
  view: View;
  key: unknown;
  item: unknown;
  index: number;
  /** server side only: the `fx-r:<key>` comment the client finds the row by */
  marker?: Comment;
}

function rowNodes(row: Row): readonly Node[] {
  const nodes = row.view.nodes();
  return row.marker ? [row.marker, ...nodes] : nodes;
}

/** keyed list: rows are kept by track key (the item itself by default), moved, added and removed */
class ForBlock implements Block {
  private rows = new Map<unknown, Row>();
  private order: Row[] = [];
  private parentLocals: Locals | undefined;
  private readonly dependencies: Dependencies;
  private readonly items: () => unknown;
  private reconciled = false;

  /** `content`: the rows the server rendered, claimed by key on the first reconcile */
  constructor(
    private readonly plan: Extract<BindingPlan, { kind: 'for' }>,
    private readonly anchor: Comment,
    private readonly owner: View,
    private content?: Node[],
  ) {
    this.dependencies = new Dependencies(readsOf([plan.items, plan.track]), owner.host.controller);
    this.items = evaluator(plan.items, owner);
  }

  nodes(): readonly Node[] {
    return this.order.flatMap(rowNodes);
  }

  update(changed: Changed): void {
    const localsChanged = this.owner.locals !== this.parentLocals;

    // in-place mutations (push, splice) are only seen on a full update or when
    // something the list reads changed, which is when reconciling is worth it
    if (this.reconciled && !localsChanged && !this.dependencies.affectedBy(changed)) {
      for (const row of this.order) {
        row.view.update(changed);
      }
      return;
    }

    let value: unknown;
    try {
      value = this.dependencies.run(this.items);
    } catch (error) {
      reportError(error, this.owner.host.controller, this.plan);
      return;
    }

    const items = value == null ? [] : Array.isArray(value) ? value : Array.from(value as Iterable<unknown>);
    if (!this.updateInPlace(items, changed, localsChanged)) {
      this.reconcile(items, changed, localsChanged);
    }
  }

  /**
   * The common update: the same keys in the same order (a row's data changed,
   * or nothing did). Updates each row where it is, without rebuilding the key
   * map or checking every row's position in the DOM. False when the rows
   * were added, removed or moved, for reconcile to handle.
   */
  private updateInPlace(items: readonly unknown[], changed: Changed, localsChanged: boolean): boolean {
    const { plan, owner, order } = this;
    if (!this.reconciled || this.content || hydration.markers || items.length !== order.length) {
      return false;
    }

    if (plan.track) {
      // one scratch scope to evaluate the keys in: no object per row
      const scope: Locals = { ...owner.locals };
      for (let i = 0; i < items.length; i++) {
        scope[plan.item] = items[i];
        scope['index'] = i;
        if (plan.track.evaluate(owner.host.controller, scope) !== order[i].key) {
          return false;
        }
      }
    } else {
      for (let i = 0; i < items.length; i++) {
        if (items[i] !== order[i].key) {
          return false;
        }
      }
    }

    const parentLocals = owner.locals;
    for (let i = 0; i < items.length; i++) {
      this.refresh(order[i], items[i], i, parentLocals, changed, localsChanged);
    }
    this.parentLocals = parentLocals;
    return true;
  }

  /** updates a kept row: a new item, index or parent scope re-evaluates it all */
  private refresh(row: Row, item: unknown, index: number, parentLocals: Locals | undefined, changed: Changed, localsChanged: boolean): void {
    if (localsChanged || row.item !== item || row.index !== index) {
      row.item = item;
      row.index = index;
      row.view.locals = { ...parentLocals, [this.plan.item]: item, index };
      row.view.update(undefined);
    } else {
      row.view.update(changed);
    }
  }

  private reconcile(items: readonly unknown[], changed: Changed, localsChanged: boolean): void {
    const { plan, owner } = this;
    const parentLocals = owner.locals;
    const next = new Map<unknown, Row>();
    const order: Row[] = [];
    const { hydrator, markers } = hydration;
    const server = this.content && hydrator ? hydrator.rows(this.content) : null;
    this.content = undefined;
    // the scope keys are evaluated in; a row's own locals are made only when it needs new ones
    const scope: Locals = { ...parentLocals };

    items.forEach((item, index) => {
      scope[plan.item] = item;
      scope['index'] = index;
      const key = plan.track ? plan.track.evaluate(owner.host.controller, scope) : item;

      if (next.has(key)) {
        // reported, not thrown: this runs inside a render, and the other rows should still show
        reportError(new FluxError('FLUX010', `fx-for="${plan.item} of ${plan.items.source}" produced the key ${String(key)} twice; only the first is rendered. Give rows a unique key with "; track ${plan.item}.id" (or another unique property).`), owner.host.controller, plan);
        return;
      }

      let row = this.rows.get(key);
      if (row) {
        this.rows.delete(key);
        this.refresh(row, item, index, parentLocals, changed, localsChanged);
      } else {
        // the server's row for this key, when its markup matches the row's plan
        const claim = server && hydrator!.row(server, plan.row, key, index);
        const view = new View(plan.row, owner.host, { ...parentLocals, [plan.item]: item, index }, claim || undefined);
        view.update(undefined);
        row = { view, key, item, index };
      }

      if (markers) {
        row.marker ??= document.createComment('');
        row.marker.data = markers.row(key, index);
      }

      next.set(key, row);
      order.push(row);
    });

    // rows gone, and server rows no item claimed
    for (const nodes of [...[...this.rows.values()].map(rowNodes), ...server?.values() ?? []]) {
      nodes.forEach(detach);
    }

    // place rows back to front, moving only those not already in position
    let reference: Node = this.anchor;
    for (let i = order.length - 1; i >= 0; i--) {
      const nodes = rowNodes(order[i]);
      if (nodes.length === 0) {
        continue;
      }
      if (nodes[nodes.length - 1].nextSibling !== reference) {
        const parent = reference.parentNode!;
        for (const node of nodes) {
          placeBefore(parent, node, reference);
        }
      }
      reference = nodes[0];
    }

    this.rows = next;
    this.order = order;
    this.parentLocals = parentLocals;
    this.reconciled = true;
  }
}

/**
 * Moves a row node with `moveBefore` where the browser has it: unlike
 * `insertBefore`, it keeps a connected node's state (focus, running CSS
 * animations and transitions, iframe documents) instead of detaching it.
 * New nodes, and rows not in the document yet, are inserted normally.
 */
function placeBefore(parent: Node, node: Node, reference: Node): void {
  const movable = parent as Node & { moveBefore?: (node: Node, child: Node | null) => void };
  if (typeof movable.moveBefore === 'function' && node.isConnected && parent.isConnected) {
    movable.moveBefore(node, reference);
  } else {
    parent.insertBefore(node, reference);
  }
}

/** renders the then-branch, the else-branch or nothing; a branch shares its owner's locals */
class IfBlock implements Block {
  private branch: 'then' | 'else' | null = null;
  private view: View | null = null;
  private parentLocals: Locals | undefined;
  private evaluated = false;
  private readonly condition: () => unknown;
  private readonly dependencies: Dependencies;
  /** server side only: the `fx-b:<branch>` comment before the branch */
  private marker?: Comment;

  /** `content`: the branch the server rendered, claimed on the first update when it is the same one */
  constructor(
    private readonly plan: Extract<BindingPlan, { kind: 'if' }>,
    private readonly anchor: Comment,
    private readonly owner: View,
    private content?: Node[],
  ) {
    this.condition = evaluator(plan.condition, owner);
    this.dependencies = new Dependencies(plan.condition.reads, owner.host.controller);
  }

  nodes(): readonly Node[] {
    const nodes = this.view ? this.view.nodes() : [];
    return this.marker ? [this.marker, ...nodes] : nodes;
  }

  update(changed: Changed): void {
    const localsChanged = this.owner.locals !== this.parentLocals;
    this.parentLocals = this.owner.locals;

    if (!this.evaluated || localsChanged || this.dependencies.affectedBy(changed)) {
      let condition: unknown;
      try {
        condition = this.dependencies.run(this.condition);
      } catch (error) {
        reportError(error, this.owner.host.controller, this.plan);
        return;
      }
      this.evaluated = true;

      const branch = condition ? 'then' : this.plan.else ? 'else' : null;
      const { hydrator, markers } = hydration;
      const server = this.content && hydrator ? hydrator.branch(this.content) : null;
      this.content = undefined;

      if (branch !== this.branch || server) {
        this.nodes().forEach(detach);
        this.view = null;
        this.marker = undefined;
        this.branch = branch;

        const plan = branch === 'then' ? this.plan.then : branch === 'else' ? this.plan.else : undefined;
        const claim = plan && server?.branch === branch && hydrator!.claim(plan, server.nodes);
        if (server && !claim) {
          // a branch the client does not render, or whose markup did not match
          server.nodes.forEach(detach);
        }

        if (plan) {
          this.view = new View(plan, this.owner.host, this.owner.locals, claim || undefined);
          this.view.update(undefined);
          if (!claim) {
            this.view.insertBefore(this.anchor);
          }
          if (markers) {
            this.marker = document.createComment(markers.branch(branch!));
            this.anchor.parentNode!.insertBefore(this.marker, this.view.nodes()[0] ?? this.anchor);
          }
        }
        return;
      }
    }

    if (this.view) {
      if (localsChanged) {
        this.view.locals = this.owner.locals;
        this.view.update(undefined);
      } else {
        this.view.update(changed);
      }
    }
  }
}

const propertyCache = new WeakMap<object, Map<string, string>>();

/**
 * The HTML parser lowercases attribute names, so `[innerHTML]` arrives as
 * `innerhtml`: find the real property, case-insensitively, among a flux
 * component's inputs and the element's prototype chain. `[user-id]` maps to
 * `userId`.
 */
function resolveProperty(element: any, name: string): string {
  const camel = name.replace(/-([a-z])/g, (_, char: string) => char.toUpperCase());
  if (camel in element) {
    return camel;
  }

  const constructor = element.constructor;
  let cache = propertyCache.get(constructor);
  if (!cache) {
    cache = new Map();
    propertyCache.set(constructor, cache);
  }
  const cached = cache.get(camel);
  if (cached) {
    return cached;
  }

  const lower = camel.toLowerCase();
  let resolved = (constructor.fxInputs as string[] | undefined)?.find((input) => input.toLowerCase() === lower);

  for (let proto = Object.getPrototypeOf(element); !resolved && proto; proto = Object.getPrototypeOf(proto)) {
    resolved = Object.getOwnPropertyNames(proto).find((key) => key.toLowerCase() === lower);
  }

  // an element not upgraded yet has neither: keep the name as written
  if (!resolved) {
    return camel;
  }
  cache.set(camel, resolved);
  return resolved;
}
