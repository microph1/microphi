import { DefaultTreeAdapterMap, parseFragment } from 'parse5';
import { ComponentInfo, TemplateSource } from './components';
import { Emitter } from './emitter';
import { emitExpression, emitStatements } from './expression';

/**
 * Turns a component's template into a "type-check block": TypeScript that
 * mirrors what the renderer does, so the compiler checks every binding
 * against the component class.
 *
 * ```html
 * <li fx-for="user of users; track user.id" (click)="select(user)">{{ user.name }}</li>
 * ```
 * becomes roughly
 * ```ts
 * for (const user of __ctx.users) { const index = 0 as number;
 *   void (user.id);
 *   { const __el = null! as __FluxElement<'li'>;
 *     (($event: __FluxEvent<'click', typeof __el>) => { __ctx.select(user); });
 *     void (user.name); } }
 * ```
 */

type Element = DefaultTreeAdapterMap['element'];
type ChildNode = DefaultTreeAdapterMap['childNode'];
type TextNode = DefaultTreeAdapterMap['textNode'];
type Template = DefaultTreeAdapterMap['template'];

interface Attribute {
  /** as written: the HTML parser lowercases names, the source does not */
  name: string;
  value: string;
  /** absolute offsets in the .ts file */
  start: number;
  length: number;
  valueStart: number;
}

const SKIP = new Set(['script', 'style', 'noscript']);
const INTERPOLATION = /\{\{([\s\S]+?)\}\}/g;
const FOR_SYNTAX = /^(\s*)([A-Za-z_$][\w$]*)(\s+of\s+)([^;]+?)\s*(?:;\s*track\s+([\s\S]+?))?\s*$/;

const LET_ITEM = /^(\s*)([A-Za-z_$][\w$]*)(\s*=)(?!=)([\s\S]*)$/;

/** [start, end) of each part of `text` between top-level `separator`s, outside strings and brackets */
function splitTopLevel(text: string, separator: string): [number, number][] {
  const parts: [number, number][] = [];
  let depth = 0;
  let quote = '';
  let start = 0;

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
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
    } else if (char === separator && depth === 0) {
      parts.push([start, i]);
      start = i + 1;
    }
  }
  parts.push([start, text.length]);
  return parts;
}

function isElement(node: ChildNode): node is Element {
  return 'tagName' in node;
}

function isText(node: ChildNode): node is TextNode {
  return node.nodeName === '#text';
}

function stripExtension(fileName: string): string {
  return fileName.replace(/\.(d\.)?[cm]?tsx?$/, '');
}

class Generator {
  private readonly scopes: Set<string>[] = [];
  /**
   * enclosing fx-if conditions: handlers are functions, where TypeScript drops
   * the narrowing of the if around them, so they repeat the conditions
   */
  private readonly guards: { value: string; start: number; negate: boolean }[] = [];

  constructor(
    private readonly component: ComponentInfo,
    private readonly template: TemplateSource,
    private readonly registry: ReadonlyMap<string, ComponentInfo>,
    private readonly emitter: Emitter,
  ) {}

  run(): void {
    const fragment = parseFragment(this.template.text, { sourceCodeLocationInfo: true });
    this.children(fragment.childNodes);
  }

  private isLocal = (name: string) => this.scopes.some((scope) => scope.has(name));

  private children(nodes: ChildNode[]): void {
    const consumed = new Set<ChildNode>();

    nodes.forEach((node, index) => {
      if (consumed.has(node)) {
        return;
      }
      if (isText(node)) {
        this.text(node);
      } else if (isElement(node)) {
        const otherwise = this.attributes(node).some((attribute) => attribute.name === 'fx-if')
          ? this.findElse(nodes, index)
          : undefined;
        if (otherwise) {
          consumed.add(otherwise);
        }
        this.element(node, this.attributes(node), otherwise);
      }
    });
  }

  private findElse(nodes: ChildNode[], index: number): Element | undefined {
    for (const node of nodes.slice(index + 1)) {
      if (node.nodeName === '#comment' || (isText(node) && !node.value.trim())) {
        continue;
      }
      return isElement(node) && this.attributes(node).some((attribute) => attribute.name === 'fx-else') ? node : undefined;
    }
    return undefined;
  }

  private attributes(element: Element): Attribute[] {
    const locations = element.sourceCodeLocation?.attrs ?? {};
    const attributes: Attribute[] = [];

    for (const attribute of element.attrs) {
      const location = locations[attribute.name];
      if (!location) {
        continue;
      }

      const raw = this.template.text.slice(location.startOffset, location.endOffset);
      const equals = raw.indexOf('=');
      const name = equals === -1 ? raw : raw.slice(0, equals).trimEnd();

      let valueStart = equals === -1 ? raw.length : equals + 1;
      while (raw[valueStart] === ' ' || raw[valueStart] === '\n' || raw[valueStart] === '\t') {
        valueStart++;
      }
      let valueEnd = raw.length;
      if (raw[valueStart] === '"' || raw[valueStart] === '\'') {
        valueStart++;
        valueEnd--;
      }

      attributes.push({
        name,
        value: raw.slice(valueStart, valueEnd),
        start: this.template.offset + location.startOffset,
        length: location.endOffset - location.startOffset,
        valueStart: this.template.offset + location.startOffset + valueStart,
      });
    }

    return attributes;
  }

