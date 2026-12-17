/* eslint-disable @typescript-eslint/no-explicit-any */
import { getComponentMetadataFromInstance } from '../lib/component.decorator';
import { DevtoolsHook, setDevtoolsHook } from '../lib/devtools-hook';
import { FluxError } from '../lib/errors';
import { getOutputMetadata } from '../lib/output.decorator';
import type { BindingPlan, TemplatePlan } from '../lib/render/template-compiler';
import { Json, SHALLOW_LIMITS, STATE_LIMITS, className, componentRef, read, summarise } from './summarise';

export type { Json } from './summarise';

/** how a component is named in every result: `id` is its element's `fxId` (also its `fx-id` attribute) */
export interface ComponentRef {
  id: string;
  selector: string;
}

export interface TreeNode extends ComponentRef {
  /** false until the template has rendered (e.g. while a templateUrl loads) */
  mounted: boolean;
  inputs: { [name: string]: Json };
  children: TreeNode[];
}

export interface BindingInfo {
  /** the binding as written in the template, e.g. `[class.active]="filter === option"` */
  binding: string;
  kind: BindingPlan['kind'];
  /** the element it writes to */
  element: string;
  /** for bindings inside `fx-for` rows, `fx-if` branches and `fx-let` bodies: the blocks around it, outermost first */
  scope?: string;
  /** the component properties whose assignment re-evaluates it, as of its last evaluation */
  dependsOn: string[];
  /** the `fx-for` locals it reads (`task`, `index`) */
  locals?: string[];
  /** the value it last wrote to the DOM; for `fx-let`, the names and their values */
  value?: Json;
  /** for `fx-for`: the rows rendered */
  rows?: number;
  /** for `fx-if`: the branch rendered */
  branch?: 'then' | 'else' | null;
  /**
   * re-evaluating it now gives something else than what the DOM shows: the
   * state changed without an assignment it depends on (an in-place mutation
   * outside an event handler, or state held elsewhere); `markForCheck()` fixes it
   */
  stale?: boolean;
  /** evaluating it now throws */
  error?: string;
}

export interface EventInfo {
  binding: string;
  element: string;
  scope?: string;
}

export interface ComponentInfo extends ComponentRef {
  class: string;
  connected: boolean;
  mounted: boolean;
  parent: ComponentRef | null;
  children: ComponentRef[];
  inputs: { [name: string]: Json };
  outputs: { property: string; event: string }[];
  /** the instance's own properties, inputs and outputs excluded */
  state: { [name: string]: Json };
  /** the class's getters, evaluated now */
  getters: { [name: string]: Json };
  bindings: BindingInfo[];
  /** bindings not listed because of the limit */
  bindingsOmitted?: number;
  events: EventInfo[];
}

export interface ErrorRecord {
  seq: number;
  /** ms since the page started (performance.now()) */
  at: number;
  /** the FluxError code, null for other errors */
  code: string | null;
  name: string;
  /** the first line of the message */
  message: string;
  component: ComponentRef | null;
  binding: string | null;
}

export interface UpdateRecord {
  seq: number;
  at: number;
  id: string;
  selector: string;
  /**
   * `mount`, `changes` (property assignments, listed in `changed`),
   * `(click)` and the like (a template event handler ran), `@HostListener(x)`,
   * or `markForCheck()`
   */
  reason: string;
  /** the names assigned since the last update; null when every binding was re-evaluated */
  changed: string[] | null;
  /** the bindings that wrote a new value to the DOM (at most 20 listed) */
  applied: { binding: string; value: Json }[];
  appliedCount: number;
}

export interface RouteInfo {
  /** the matched route's path pattern, null when none matched */
  route: string | null;
  path: string;
  params: { [name: string]: string };
  query: { [name: string]: string };
  fragment: string;
  /** the component in the outlet */
  component: ComponentRef | null;
}

export interface RecordFilter {
  /** only records with a greater `seq`: pass the last seq you saw */
  since?: number;
  /** only this component (id, selector, element or CSS selector, like inspect) */
  component?: Target;
  /** the most recent n */
  limit?: number;
}

