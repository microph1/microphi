/* eslint-disable @typescript-eslint/no-explicit-any */
import { FluxError } from '../errors';
import { pipes } from '../pipes';

/**
 * The one expression language of flux templates: `{{ }}`, `[prop]`, `[[input]]`
 * and `(event)` all compile through here.
 *
 * A small hand-written parser instead of `new Function` so templates run under
 * a strict CSP (no `unsafe-eval`), parse errors point at the expression, and
 * each compiled expression knows which root names it reads, which is what lets
 * the renderer update only the bindings a change affects.
 *
 * Supported: number/string/boolean/null/undefined literals, array and object
 * literals, identifiers, `a.b`, `a?.b`, `a[k]`, calls, unary `! - +`,
 * `* / % + -`, comparisons, `== != === !==`, `&& || ??`, `c ? a : b`,
 * assignment `a = b` / `a.b = c`, pipes `value | name:arg:arg`, and `;`
 * between statements (event handlers). Member access on null/undefined yields
 * undefined rather than throwing, as template bindings expect.
 */

export type Locals = Record<string, unknown>;

export interface CompiledExpression {
  readonly source: string;
  /**
   * Root identifiers the expression reads (`user.name | upper` reads `user`).
   * Local names such as `$event` or an `fx-for` item are included: the caller
   * knows which of them are locals.
   */
  readonly reads: ReadonlySet<string>;
  /** true when the expression assigns; only event bindings should. */
  readonly assigns: boolean;
  /**
   * Names are looked up in `locals` first (own properties only), then on
   * `scope`, so getters and methods on the scope's prototype resolve.
   */
  evaluate(scope: object, locals?: Locals): unknown;
}

// ---------------------------------------------------------------- tokenizer

type TokenKind = 'num' | 'str' | 'ident' | 'op' | 'eof';

interface Token {
  kind: TokenKind;
  value: string;
  literal?: number | string;
  pos: number;
}

