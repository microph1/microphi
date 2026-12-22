import { FluxError } from '../errors';
import { CompiledExpression, compileExpression } from '../expression/expression';

/**
 * Compile-once half of the renderer: a template is walked a single time and
 * turned into a cleaned fragment plus a list of bindings addressed by node
 * path. Instantiating a view (see view.ts) clones the fragment and wires the
 * bindings; nothing re-scans the DOM or re-parses expressions afterwards.
 *
 * Template syntax:
 * - `{{ expr }}` in text and attribute values (interpolation)
 * - `[prop]="expr"` sets a DOM property (a flux component's @Input)
 * - `[attr.name]`, `[class.name]`, `[style.name]` set an attribute, toggle a
 *   class, set a style property
 * - `(event)="statements"` listens; `$event` is the DOM event
 * - `#name` stores the element on the component
 * - `fx-for="item of items; track item.id"` repeats the element, with `item`
 *   and `index` as locals; `fx-if="expr"` toggles it, and an `fx-else`
 *   element right after it renders otherwise. On one element `fx-for` is
 *   applied first, so `fx-if` filters rows.
 * - `fx-let="user = user$; count = items.length"` names values for the
 *   element and its content; applied after `fx-for` and before `fx-if`, so
 *   `fx-let="user = user$" fx-if="user"` works and event handlers get the value.
 */

export type Part = string | CompiledExpression;

export type Path = readonly number[];

export type BindingPlan =
  | { kind: 'text'; path: Path; parts: Part[] }
  | { kind: 'attr'; path: Path; name: string; parts: Part[] }
  | { kind: 'prop'; path: Path; name: string; expression: CompiledExpression }
  | { kind: 'class'; path: Path; name: string; expression: CompiledExpression }
  | { kind: 'style'; path: Path; name: string; expression: CompiledExpression }
  | { kind: 'event'; path: Path; name: string; expression: CompiledExpression }
  | { kind: 'ref'; path: Path; name: string }
  | { kind: 'for'; path: Path; item: string; items: CompiledExpression; track?: CompiledExpression; row: TemplatePlan }
  | { kind: 'if'; path: Path; condition: CompiledExpression; then: TemplatePlan; else?: TemplatePlan }
  | { kind: 'let'; path: Path; names: readonly LetName[]; body: TemplatePlan };

export interface LetName {
  readonly name: string;
  readonly expression: CompiledExpression;
}

export interface TemplatePlan {
  /** the template with every binding attribute and interpolation removed */
  readonly fragment: DocumentFragment;
  readonly bindings: readonly BindingPlan[];
}

/** contents never hold bindings */
const SKIP = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT']);

const INTERPOLATION = /\{\{([\s\S]+?)\}\}/g;
const FOR_SYNTAX = /^\s*([A-Za-z_$][\w$]*)\s+of\s+([^;]+?)\s*(?:;\s*track\s+([\s\S]+?)\s*)?$/;

/** binding attribute names as written in the source, by their lowercased form */
let casing = new Map<string, string>();

/**
 * The HTML parser lowercases attribute names (`#searchBox` arrives as
 * `#searchbox`), so binding names are recovered from the source text.
 */