export type Target = string | Element | { id: string };

export interface FluxDevtools {
  readonly version: 1;
  tree(options?: { inputs?: boolean }): TreeNode[];
  find(target: Target): ComponentRef[];
  /** the component's element itself (not JSON): for scripts in the page, e.g. `element(x).controller.items = []` */
  element(target: Target): HTMLElement & { controller: any; fxId: string };
  inspect(target: Target): ComponentInfo;
  errors(filter?: RecordFilter): ErrorRecord[];
  updates(filter?: RecordFilter): UpdateRecord[];
  route(): RouteInfo | null;
  highlight(target?: Target, options?: { ms?: number }): (ComponentRef & { rect: { x: number; y: number; width: number; height: number } }) | null;
  /** empties the error and update buffers; returns the last seq, for `since` */
  clear(): number;
  help(): string;
}

export interface DevtoolsOptions {
  /** the global the API is exposed on; default `__flux` */
  global?: string;
  /** errors kept; default 100 */
  errorBuffer?: number;
  /** updates kept; default 500 */
  updateBuffer?: number;
}

/* the internals the devtools read: the private shapes of FluxElement, View and the bindings in render/view.ts */
interface Host extends HTMLElement {
  fxId: string;
  controller: any;
  view?: LiveView;
}

interface LiveView {
  plan: TemplatePlan;
  locals?: { [name: string]: unknown };
  bindings: Live[];
}

interface Live {
  plan: BindingPlan;
  dependencies: { current: ReadonlySet<string> };
  // ValueBinding
  node?: Node;
  last?: unknown;
  compute?: () => unknown;
  // ForBlock
  order?: { view: LiveView; item: unknown }[];
  items?: () => unknown;
  // LetBlock (and view)
  values?: unknown[];
  // IfBlock
  branch?: 'then' | 'else' | null;
  view?: LiveView | null;
  condition?: () => unknown;
}

const MAX_BINDINGS = 200;
const MAX_APPLIED = 20;
const HIGHLIGHT_ID = 'flux-devtools-highlight';

const HELP = `__flux: dev-mode introspection of the @microphi/flux app on this page. Every call returns plain JSON.
Components are named by { id, selector }; id is the element's fxId (also its fx-id attribute).
A target is an id, a selector ('task-item', first match), any CSS selector (searched through shadow roots; the nearest component wins), an element, or a { id } from another result.

tree()                 component tree through shadow roots: { id, selector, mounted, inputs, children }
find(target)           every component matching target: [{ id, selector }]
element(target)        the element itself (not JSON), to poke at in a script: element(x).controller is the instance
inspect(target)        one component: inputs, outputs, state (own properties), getters, bindings (template source,
                       element, dependsOn = properties whose assignment re-renders it, value shown, stale = the DOM is
                       out of date, error), event handlers, parent and children
errors({ since? })     recent FluxErrors and binding/event-handler errors: { seq, code, message, component, binding }
updates({ since?, component? })  recent re-renders: { seq, id, selector, reason, changed, applied }
                       reason: mount | changes (see changed) | (event) handler ran | @HostListener(x) | markForCheck()
route()                the router's current route and routed component, or null without a router
highlight(target, { ms? })  outlines the component on the page (for screenshots); highlight() removes it
clear()                empties errors and updates, returns the last seq (pass it as since)

"Why didn't it update?": inspect(x).bindings shows what each binding depends on and whether it is stale. A binding
re-renders when a property in dependsOn is assigned (this.items = [...]); an in-place mutation (push, obj.x = 1)
outside a template event handler is not seen until markForCheck(component). updates() shows what did re-render.
Values are summarised: { $type: 'undefined' | 'function' | 'element' | 'cycle' | 'more' | 'Map' | ... }.`;

let installed: { name: string; api: FluxDevtools; uninstall: () => void } | null = null;

