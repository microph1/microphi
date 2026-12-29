import { FluxError } from '../errors';
import { registerPipe } from '../pipes';
import { compileExpression } from './expression';

const evaluate = (source: string, scope: object = {}, locals?: Record<string, unknown>) =>
  compileExpression(source).evaluate(scope, locals);

const codeOf = (fn: () => unknown): string | undefined => {
  try {
    fn();
  } catch (error) {
    return error instanceof FluxError ? error.code : `not a FluxError: ${error}`;
  }
  return undefined;
};

describe('compileExpression', () => {

  describe('literals', () => {
    it.each([
      ['42', 42],
      ['3.5', 3.5],
      ['.5', 0.5],
      ['1e3', 1000],
      ['\'single\'', 'single'],
      ['"double"', 'double'],
      ['\'it\\\'s\'', 'it\'s'],
      ['"line\\nbreak"', 'line\nbreak'],
      ['"\\u0041"', 'A'],
      ['true', true],
      ['false', false],
      ['null', null],
      ['undefined', undefined],
    ])('%s', (source, expected) => {
      expect(evaluate(source)).toEqual(expected);
    });

    it('builds arrays and objects', () => {
      expect(evaluate('[1, a, "x"]', { a: 2 })).toEqual([1, 2, 'x']);
      expect(evaluate('{ a: 1, \'b c\': a, a }', { a: 7 })).toEqual({ a: 7, 'b c': 7 });
      expect(evaluate('[]')).toEqual([]);
      expect(evaluate('{}')).toEqual({});
      expect(evaluate('[1, 2,]')).toEqual([1, 2]);
    });
  });

  describe('names and members', () => {
    it('reads from the scope, including prototype getters and methods', () => {
      class Ctrl {
        first = 'Ada';
        get full() { return `${this.first} Lovelace`; }
      }
      expect(evaluate('full', new Ctrl())).toEqual('Ada Lovelace');
    });

    it('prefers locals over the scope', () => {
      expect(evaluate('item', { item: 'scope' }, { item: 'local' })).toEqual('local');
    });

    it('ignores inherited properties of locals', () => {
      expect(evaluate('toString', { toString: 'scope' }, {})).toEqual('scope');
    });

    it('reads dotted, computed and optional members', () => {
      const scope = { user: { name: 'Ada', tags: ['x', 'y'] }, key: 'name' };
      expect(evaluate('user.name', scope)).toEqual('Ada');
      expect(evaluate('user[key]', scope)).toEqual('Ada');
      expect(evaluate('user.tags[1]', scope)).toEqual('y');
      expect(evaluate('user?.name', scope)).toEqual('Ada');
      expect(evaluate('user?.["name"]', scope)).toEqual('Ada');
    });

    it('yields undefined instead of throwing through null or undefined', () => {
      expect(evaluate('missing.deep.path', {})).toBeUndefined();
      expect(evaluate('user.name', { user: null })).toBeUndefined();
    });

    it('allows keywords as property names', () => {
      expect(evaluate('a.null', { a: { null: 1 } })).toEqual(1);
    });
  });

  describe('operators', () => {
    it.each([
      ['1 + 2 * 3', 7],
      ['(1 + 2) * 3', 9],
      ['10 - 4 - 3', 3],
      ['2 * 3 % 4', 2],
      ['-a * 2', -6],
      ['!a', false],
      ['!!a', true],
      ['+"4"', 4],
      ['a > 2 && a <= 3', true],
      ['a === 3', true],
      ['a !== 3', false],
      ['a == "3"', true],
      ['a != "3"', false],
      ['n ?? "fallback"', 'fallback'],
      ['0 || "or"', 'or'],
      ['0 && "and"', 0],
      ['a > 2 ? "big" : "small"', 'big'],
      ['a > 5 ? "big" : a > 2 ? "mid" : "small"', 'mid'],
      ['a?.5:1', 0.5],
      ['"x" + a', 'x3'],
    ])('%s', (source, expected) => {
      expect(evaluate(source, { a: 3, n: null })).toEqual(expected);
    });

    it('short-circuits', () => {
      const scope = { boom: jest.fn() };
      evaluate('false && boom()', scope);
      evaluate('true || boom()', scope);
      evaluate('1 ?? boom()', scope);
      evaluate('true ? 1 : boom()', scope);
      expect(scope.boom).not.toHaveBeenCalled();
    });
  });

  describe('calls', () => {
    it('calls scope methods with the scope as this', () => {
      class Ctrl {
        factor = 3;
        times(n: number) { return n * this.factor; }
      }
      expect(evaluate('times(2)', new Ctrl())).toEqual(6);
    });

    it('calls member methods with their object as this', () => {
      expect(evaluate('list.join("-")', { list: ['a', 'b'] })).toEqual('a-b');
      expect(evaluate('svc.get()', { svc: { v: 1, get() { return this.v; } } })).toEqual(1);
    });

    it('calls local functions with the locals as this', () => {
      const locals = { tag: 'L', fn(this: { tag: string }) { return this.tag; } };
      expect(evaluate('fn()', {}, locals)).toEqual('L');
    });

    it('passes $event and other arguments', () => {
      const scope = { onClick: jest.fn(), label: 'hi' };
      const event = { type: 'click' };
      evaluate('onClick($event, label, 1)', scope, { $event: event });
      expect(scope.onClick).toHaveBeenCalledWith(event, 'hi', 1);
    });

    it('calls the result of a call', () => {
      expect(evaluate('make()(2)', { make: () => (n: number) => n + 1 })).toEqual(3);
    });

    it('throws FLUX005 when the callee is not a function', () => {
      expect(codeOf(() => evaluate('save()', {}))).toEqual('FLUX005');
      expect(codeOf(() => evaluate('a.b()', { a: {} }))).toEqual('FLUX005');
      expect(codeOf(() => evaluate('a.b()', {}))).toEqual('FLUX005');
    });
  });

  describe('assignment and statements', () => {
    it('assigns to the scope', () => {
      const scope = { open: false };
      expect(evaluate('open = !open', scope)).toEqual(true);
      expect(scope.open).toEqual(true);
    });

    it('assigns to a local when the name is a local', () => {
      const scope = { x: 1 };
      const locals = { x: 2 };
      evaluate('x = 5', scope, locals);
      expect(locals.x).toEqual(5);
      expect(scope.x).toEqual(1);
    });

    it('assigns to members, right-associatively', () => {
      const scope = { form: { name: '' }, a: 0, b: 0 };
      evaluate('form.name = "Ada"', scope);
      evaluate('a = b = 4', scope);
      expect(scope).toEqual({ form: { name: 'Ada' }, a: 4, b: 4 });
    });

    it('throws FLUX007 when assigning through null', () => {
      expect(codeOf(() => evaluate('form.name = 1', { form: null }))).toEqual('FLUX007');
    });

    it('runs statements separated by ; and returns the last', () => {
      const scope = { a: 0, inc() { this.a++; } };
      expect(evaluate('inc(); inc(); a', scope)).toEqual(2);
      expect(evaluate('inc();', scope)).toBeUndefined();
    });
  });

  describe('pipes', () => {
    beforeAll(() => {
      registerPipe('upper', (value: string) => value.toUpperCase());
      registerPipe('wrap', (value: string, left: string, right: string) => `${left}${value}${right}`);
    });

    it('applies pipes left to right, with arguments', () => {
      expect(evaluate('name | upper', { name: 'ada' })).toEqual('ADA');
      expect(evaluate('name | upper | wrap:"[":"]"', { name: 'ada' })).toEqual('[ADA]');
      expect(evaluate('name | wrap:a ? "<" : "(":")"', { name: 'x', a: false })).toEqual('(x)');
    });

    it('allows pipes inside parentheses and arguments', () => {
      expect(evaluate('(name | upper) + "!"', { name: 'ada' })).toEqual('ADA!');
      expect(evaluate('f(name | upper)', { name: 'ada', f: (s: string) => s.length })).toEqual(3);
    });

    it('does not confuse || with a pipe', () => {
      expect(evaluate('a || b', { a: 0, b: 2 })).toEqual(2);
    });

    it('throws FLUX006 for an unknown pipe', () => {
      expect(codeOf(() => evaluate('x | nope', { x: 1 }))).toEqual('FLUX006');
    });
  });

  describe('reads and assigns', () => {
    it('reports root names read, not properties or pipe names', () => {
      registerPipe('noop', (v) => v);
      const { reads } = compileExpression('user.name + other[key] | noop:arg');
      expect([...reads].sort()).toEqual(['arg', 'key', 'other', 'user']);
    });

    it('reports called names and locals', () => {
      expect([...compileExpression('select(item, $event)').reads].sort()).toEqual(['$event', 'item', 'select']);
    });

    it('does not report an assigned name as read', () => {
      const compiled = compileExpression('open = flag');
      expect([...compiled.reads]).toEqual(['flag']);
      expect(compiled.assigns).toBe(true);
      expect(compileExpression('open').assigns).toBe(false);
    });
  });

  describe('safety', () => {
    it.each([
      'constructor',
      'a.constructor',
      'a.__proto__',
      'a.prototype',
      'f.constructor("return 1")()',
      '{ constructor: 1 }',
    ])('rejects %s at compile time with FLUX004', (source) => {
      expect(codeOf(() => compileExpression(source))).toEqual('FLUX004');
    });

    it('rejects computed forbidden keys at run time with FLUX004', () => {
      const compiled = compileExpression('a[k]');
      expect(codeOf(() => compiled.evaluate({ a: {}, k: 'constructor' }))).toEqual('FLUX004');
    });
  });

  describe('syntax errors', () => {
    it.each([
      '',
      '1 +',
      'a b',
      '(a',
      'a[1',
      'f(1, 2',
      '"open',
      'a #',
      '1 = 2',
      'f() = 1',
      'x | ',
      'a.',
      '{ "a" }',
      '{ a: 1',
      'a ? b',
      'a?.;',
    ])('%j throws FLUX003', (source) => {
      expect(codeOf(() => compileExpression(source))).toEqual('FLUX003');
    });

    it('points at the column of the problem', () => {
      expect(() => compileExpression('a + * b')).toThrow(/at column 5 of the expression `a \+ \* b`/);
    });
  });

  describe('optional chaining short-circuits calls', () => {
    const scope = { x: null as string | null, y: 'Ab', o: null as any, n: { f: () => 'called' }, fn: null as any, g: () => 'g', hits: 0, hit() { this.hits++; return 1; } };

    it('skips a call on a nullish receiver', () => {
      expect(evaluate('x?.toLowerCase()', scope)).toBeUndefined();
      expect(evaluate('y?.toLowerCase()', scope)).toEqual('ab');
    });

    it('skips the rest of the chain', () => {
      expect(evaluate('o?.a.b.c()', scope)).toBeUndefined();
      expect(evaluate('o?.a(1).b', scope)).toBeUndefined();
      expect(evaluate('n?.f().length', scope)).toEqual(6);
    });

    it('skips the arguments when short-circuiting', () => {
      const probe = { hits: 0, hit() { this.hits++; return 1; }, o: null as any };
      expect(evaluate('o?.m(hit())', probe)).toBeUndefined();
      expect(probe.hits).toEqual(0);
    });

    it('handles optional calls and computed members', () => {
      expect(evaluate('fn?.()', scope)).toBeUndefined();
      expect(evaluate('g?.()', scope)).toEqual('g');
      expect(evaluate('n.f?.()', scope)).toEqual('called');
      expect(evaluate('n.nope?.()', scope)).toBeUndefined();
      expect(evaluate('o?.[0]()', scope)).toBeUndefined();
      expect(evaluate('n?.["f"]()', scope)).toEqual('called');
    });

    it('ends the chain at parentheses', () => {
      expect(codeOf(() => evaluate('(o?.a).b()', scope))).toEqual('FLUX005');
    });

    it('still reports a non-function that is not optional', () => {
      expect(codeOf(() => evaluate('n?.nope()', scope))).toEqual('FLUX005');
    });
  });

  it('caches compiled expressions by source', () => {
    expect(compileExpression('cached + 1')).toBe(compileExpression('cached + 1'));
  });

});