  private element(element: Element, attributes: Attribute[], otherwise?: Element): void {
    const { emitter } = this;

    const forAttribute = attributes.find((attribute) => attribute.name === 'fx-for');
    if (forAttribute) {
      const rest = attributes.filter((attribute) => attribute !== forAttribute);
      this.forLoop(forAttribute, () => this.element(element, rest, otherwise));
      return;
    }

    const letAttribute = attributes.find((attribute) => attribute.name === 'fx-let');
    if (letAttribute) {
      // the fx-else of an fx-if on this element renders inside the let, as at run time
      const rest = attributes.filter((attribute) => attribute !== letAttribute);
      this.letBlock(letAttribute, () => this.element(element, rest, otherwise));
      return;
    }

    const ifAttribute = attributes.find((attribute) => attribute.name === 'fx-if');
    if (ifAttribute) {
      emitter.covering(ifAttribute.start, ifAttribute.length, () => {
        emitter.emit('if (');
        this.expression(ifAttribute.value, ifAttribute.valueStart);
        emitter.emit(') {\n');
      });
      this.guards.push({ value: ifAttribute.value, start: ifAttribute.valueStart, negate: false });
      this.element(element, attributes.filter((attribute) => attribute !== ifAttribute));
      this.guards.pop();
      emitter.emit('}\n');

      if (otherwise) {
        emitter.emit('else {\n');
        this.guards.push({ value: ifAttribute.value, start: ifAttribute.valueStart, negate: true });
        this.element(otherwise, this.attributes(otherwise).filter((attribute) => attribute.name !== 'fx-else'));
        this.guards.pop();
        emitter.emit('}\n');
      }
      return;
    }

    const tag = element.tagName;
    const child = this.registry.get(tag);

    emitter.emit(`{ const __el = null! as __FluxElement<${JSON.stringify(tag)}>;\n`);
    if (child) {
      emitter.emit(`const __cmp = null! as ${this.typeOf(child)};\n`);
    }

    for (const attribute of attributes) {
      this.binding(attribute, child);
    }

    if (!SKIP.has(tag)) {
      this.children(tag === 'template' ? (element as Template).content.childNodes : element.childNodes);
    }

    emitter.emit('}\n');
  }

  private forLoop(attribute: Attribute, body: () => void): void {
    const { emitter } = this;
    const match = attribute.value.match(FOR_SYNTAX);

    if (!match) {
      // the runtime rejects it (FLUX009); make the compiler say so here
      emitter.covering(attribute.start, attribute.length, () => {
        emitter.emit('__flux_invalid_fx_for(');
        emitter.emit(JSON.stringify(attribute.value));
        emitter.emit(');\n');
      });
      return;
    }

    const [, lead, item, of, items, track] = match;
    const itemStart = attribute.valueStart + lead.length;
    const itemsStart = itemStart + item.length + of.length;

    emitter.covering(attribute.start, attribute.length, () => {
      emitter.emit('for (const ');
      emitter.mapped(item, itemStart);
      emitter.emit(' of ');
      this.expression(items, itemsStart);
      emitter.emit(') { const index = 0 as number;\n');
    });

    this.scopes.push(new Set([item, 'index']));

    if (track) {
      const trackStart = attribute.valueStart + attribute.value.lastIndexOf(track);
      emitter.covering(trackStart, track.length, () => {
        emitter.emit('void (');
        this.expression(track, trackStart);
        emitter.emit(');\n');
      });
    }

    body();
    this.scopes.pop();
    emitter.emit('}\n');
  }

  /** `fx-let="a = x; b = y"` → `{ const a = (x); const b = (y); ...body }`, each name seeing the ones before */
  private letBlock(attribute: Attribute, body: () => void): void {
    const { emitter } = this;
    const items = splitTopLevel(attribute.value, ';').filter(([start, end]) => attribute.value.slice(start, end).trim());
    const parsed = items.map(([start, end]) => ({ start, match: attribute.value.slice(start, end).match(LET_ITEM) }));

    if (parsed.length === 0 || parsed.some(({ match }) => !match || !match[4].trim())) {
      // the runtime rejects it (FLUX031); make the compiler say so here
      emitter.covering(attribute.start, attribute.length, () => {
        emitter.emit('__flux_invalid_fx_let(');
        emitter.emit(JSON.stringify(attribute.value));
        emitter.emit(');\n');
      });
      return;
    }

    const names = new Set<string>();
    emitter.emit('{\n');
    for (const { start, match } of parsed) {
      const [, lead, name, equals, expression] = match!;
      const nameStart = attribute.valueStart + start + lead.length;
      const expressionStart = nameStart + name.length + equals.length + (expression.length - expression.trimStart().length);
      emitter.covering(nameStart, name.length + equals.length + expression.length, () => {
        emitter.emit('const ');
        emitter.mapped(name, nameStart);
        emitter.emit(' = (');
        // earlier names are in scope for this one: push them while it is emitted
        this.scopes.push(names);
        this.expression(expression.trim(), expressionStart);
        this.scopes.pop();
        emitter.emit(');\n');
      });
      names.add(name);
    }

    this.scopes.push(names);
    body();
    this.scopes.pop();
    emitter.emit('}\n');
  }