/**
 * Installs the dev-mode introspection and exposes it on `window.__flux`
 * (see `help()`). Call it once, before bootstrap, in development builds only:
 * `if (import.meta.env.DEV) enableDevtools();`. Nothing is recorded, and the
 * core carries no recording code, unless this is called. Calling it again
 * returns the installed API.
 */
export function enableDevtools(options: DevtoolsOptions = {}): FluxDevtools {
  if (installed) {
    return installed.api;
  }

  const name = options.global ?? '__flux';
  const errorBuffer = options.errorBuffer ?? 100;
  const updateBuffer = options.updateBuffer ?? 500;

  let seq = 0;
  const errors: ErrorRecord[] = [];
  const updates: UpdateRecord[] = [];
  const recorded = new WeakSet<object>();
  let current: { controller: object; record: UpdateRecord } | null = null;

  const push = <T>(buffer: T[], record: T, size: number) => {
    buffer.push(record);
    if (buffer.length > size) {
      buffer.splice(0, buffer.length - size);
    }
  };

  const recordError = (error: unknown, controller?: any, binding?: BindingPlan) => {
    if (typeof error === 'object' && error !== null) {
      if (recorded.has(error)) {
        return;
      }
      recorded.add(error);
    }
    const message = error instanceof Error ? error.message : String(error);
    push(errors, {
      seq: ++seq,
      at: now(),
      code: error instanceof FluxError ? error.code : null,
      name: error instanceof Error ? error.name : typeof error,
      message: message.split('\n')[0],
      component: controller?.nativeElement ? componentRef(controller.nativeElement) : null,
      binding: binding ? describeBinding(binding) : null,
    }, errorBuffer);
  };

  const hook: DevtoolsHook = {
    error: recordError,
    update(element, changed, reason) {
      const record: UpdateRecord = {
        seq: ++seq,
        at: now(),
        ...componentRef(element),
        reason,
        changed: changed ? [...changed] : null,
        applied: [],
        appliedCount: 0,
      };
      current = { controller: (element as Host).controller, record };
      push(updates, record, updateBuffer);
    },
    applied(controller, binding, value) {
      if (current?.controller !== controller) {
        return;
      }
      const { record } = current;
      record.appliedCount++;
      if (record.applied.length < MAX_APPLIED) {
        record.applied.push({ binding: describeBinding(binding), value: summarise(value, SHALLOW_LIMITS) });
      }
    },
  };

  // FluxErrors thrown out of event handlers, lifecycle hooks and navigate()
  const onError = (event: ErrorEvent) => {
    if (event.error instanceof FluxError) {
      recordError(event.error);
    }
  };
  const onRejection = (event: PromiseRejectionEvent) => {
    if (event.reason instanceof FluxError) {
      recordError(event.reason);
    }
  };
  window.addEventListener('error', onError);
  window.addEventListener('unhandledrejection', onRejection);
  setDevtoolsHook(hook);

  const filter = <T extends { seq: number; id?: string; component?: ComponentRef | null }>(records: T[], options: RecordFilter = {}): T[] => {
    let result = records.filter((record) => options.since === undefined || record.seq > options.since);
    if (options.component !== undefined) {
      const ids = new Set(find(options.component).map((ref) => ref.id));
      result = result.filter((record) => ids.has(record.id ?? record.component?.id ?? ''));
    }
    if (options.limit !== undefined) {
      result = result.slice(-options.limit);
    }
    return JSON.parse(JSON.stringify(result));
  };

  const api: FluxDevtools = {
    version: 1,
    tree: (options = {}) => tree(document, options.inputs !== false),
    find,
    element: (target) => resolve(target),
    inspect: (target) => inspect(resolve(target)),
    errors: (options) => filter(errors, options),
    updates: (options) => filter(updates, options),
    route,
    highlight,
    clear() {
      errors.length = 0;
      updates.length = 0;
      return seq;
    },
    help: () => HELP,
  };

  (window as any)[name] = api;

  installed = {
    name,
    api,
    uninstall() {
      setDevtoolsHook(undefined);
      window.removeEventListener('error', onError);
      window.removeEventListener('unhandledrejection', onRejection);
      highlight();
      delete (window as any)[name];
    },
  };

  return api;
}