function readCasing(source: string): Map<string, string> {
  const map = new Map<string, string>();
  for (const [, name] of source.matchAll(/[\s<"']([#[(][^\s=>/"']+)/g)) {
    const lower = name.toLowerCase();
    if (!map.has(lower)) {
      map.set(lower, name);
    }
  }
  return map;
}

export function compileTemplate(source: string): TemplatePlan {
  const element = document.createElement('template');
  element.innerHTML = source;

  casing = readCasing(source);
  try {
    return compileFragment(element.content);
  } finally {
    casing = new Map();
  }
}

function compileFragment(fragment: DocumentFragment): TemplatePlan {
  const bindings: BindingPlan[] = [];
  compileChildren(fragment, [], bindings);
  return { fragment, bindings };
}

/** wraps one element in its own fragment, for fx-for rows and fx-if branches */
function planOf(element: Element): TemplatePlan {
  const fragment = element.ownerDocument.createDocumentFragment();
  fragment.appendChild(element);
  return compileFragment(fragment);
}

function compileChildren(parent: Node, path: Path, bindings: BindingPlan[]): void {
  let index = 0;
  let node = parent.firstChild;

  while (node) {
    const nodePath = [...path, index];
    let current: Node = node;

    if (node.nodeType === Node.ELEMENT_NODE) {
      current = compileElement(node as Element, nodePath, bindings);
    } else if (node.nodeType === Node.TEXT_NODE) {
      const parts = parseInterpolation((node as Text).data);
      if (parts) {
        bindings.push({ kind: 'text', path: nodePath, parts });
        (node as Text).data = '';
      }
    }

    // read the sibling only now: compiling may have removed an fx-else after it
    node = current.nextSibling;
    index++;
  }
}

/** returns the node now occupying the element's place (an anchor comment for fx-for / fx-if) */
function compileElement(element: Element, path: Path, bindings: BindingPlan[]): Node {
  if (element.hasAttribute('fx-else')) {
    throw new FluxError('FLUX008', `<${element.localName} fx-else> does not directly follow an element with fx-if; put it right after the fx-if element (only whitespace and comments may sit between them).`);
  }

  if (element.hasAttribute('fx-for')) {
    const source = element.getAttribute('fx-for')!;
    const match = source.match(FOR_SYNTAX);
    if (!match) {
      throw new FluxError('FLUX009', `fx-for="${source}" is not valid; write fx-for="item of items" or fx-for="item of items; track item.id".`);
    }
    element.removeAttribute('fx-for');

    const anchor = replaceWithAnchor(element, 'fx-for');
    bindings.push({
      kind: 'for',
      path,
      item: match[1],
      items: compileExpression(match[2]),
      track: match[3] ? compileExpression(match[3]) : undefined,
      row: planOf(element),
    });
    return anchor;
  }

  if (element.hasAttribute('fx-let')) {
    const names = parseLet(element.getAttribute('fx-let')!);
    element.removeAttribute('fx-let');

    // an fx-else belongs to the fx-if on this element: it moves into the body with it
    const otherwise = element.hasAttribute('fx-if') ? findElse(element) : null;
    const anchor = replaceWithAnchor(element, 'fx-let');
    const body = element.ownerDocument.createDocumentFragment();
    body.append(element);
    if (otherwise) {
      body.append(otherwise);
    }

    bindings.push({ kind: 'let', path, names, body: compileFragment(body) });
    return anchor;
  }

  if (element.hasAttribute('fx-if')) {
    const condition = compileExpression(element.getAttribute('fx-if')!);
    element.removeAttribute('fx-if');

    const otherwise = findElse(element);
    const anchor = replaceWithAnchor(element, 'fx-if');

    let elsePlan: TemplatePlan | undefined;
    if (otherwise) {
      otherwise.removeAttribute('fx-else');
      elsePlan = planOf(otherwise);
    }

    bindings.push({ kind: 'if', path, condition, then: planOf(element), else: elsePlan });
    return anchor;
  }

  compileAttributes(element, path, bindings);

  if (!SKIP.has(element.tagName)) {
    compileChildren(element, path, bindings);
  }

  return element;
}

function compileAttributes(element: Element, path: Path, bindings: BindingPlan[]): void {
  for (const { name: parsed, value } of Array.from(element.attributes)) {
    // remove by the parsed name, bind by the name as written
    const name = casing.get(parsed) ?? parsed;
    const remove = () => element.removeAttribute(parsed);

    if (name.startsWith('[[')) {
      throw new FluxError('FLUX011', `${name} on <${element.localName}> uses the removed [[input]] syntax; use [${name.slice(2, -2)}]="${value}", which now sets the input directly.`);
    }

    if (name.startsWith('(') && name.endsWith(')')) {
      bindings.push({ kind: 'event', path, name: name.slice(1, -1), expression: compileExpression(value) });
      remove();
      continue;
    }

    if (name.startsWith('[') && name.endsWith(']')) {
      const target = name.slice(1, -1);
      const expression = compileExpression(value);
      const [prefix, rest] = splitPrefix(target);

      if (prefix === 'attr') {
        bindings.push({ kind: 'attr', path, name: rest, parts: [expression] });
      } else if (prefix === 'class') {
        bindings.push({ kind: 'class', path, name: rest, expression });
      } else if (prefix === 'style') {
        bindings.push({ kind: 'style', path, name: rest, expression });
      } else {
        bindings.push({ kind: 'prop', path, name: target, expression });
      }
      remove();
      continue;
    }

    if (name.startsWith('#')) {
      bindings.push({ kind: 'ref', path, name: name.slice(1) });
      remove();
      continue;
    }

    const parts = parseInterpolation(value);
    if (parts) {
      bindings.push({ kind: 'attr', path, name, parts });
      // drop the raw `{{ }}` so e.g. src never requests it
      remove();
    }
  }
}

const LET_ITEM = /^\s*([A-Za-z_$][\w$]*)\s*=(?!=)([\s\S]+)$/;

/** `user = user$; count = items.length`: `;` inside strings and brackets does not split */
function parseLet(source: string): LetName[] {
  const items: string[] = [];
  let depth = 0;
  let quote = '';
  let start = 0;

  for (let i = 0; i < source.length; i++) {
    const char = source[i];
    if (quote) {
      if (char === '\\') {
        i++;
      } else if (char === quote) {
        quote = '';
      }
    } else if (char === '\'' || char === '"' || char === '`') {
      quote = char;
    } else if ('([{'.includes(char)) {
      depth++;
    } else if (')]}'.includes(char)) {
      depth--;
    } else if (char === ';' && depth === 0) {
      items.push(source.slice(start, i));
      start = i + 1;
    }
  }
  items.push(source.slice(start));

  const names = items.filter((item) => item.trim()).map((item) => {
    const match = item.match(LET_ITEM);
    if (!match || !match[2].trim()) {
      throw new FluxError('FLUX031', `fx-let="${source}" is not valid; write fx-let="name = expression", several separated by ";" (fx-let="user = user$; count = items.length").`);
    }
    return { name: match[1], expression: compileExpression(match[2].trim()) };
  });

  if (names.length === 0) {
    throw new FluxError('FLUX031', `fx-let="${source}" names nothing; write fx-let="name = expression", several separated by ";".`);
  }
  return names;
}

function splitPrefix(target: string): [string, string] {
  const dot = target.indexOf('.');
  return dot === -1 ? ['', target] : [target.slice(0, dot), target.slice(dot + 1)];
}

/** the element right after `element` if it carries fx-else, skipping whitespace and comments */
function findElse(element: Element): Element | null {
  let sibling = element.nextSibling;

  while (sibling) {
    const skippable = sibling.nodeType === Node.COMMENT_NODE
      || (sibling.nodeType === Node.TEXT_NODE && !(sibling as Text).data.trim());

    if (!skippable) {
      if (sibling.nodeType === Node.ELEMENT_NODE && (sibling as Element).hasAttribute('fx-else')) {
        const otherwise = sibling as Element;
        const before = otherwise.previousSibling;
        const after = otherwise.nextSibling;
        otherwise.remove();
        // join the texts around it, as HTML would: prerendered markup is
        // parsed back with them joined, and hydration matches node by node
        if (before?.nodeType === Node.TEXT_NODE && after?.nodeType === Node.TEXT_NODE) {
          (before as Text).data += (after as Text).data;
          after.remove();
        }
        return otherwise;
      }
      return null;
    }
    sibling = sibling.nextSibling;
  }

  return null;
}

function replaceWithAnchor(element: Element, label: string): Comment {
  const anchor = element.ownerDocument.createComment(label);
  element.replaceWith(anchor);
  return anchor;
}

/** null when the text holds no `{{ }}` */
export function parseInterpolation(text: string): Part[] | null {
  if (!text.includes('{{')) {
    return null;
  }

  const parts: Part[] = [];
  let last = 0;
  let found = false;

  for (const match of text.matchAll(INTERPOLATION)) {
    found = true;
    if (match.index! > last) {
      parts.push(text.slice(last, match.index));
    }
    parts.push(compileExpression(match[1].trim()));
    last = match.index! + match[0].length;
  }

  if (!found) {
    return null;
  }
  if (last < text.length) {
    parts.push(text.slice(last));
  }
  return parts;
}

/**
 * The root names a template's expressions read, minus the locals it declares
 * (`fx-for` items, `fx-let` names, `index`, `$event`): the component
 * properties it depends on. Event handlers count, since they read the
 * component too.
 */
export function templateReads(plan: TemplatePlan): Set<string> {
  const reads = new Set<string>();
  const locals = new Set(['index', '$event']);
  const add = (expression: CompiledExpression | undefined) => expression?.reads.forEach((name) => reads.add(name));
  const parts = (list: Part[]) => list.forEach((part) => typeof part !== 'string' && add(part));

  const walk = (current: TemplatePlan) => {
    for (const binding of current.bindings) {
      switch (binding.kind) {
        case 'text':
        case 'attr':
          parts(binding.parts);
          break;
        case 'prop':
        case 'class':
        case 'style':
        case 'event':
          add(binding.expression);
          break;
        case 'for':
          locals.add(binding.item);
          add(binding.items);
          add(binding.track);
          walk(binding.row);
          break;
        case 'if':
          add(binding.condition);
          walk(binding.then);
          if (binding.else) {
            walk(binding.else);
          }
          break;
        case 'let':
          binding.names.forEach(({ name, expression }) => {
            locals.add(name);
            add(expression);
          });
          walk(binding.body);
          break;
      }
    }
  };
  walk(plan);

  locals.forEach((name) => reads.delete(name));
  return reads;
}