  private binding(attribute: Attribute, child: ComponentInfo | undefined): void {
    const { emitter } = this;
    const { name, value } = attribute;

    if (name === 'fx-else' || name.startsWith('#') || name.startsWith('[[')) {
      return;
    }

    emitter.covering(attribute.start, attribute.length, () => {
      if (name.startsWith('(') && name.endsWith(')')) {
        const event = name.slice(1, -1);
        const output = child?.outputs.get(event);

        if (output) {
          // typed from the child's @Output() emitter
          emitter.emit(`(($event: __FluxOutputEvent<(typeof __cmp)[${JSON.stringify(output)}], typeof __el>) => {\n`);
        } else {
          if (child) {
            // only the child's @Outputs and DOM events reach a listener on a flux component
            const message = JSON.stringify(`is neither an @Output() of <${child.selector}> nor a DOM event`);
            emitter.emit(`__flux_dom_event<${JSON.stringify(event)}, ${message}>(${JSON.stringify(event)}, `);
            emitter.glue('true', attribute.start + 1, event.length);
            emitter.emit(');\n');
          }
          emitter.emit(`(($event: __FluxEvent<${JSON.stringify(event)}, typeof __el>) => {\n`);
        }
        this.guards.forEach((guard) => emitter.silent(() => {
          emitter.emit(guard.negate ? 'if (' : 'if (!(');
          this.expression(guard.value, guard.start);
          emitter.emit(guard.negate ? ') return;\n' : ')) return;\n');
        }));
        this.scopes.push(new Set(['$event']));
        emitStatements(value, attribute.valueStart, emitter, { isLocal: this.isLocal, unwrap: false });
        this.scopes.pop();
        // a handler runs later, not in template order: as a function its assignments do not narrow the bindings after it
        emitter.emit('});\n');
        return;
      }

      if (name.startsWith('[') && name.endsWith(']')) {
        const target = name.slice(1, -1);

        if (/^(attr|class|style)\./.test(target)) {
          emitter.emit('void (');
          this.expression(value, attribute.valueStart);
          emitter.emit(');\n');
          return;
        }

        emitter.glue(child?.inputs.has(target) ? '__cmp.' : '__el.', attribute.start + 1, target.length);
        emitter.mapped(target, attribute.start + 1);
        emitter.emit(' = (');
        this.expression(value, attribute.valueStart);
        emitter.emit(');\n');
        return;
      }

      this.interpolations(value, attribute.valueStart);
    });
  }

  private text(node: TextNode): void {
    const location = node.sourceCodeLocation;
    if (!location) {
      return;
    }
    const raw = this.template.text.slice(location.startOffset, location.endOffset);
    this.interpolations(raw, this.template.offset + location.startOffset);
  }

  private interpolations(text: string, offset: number): void {
    for (const match of text.matchAll(INTERPOLATION)) {
      const start = offset + match.index! + 2;
      this.emitter.covering(start, match[1].length, () => {
        this.emitter.emit('void (');
        this.expression(match[1], start);
        this.emitter.emit(');\n');
      });
    }
  }

  private expression(text: string, offset: number): void {
    emitExpression(text, offset, this.emitter, { isLocal: this.isLocal, unwrap: true });
  }

  /** a child component's class as a type usable from this file */
  private typeOf(child: ComponentInfo): string {
    if (child.fileName === this.component.fileName) {
      return child.name;
    }
    if (child.module) {
      return `import(${JSON.stringify(child.module)}).${child.name}`;
    }
    if (child.exported) {
      return `import(${JSON.stringify(stripExtension(child.fileName))}).${child.name}`;
    }
    return 'any';
  }
}

/** appends the type-check block of `component` to `emitter` */
export function emitTypeCheckBlock(
  component: ComponentInfo,
  registry: ReadonlyMap<string, ComponentInfo>,
  emitter: Emitter,
  id: number,
): void {
  if (!component.template) {
    return;
  }

  emitter.emit(`\n(function __flux_tcb_${id}(__ctx: ${component.name}) {\n`);
  emitter.sourceFile = component.template.fileName;
  new Generator(component, component.template, registry, emitter).run();
  emitter.sourceFile = undefined;
  emitter.emit('});\n');
}