/** removes what enableDevtools() installed: the global, the hook and the listeners */
export function disableDevtools(): void {
  installed?.uninstall();
  installed = null;
}

function now(): number {
  return Math.round(performance.now());
}

/* ---------------------------------------------------------------- finding */

function isHost(node: unknown): node is Host {
  return node instanceof HTMLElement
    && typeof (node as Host).fxId === 'string'
    && typeof (node as Host).controller === 'object'
    && getComponentMetadataFromInstance((node as Host).controller) !== undefined;
}

/** every element under root, in document order, entering shadow roots (a host's shadow tree before its light children) */
function eachElement(root: ParentNode, visit: (element: Element) => void): void {
  for (const element of Array.from(root.children)) {
    visit(element);
    if (element.shadowRoot) {
      eachElement(element.shadowRoot, visit);
    }
    eachElement(element, visit);
  }
}

function allHosts(): Host[] {
  const hosts: Host[] = [];
  eachElement(document, (element) => {
    if (isHost(element)) {
      hosts.push(element);
    }
  });
  return hosts;
}

/** the component the element belongs to: itself, or the closest host up the tree, across shadow roots */
function closestHost(element: Element | null): Host | null {
  let node: Node | null = element;
  while (node) {
    if (isHost(node)) {
      return node;
    }
    node = node.parentNode instanceof ShadowRoot ? node.parentNode.host : node.parentNode;
  }
  return null;
}

function parentHost(host: Host): Host | null {
  const parent = host.parentNode instanceof ShadowRoot ? host.parentNode.host : host.parentElement;
  return closestHost(parent);
}

function matches(target: Target): Host[] {
  if (target instanceof Element) {
    const host = closestHost(target);
    return host ? [host] : [];
  }

  const query = typeof target === 'string' ? target.trim() : target?.id;
  if (typeof query !== 'string' || query === '') {
    return [];
  }

  const hosts = allHosts();
  const byId = hosts.filter((host) => host.fxId === query);
  if (byId.length > 0 || typeof target !== 'string') {
    return byId;
  }

  const bySelector = hosts.filter((host) => host.localName === query.toLowerCase());
  if (bySelector.length > 0) {
    return bySelector;
  }

  const found = new Set<Host>();
  const roots: ParentNode[] = [document];
  eachElement(document, (element) => {
    if (element.shadowRoot) {
      roots.push(element.shadowRoot);
    }
  });
  for (const root of roots) {
    let elements: Element[];
    try {
      elements = Array.from(root.querySelectorAll(query));
    } catch {
      return [];
    }
    for (const element of elements) {
      const host = closestHost(element);
      if (host) {
        found.add(host);
      }
    }
  }
  return [...found];
}

function find(target: Target): ComponentRef[] {
  return matches(target).map(componentRef);
}

function resolve(target: Target): Host {
  const [host] = matches(target);
  if (!host) {
    const shown = target instanceof Element ? `<${target.localName}>` : JSON.stringify(typeof target === 'string' ? target : target?.id);
    throw new FluxError('FLUX030', `no flux component matches ${shown}; pass an id or selector from __flux.tree(), a CSS selector or an element inside a component.`);
  }
  return host;
}

/* ---------------------------------------------------------------- tree */

function inputsOf(host: Host, limits = SHALLOW_LIMITS): { [name: string]: Json } {
  const inputs: { [name: string]: Json } = {};
  for (const input of getComponentMetadataFromInstance(host.controller).inputs ?? []) {
    inputs[input] = read(host.controller, input, (value) => summarise(value, limits));
  }
  return inputs;
}

