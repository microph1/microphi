import * as ts from 'typescript';
import { checkProgram } from './checker';

const ROOT = '/virtual';

const libraries = new Map<string, ts.SourceFile>();

const FLUX_STUB = `
export declare function Component(options: { selector: string; template?: string; templateUrl?: string; style?: string }): ClassDecorator;
export declare function Input(): PropertyDecorator;
export declare function Output(event?: string): PropertyDecorator;
export declare class EventEmitter<T = void> { emit(detail: T): boolean; }
export declare function html(strings: TemplateStringsArray, ...values: unknown[]): string;
export interface FluxPipes {
  async: <T>(value: T) => T extends { subscribe(...args: any[]): unknown; forEach(next: (value: infer U) => void, ...rest: any[]): unknown } ? U : T;
}
`;

const SUBJECT_STUB = `
export declare class Observable<T> {
  subscribe(observer: (value: T) => void): unknown;
  subscribe(observer: { next(value: T): void }): unknown;
  forEach(next: (value: T) => void): Promise<void>;
  pipe<R>(operator: (source: Observable<T>) => Observable<R>): Observable<R>;
}
export declare class BehaviorSubject<T> extends Observable<T> {
  constructor(value: T);
  next(value: T): void;
}
export declare function map<T, R>(project: (value: T) => R): (source: Observable<T>) => Observable<R>;
`;

const options: ts.CompilerOptions = {
  strict: true,
  noEmit: true,
  noUnusedLocals: true,
  experimentalDecorators: true,
  useDefineForClassFields: false,
  target: ts.ScriptTarget.ES2022,
  module: ts.ModuleKind.ES2022,
  moduleResolution: ts.ModuleResolutionKind.Node10,
  lib: ['lib.es2022.d.ts', 'lib.dom.d.ts', 'lib.dom.iterable.d.ts'],
};

/** compiles in-memory files (paths relative to /virtual) and returns "file:line:col message" per diagnostic */
function check(files: Record<string, string>): string[] {
  const all: Record<string, string> = {
    'node_modules/@microphi/flux/index.d.ts': FLUX_STUB,
    'node_modules/rx/index.d.ts': SUBJECT_STUB,
    ...files,
  };
  const virtual = new Map(Object.entries(all).map(([name, text]) => [`${ROOT}/${name}`, text]));

  const base = ts.createCompilerHost(options);
  const host: ts.CompilerHost = {
    ...base,
    getCurrentDirectory: () => ROOT,
    fileExists: (fileName) => virtual.has(fileName) || base.fileExists(fileName),
    readFile: (fileName) => virtual.get(fileName) ?? base.readFile(fileName),
    directoryExists: (directory) => directory.startsWith(ROOT) ? [...virtual.keys()].some((name) => name.startsWith(`${directory}/`)) : base.directoryExists!(directory),
    realpath: (fileName) => fileName,
    getSourceFile: (fileName, languageVersion) => {
      const text = virtual.get(fileName);
      if (text !== undefined) {
        return ts.createSourceFile(fileName, text, languageVersion, true);
      }
      // lib.dom.d.ts is large: parse it once for the whole suite
      let cached = libraries.get(fileName);
      if (!cached) {
        cached = base.getSourceFile(fileName, languageVersion);
        if (cached) {
          libraries.set(fileName, cached);
        }
      }
      return cached;
    },
  };

  const roots = Object.keys(files).filter((name) => name.endsWith('.ts')).map((name) => `${ROOT}/${name}`);
  const { diagnostics } = checkProgram(roots, options, host);

  return diagnostics.map((diagnostic) => {
    const message = ts.flattenDiagnosticMessageText(diagnostic.messageText, ' ');
    if (!diagnostic.file || diagnostic.start === undefined) {
      return message;
    }
    const { line, character } = diagnostic.file.getLineAndCharacterOfPosition(diagnostic.start);
    const name = diagnostic.file.fileName.replace(`${ROOT}/`, '');
    return `${name}:${line + 1}:${character + 1} ${message}`;
  });
}

/** a component file; the template starts on line 4 */
function component(template: string, members: string, extra = ''): Record<string, string> {
  return {
    'app.component.ts': `import { Component, html } from '@microphi/flux';
${extra}
@Component({ selector: 'app-root', template: html\`
${template}
\` })
export class AppRoot {
${members}
}
`,
  };
}

const TEMPLATE_LINE = 4;

