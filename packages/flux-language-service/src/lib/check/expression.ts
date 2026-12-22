import * as ts from 'typescript';
import { Emitter } from './emitter';

/**
 * Rewrites a flux template expression into TypeScript that means the same
 * thing inside a type-check block:
 *
 * - a root name that is not a local reads the component: `user.name` becomes
 *   `__ctx.user.name`
 * - outside event handlers, a root name ending in `$` reads the Observable's
 *   latest value, as the renderer does: `__flux_unwrap(__ctx.users$)`
 * - `value | name:a:b` becomes `__flux_pipe('name')(value, a, b)`
 * - `{ a }` becomes `{ a: __ctx.a }`
 *
 * Every copied token is mapped back to its template position.
 */

interface Token {
  kind: ts.SyntaxKind;
  start: number;
  end: number;
  text: string;
}

export interface ExpressionScope {
  /** names declared by fx-for rows (and `$event` in handlers) */
  isLocal(name: string): boolean;
  /** read Observables (`name$`) as their value: true except in event handlers */
  unwrap: boolean;
}

const OPENERS = new Map<ts.SyntaxKind, ts.SyntaxKind>([
  [ts.SyntaxKind.OpenParenToken, ts.SyntaxKind.CloseParenToken],
  [ts.SyntaxKind.OpenBracketToken, ts.SyntaxKind.CloseBracketToken],
  [ts.SyntaxKind.OpenBraceToken, ts.SyntaxKind.CloseBraceToken],
]);

/**
 * A name in a flux expression: identifiers, and the words TypeScript scans as
 * keywords but are only contextual (`from`, `type`, `of`, `get`...), which flux
 * reads as plain names. Reserved words (`this`, `new`...) are not names.
 */
function isName(token: Token): boolean {
  return token.kind === ts.SyntaxKind.Identifier
    || (token.kind > ts.SyntaxKind.LastReservedWord && token.kind <= ts.SyntaxKind.LastKeyword);
}

function tokenize(text: string): Token[] {
  const scanner = ts.createScanner(ts.ScriptTarget.Latest, true, ts.LanguageVariant.Standard, text);
  const tokens: Token[] = [];
  for (let kind = scanner.scan(); kind !== ts.SyntaxKind.EndOfFileToken; kind = scanner.scan()) {
    // the scanner returns `>` alone (for generics) unless asked: `>=`, `>>` and `>>>` are one token
    if (kind === ts.SyntaxKind.GreaterThanToken) {
      kind = scanner.reScanGreaterToken();
    }
    tokens.push({ kind, start: scanner.getTokenStart(), end: scanner.getTokenEnd(), text: scanner.getTokenText() });
  }
  return tokens;
}

class Rewriter {
  private readonly tokens: Token[];
  /** index of the matching closer for every opener */
  private readonly match = new Map<number, number>();

  constructor(
    text: string,
    private readonly offset: number,
    private readonly emitter: Emitter,
    private readonly scope: ExpressionScope,
  ) {
    this.tokens = tokenize(text);

    const stack: number[] = [];
    this.tokens.forEach((token, index) => {
      if (OPENERS.has(token.kind)) {
        stack.push(index);
      } else if ([...OPENERS.values()].includes(token.kind) && stack.length) {
        this.match.set(stack.pop()!, index);
      }
    });
  }

  get length(): number {
    return this.tokens.length;
  }

  /** `;`-separated statements, each emitted as `<statement>;` */
  statements(): void {
    for (const [lo, hi] of this.split(0, this.tokens.length, (token) => token.kind === ts.SyntaxKind.SemicolonToken)) {
      if (lo < hi) {
        this.pipeline(lo, hi);
        this.emitter.emit(';\n');
      }
    }
  }

  expression(): void {
    this.pipeline(0, this.tokens.length);
  }

  /** splits [lo, hi) on top-level tokens matching `at` (inside no bracket of the range) */
  private split(lo: number, hi: number, at: (token: Token) => boolean): [number, number][] {
    const parts: [number, number][] = [];
    let start = lo;
    for (let i = lo; i < hi; i++) {
      const closer = this.match.get(i);
      if (closer !== undefined) {
        i = closer;
        continue;
      }
      if (at(this.tokens[i])) {
        parts.push([start, i]);
        start = i + 1;
      }
    }
    parts.push([start, hi]);
    return parts;
  }