function tree(root: ParentNode, withInputs: boolean): TreeNode[] {
  const nodes: TreeNode[] = [];
  for (const element of Array.from(root.children)) {
    if (isHost(element)) {
      nodes.push({
        ...componentRef(element),
        mounted: !!element.view,
        inputs: withInputs ? inputsOf(element) : {},
        children: [
          ...(element.shadowRoot ? tree(element.shadowRoot, withInputs) : []),
          ...tree(element, withInputs),
        ],
      });
    } else {
      if (element.shadowRoot) {
        nodes.push(...tree(element.shadowRoot, withInputs));
      }
      nodes.push(...tree(element, withInputs));
    }
  }
  return nodes;
}

/* ---------------------------------------------------------------- inspect */

function inspect(host: Host): ComponentInfo {
  const controller = host.controller;
  const metadata = getComponentMetadataFromInstance(controller);
  const inputs = metadata.inputs ?? [];
  const outputs = getOutputMetadata(controller.constructor).map(({ property, event }) => ({ property, event }));
  const skip = new Set(['nativeElement', 'propertyChange', ...inputs, ...outputs.map((output) => output.property)]);

  const state: { [name: string]: Json } = {};
  for (const key of Object.keys(controller)) {
    if (skip.has(key)) {
      continue;
    }
    state[key] = read(controller, key, (value) => {
      if (typeof value === 'function') {
        return summarise(value);
      }
      // an Observable's latest value is kept by flux in `<name>$$`
      if (value && typeof (value as any).subscribe === 'function' && `${key}$$` in controller) {
        return { $type: className(value as object), value: summarise(controller[`${key}$$`], STATE_LIMITS) };
      }
      return summarise(value, STATE_LIMITS);
    });
  }

  const getters: { [name: string]: Json } = {};
  for (let proto = Object.getPrototypeOf(controller); proto && proto !== Object.prototype; proto = Object.getPrototypeOf(proto)) {
    for (const [key, descriptor] of Object.entries(Object.getOwnPropertyDescriptors(proto))) {
      if (descriptor.get && !(key in getters)) {
        getters[key] = read(controller, key, (value) => summarise(value, STATE_LIMITS));
      }
    }
  }

  const bindings: BindingInfo[] = [];
  let omitted = 0;
  if (host.view) {
    collectBindings(host.view, [], (binding) => {
      if (bindings.length < MAX_BINDINGS) {
        bindings.push(binding);
      } else {
        omitted++;
      }
    });
  }

  const events: EventInfo[] = [];
  if (host.view) {
    collectEvents(host.view.plan, [], events);
  }

  const parent = parentHost(host);
  const children: ComponentRef[] = [];
  const addChildren = (root: ParentNode) => eachElement(root, (element) => {
    if (isHost(element) && parentHost(element) === host) {
      children.push(componentRef(element));
    }
  });
  if (host.shadowRoot) {
    addChildren(host.shadowRoot);
  }
  addChildren(host);

  const info: ComponentInfo = {
    ...componentRef(host),
    class: Object.getPrototypeOf(controller.constructor)?.name || controller.constructor.name,
    connected: host.isConnected,
    mounted: !!host.view,
    parent: parent ? componentRef(parent) : null,
    children,
    inputs: inputsOf(host, STATE_LIMITS),
    outputs,
    state,
    getters,
    bindings,
    events,
  };
  if (omitted > 0) {
    info.bindingsOmitted = omitted;
  }
  return info;
}