/** a published component library: declarations only, plus its manifest */
const LIBRARY = {
  'node_modules/ui-lib/package.json': JSON.stringify({ name: 'ui-lib', types: 'index.d.ts', fluxComponents: 'flux-components.json' }),
  'node_modules/ui-lib/index.d.ts': `import { EventEmitter } from '@microphi/flux';
export declare class Switch {
  checked: boolean;
  label: string;
  toggle: EventEmitter<boolean>;
}
`,
  'node_modules/ui-lib/flux-components.json': JSON.stringify({
    version: 1,
    module: 'ui-lib',
    components: [{ selector: 'ui-switch', name: 'Switch', inputs: ['checked', 'label'], outputs: { toggle: 'toggle' } }],
  }),
};

describe('library components', () => {

  const app = (template: string, members: string) => ({
    ...LIBRARY,
    ...component(template, members, 'import { Switch } from \'ui-lib\';\nexport const used = Switch;'),
  });

  it('types the inputs and outputs of a component from its package manifest', () => {
    expect(check(app(
      '<ui-switch [checked]="on" [label]="name" (toggle)="set($event.detail)"></ui-switch>',
      'on = true; name = "x"; set(value: boolean) { return value; }',
    ))).toEqual([]);
  });

  it('reports a wrongly typed input on a library component', () => {
    const errors = check(app('<ui-switch [checked]="name"></ui-switch>', 'name = "x";'));
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain('\'string\' is not assignable to type \'boolean\'');
  });

  it('prefers the component\'s own output over a DOM event with the same name', () => {
    // `toggle` is also a DOM event (ToggleEvent, which has no detail)
    expect(check(app('<ui-switch (toggle)="set($event.detail)"></ui-switch>', 'set(value: boolean) { return value; }'))).toEqual([]);
  });
});