  /** comma-separated items, each of which may carry pipes */
  private list(lo: number, hi: number): void {
    this.split(lo, hi, (token) => token.kind === ts.SyntaxKind.CommaToken).forEach(([start, end], index) => {
      if (index > 0) {
        this.emitter.emit(', ');
      }
      if (start < end) {
        this.pipeline(start, end);
      }
    });
  }

  /** `input | a:x | b` → `__flux_pipe('b')(__flux_pipe('a')(input, x))` */
  private pipeline(lo: number, hi: number): void {
    const [input, ...pipes] = this.split(lo, hi, (token) => token.kind === ts.SyntaxKind.BarToken);

    for (let i = pipes.length - 1; i >= 0; i--) {
      const name = this.tokens[pipes[i][0]];
      if (name) {
        this.emitter.glue('__flux_pipe(', this.offset + name.start, name.text.length);
        this.emitter.mapped(JSON.stringify(name.text), this.offset + name.start);
      } else {
        this.emitter.emit('__flux_pipe(""');
      }
      this.emitter.emit(')(');
    }

    this.plain(input[0], input[1]);

    for (const [start, end] of pipes) {
      // name ':' arg ':' arg ...; a ':' closes a pending '?' first
      let pending = 0;
      const args = this.split(start + 1, end, (token) => {
        if (token.kind === ts.SyntaxKind.QuestionToken) {
          pending++;
        } else if (token.kind === ts.SyntaxKind.ColonToken) {
          if (pending > 0) {
            pending--;
            return false;
          }
          return true;
        }
        return false;
      }).slice(1);

      for (const [argStart, argEnd] of args) {
        this.emitter.emit(', ');
        this.plain(argStart, argEnd);
      }
      this.emitter.emit(')');
    }
  }

  /** an expression without top-level pipes */
  private plain(lo: number, hi: number): void {
    for (let i = lo; i < hi; i++) {
      const token = this.tokens[i];
      const closer = this.match.get(i);

      if (closer !== undefined && closer < hi) {
        this.token(token);
        if (token.kind === ts.SyntaxKind.OpenBraceToken) {
          this.object(i + 1, closer);
        } else {
          this.list(i + 1, closer);
        }
        this.token(this.tokens[closer]);
        i = closer;
        continue;
      }

      if (isName(token) && this.isRoot(i)) {
        this.root(token);
        continue;
      }

      this.token(token);
    }
  }

  /** `{ key: value, shorthand }` */
  private object(lo: number, hi: number): void {
    this.split(lo, hi, (token) => token.kind === ts.SyntaxKind.CommaToken).forEach(([start, end], index) => {
      if (index > 0) {
        this.emitter.emit(', ');
      }
      if (start >= end) {
        return;
      }

      const key = this.tokens[start];
      if (end - start === 1 && isName(key)) {
        this.token(key);
        this.emitter.emit(': ');
        this.root(key);
        return;
      }

      this.token(key);
      if (start + 1 < end) {
        this.token(this.tokens[start + 1]);
        this.plain(start + 2, end);
      }
    });
  }

  private isRoot(index: number): boolean {
    const previous = this.tokens[index - 1];
    return !previous || (previous.kind !== ts.SyntaxKind.DotToken && previous.kind !== ts.SyntaxKind.QuestionDotToken);
  }

  private root(token: Token): void {
    const name = token.text;

    if (name === 'undefined' || this.scope.isLocal(name)) {
      this.token(token);
      return;
    }

    const unwrap = this.scope.unwrap && name.endsWith('$');
    const source = this.offset + token.start;
    this.emitter.emit(' ');
    this.emitter.glue(unwrap ? '__flux_unwrap(__ctx.' : '__ctx.', source, name.length);
    this.emitter.mapped(name, source);
    this.emitter.emit(unwrap ? ') ' : ' ');
  }

  private token(token: Token): void {
    this.emitter.emit(' ');
    this.emitter.mapped(token.text, this.offset + token.start);
  }
}

/** emits one expression (pipes allowed); `offset` is where `text` starts in the .ts file */
export function emitExpression(text: string, offset: number, emitter: Emitter, scope: ExpressionScope): void {
  const rewriter = new Rewriter(text, offset, emitter, scope);
  if (rewriter.length === 0) {
    emitter.emit('undefined');
    return;
  }
  rewriter.expression();
}

/** emits `;`-separated statements, as in event handlers */
export function emitStatements(text: string, offset: number, emitter: Emitter, scope: ExpressionScope): void {
  new Rewriter(text, offset, emitter, scope).statements();
}