function collectBindings(view: LiveView, scope: string[], add: (binding: BindingInfo) => void): void {
  const locals = new Set(Object.keys(view.locals ?? {}));

  for (const live of view.bindings) {
    const plan = live.plan;
    // an fx-for's track expression reads the row's own item: not a dependency of the list
    const names = [...live.dependencies.current].filter((name) => plan.kind !== 'for' || (name !== plan.item && name !== 'index'));
    const info: BindingInfo = {
      binding: describeBinding(plan),
      kind: plan.kind,
      element: live.node ? describeElement(live.node) : describeElement(blockElement(plan)),
      dependsOn: names.filter((name) => !locals.has(name)),
    };
    if (scope.length > 0) {
      info.scope = scope.join(' > ');
    }
    const usedLocals = names.filter((name) => locals.has(name));
    if (usedLocals.length > 0) {
      info.locals = usedLocals;
    }

    if (plan.kind === 'for') {
      const rows = live.order ?? [];
      info.rows = rows.length;
      check(info, () => {
        const value = live.items!();
        const items = value == null ? [] : Array.from(value as Iterable<unknown>);
        return items.length !== rows.length || items.some((item, i) => !Object.is(item, rows[i].item));
      });
      add(info);
      rows.forEach((row, i) => collectBindings(row.view, [...scope, `${describeBinding(plan)} [${i}]`], add));
    } else if (plan.kind === 'if') {
      info.branch = live.branch ?? null;
      check(info, () => {
        const branch = live.condition!() ? 'then' : plan.else ? 'else' : null;
        return branch !== info.branch;
      });
      add(info);
      if (live.view) {
        collectBindings(live.view, [...scope, `${describeBinding(plan)} (${info.branch})`], add);
      }
    } else if (plan.kind === 'let') {
      const values = live.values ?? [];
      info.value = summarise(Object.fromEntries(plan.names.map(({ name }, i) => [name, values[i]])), SHALLOW_LIMITS);
      add(info);
      if (live.view) {
        collectBindings(live.view, [...scope, describeBinding(plan)], add);
      }
    } else {
      const unset = typeof live.last === 'symbol' && live.last.description === 'unset';
      if (!unset) {
        info.value = summarise(live.last, SHALLOW_LIMITS);
      }
      check(info, () => {
        const value = live.compute!();
        if (unset) {
          // it threw before and evaluates now
          return true;
        }
        if (Object.is(value, live.last)) {
          return false;
        }
        // a fresh object or array with the same content is not stale
        return typeof value !== 'object' || value === null
          || JSON.stringify(summarise(value)) !== JSON.stringify(summarise(live.last));
      });
      add(info);
    }
  }
}

/** sets `stale` (or `error`) from a re-evaluation that does not touch the DOM or the dependencies */
function check(info: BindingInfo, isStale: () => boolean): void {
  try {
    if (isStale()) {
      info.stale = true;
    }
  } catch (error) {
    info.error = error instanceof Error ? error.message.split('\n')[0] : String(error);
  }
}

function collectEvents(plan: TemplatePlan, scope: string[], events: EventInfo[]): void {
  for (const binding of plan.bindings) {
    if (binding.kind === 'event') {
      const event: EventInfo = { binding: describeBinding(binding), element: describeElement(nodeAt(plan.fragment, binding.path)) };
      if (scope.length > 0) {
        event.scope = scope.join(' > ');
      }
      events.push(event);
    } else if (binding.kind === 'for') {
      collectEvents(binding.row, [...scope, describeBinding(binding)], events);
    } else if (binding.kind === 'if') {
      collectEvents(binding.then, [...scope, `${describeBinding(binding)} (then)`], events);
      if (binding.else) {
        collectEvents(binding.else, [...scope, `${describeBinding(binding)} (else)`], events);
      }
    } else if (binding.kind === 'let') {
      collectEvents(binding.body, [...scope, describeBinding(binding)], events);
    }
  }
}

function nodeAt(root: Node, path: readonly number[]): Node | null {
  let node: Node | null = root;
  for (const index of path) {
    node = node?.childNodes[index] ?? null;
  }
  return node;
}

/** the element an fx-for row, fx-if branch or fx-let body renders */
function blockElement(plan: BindingPlan): Node | null {
  const template = plan.kind === 'for' ? plan.row : plan.kind === 'if' ? plan.then : plan.kind === 'let' ? plan.body : null;
  return template?.fragment.firstElementChild ?? null;
}

function describeElement(node: Node | null): string {
  if (!node) {
    return '?';
  }
  const element = node instanceof Element ? node : node.parentElement;
  if (!element) {
    return node.parentNode instanceof ShadowRoot ? ':host' : '?';
  }
  const id = element.id ? `#${element.id}` : '';
  const classes = Array.from(element.classList).slice(0, 2).map((name) => `.${name}`).join('');
  return `<${element.localName}${id}${classes}>`;
}