describe('flux-check', () => {

  it('accepts a correct template', () => {
    expect(check(component(
      '<p title="{{ title }}" (click)="select(items[0], $event)">{{ items.length }} {{ title.toUpperCase() }}</p>',
      'title = "x"; items: number[] = []; select(item: number, event: MouseEvent) { return [item, event]; }',
    ))).toEqual([]);
  });

  it('reports an unknown property at its position in the template', () => {
    expect(check(component('<p>{{ titel }}</p>', 'title = "x";'))).toEqual([
      `app.component.ts:${TEMPLATE_LINE}:7 Property 'titel' does not exist on type 'AppRoot'. Did you mean 'title'?`,
    ]);
  });

  it('checks members, calls and arguments', () => {
    const errors = check(component(
      '<p>{{ user.nmae }}</p><button (click)="save(user.name)"></button>',
      'user = { name: "a" }; save(id: number) { return id; }',
    ));
    expect(errors).toEqual([
      `app.component.ts:${TEMPLATE_LINE}:12 Property 'nmae' does not exist on type '{ name: string; }'.`,
      `app.component.ts:${TEMPLATE_LINE}:45 Argument of type 'string' is not assignable to parameter of type 'number'.`,
    ]);
  });

  it('does not let templates reach globals', () => {
    expect(check(component('<p>{{ Math.max(1, 2) }}</p>', ''))).toEqual([
      `app.component.ts:${TEMPLATE_LINE}:7 Property 'Math' does not exist on type 'AppRoot'.`,
    ]);
  });

  it('reports private members as TypeScript does', () => {
    expect(check(component('<p>{{ secret }}</p>', 'private secret = 1;'))[0]).toContain('\'secret\' is private');
  });

  describe('fx-for', () => {

    it('types the item and index locals', () => {
      expect(check(component(
        '<li fx-for="user of users; track user.id">{{ index.toFixed() }} {{ user.name.toUpperCase() }} {{ user.age }}</li>',
        'users: { id: number; name: string }[] = [];',
      ))).toEqual([
        `app.component.ts:${TEMPLATE_LINE}:103 Property 'age' does not exist on type '{ id: number; name: string; }'.`,
      ]);
    });

    it('checks the track expression', () => {
      expect(check(component('<li fx-for="user of users; track user.key">x</li>', 'users = [{ id: 1 }];'))).toEqual([
        `app.component.ts:${TEMPLATE_LINE}:39 Property 'key' does not exist on type '{ id: number; }'.`,
      ]);
    });

    it('requires an iterable', () => {
      expect(check(component('<li fx-for="user of count">x</li>', 'count = 3;'))[0]).toMatch(
        new RegExp(`^app.component.ts:${TEMPLATE_LINE}:21 Type 'number' must have a '\\[Symbol.iterator\\]\\(\\)' method`),
      );
    });

    it('reports invalid syntax', () => {
      expect(check(component('<li fx-for="users">x</li>', 'users = [];'))[0]).toContain(`app.component.ts:${TEMPLATE_LINE}:5`);
    });

    it('nests, with outer locals visible', () => {
      expect(check(component(
        '<ul fx-for="group of groups"><li fx-for="item of group.items">{{ group.name }}/{{ item }}</li></ul>',
        'groups = [{ name: "g", items: ["a"] }];',
      ))).toEqual([]);
    });
  });

  describe('fx-let', () => {

    it('types each name, later names seeing earlier ones, for bindings and handlers', () => {
      const extra = 'import { BehaviorSubject } from \'rx\';';
      const errors = check(component(
        '<section fx-let="user = user$; size = user.tags.length"><b (click)="greet(user.name)">{{ size.toFixed() }} {{ user.age }}</b></section>',
        'user$ = new BehaviorSubject({ name: "n", tags: ["t"] }); greet(name: string) { return name; }',
        extra,
      ));
      expect(errors).toHaveLength(1);
      expect(errors[0]).toContain('Property \'age\' does not exist');
    });

    it('applies before fx-if, which narrows it, and its fx-else sees it', () => {
      expect(check(component(
        '<p fx-let="u = user" fx-if="u">{{ u.name }}</p>\n<p fx-else>{{ u ?? "none" }}</p>',
        'user: { name: string } | null = null;',
      ))).toEqual([]);
    });

    it('sees fx-for locals', () => {
      expect(check(component(
        '<li fx-for="user of users" fx-let="label = user.name.toUpperCase()">{{ label.toLowerCase() }}</li>',
        'users = [{ name: "a" }];',
      ))).toEqual([]);
    });

    it('reports invalid syntax', () => {
      expect(check(component('<p fx-let="user">x</p>', ''))[0]).toContain(`app.component.ts:${TEMPLATE_LINE}:4`);
    });
  });

  describe('fx-if / fx-else', () => {

    it('narrows like an if statement', () => {
      expect(check(component(
        '<p fx-if="user">{{ user.name }}</p>\n<p fx-else>{{ user.name }}</p>',
        'user: { name: string } | null = null;',
      ))).toEqual([
        `app.component.ts:${TEMPLATE_LINE + 1}:15 'user' is possibly 'null'.`,
      ]);
    });
  });

  describe('events', () => {

    it('types $event and its target from the element', () => {
      expect(check(component(
        '<input (input)="text = $event.target.value"><div (click)="text = $event.target.value"></div>',
        'text = "";',
      ))).toEqual([
        `app.component.ts:${TEMPLATE_LINE}:80 Property 'value' does not exist on type 'HTMLDivElement'.`,
      ]);
    });

    it('does not let an assignment in a handler narrow the bindings after it', () => {
      expect(check(component(
        '<button [class.on]="tab === \'a\'" (click)="tab = \'a\'"></button><button [class.on]="tab === \'b\'" (click)="tab = \'b\'"></button>',
        'tab: \'a\' | \'b\' = \'a\';',
      ))).toEqual([]);
    });

    it('keeps the narrowing of an enclosing fx-if inside handlers, reporting a condition error once', () => {
      expect(check(component(
        '<p fx-if="user"><button (click)="greet(user.name)"></button></p>\n<p fx-else><button (click)="greet(user.name)"></button></p>\n<i fx-if="usr"><b (click)="greet(\'x\')"></b></i>',
        'user: { name: string } | null = null; greet(name: string) { return name; }',
      ))).toEqual([
        `app.component.ts:${TEMPLATE_LINE + 1}:35 'user' is possibly 'null'.`,
        `app.component.ts:${TEMPLATE_LINE + 2}:11 Property 'usr' does not exist on type 'AppRoot'. Did you mean 'user'?`,
      ]);
    });

    it('types custom events as CustomEvent', () => {
      expect(check(component('<div (itemPicked)="pick($event.detail)"></div>', 'pick(id: number) { return id; }'))).toEqual([]);
    });

    it('checks assignments and statements', () => {
      expect(check(component('<button (click)="count = \'x\'; reset()"></button>', 'count = 0;'))).toEqual([
        `app.component.ts:${TEMPLATE_LINE}:18 Type 'string' is not assignable to type 'number'.`,
        `app.component.ts:${TEMPLATE_LINE}:31 Property 'reset' does not exist on type 'AppRoot'.`,
      ]);
    });
  });

  describe('property bindings', () => {

    it('checks DOM properties and their types', () => {
      expect(check(component('<input [value]="count" [valu]="text">', 'count = 1; text = "";'))).toEqual([
        `app.component.ts:${TEMPLATE_LINE}:9 Type 'number' is not assignable to type 'string'.`,
        `app.component.ts:${TEMPLATE_LINE}:25 Property 'valu' does not exist on type 'HTMLInputElement'. Did you mean 'value'?`,
      ]);
    });

    it('checks a child component input against its declared type, across files', () => {
      const files = {
        ...component('<user-card [user]="name" [label]="name"></user-card>', 'name = "Ada";'),
        'user-card.component.ts': `import { Component, Input } from '@microphi/flux';
@Component({ selector: 'user-card', template: '{{ user.name }}' })
export class UserCard {
  @Input() user!: { name: string };
}
`,
      };
      expect(check(files)).toEqual([
        `app.component.ts:${TEMPLATE_LINE}:13 Type 'string' is not assignable to type '{ name: string; }'.`,
        `app.component.ts:${TEMPLATE_LINE}:27 Property 'label' does not exist on type 'HTMLElement'.`,
      ]);
    });

    it('only checks the expressions of [attr.x], [class.x] and [style.x]', () => {
      expect(check(component('<p [attr.aria-label]="label" [class.on]="on" [style.color]="colr"></p>', 'label = "l"; on = true; color = "red";'))).toEqual([
        `app.component.ts:${TEMPLATE_LINE}:61 Property 'colr' does not exist on type 'AppRoot'. Did you mean 'color'?`,
      ]);
    });
  });

  describe('@Output events', () => {

    const withChild = (template: string, members: string) => ({
      ...component(template, members),
      'user-card.component.ts': `import { Component, EventEmitter, Output } from '@microphi/flux';
@Component({ selector: 'user-card', template: '' })
export class UserCard {
  @Output() picked = new EventEmitter<number>();
  @Output('value-changed') changed = new EventEmitter<string>();
  @Output() closed = new EventEmitter();
}
`,
    });

    it('types $event.detail from the emitter, including renamed and void events', () => {
      expect(check(withChild(
        '<user-card (picked)="take($event.detail)" (value-changed)="take($event.detail)" (closed)="close($event.detail)"></user-card>',
        'take(id: number) { return id; } close(nothing: void) { return nothing; }',
      ))).toEqual([
        `app.component.ts:${TEMPLATE_LINE}:65 Argument of type 'string' is not assignable to parameter of type 'number'.`,
      ]);
    });

    it('reports an event that is neither an @Output nor a DOM event, on its name', () => {
      expect(check(withChild('<user-card (pickd)="x = 1" (click)="x = $event.clientX"></user-card>', 'x = 0;'))).toEqual([
        `app.component.ts:${TEMPLATE_LINE}:13 Argument of type 'true' is not assignable to parameter of type '"is neither an @Output() of <user-card> nor a DOM event"'.`,
      ]);
    });

    it('leaves unknown events on plain elements as CustomEvent<any>', () => {
      expect(check(withChild('<div (anything)="x = $event.detail"></div>', 'x = 0;'))).toEqual([]);
    });
  });

  describe('pipes and observables', () => {

    it('types pipes declared in FluxPipes and leaves the others loose', () => {
      const extra = 'declare module \'@microphi/flux\' { interface FluxPipes { upper: (value: string) => string; } }';
      expect(check(component('<p>{{ count | upper }} {{ count | anything:1:2 }}</p>', 'count = 1;', extra))).toEqual([
        `app.component.ts:${TEMPLATE_LINE}:7 Argument of type 'number' is not assignable to parameter of type 'string'.`,
      ]);
    });

    it('reads a Subject as its value, except in event handlers', () => {
      const extra = 'import { BehaviorSubject } from \'rx\';';
      expect(check(component(
        '<p (click)="name$.next(\'b\')">{{ name$.toUpperCase() }} {{ name$.next }}</p>',
        'name$ = new BehaviorSubject("a");',
        extra,
      ))).toEqual([
        `app.component.ts:${TEMPLATE_LINE}:65 Property 'next' does not exist on type 'string'.`,
      ]);
    });

    it('types | async as the latest value, in event handlers too', () => {
      const extra = 'import { BehaviorSubject } from \'rx\';';
      const errors = check(component(
        '<p (click)="open((details$ | async).images); open((details$ | async).missing)">{{ (details$ | async).title }}</p>',
        'details$ = new BehaviorSubject({ title: "t", images: ["a"] }); open(images: string[]) { return images; }',
        extra,
      ));
      expect(errors).toHaveLength(1);
      expect(errors[0]).toContain('Property \'missing\' does not exist');
    });

    it('reads any Observable as its value, as a store select is', () => {
      const extra = 'import { BehaviorSubject, Observable, map } from \'rx\';';
      const errors = check(component(
        '<p>{{ double$.toFixed(1) }} {{ double$.toUpperCase() }}</p>',
        'double$: Observable<number> = new BehaviorSubject(1).pipe(map((n: number) => n * 2));',
        extra,
      ));
      expect(errors).toHaveLength(1);
      expect(errors[0]).toContain('Property \'toUpperCase\' does not exist on type \'number\'.');
    });
  });

  it('emits valid TypeScript for optional chains with calls', () => {
    expect(check(component(
      '<p>{{ name?.toLowerCase() }} {{ user?.greet("a") }} {{ cb?.() }} {{ user?.["name"]?.length }}</p>',
      'name: string | null = null; user: { name: string; greet(who: string): string } | undefined; cb?: () => number;',
    ))).toEqual([]);
    expect(check(component('<p>{{ name?.toLowerCase(1) }}</p>', 'name: string | null = null;'))[0]).toContain('Expected 0 arguments');
  });

  it('reads >= and >> as one operator', () => {
    expect(check(component(
      '<button [disabled]="count >= total" fx-if="count >> 1 > 0">{{ count >= total }}</button>',
      'count = 1; total = 2;',
    ))).toEqual([]);
  });

  it('handles object literals with shorthand properties', () => {
    expect(check(component('<p (click)="save({ id, name: label })"></p>', 'id = 1; label = "x"; save(value: { id: number; name: string }) { return value; }'))).toEqual([]);
  });

  it('reads contextual keywords (from, type, of) as component properties', () => {
    expect(check(component(
      '<p (click)="save({ from, type })">{{ from ?? of }} {{ type.length }}</p>',
      'from = "a"; of = "b"; type = "c"; save(value: { from: string; type: string }) { return value; }',
    ))).toEqual([]);
    expect(check(component('<p>{{ from.lenght }}</p>', 'from = "a";'))[0]).toContain('\'lenght\' does not exist');
  });

  describe('templateUrl', () => {

    const urlComponent = (url: string) => `import { Component } from '@microphi/flux';
@Component({ selector: 'app-root', templateUrl: '${url}' })
export class AppRoot {
  title = 'x';
}
`;

    it('checks a template next to the component and reports in the .html file', () => {
      expect(check({
        'src/app.component.ts': urlComponent('./app.component.html'),
        'src/app.component.html': '<h1>{{ title }}</h1>\n<p>{{ titel }}</p>\n',
      })).toEqual([
        'src/app.component.html:2:7 Property \'titel\' does not exist on type \'AppRoot\'. Did you mean \'title\'?',
      ]);
    });

    it('looks up a /url in the project directory, then in public/', () => {
      expect(check({
        'src/app.component.ts': urlComponent('/templates/app.html?v=2'),
        'public/templates/app.html': '<p (click)="nope()"></p>',
      })).toEqual([
        'public/templates/app.html:1:13 Property \'nope\' does not exist on type \'AppRoot\'.',
      ]);
    });

    it('warns when the file cannot be found', () => {
      const result = check({ 'src/app.component.ts': urlComponent('./missing.html') });
      expect(result).toEqual([
        expect.stringMatching(/^src\/app.component.ts:2:49 templateUrl "\.\/missing\.html" was found neither/),
      ]);
    });
  });

  it('keeps positions exact after ${} substitutions in the template', () => {
    const files = {
      'app.component.ts': `import { Component, html } from '@microphi/flux';
const MAX = 3;
@Component({ selector: 'app-root', template: html\`<input maxlength="\${MAX}">{{ nope }}\` })
export class AppRoot {}
`,
    };
    expect(check(files)).toEqual([
      'app.component.ts:3:80 Property \'nope\' does not exist on type \'AppRoot\'.',
    ]);
  });

  it('still reports ordinary TypeScript errors, unshifted', () => {
    const files = component('<p>{{ title }}</p>', 'title: number = "x";');
    expect(check(files)).toEqual([
      'app.component.ts:7:1 Type \'string\' is not assignable to type \'number\'.',
    ]);
  });
});