const OPS_3 = ['===', '!=='];
const OPS_2 = ['==', '!=', '<=', '>=', '&&', '||', '??', '?.'];
const OPS_1 = '+-*/%<>!?:.,()[]{}|=;';
const NUMBER = /^(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/;
const IDENT = /^[A-Za-z_$][\w$]*/;
const ESCAPES: Record<string, string> = { n: '\n', t: '\t', r: '\r', b: '\b', f: '\f', v: '\v', '0': '\0' };

function syntaxError(source: string, pos: number, problem: string): FluxError {
  return new FluxError('FLUX003', `${problem} at column ${pos + 1} of the expression \`${source}\`; fix the template expression.`);
}

function tokenize(source: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;

  while (i < source.length) {
    const ch = source[i];

    if (/\s/.test(ch)) {
      i++;
      continue;
    }

    const rest = source.slice(i);

    const num = /\d/.test(ch) || (ch === '.' && /\d/.test(source[i + 1] ?? '')) ? rest.match(NUMBER) : null;
    if (num) {
      tokens.push({ kind: 'num', value: num[0], literal: Number(num[0]), pos: i });
      i += num[0].length;
      continue;
    }

    const ident = rest.match(IDENT);
    if (ident) {
      tokens.push({ kind: 'ident', value: ident[0], pos: i });
      i += ident[0].length;
      continue;
    }

    if (ch === '\'' || ch === '"') {
      const start = i;
      let value = '';
      i++;
      while (i < source.length && source[i] !== ch) {
        if (source[i] === '\\') {
          const next = source[i + 1];
          if (next === undefined) {
            break;
          }
          if (next === 'u' && /^[0-9a-fA-F]{4}$/.test(source.slice(i + 2, i + 6))) {
            value += String.fromCharCode(parseInt(source.slice(i + 2, i + 6), 16));
            i += 6;
            continue;
          }
          value += ESCAPES[next] ?? next;
          i += 2;
          continue;
        }
        value += source[i++];
      }
      if (source[i] !== ch) {
        throw syntaxError(source, start, 'Unterminated string');
      }
      i++;
      tokens.push({ kind: 'str', value: source.slice(start, i), literal: value, pos: start });
      continue;
    }

    const op3 = rest.slice(0, 3);
    if (OPS_3.includes(op3)) {
      tokens.push({ kind: 'op', value: op3, pos: i });
      i += 3;
      continue;
    }

    const op2 = rest.slice(0, 2);
    // `a?.5:1` is a ternary over `.5`, not optional chaining
    if (OPS_2.includes(op2) && !(op2 === '?.' && /\d/.test(source[i + 2] ?? ''))) {
      tokens.push({ kind: 'op', value: op2, pos: i });
      i += 2;
      continue;
    }

    if (OPS_1.includes(ch)) {
      tokens.push({ kind: 'op', value: ch, pos: i });
      i++;
      continue;
    }

    throw syntaxError(source, i, `Unexpected character "${ch}"`);
  }

  tokens.push({ kind: 'eof', value: '', pos: source.length });
  return tokens;
}

// ---------------------------------------------------------------- parser

type Node =
  | { type: 'literal'; value: unknown }
  | { type: 'ident'; name: string; pos: number }
  | { type: 'member'; object: Node; property: Node; computed: boolean; optional?: boolean; pos: number }
  | { type: 'call'; callee: Node; args: Node[]; optional?: boolean; pos: number }
  | { type: 'chain'; expr: Node }
  | { type: 'unary'; op: string; arg: Node }
  | { type: 'binary'; op: string; left: Node; right: Node }
  | { type: 'conditional'; test: Node; consequent: Node; alternate: Node }
  | { type: 'assign'; target: Node; value: Node; pos: number }
  | { type: 'array'; items: Node[] }
  | { type: 'object'; entries: [string, Node][] }
  | { type: 'pipe'; input: Node; name: string; args: Node[]; pos: number }
  | { type: 'sequence'; items: Node[] };

const BINARY_BP: Record<string, number> = {
  '??': 3,
  '||': 4,
  '&&': 5,
  '==': 6, '!=': 6, '===': 6, '!==': 6,
  '<': 7, '>': 7, '<=': 7, '>=': 7,
  '+': 8, '-': 8,
  '*': 9, '/': 9, '%': 9,
};
const ASSIGN_BP = 1;
const TERNARY_BP = 2;
const UNARY_BP = 10;
const KEYWORDS: Record<string, unknown> = { true: true, false: false, null: null, undefined: undefined };

class Parser {
  private readonly tokens: Token[];
  private i = 0;

  constructor(private readonly source: string) {
    this.tokens = tokenize(source);
  }

  parseProgram(): Node {
    const items: Node[] = [];
    do {
      if (this.peek().kind === 'eof') {
        break;
      }
      items.push(this.parsePipe());
    } while (this.eatOp(';'));

    const end = this.peek();
    if (end.kind !== 'eof') {
      throw this.unexpected(end);
    }
    if (items.length === 0) {
      throw syntaxError(this.source, 0, 'Empty expression');
    }
    return items.length === 1 ? items[0] : { type: 'sequence', items };
  }

  private parsePipe(): Node {
    let node = this.parseExpression(0);

    while (this.isOp('|')) {
      const bar = this.next();
      const name = this.next();
      if (name.kind !== 'ident') {
        throw syntaxError(this.source, name.pos, 'Expected a pipe name after "|"');
      }
      const args: Node[] = [];
      while (this.eatOp(':')) {
        args.push(this.parseExpression(0));
      }
      node = { type: 'pipe', input: node, name: name.value, args, pos: bar.pos };
    }

    return node;
  }

  private parseExpression(minBp: number): Node {
    let left = this.parseUnary();

    for (;;) {
      const token = this.peek();
      if (token.kind !== 'op') {
        break;
      }

      if (token.value === '=') {
        if (minBp > ASSIGN_BP) {
          break;
        }
        if (left.type !== 'ident' && left.type !== 'member') {
          throw syntaxError(this.source, token.pos, 'Only a name or a property can be assigned to');
        }
        this.next();
        left = { type: 'assign', target: left, value: this.parseExpression(ASSIGN_BP), pos: token.pos };
        continue;
      }

      if (token.value === '?') {
        if (minBp > TERNARY_BP) {
          break;
        }
        this.next();
        const consequent = this.parseExpression(0);
        this.expectOp(':');
        const alternate = this.parseExpression(TERNARY_BP);
        left = { type: 'conditional', test: left, consequent, alternate };
        continue;
      }

      const bp = BINARY_BP[token.value];
      if (bp === undefined || bp < minBp) {
        break;
      }
      this.next();
      left = { type: 'binary', op: token.value, left, right: this.parseExpression(bp + 1) };
    }

    return left;
  }

  private parseUnary(): Node {
    const token = this.peek();
    if (token.kind === 'op' && (token.value === '!' || token.value === '-' || token.value === '+')) {
      this.next();
      return { type: 'unary', op: token.value, arg: this.parseExpression(UNARY_BP) };
    }
    return this.parsePostfix(this.parsePrimary());
  }

  private parsePostfix(node: Node): Node {
    // a `?.` anywhere makes the rest of this postfix run one optional chain:
    // when a link is null/undefined the whole chain evaluates to undefined
    let chain = false;
    let optional = false;

    for (;;) {
      const token = this.peek();

      const dotted = this.isOp('.') || (this.isOp('?.') && this.peekAt(1).kind === 'ident');
      if (dotted) {
        const viaOptional = this.isOp('?.');
        this.next();
        const name = this.next();
        if (name.kind !== 'ident') {
          throw syntaxError(this.source, name.pos, 'Expected a property name after "."');
        }
        node = { type: 'member', object: node, property: { type: 'literal', value: name.value }, computed: false, optional: viaOptional || undefined, pos: name.pos };
        chain ||= viaOptional;
        continue;
      }

      if (this.isOp('?.')) {
        // `a?.[k]` and `a?.(x)`: the next link is the optional one
        this.next();
        if (!this.isOp('[') && !this.isOp('(')) {
          throw this.unexpected(this.peek());
        }
        optional = true;
        chain = true;
        continue;
      }

      if (this.eatOp('[')) {
        const property = this.parsePipe();
        this.expectOp(']');
        node = { type: 'member', object: node, property, computed: true, optional: optional || undefined, pos: token.pos };
        optional = false;
        continue;
      }

      if (this.eatOp('(')) {
        node = { type: 'call', callee: node, args: this.parseList(')'), optional: optional || undefined, pos: token.pos };
        optional = false;
        continue;
      }

      return chain ? { type: 'chain', expr: node } : node;
    }
  }

  private parsePrimary(): Node {
    const token = this.next();

    switch (token.kind) {
      case 'num':
      case 'str':
        return { type: 'literal', value: token.literal };

      case 'ident':
        if (Object.prototype.hasOwnProperty.call(KEYWORDS, token.value)) {
          return { type: 'literal', value: KEYWORDS[token.value] };
        }
        return { type: 'ident', name: token.value, pos: token.pos };

      case 'op':
        if (token.value === '(') {
          const node = this.parsePipe();
          this.expectOp(')');
          return node;
        }
        if (token.value === '[') {
          return { type: 'array', items: this.parseList(']') };
        }
        if (token.value === '{') {
          return this.parseObject();
        }
        break;
    }

    throw this.unexpected(token);
  }

  private parseObject(): Node {
    const entries: [string, Node][] = [];

    if (!this.eatOp('}')) {
      do {
        const key = this.next();
        if (key.kind !== 'ident' && key.kind !== 'str' && key.kind !== 'num') {
          throw syntaxError(this.source, key.pos, 'Expected a property name in the object literal');
        }
        const name = key.kind === 'ident' ? key.value : String(key.literal);

        if (this.eatOp(':')) {
          entries.push([name, this.parseExpression(0)]);
        } else if (key.kind === 'ident') {
          entries.push([name, { type: 'ident', name, pos: key.pos }]);
        } else {
          throw syntaxError(this.source, key.pos, 'Expected ":" after the property name');
        }
      } while (this.eatOp(',') && !this.isOp('}'));
      this.expectOp('}');
    }

    return { type: 'object', entries };
  }

  private parseList(close: string): Node[] {
    const items: Node[] = [];
    if (this.eatOp(close)) {
      return items;
    }
    do {
      items.push(this.parsePipe());
    } while (this.eatOp(',') && !this.isOp(close));
    this.expectOp(close);
    return items;
  }

  private peek(): Token {
    return this.tokens[this.i];
  }

  private peekAt(offset: number): Token {
    return this.tokens[Math.min(this.i + offset, this.tokens.length - 1)];
  }

  private next(): Token {
    const token = this.tokens[this.i];
    if (token.kind !== 'eof') {
      this.i++;
    }
    return token;
  }

  private isOp(value: string): boolean {
    const token = this.peek();
    return token.kind === 'op' && token.value === value;
  }

  private eatOp(value: string): boolean {
    if (this.isOp(value)) {
      this.i++;
      return true;
    }
    return false;
  }

  private expectOp(value: string): void {
    if (!this.eatOp(value)) {
      const token = this.peek();
      throw syntaxError(this.source, token.pos, `Expected "${value}" but found ${describe(token)}`);
    }
  }

  private unexpected(token: Token): FluxError {
    return syntaxError(this.source, token.pos, `Unexpected ${describe(token)}`);
  }
}

function describe(token: Token): string {
  return token.kind === 'eof' ? 'end of expression' : `"${token.value}"`;
}

// ---------------------------------------------------------------- compiler

interface Context {
  scope: any;
  locals: Locals | undefined;
}

type Evaluator = (ctx: Context) => any;

/** these lead from any object to `Function`, i.e. to arbitrary code */
const FORBIDDEN = new Set(['__proto__', 'constructor', 'prototype']);

/** what a link of an optional chain answers when the chain short-circuits; `chain` nodes turn it into undefined */
const SHORT = Symbol('short-circuit');

const hasOwn =(target: object, key: string) => Object.prototype.hasOwnProperty.call(target, key);

const BINARY: Record<string, (a: any, b: any) => any> = {
  '+': (a, b) => a + b,
  '-': (a, b) => a - b,
  '*': (a, b) => a * b,
  '/': (a, b) => a / b,
  '%': (a, b) => a % b,
  '<': (a, b) => a < b,
  '>': (a, b) => a > b,
  '<=': (a, b) => a <= b,
  '>=': (a, b) => a >= b,
  '==': (a, b) => a == b,
  '!=': (a, b) => a != b,
  '===': (a, b) => a === b,
  '!==': (a, b) => a !== b,
};

class Compiler {
  readonly reads = new Set<string>();
  assigns = false;

  constructor(private readonly source: string) {}

  compile(node: Node): Evaluator {
    switch (node.type) {
      case 'literal': {
        const value = node.value;
        return () => value;
      }

      case 'ident': {
        const name = this.checkName(node.name);
        this.reads.add(name);
        return (ctx) => lookup(ctx, name);
      }

      case 'member':
        return this.compileMember(node, false);

      case 'call':
        return this.compileCall(node, false);

      case 'chain': {
        const expr = this.link(node.expr);
        return (ctx) => {
          const value = expr(ctx);
          return value === SHORT ? undefined : value;
        };
      }

      case 'unary': {
        const arg = this.compile(node.arg);
        switch (node.op) {
          case '!': return (ctx) => !arg(ctx);
          case '-': return (ctx) => -arg(ctx);
          default: return (ctx) => +arg(ctx);
        }
      }

      case 'binary': {
        const left = this.compile(node.left);
        const right = this.compile(node.right);
        switch (node.op) {
          case '&&': return (ctx) => left(ctx) && right(ctx);
          case '||': return (ctx) => left(ctx) || right(ctx);
          case '??': return (ctx) => left(ctx) ?? right(ctx);
        }
        const op = BINARY[node.op];
        return (ctx) => op(left(ctx), right(ctx));
      }

      case 'conditional': {
        const test = this.compile(node.test);
        const consequent = this.compile(node.consequent);
        const alternate = this.compile(node.alternate);
        return (ctx) => test(ctx) ? consequent(ctx) : alternate(ctx);
      }

      case 'assign':
        return this.compileAssign(node);

      case 'array': {
        const items = node.items.map((item) => this.compile(item));
        return (ctx) => items.map((item) => item(ctx));
      }

      case 'object': {
        const entries = node.entries.map(([key, value]) => {
          this.checkName(key);
          return [key, this.compile(value)] as const;
        });
        return (ctx) => {
          const result: Record<string, unknown> = {};
          for (const [key, value] of entries) {
            result[key] = value(ctx);
          }
          return result;
        };
      }

      case 'pipe': {
        const input = this.compile(node.input);
        const args = node.args.map((arg) => this.compile(arg));
        const { name } = node;
        const source = this.source;
        return (ctx) => {
          const pipe = pipes[name];
          if (typeof pipe !== 'function') {
            throw new FluxError('FLUX006', `Unknown pipe "${name}" in \`${source}\`; register it with registerPipe('${name}', fn) before the component renders.`);
          }
          // `this` is the component, for pipes that read its state (async)
          return pipe.call(ctx.scope, input(ctx), ...args.map((arg) => arg(ctx)));
        };
      }

      case 'sequence': {
        const items = node.items.map((item) => this.compile(item));
        return (ctx) => {
          let result: unknown;
          for (const item of items) {
            result = item(ctx);
          }
          return result;
        };
      }
    }
  }

  /** a link of an optional chain: member and call links may answer SHORT, the rest compile as usual */
  private link(node: Node): Evaluator {
    if (node.type === 'member') {
      return this.compileMember(node, true);
    }
    if (node.type === 'call') {
      return this.compileCall(node, true);
    }
    return this.compile(node);
  }

  private compileMember(node: Extract<Node, { type: 'member' }>, chain: boolean): Evaluator {
    const object = chain ? this.link(node.object) : this.compile(node.object);
    const key = this.compileKey(node);
    const optional = !!node.optional;
    return (ctx) => {
      const target = object(ctx);
      if (target === SHORT) {
        return SHORT;
      }
      if (target == null) {
        return optional ? SHORT : undefined;
      }
      return target[key(ctx)];
    };
  }

  private compileCall(node: Extract<Node, { type: 'call' }>, chain: boolean): Evaluator {
    const args = node.args.map((arg) => this.compile(arg));
    const label = this.label(node.callee);
    const source = this.source;
    const optional = !!node.optional;

    const invoke = (receiver: any, fn: unknown, ctx: Context) => {
      if (optional && fn == null) {
        return SHORT;
      }
      if (typeof fn !== 'function') {
        throw new FluxError('FLUX005', `\`${label}\` is not a function in \`${source}\`; declare it as a method of the component or pass a function.`);
      }
      return fn.apply(receiver, args.map((arg) => arg(ctx)));
    };

    const { callee } = node;

    if (callee.type === 'member') {
      const object = chain ? this.link(callee.object) : this.compile(callee.object);
      const key = this.compileKey(callee);
      const optionalMember = !!callee.optional;
      return (ctx) => {
        const receiver = object(ctx);
        if (receiver === SHORT || (receiver == null && optionalMember)) {
          return SHORT;
        }
        return invoke(receiver, receiver == null ? undefined : receiver[key(ctx)], ctx);
      };
    }

    if (callee.type === 'ident') {
      const name = this.checkName(callee.name);
      this.reads.add(name);
      return (ctx) => {
        const receiver = ctx.locals && hasOwn(ctx.locals, name) ? ctx.locals : ctx.scope;
        return invoke(receiver, receiver == null ? undefined : receiver[name], ctx);
      };
    }

    const fn = chain ? this.link(callee) : this.compile(callee);
    return (ctx) => {
      const target = fn(ctx);
      return target === SHORT ? SHORT : invoke(undefined, target, ctx);
    };
  }

  private compileAssign(node: Extract<Node, { type: 'assign' }>): Evaluator {
    this.assigns = true;
    const value = this.compile(node.value);
    const { target } = node;

    if (target.type === 'ident') {
      // the assigned name is written, not read
      const name = this.checkName(target.name);
      return (ctx) => {
        const holder = ctx.locals && hasOwn(ctx.locals, name) ? ctx.locals : ctx.scope;
        return (holder[name] = value(ctx));
      };
    }

    const member = target as Extract<Node, { type: 'member' }>;
    const object = this.compile(member.object);
    const key = this.compileKey(member);
    const label = this.label(member.object);
    const source = this.source;
    return (ctx) => {
      const holder = object(ctx);
      if (holder == null) {
        throw new FluxError('FLUX007', `Cannot assign through \`${label}\` in \`${source}\` because it is ${holder}; initialise it in the component first.`);
      }
      return (holder[key(ctx)] = value(ctx));
    };
  }

  private compileKey(node: Extract<Node, { type: 'member' }>): Evaluator {
    if (!node.computed) {
      const name = this.checkName((node.property as { value: string }).value);
      return () => name;
    }

    const property = this.compile(node.property);
    const source = this.source;
    return (ctx) => {
      const key = property(ctx);
      if (FORBIDDEN.has(key)) {
        throw forbidden(source, String(key));
      }
      return key;
    };
  }

  private checkName(name: string): string {
    if (FORBIDDEN.has(name)) {
      throw forbidden(this.source, name);
    }
    return name;
  }

  private label(node: Node): string {
    switch (node.type) {
      case 'ident': return node.name;
      case 'member': return node.computed ? `${this.label(node.object)}[…]` : `${this.label(node.object)}.${(node.property as { value: string }).value}`;
      default: return 'expression';
    }
  }
}

function forbidden(source: string, name: string): FluxError {
  return new FluxError('FLUX004', `\`${name}\` cannot be accessed from a template (in \`${source}\`); expose what you need through a component property or method.`);
}

function lookup(ctx: Context, name: string): unknown {
  if (ctx.locals && hasOwn(ctx.locals, name)) {
    return ctx.locals[name];
  }
  return ctx.scope == null ? undefined : ctx.scope[name];
}

// ---------------------------------------------------------------- entry point

const cache = new Map<string, CompiledExpression>();

/**
 * Compile a template expression once; the result is cached by source, so the
 * same expression in many `fx-for` rows is parsed a single time.
 */
export function compileExpression(source: string): CompiledExpression {
  const cached = cache.get(source);
  if (cached) {
    return cached;
  }

  const compiler = new Compiler(source);
  const evaluator = compiler.compile(new Parser(source).parseProgram());

  const compiled: CompiledExpression = {
    source,
    reads: compiler.reads,
    assigns: compiler.assigns,
    evaluate: (scope, locals) => evaluator({ scope, locals }),
  };

  cache.set(source, compiled);
  return compiled;
}
