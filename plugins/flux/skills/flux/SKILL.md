---
name: flux
description: Rules, API and workflow for @microphi/flux, a decorator-based web-component framework (native custom elements with shadow DOM, Angular-like decorators, NOT Angular). Use whenever writing, editing, reviewing, debugging or testing code that imports from '@microphi/flux' or '@microphi/di', declares @Component with html`` templates, uses fx-for / fx-if / fx-else, @Input / @Output / EventEmitter, @HydrateFrom, markForCheck, provideRouter / <router-outlet>, or runs flux-check; and when a FLUXnnn or DInnn error code appears.
---

# @microphi/flux

flux looks like Angular and is not: no NgModules, no zones, no `*ngIf` / `@if` / `@for`, no constructor injection into components. Every component is a native custom element with an open shadow root. Apply the rules below; for anything they do not cover read [reference.md](reference.md) (the complete reference: setup, tested examples, template syntax, rendering, lifecycle, router, flux-check, DI, testing, every error code). When the project has `node_modules/@microphi/flux/`, its `README.md`, `AGENTS.md` and `errors.json` match the installed version: prefer them where they differ.

## Workflow

0. Starting a new app: run `npm create @microphi/flux <directory>` and build on what it generates, instead of setting up Vite, tsconfig and bootstrap by hand.
1. Write or change the component following the rules.
2. Run `flux-check -p tsconfig.json` (the project's `check` script, if it has one) and fix every error it reports; it type-checks each template against its class. If the flux MCP server is available, its `check` tool does the same.
3. Run the tests (jsdom, pattern below) and fix failures.
4. On a `FLUXnnn` / `DInnn` code, look it up in the error catalog at the end of [reference.md](reference.md) (or `node_modules/@microphi/flux/errors.json`) and apply its fix; do not guess.

## Rules

- `tsconfig.json`: `"experimentalDecorators": true` (`useDefineForClassFields: false` in the flux repo). `import 'reflect-metadata'` once, first, in the entry module.
- Selector must contain a dash. List every component in `@App({ declarations })`, every service in `@App({ providers })`, then `bootstrap(App)`.
- Services: `injector(Service)` from `@microphi/di` in `fxOnInit` or later, never in field initializers or the constructor (the constructor receives the host element). Services are `@Injectable()`; their own dependencies use `constructor(@Inject(Dep) private dep: Dep)`.
- Initialise every property the template reads (`items: Item[] = []`, `note: string | undefined = undefined`, not `note?: string`): only owned properties are watched.
- Re-rendering follows assignment, through getters and methods. In-place mutation (`items.push(x)`) shows up only inside a template event handler; anywhere else assign a new reference or call `markForCheck(this)`. State held by a service is not tracked: `markForCheck(this)` when it changes, or copy it into a property.
- Template expressions are a JS subset: no arrow functions, `new`, template literals, `typeof`, regex, globals (`Math`, `JSON`, `window`). Move logic into a method or getter.
- Events out: `@Output() name = new EventEmitter<T>()`, `this.name.emit(value)`; the parent writes `(name)="handler($event.detail)"`. Never dispatch `CustomEvent`s by hand. Emitting in the constructor throws `FLUX014`.
- Inputs: `@Input() value = default`; the parent writes `[value]="expr"` (objects as is). `[[x]]` is gone (`FLUX011`). React in `fxOnChanges(changes: Partial<Changes<this-class>>)`.
- `@ViewChild('ref')` / `#ref` are set from `fxOnViewInit` on. `@HostListener` is typed for `'click'` only and hears events from the template; bind other events in the template.
- Pipes: `registerPipe('name', fn)` at module level, and declare the type in `declare module '@microphi/flux' { interface FluxPipes { name: (value: T, arg: A) => R } }`.
- Routing: `provideRouter(routes)` in `@App({ providers })`, one `<router-outlet>`, plain `<a href>` links or `injector(Router).navigate('/path')`; never `history.pushState` or click / popstate listeners by hand. Params and query params arrive as `@Input()`s (strings). `loadComponent` resolves to the class: `() => import('./x.page').then((m) => m.XPage)`. Find `#id` across shadow roots with `findById`.
- Everything flux comes from `@microphi/flux`: `Component, Input, Output, EventEmitter, ViewChild, HostListener, HydrateFrom, App, bootstrap, registerPipe, markForCheck, Changes, OnInit, OnViewInit, OnChanges, OnDestroy, Router, provideRouter, findById, html, css`. DI and test doubles from `@microphi/di`: `Injectable, Inject, injector, TestBed, Mocked`.

## Template syntax

| Syntax | Meaning |
|---|---|
| `{{ expr }}`, `href="/u/{{ id }}"` | text / attribute interpolation |
| `{{ value \| pipe:arg }}` | pipe |
| `[prop]="expr"` | DOM property, or a child component's `@Input` |
| `[attr.x]`, `[class.x]`, `[style.x]` | attribute (`null`/`false` removes), class toggle, style |
| `(event)="handler(item, $event); open = !open"` | statements, may assign |
| `#name` | element assigned to `this.name` |
| `fx-for="item of items; track item.id"` | repeat; locals `item`, `index` |
| `fx-if="expr"` then `fx-else` on the next element | conditional |

A property holding a `Subject` reads as its latest value (`{{ users$ }}`).

## Component skeleton

```typescript
import { injector } from '@microphi/di';
import { Changes, Component, EventEmitter, Input, OnChanges, OnInit, Output, html, css } from '@microphi/flux';

@Component({
  selector: 'user-card',
  style: css`:host { display: block; }`,
  template: html`
    <h3>{{ user.name }}</h3>
    <ul fx-if="tags.length > 0">
      <li fx-for="tag of tags; track tag">{{ tag }}</li>
    </ul>
    <p fx-else>No tags</p>
    <button (click)="select()">Select</button>
  `,
})
export class UserCard implements OnInit, OnChanges<UserCard> {
  @Input() user: User = { id: 0, name: '' };
  @Output() selected = new EventEmitter<number>();

  tags: string[] = [];
  private users?: UserService;

  fxOnInit() {
    this.users = injector(UserService);
  }

  fxOnChanges(changes: Partial<Changes<UserCard>>) {
    if (changes.user) {
      this.tags = this.users?.tagsOf(this.user) ?? [];
    }
  }

  select() {
    this.selected.emit(this.user.id);
  }
}
```

## Test skeleton (jest + jsdom; vitest: `vi.fn()`)

```typescript
import 'reflect-metadata';
import { Mocked, TestBed } from '@microphi/di';
import { App } from '@microphi/flux';
import { UserCard } from './user-card.component';

@App({ declarations: [UserCard] }) // components render only once an @App's declarations are defined
class TestApp {}

const settle = () => new Promise((resolve) => setTimeout(resolve)); // updates are batched

it('renders the user', async () => {
  TestBed.configure({ providers: [{ provide: UserService, useClass: Mocked(UserService, { tagsOf: () => ['a'] }) }] });
  const element = document.createElement('user-card') as HTMLElement & { controller: UserCard };
  document.body.appendChild(element);
  element.controller.user = { id: 1, name: 'Ada' };
  await settle();
  expect(element.shadowRoot!.querySelector('h3')!.textContent).toBe('Ada');
});
```

Settle after creating the element, after setting properties or attributes, and after an `input` event before clicking something its bindings enable. `Mocked` mocks methods only. Router tests: set the URL with `history.replaceState`, mock `window.scrollTo` and `Element.prototype.scrollIntoView`, `injector(Router).destroy()` in `afterEach`.