/** the binding as written in the template (whitespace collapsed, at most 160 characters) */
export function describeBinding(plan: BindingPlan): string {
  const parts = (parts: (string | { source: string })[]) => parts.map((part) => typeof part === 'string' ? part : `{{ ${part.source} }}`).join('');
  let text: string;
  switch (plan.kind) {
    case 'text': text = parts(plan.parts); break;
    case 'attr': text = `${plan.name}="${parts(plan.parts)}"`; break;
    case 'prop': text = `[${plan.name}]="${plan.expression.source}"`; break;
    case 'class': text = `[class.${plan.name}]="${plan.expression.source}"`; break;
    case 'style': text = `[style.${plan.name}]="${plan.expression.source}"`; break;
    case 'event': text = `(${plan.name})="${plan.expression.source}"`; break;
    case 'ref': text = `#${plan.name}`; break;
    case 'for': text = `fx-for="${plan.item} of ${plan.items.source}${plan.track ? `; track ${plan.track.source}` : ''}"`; break;
    case 'if': text = `fx-if="${plan.condition.source}"`; break;
    case 'let': text = `fx-let="${plan.names.map(({ name, expression }) => `${name} = ${expression.source}`).join('; ')}"`; break;
  }
  text = text.replace(/\s+/g, ' ').trim();
  return text.length > 160 ? `${text.slice(0, 159)}…` : text;
}

/* ---------------------------------------------------------------- route, highlight */

function route(): RouteInfo | null {
  let outlet: (Element & { router?: any }) | null = null;
  eachElement(document, (element) => {
    if (!outlet && element.localName === 'router-outlet') {
      outlet = element;
    }
  });
  const router = (outlet as (Element & { router?: any }) | null)?.router;
  if (!router) {
    return null;
  }

  const activated = router.route;
  const mounted: HTMLElement | undefined = router.mounted?.element;
  return JSON.parse(JSON.stringify({
    route: activated.route?.path ?? null,
    path: activated.path,
    params: activated.params,
    query: activated.query,
    fragment: activated.fragment,
    component: mounted ? componentRef(mounted) : null,
  }));
}

function highlight(target?: Target, options: { ms?: number } = {}): (ComponentRef & { rect: { x: number; y: number; width: number; height: number } }) | null {
  document.getElementById(HIGHLIGHT_ID)?.remove();
  if (target === undefined) {
    return null;
  }

  const host = resolve(target);
  const box = host.getBoundingClientRect();
  const rect = { x: Math.round(box.x), y: Math.round(box.y), width: Math.round(box.width), height: Math.round(box.height) };

  const overlay = document.createElement('div');
  overlay.id = HIGHLIGHT_ID;
  overlay.setAttribute('aria-hidden', 'true');
  Object.assign(overlay.style, {
    position: 'fixed',
    left: `${rect.x}px`,
    top: `${rect.y}px`,
    width: `${rect.width}px`,
    height: `${rect.height}px`,
    outline: '2px solid #ff2d8a',
    background: 'rgba(255, 45, 138, 0.08)',
    pointerEvents: 'none',
    zIndex: '2147483647',
    boxSizing: 'border-box',
  });
  const label = document.createElement('span');
  label.textContent = `<${host.localName}> ${host.fxId}`;
  Object.assign(label.style, {
    position: 'absolute',
    left: '0',
    top: rect.y > 18 ? '-18px' : '0',
    padding: '1px 4px',
    font: '11px/16px monospace',
    color: '#fff',
    background: '#ff2d8a',
    whiteSpace: 'nowrap',
  });
  overlay.appendChild(label);
  document.body.appendChild(overlay);

  const ms = options.ms ?? 3000;
  if (ms > 0) {
    setTimeout(() => overlay.remove(), ms);
  }

  return { ...componentRef(host), rect };
}
