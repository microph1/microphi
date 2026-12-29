# @microphi/flux: complete reference for coding agents

> flux (`@microphi/flux`) is an experimental web-component framework for TypeScript: every component is a native custom element with its own shadow DOM, declared with Angular-like decorators (`@Component`, `@Input`, `@Output`, `@ViewChild`, `@HostListener`, `@HydrateFrom`) and wired with the `@microphi/di` container. Templates use `{{ }}`, `[prop]`, `(event)`, `#ref`, `fx-for` and `fx-if`/`fx-else`, compile once without `eval`, and are type-checked by `flux-check`. It ships a History API router.

Generated from the package docs in https://github.com/microph1/microphi (packages/flux, packages/di, packages/flux-language-service) by apps/flux-showcase/scripts/build-llms.mjs. It is self-contained: everything needed to write, check and test flux code is below.

Contents:

1. Start here: workflow, project setup, component anatomy, testing
2. Rules and common mistakes (flux, then di)
3. flux reference: components, template syntax, rendering, decorators, lifecycle, routing
4. flux-check: type-checking templates
5. @microphi/di: services, injection, aspects, TestBed and Mocked
6. Error catalog: every FLUX and DI code, cause and fix

## Start here

flux is **not Angular**, even though the decorators look alike: there are no NgModules, no zones, no `*ngIf` / `@if` / `@for`, and no constructor injection into components. Every component is a native custom element with an open shadow root. The workflow:

1. Read "Rules and common mistakes" below before writing code.
2. Write the component (anatomy below) and list it in `@App({ declarations })`.
3. Type-check the templates with `flux-check -p tsconfig.json` and fix every error before running anything.
4. Test it in jsdom (pattern below).
5. On a `FLUXnnn` or `DInnn` error, look the code up in the error catalog at the end of this file (flux's is also served as JSON at `/errors.json`).

If your environment has them, the flux MCP server (`@microphi/flux-mcp`: `list_components`, `check`, `explain_error`, `scaffold_component`) and the dev-mode `window.__flux` introspection API answer the same questions against a live project; everything below works without them.

### Project setup

```sh
npm i @microphi/flux @microphi/di rxjs reflect-metadata
```

`tsconfig.json` needs legacy decorators (TC39 stage 3 decorators are not supported):

```json
{
  "compilerOptions": {
    "experimentalDecorators": true,
    "useDefineForClassFields": false
  }
}
```

`useDefineForClassFields: false` is what the flux repository and its showcase use, and what the examples below assume.

Import `reflect-metadata` once, first, in the entry module, then bootstrap the app:

```typescript
import 'reflect-metadata';
import { App, bootstrap } from '@microphi/flux';
import { TodoList } from './todo-list.component';
import { TodoStore } from './todo.store';

@App({
  declarations: [TodoList], // every @Component the app uses (lazily routed ones excepted)
  providers: [TodoStore],   // @microphi/di providers: every service the app injects
})
class TodoApp {}

bootstrap(TodoApp);
```

`index.html` then uses the tag: `<todo-list></todo-list>` (or a shell component holding a `<router-outlet>`, see Routing). Components render once every component declared in `@App` is defined.

### Component anatomy

A service, a component and its test. These three files are type-checked with `flux-check` and run in flux's own test suite (`packages/flux/examples/todo-list/`), so they compile and pass as written.

`todo.store.ts`:

```typescript
import { Injectable } from '@microphi/di';
import { BehaviorSubject, Observable } from 'rxjs';

export interface Todo {
  id: number;
  text: string;
  done: boolean;
}

/** a plain @microphi/di service: provided in @App({ providers }), or TestBed.configure in tests */
@Injectable()
export class TodoStore {
  private readonly _todos = new BehaviorSubject<Todo[]>([]);
  private nextId = 1;

  todos(): Observable<Todo[]> {
    return this._todos.asObservable();
  }

  add(text: string): Todo {
    const todo = { id: this.nextId++, text, done: false };
    this._todos.next([...this._todos.value, todo]);
    return todo;
  }
}
```

`todo-list.component.ts`:

```typescript
import { injector } from '@microphi/di';
import { Changes, Component, EventEmitter, Input, OnChanges, OnDestroy, OnInit, Output, css, html, markForCheck } from '@microphi/flux';
import { Subscription } from 'rxjs';
import { Todo, TodoStore } from './todo.store';

@Component({
  selector: 'todo-list', // a custom element name: must contain a dash
  style: css`
    :host { display: block; }
    li.done { text-decoration: line-through; }
  `,
  template: html`
    <h2>{{ heading }} ({{ open.length }} open)</h2>
    <ul fx-if="todos.length > 0">
      <li fx-for="todo of todos; track todo.id" [class.done]="todo.done" (click)="toggle(todo)">
        {{ index + 1 }}. {{ todo.text }}
      </li>
    </ul>
    <p fx-else>Nothing to do</p>
    <input #draft [value]="text" (input)="text = draft.value" (keydown)="onKey($event)">
    <button [disabled]="text.length === 0" (click)="add()">Add</button>
  `,
})
export class TodoList implements OnInit, OnChanges<TodoList>, OnDestroy {
  /** set by a parent with [heading]="expr", or the heading="..." attribute */
  @Input() heading = 'Todos';

  /** a parent listens with (added)="onAdded($event.detail)" */
  @Output() added = new EventEmitter<Todo>();

  /** state: initialise every property the template reads, so it is watched */
  todos: Todo[] = [];
  text = '';
  headingChanges = 0;

  /** assigned from #draft */
  draft!: HTMLInputElement;

  private store?: TodoStore;
  private subscription?: Subscription;

  /** getters are tracked: {{ open.length }} re-renders when todos is assigned */
  get open(): Todo[] {
    return this.todos.filter((todo) => !todo.done);
  }

  fxOnInit() {
    // services come from the container in fxOnInit or later: the element may
    // be created (and its constructor run) before bootstrap() provided them
    this.store = injector(TodoStore);
    this.subscription = this.store.todos().subscribe((todos) => this.todos = todos);
  }

  fxOnChanges(changes: Partial<Changes<TodoList>>) {
    // batched @Input changes; the first call comes before the first render
    if (changes.heading) {
      this.headingChanges++;
    }
  }

  fxOnDestroy() {
    this.subscription?.unsubscribe();
  }

  onKey(event: KeyboardEvent) {
    if (event.key === 'Enter') {
      this.add();
    }
  }

  add() {
    if (!this.text) {
      return;
    }
    const todo = this.store!.add(this.text);
    this.text = '';
    this.added.emit(todo);
  }

  toggle(todo: Todo) {
    // in-place mutation is picked up after an event handler
    todo.done = !todo.done;
  }

  /** called from outside a template handler: mutate, then markForCheck */
  completeAll() {
    this.todos.forEach((todo) => todo.done = true);
    markForCheck(this);
  }
}
```

What the example relies on:

- **Initialise every property the template reads** (`todos: Todo[] = []`, `text = ''`, `note: string | undefined = undefined`). Only properties the instance owns after construction (and `@Input`s) are watched; with `useDefineForClassFields: false` a property declared without an initializer (`note?: string`) is not owned until assigned, and assigning it later does not re-render.
- **Services through `injector(Service)` in `fxOnInit` or later**, not in field initializers or the constructor: an element in the page can be created before `bootstrap()` has provided them. The component constructor receives the host element as its only argument.
- **In-place mutation** (`todo.done = !todo.done`) re-renders when it happens in a template event handler. Anywhere else assign a new reference or call `markForCheck(this)`.
- **Events** are `@Output() name = new EventEmitter<T>()`; the parent reads the value as `$event.detail`.
- **Imports**: every flux symbol (`Component`, `Input`, `Output`, `EventEmitter`, `ViewChild`, `HostListener`, `HydrateFrom`, `registerPipe`, `markForCheck`, `Changes`, the `On*` lifecycle interfaces, `Router`, `provideRouter`, `html`, `css`) comes from `@microphi/flux`; `injector`, `Injectable`, `Inject`, `TestBed` and `Mocked` from `@microphi/di`.

### A second example: parent and child

A child with `@Input`s and an `@Output`, a parent passing `[value]` down and listening to `(rated)`, a typed pipe, `@ViewChild`, `@HydrateFrom` and a property assigned from a timer (`packages/flux/examples/rating/`, also checked and tested):

```typescript
import { Component, EventEmitter, Input, Output, css, html } from '@microphi/flux';

/** a row of stars: [value] in, (rated) out, arrow keys on any star */
@Component({
  selector: 'star-rating',
  style: css`
    button { background: none; border: 0; font-size: 20px; cursor: pointer; }
    button.on { color: gold; }
  `,
  template: html`
    <button
      fx-for="star of stars; track star"
      [class.on]="star <= value"
      [style.opacity]="star <= value ? 1 : 0.4"
      [attr.aria-label]="'Rate ' + star + ' of ' + max"
      (click)="rate(star)"
      (keydown)="onKey($event)">★</button>
  `,
})
export class StarRating {
  @Input() value = 0;
  @Input() max = 5;
  @Output() rated = new EventEmitter<number>();

  get stars(): number[] {
    const stars: number[] = [];
    for (let star = 1; star <= this.max; star++) {
      stars.push(star);
    }
    return stars;
  }

  rate(star: number) {
    this.rated.emit(star);
  }

  onKey(event: KeyboardEvent) {
    if (event.key === 'ArrowRight') {
      this.rate(Math.min(this.max, this.value + 1));
    } else if (event.key === 'ArrowLeft') {
      this.rate(Math.max(0, this.value - 1));
    }
  }
}
```

```typescript
import { Component, HydrateFrom, OnDestroy, OnInit, OnViewInit, ViewChild, html, registerPipe } from '@microphi/flux';

declare module '@microphi/flux' {
  interface FluxPipes {
    verdict: (rating: number, max: number) => string;
  }
}

registerPipe('verdict', (rating: number, max: number) => rating === 0 ? 'not rated' : `${rating}/${max}`);

/** a parent: passes [value] down, listens to (rated), persists the rating */
@Component({
  selector: 'rating-panel',
  template: html`
    <h3 #summary>{{ rating | verdict:max }}</h3>
    <star-rating [value]="rating" [max]="max" (rated)="rating = $event.detail"></star-rating>
    <p class="hint" fx-if="hint">{{ hint }}</p>
    <button class="reset" [disabled]="rating === 0" (click)="rating = 0">Reset</button>
  `,
})
export class RatingPanel implements OnInit, OnViewInit, OnDestroy {
  @HydrateFrom(sessionStorage) rating = 0;
  max = 5;
  hint = '';
  summaryText = '';

  @ViewChild('summary') summary!: HTMLHeadingElement;

  private timer?: ReturnType<typeof setTimeout>;

  fxOnInit() {
    // assigned outside a handler: re-renders because hint is initialised
    this.timer = setTimeout(() => this.hint = 'Use the arrow keys too');
  }

  fxOnViewInit() {
    this.summaryText = this.summary.textContent ?? '';
  }

  fxOnDestroy() {
    clearTimeout(this.timer);
  }
}
```

- Register pipes (`registerPipe`) at module level, before any component using them renders, and declare their types by augmenting `FluxPipes` so `flux-check` checks the arguments.
- `@ViewChild('name')` and `#name` are set once the template rendered: read them in `fxOnViewInit` or later.
- `@HydrateFrom(storage)` stores the value as JSON under the key `<ClassName>_###_<property>` (here `RatingPanel_###_rating`). The key uses the class name at run time, so a minifier that renames classes changes it between builds.
- `@HostListener(event)` is typed for `'click'` only and listens on the component's shadow root: it gets the events coming from the rendered template, not events dispatched on the host element itself. For other events bind them in the template (`(keydown)="onKey($event)"`), as `star-rating` does.

### Testing a component

`todo-list.component.spec.ts` (jest + jsdom; with vitest use `vi.fn()` / `vi.Mock`):

```typescript
import 'reflect-metadata';
import { Mocked, TestBed } from '@microphi/di';
import { App } from '@microphi/flux';
import { of } from 'rxjs';
import { TodoList } from './todo-list.component';
import { Todo, TodoStore } from './todo.store';

// components render once every component of an @App is defined: a test
// declares its own (bootstrap() is not needed, TestBed provides the services)
@App({ declarations: [TodoList] })
class TestApp {}

type TodoListElement = HTMLElement & { controller: TodoList };

/** updates are batched: let them flush */
const settle = () => new Promise((resolve) => setTimeout(resolve));

const todos: Todo[] = [
  { id: 1, text: 'write docs', done: false },
  { id: 2, text: 'ship', done: true },
];

describe('todo-list', () => {
  let element: TodoListElement;
  const rows = () => Array.from(element.shadowRoot!.querySelectorAll('li')).map((li) => li.textContent!.trim());

  beforeEach(async () => {
    TestBed.configure({
      providers: [{ provide: TodoStore, useClass: Mocked(TodoStore, { todos: () => of(todos.map((todo) => ({ ...todo }))) }) }],
    });
    element = document.createElement('todo-list') as TodoListElement;
    document.body.appendChild(element);
    await settle();
  });

  afterEach(() => element.remove());

  it('renders a row per todo from the store', () => {
    expect(TestApp).toBeDefined();
    expect(rows()).toEqual(['1. write docs', '2. ship']);
    expect(element.shadowRoot!.querySelector('h2')!.textContent).toBe('Todos (1 open)');
  });

  it('shows fx-else when the list is empty', async () => {
    element.controller.todos = [];
    await settle();
    expect(element.shadowRoot!.querySelector('ul')).toBeNull();
    expect(element.shadowRoot!.querySelector('p')!.textContent).toBe('Nothing to do');
  });

  it('toggles a todo on click', async () => {
    (element.shadowRoot!.querySelector('li') as HTMLLIElement).click();
    await settle();
    expect(element.shadowRoot!.querySelector('li')!.classList.contains('done')).toBe(true);
    expect(element.shadowRoot!.querySelector('h2')!.textContent).toBe('Todos (0 open)');
  });

  it('adds through the store and emits added', async () => {
    const store = TestBed.inject(TodoStore);
    (store.add as jest.Mock).mockReturnValue({ id: 3, text: 'test', done: false });
    const added = jest.fn();
    element.addEventListener('added', (event) => added((event as CustomEvent<Todo>).detail));

    const input = element.shadowRoot!.querySelector('input')!;
    input.value = 'test';
    input.dispatchEvent(new Event('input'));
    await settle(); // the button is enabled by the next update
    element.shadowRoot!.querySelector('button')!.click();
    await settle();

    expect(store.add).toHaveBeenCalledWith('test');
    expect(added).toHaveBeenCalledWith({ id: 3, text: 'test', done: false });
    expect(input.value).toBe('');
  });

  it('takes the heading input and reports it to fxOnChanges', async () => {
    element.setAttribute('heading', 'Chores');
    await settle();
    expect(element.shadowRoot!.querySelector('h2')!.textContent).toBe('Chores (1 open)');
    expect(element.controller.headingChanges).toBeGreaterThan(0);
  });

  it('re-renders after an in-place mutation outside a handler thanks to markForCheck', async () => {
    element.controller.completeAll();
    await settle();
    expect(element.shadowRoot!.querySelector('h2')!.textContent).toBe('Todos (0 open)');
  });
});
```

The rules the test follows:

- Declare an `@App({ declarations: [...] })` in the test file: components wait for one before their first render. `bootstrap()` is not needed when `TestBed.configure` provides the services.
- `element.controller` is the component instance; `element.shadowRoot` holds the rendered template.
- Updates are batched: `await` a macrotask (`setTimeout`) after creating the element, after setting a property or an attribute, and after an `input` event before relying on a binding it changes (a `[disabled]` button stays disabled, and ignores `click()`, until the update ran).
- `Mocked(Class, { method: impl })` mocks methods only (every method becomes `jest.fn()` / `vi.fn()`); a service whose state the component reads should expose it through a method, or be provided with `useClass` of a small fake.

## Rules and common mistakes

- It is **not Angular**: no modules, no `*ngIf`/`@if`, no zones. Repeat and toggle an element with attributes on the element itself: `<li fx-for="user of users; track user.id">`, `<p fx-if="cond">` followed by `<p fx-else>`. Inside a row, `user` and `index` are locals and the component's own properties stay reachable.
- Requires `"experimentalDecorators": true`. Components get no constructor injection (the constructor receives the host element): get services from `@microphi/di` with `injector(Service)` in `fxOnInit` or later, and list them in `@App({ providers })`.
- A component is `@Component({ selector, template })` on a class; the selector must contain a dash (custom element rule). List every component in `@App({ declarations })`.
- Template syntax: `{{ expr }}` (also in attribute values), `{{ value | pipe:arg }}` (pipes via `registerPipe`), `[prop]="expr"`, `[attr.x]`, `[class.x]`, `[style.x]`, `(event)="handler(item, $event)"`, `#ref`, `fx-for`, `fx-if`/`fx-else`, `fx-let="name = expr; other = expr"` (after `fx-for`, before `fx-if`). `[[x]]` no longer exists (`FLUX011`): `[x]` sets a child's `@Input` directly, objects included.
- Run `flux-check -p tsconfig.json` (`@microphi/flux-language-service`) to type-check templates; declare pipe types by augmenting `FluxPipes`.
- Expressions are a JavaScript subset parsed by flux (no `eval`): no arrow functions, `new`, template literals, `typeof` or regex literals. Move anything more complex into a component method or getter. `__proto__`, `constructor` and `prototype` are rejected (`FLUX004`).
- Re-rendering follows property assignment, tracked through getters and methods too: `this.items = [...this.items, x]` updates every binding that read `items`; `this.items.push(x)` shows up by itself only inside a template event handler. Anywhere else (timer, subscription, service callback) call `markForCheck(this)` after mutating in place. State outside the component (a service) is not tracked either. Every property the template reads is watched, a field declared without an initializer (`note?: string`) included; a property only a getter or method reads, and the template never names, must be initialised to be watched.
- Streams: hold an Observable as a property (`user$ = EMPTY`, then `this.user$ = injector(UserStore).select((s) => s.user)` in `fxOnInit`) and read `{{ user$ }}` in the template. flux subscribes while the element is connected, unsubscribes when it is removed and swaps the subscription when another Observable is assigned: never `subscribe` by hand to copy values into a property, and never unsubscribe such properties in `fxOnDestroy`. In event handlers `user$` is the Observable itself (so `typed$.next(v)` works): pass the value with `(click)="open(user$ | async)"` or with `fx-let="user = user$"` on an enclosing element, never `firstValueFrom(this.user$)` in a method.
- Events are `@Output() name = new EventEmitter<T>()`, emitted with `this.name.emit(value)`; never dispatch `CustomEvent`s on the host by hand, or flux-check cannot type them. A parent listens with `(name)="handler($event.detail)"`.
- Inputs are `@Input()` properties; react to them in `fxOnChanges(changes)`, which receives `{ [input]: { name, oldValue, newValue } }`. Lifecycle: `fxOnInit`, `fxOnViewInit`, `fxOnChanges`, `fxOnDestroy`; a move in the DOM keeps the component alive, a removal ends its life and a later reconnect runs `fxOnInit` and `fxOnViewInit` again.
- A subscription made by hand (a side effect, not a value for the template) ends with `.pipe(takeUntilDestroyed(this))`, written where it subscribes (usually `fxOnInit`): never keep a `Subscription` field to unsubscribe in `fxOnDestroy`, and never a `destroy$` Subject of your own.
- Styles in the template are scoped by the shadow DOM; use `registerGlobalStyles(...urls)` for shared CSS.
- `@HostListener` is typed for `'click'` only and hears events from the template (it listens on the shadow root); bind other events in the template. `@ViewChild` / `#ref` are set from `fxOnViewInit` on.

### Testing

Tests run in jsdom (jest-environment-jsdom). Components render only once every component of an `@App` is defined, so the test file declares one: `@App({ declarations: [MyComponent] }) class TestApp {}` (no `bootstrap()` needed; provide services with `TestBed.configure`). Create the element with `document.createElement(selector)`, append it to `document.body`, then `await new Promise((r) => setTimeout(r))` before asserting on its `shadowRoot` (`element.controller` is the component instance); do the same after changing a property or attribute and after dispatching an `input` event, since updates are batched (a `[disabled]` button ignores `click()` until the update ran). `compileTemplate(source)` can be used directly to assert that a template throws a given `FluxError` code. A worked component and test: `examples/todo-list/` in the repository. `@App` declares components through a wrapping subclass: `element.controller instanceof MyComponent` is false, so find elements by selector and use the controller by duck typing.

### Prerendering

- `@microphi/flux/lib/ssr` exports `enableHydrationMarkers()`, `whenSettled(root)` and `serializeChildrenWithShadowRoots(root)`: render in a server DOM (happy-dom) with the markers on, wait, serialize to Declarative Shadow DOM. Never import it from client code.
- To adopt that markup on the client, call `enableHydration()` from `@microphi/flux/lib/hydrate` before `bootstrap`; without it a prerendered component replaces its content. Prerender with the same component build the client runs, or the components re-render and warn `FLUX017`.
- Components must import and mount without a browser: guard `window`/`navigator`/`location` use in `fxOnViewInit` and handlers, not at module level. A timer started in `fxOnInit` that changes the markup makes `whenSettled` throw `FLUX016`.
- `[value]`, `[checked]` and other property bindings are not in the HTML; only attributes and text are.
### Routing

- Provide it with `@App({ providers: [provideRouter(routes, { base? })] })` and put one `<router-outlet>` in the shell's template. Never add listeners for `click`/`popstate`/`hashchange` or call `history.pushState` by hand for in-app navigation: links and `injector(Router).navigate('/path')` do it.
- Routes: `{ path: 'users/:id', component: UserPage }`, `{ path: 'x', loadComponent: () => import('./x.page').then((m) => m.XPage) }` (resolve to the class, not the module), `{ path: '**', component: NotFoundPage }` last. First match wins.
- Guards: put access checks in `canActivate: [guard]` on the route, never in a shell that watches `route$` and redirects (the page would already be routed and initialised). A guard returns `true`, `false` or a redirect path (`'/login'`), directly, as a Promise or as an Observable; it may call `injector(Service)`. Leave the guard off its redirect target, or guards loop (`FLUX028`).
- A routed component gets `:params` and query params as `@Input()`s with the same name (strings, or `undefined` when absent); react in `fxOnChanges`, since the instance is reused when only params change. Anything else is on `injector(Router).route` / `route$`.
- `#id` links work across shadow roots through the router; to find such an element yourself use `findById(id)`, not `document.getElementById`.
- Tests: `TestBed.configure({ providers: [provideRouter(routes)] })`, set the URL first with `history.replaceState(null, '', '/path')`, mock `window.scrollTo` and `Element.prototype.scrollIntoView` (jsdom lacks them), and call `injector(Router).destroy()` in `afterEach` so routers from earlier tests stop listening.

### Debugging a running app (devtools)

- Enable it in development only, before bootstrap: `import { enableDevtools } from '@microphi/flux/lib/devtools'; if (import.meta.env.DEV) enableDevtools();`. Never enable it unconditionally in production code.
- In a browser you drive (Playwright, DevTools MCP), use `window.__flux` through `page.evaluate` instead of walking shadow roots by hand; every call returns JSON. Start with `__flux.help()` and `__flux.tree()`, then `__flux.inspect('selector-or-id')`.
- "Why didn't it update?": `inspect(x).bindings` gives each binding's `dependsOn` and `stale`. A stale binding means state changed without an assignment it depends on: assign a new value (`this.items = [...this.items, x]`) or call `markForCheck(this)`; do not add manual DOM updates. `updates({ since: __flux.clear() })` around an action shows which components re-rendered and why.
- After an action, check `__flux.errors()` rather than scraping the console: entries carry the `FLUX0xx` code, the component and the template binding. Look the code up in ERRORS.md.
- `__flux.element(x).controller` reaches the instance for a quick experiment in the page; fix the code afterwards, the change does not persist.
- `FLUX030` means the target matched no component: re-read ids from `tree()`, they change when elements are recreated.

### @microphi/di rules

- Requires `"experimentalDecorators": true` and `import 'reflect-metadata'` once (di does it itself). TC39 (stage 3) decorators are not supported.
- Every class that is injected **or that injects** must be `@Injectable()`.
- Constructor dependencies are explicit: `constructor(@Inject(Greeter) private greeter: Greeter)`. Type-based injection without `@Inject` does not work.
- A class is only instantiable once it is listed in `providers` of `@DI()` (or `TestBed.configure`). `@Injectable()` alone is not enough (error `DI002`).
- Every provider is a singleton; `injector(Class)` returns it outside constructors.
- Swap an implementation with `{ provide: Base, useClass: Impl }`: only `Base` needs `@Injectable()`. `Base` may be abstract.
- Other providers: `{ provide: Token, useValue: v }` (as is, e.g. a fake config) and `{ provide: Token, useFactory: (a) => ..., deps: [A] }` (called once, lazily, with the `deps` instances). `provide` must be `@Injectable()` in all forms; the last provider for a token wins.
- The container is module-level state: one app per process (or per test file).

#### Aspects

`@Before(fn)`, `@After(fn)` and `@Cache({ ttl, trackBy })` are method decorators that work on any class, injectable or not. `@Cache` caches the returned value itself: a Promise is shared by concurrent callers, and a rejection is cached for the `ttl` unless `cacheErrors: false` (then a failed Promise/Observable is evicted and the next call retries). The ttl uses `Date.now()` unless the instance sets a `{ now() }` clock under `CacheClockSymbol` (e.g. a `TestScheduler`): never sleep in a test to expire it.

#### Testing

Use the shipped doubles instead of hand-rolled mocks:

```typescript
import { Mocked, TestBed } from '@microphi/di';

beforeEach(() => {
  // resets the container: list everything the test injects
  TestBed.configure({
    providers: [
      UserService,
      { provide: HttpService, useClass: Mocked(HttpService, { get: () => of([]) }) },
    ],
  });
});

it('...', () => {
  const service = TestBed.inject(UserService);
});
```

- `TestBed.inject(Token)` returns the token's type (no cast). Provide a fake with `{ provide: HttpService, useValue: fake }` or build one with `useFactory`.
- `Mocked(Class, overrides?)`: every method becomes `vi.fn()` / `jest.fn()`; pass an implementation per method, or `'NO_MOCK'` to keep the real one.
- Tests in the same file must not run concurrently (`it.concurrent`): they share the container.

## flux reference

### Install

```sh
npm i @microphi/flux @microphi/di rxjs reflect-metadata
```

Enable legacy decorators in `tsconfig.json`:

```json
{
  "compilerOptions": {
    "experimentalDecorators": true
  }
}
```

### Bootstrap an application

```typescript
import { App, bootstrap } from '@microphi/flux';
import { FxCounterComponent } from './fx-counter.component';

@App({
  declarations: [FxCounterComponent],
  providers: [], // @microphi/di providers
})
class FluxApp {}

bootstrap(FluxApp);
```

### Components

```typescript
import { Component, html } from '@microphi/flux';

@Component({
  selector: 'fx-counter',
  template: html`
    <style>
      .row { display: flex; gap: 6px; }
    </style>

    <div class="row">
      <button (click)="decrease()">-</button>
      <span>{{counter}}</span>
      <button (click)="increase()">+</button>
    </div>
  `,
})
export class FxCounterComponent {
  counter = 0;

  increase() { this.counter++; }
  decrease() { this.counter--; }
}
```

Styles in the template are encapsulated by the shadow DOM, and `<slot>` works as usual for transclusion.

`@Component` options:

| Option | |
|---|---|
| `selector` | custom element tag name |
| `template` / `templateUrl` | inline template, or a URL fetched at runtime |
| `style` / `styleUrls` | component styles, inline or linked |

`registerGlobalStyles(...urls)` adds stylesheets to every component's shadow root. `html` and `css` are no-op template tags, there for editor highlighting.

#### Template syntax

| Syntax | |
|---|---|
| `{{ expr }}` | text interpolation, also inside attribute values: `href="/users/{{ id }}"` |
| `{{ value \| pipe:arg }}` | through a pipe registered with `registerPipe('pipe', (value, arg) => ...)` |
| `[value]="expr"` | sets the DOM property as is (objects included); on a flux component, its `@Input` |
| `[attr.aria-label]="expr"` | sets the attribute; `null`, `undefined` or `false` removes it, except that an `aria-*` attribute bound to `true` or `false` is written as `"true"` or `"false"` (an ARIA state needs the value: an absent `aria-pressed` means "not a toggle") |
| `[class.active]="expr"` | toggles the class |
| `[style.color]="expr"` | sets the style property; `null`, `undefined` or `false` removes it |
| `(click)="select(item, $event)"` | event binding; statements may assign (`open = !open`) and be separated by `;` |
| `#name` | assigns the element to `this.name` (and to any `@ViewChild('name')` property) |
| `fx-for="user of users; track user.id"` | repeats the element; `user` and `index` are locals |
| `fx-if="expr"` / `fx-else` | renders the element only when `expr` is truthy; an `fx-else` element right after it renders otherwise |
| `fx-let="user = user$; count = user?.tags.length"` | names values for the element and its content, each name seeing the ones before; applied after `fx-for` and before `fx-if` (`fx-let="user = user$" fx-if="user"`), and shadows a property of the same name |
| `{{ user$ \| async }}` | built-in pipe: an Observable property's latest value (`undefined` until it emits) |

Expressions are a JavaScript subset parsed by flux itself (no `eval`, so templates work under a strict CSP): literals, array and object literals, `a.b`, `a?.b`, `a[k]`, calls (`a?.b()`, `a?.()`; a nullish link short-circuits the whole chain to `undefined`), `! - +`, arithmetic, comparisons, `&& || ??`, `c ? a : b`, assignment and pipes. Member access on `null`/`undefined` yields `undefined`. A property holding an Observable (a `Subject`, a store's `select(...)`, any stream) reads as its latest value, so `{{ users$ }}` renders the users: flux subscribes while the element is in the document and unsubscribes when it is removed, so no `subscribe` in `fxOnInit` and no cleanup in `fxOnDestroy`. It can come from the initializer or be assigned later (`this.user$ = injector(UserStore).select((s) => s.user)` in `fxOnInit`); assigning another Observable swaps the subscription. Initialising it (`user$: Observable<User> = EMPTY`) keeps it typed as a stream from the start; a property declared without one is watched too, since the template reads it.

Event handlers are the exception: there `user$` is the Observable itself, so a handler can call `typed$.next(value)`. To pass the value, read it with `| async`, which gives what the bindings show at the moment the event fires (`(click)="browse((details$ | async)?.images)"`), or name it with `fx-let` on an enclosing element:

```html
<section fx-let="album = album$" fx-if="album">
  <h1>{{ album.title }}</h1>
  <button (click)="play(album)">Play</button>
</section>
<p fx-else>loading</p>
```

`async` only knows the Observables the component holds in its own properties; for any other stream it gives `undefined`.

```html
<ul>
  <li fx-for="user of users; track user.id" fx-if="user.active" (click)="select(user)">
    {{ index }}. {{ user.name | upper }}
  </li>
</ul>
<p fx-if="users.length === 0">No users</p>
<p fx-else>{{ users.length }} users</p>
```

On one element `fx-for` applies first, so `fx-if` filters rows. Rows are keyed by `track` (the item itself by default): when the list changes, existing rows are kept and moved, not re-created. Moves use `moveBefore` where the browser has it, so a moved row keeps its focus, running animations and iframe state.

#### Type-checking templates

`flux-check -p tsconfig.json` (from [`@microphi/flux-language-service`](https://github.com/microph1/microphi/tree/master/packages/flux-language-service)) type-checks the project and every template against its component class: names, members, calls, `[prop]` against the element or the child `@Input`, `$event`, `fx-for` locals, `fx-if` narrowing, and pipes declared in `FluxPipes`:

```ts
declare module '@microphi/flux' {
  interface FluxPipes {
    upper: (value: string) => string;
  }
}
```

#### Rendering

A template is compiled once per component into a list of bindings. When a property is assigned, only the bindings that read it during their last evaluation are re-evaluated (reads inside getters and methods count: `{{ open.length }}` follows `tasks` when the `open` getter reads `this.tasks`), and the DOM is touched only where a value differs. Changes made in the same task are batched into one update. After an event handler runs every binding is re-evaluated, so in-place mutations from handlers (`items.push(x)`) show up; after an in-place mutation made elsewhere (a timer, a subscription, a service callback) either assign a new reference (`this.items = [...this.items, x]`) or call `markForCheck(this)`, which re-evaluates every binding in the next update. Only the component's own properties are tracked: state read from elsewhere (a service, a module variable) also needs `markForCheck(this)` when it changes. Watched are the properties the instance owns after construction (`@Input`s, and fields with an initializer under `useDefineForClassFields: false`) and every property the template reads, so a field declared without an initializer (`note?: string`) or first assigned in `fxOnInit` re-renders when assigned later. A property that only a getter or method reads, and the template never names, is watched only if it has an initializer.

#### Decorators

```typescript
@Component({ selector: 'fx-player', template: html`<canvas #canvas></canvas>` })
export class FxPlayerComponent {
  @Input() src!: string;                          // settable via [src]="..."

  @Output() ended = new EventEmitter<number>();   // a parent listens with (ended)="..."

  @ViewChild('canvas') canvas!: HTMLCanvasElement; // linked from #canvas

  @HydrateFrom(localStorage) volume = 1;          // persisted in the given Storage

  @HostListener('click')
  toggle(event: MouseEvent) { /* a click inside the component (listens on its shadow root) */ }
}
```

Everything here is imported from `@microphi/flux`. `@ViewChild` properties and `#name` refs are set once the template has rendered (`fxOnViewInit`). `@HostListener` is typed for `'click'` only and listens on the shadow root, so it receives events from the rendered template, not events dispatched on the host element itself; bind other events in the template.

`this.ended.emit(42)` dispatches a `CustomEvent<number>` named after the property on the host element; a parent template listens with `(ended)="onEnded($event.detail)"`, and `flux-check` types `$event.detail` as `number`. `@Output('track-ended')` names the event explicitly. Events don't bubble by default: `new EventEmitter<number>({ bubbles: true, composed: true })` lets one cross shadow roots. Emitting from the constructor, before the component has its element, throws `FLUX014`.

On a component, a `@HydrateFrom` property behaves like any other property (assigning it re-renders) and is written back to storage on every change; its initializer is the default used while nothing is stored. Stored `false`, `0` and `''` read back as themselves; assigning `undefined` removes the entry. Storage that throws (quota, sandboxed iframe) or a stored value that does not parse is reported with `console.error` and otherwise ignored.

Values are stored under the key `<ClassName>_###_<property>`, which uses the class name at run time: a minifier that renames classes changes it between builds. They are stored as JSON; pass `{ parser, serializer }` for anything JSON can't round-trip (the parser is only called when something is stored):

```typescript
@HydrateFrom(localStorage, {
  serializer: (v: Map<string, number>) => JSON.stringify([...v.entries()]),
  parser: (v: string) => new Map(JSON.parse(v) || []),
})
scores!: Map<string, number>;
```

#### Lifecycle

Implement any of `OnInit`, `OnViewInit`, `OnChanges`, `OnDestroy`:

| Hook | Called |
|---|---|
| `fxOnInit()` | when the component's life starts: the element is connected and the app has started (an element already in the page waits for `@App`'s providers, so `injector()` works) |
| `fxOnViewInit()` | after the template is rendered; again, after `fxOnInit`, when a removed element comes back |
| `fxOnChanges(changes)` | when `@Input`s change (batched, first call before the first render), with `{ [input]: { name, oldValue, newValue } }` |
| `fxOnDestroy()` | when its life ends: the element was removed and not put back in the same task |

Moving an element (a reordered `fx-for` row, `insertBefore` of a connected node) disconnects and reconnects it at once, so its life goes on: no `fxOnDestroy`, no second `fxOnInit`. A removed element connected again later starts a new life: `fxOnInit` runs again, then `fxOnViewInit` (the view is kept, so its bindings and `@ViewChild` refs are still valid). Template Observables need none of this (they are subscribed while connected); a subscription you make yourself, for a side effect, ends with the life through `takeUntilDestroyed(this)`, with no `Subscription` field and no `fxOnDestroy`:

```typescript
import { injector } from '@microphi/di';
import { Component, OnInit, takeUntilDestroyed } from '@microphi/flux';

@Component({ selector: 'app-player', template: '...' })
export class Player implements OnInit {
  fxOnInit() {
    injector(PlayerStore).track$
      .pipe(takeUntilDestroyed(this))
      .subscribe((track) => navigator.mediaSession.metadata = new MediaMetadata(track));
  }
}
```

`destroyed(this)` is the Observable behind it: it emits and completes when the current life ends. Both take the component itself (`FLUX032` otherwise) and work in field initializers too; call them where the subscription is made, since each life has its own.

#### Prerendering

`@microphi/flux/lib/ssr` (not part of the main entry, so it costs the client nothing) turns a rendered page into HTML with [Declarative Shadow DOM](https://developer.mozilla.org/en-US/docs/Web/HTML/Element/template#shadowrootmode): every shadow root becomes a `<template shadowrootmode="open">`, nested, with its component's `<style>`. The browser paints that before any script runs. Render the app in a server DOM such as happy-dom, then:

```typescript
import { enableHydrationMarkers, serializeChildrenWithShadowRoots, whenSettled } from '@microphi/flux/lib/ssr';

enableHydrationMarkers();          // before the components render: rows and branches get marked for hydration
await whenSettled(document.body);  // until the markup stops changing, shadow roots included
const html = serializeChildrenWithShadowRoots(document.body);
```

On the client there are two ways to take over:

- **Replace** (the default, nothing to import): a component that finds a declarative shadow root keeps it on screen and replaces its content with the live view once its template is ready, in one step. New nodes mean CSS animations in them restart and focus is lost.
- **Hydrate** (opt-in, about 1 KB gzipped): call `enableHydration()` from `@microphi/flux/lib/hydrate` before the app starts. Each component adopts the server's nodes, so running animations, focus and scroll survive; a binding whose value the server already shows is not written again, while property bindings (a child's `@Input`, an input's `value`) are always applied, since HTML does not carry them. A nested component mounts after its parent, once its inputs are set. fx-for rows are adopted by track key (moved, added and removed as needed) and fx-if branches when the client picks the same one; a row or branch that differs is rendered fresh on its own. A component whose markup does not match its template is rendered again and warns `FLUX017`.

```typescript
import { enableHydration } from '@microphi/flux/lib/hydrate';

enableHydration();
bootstrap(MyApp);
```

Either way, state the client reads from storage (`@HydrateFrom`) replaces what the server rendered. `whenSettled` throws `FLUX016` when a component keeps changing its markup on a timer. `apps/flux-showcase` (`npm run build:ssg`) is the worked example.
### Routing

Client-side routing on the History API ships in the package and costs nothing unless `provideRouter` is called (an unrouted app builds byte-identical; routing adds about 2.7 KB gzipped).

```typescript
import { App, Component, Input, html, provideRouter } from '@microphi/flux';

@Component({
  selector: 'app-shell',
  template: html`
    <nav><a href="/">Home</a> <a href="/users/42?tab=posts">User</a> <a href="#faq">FAQ</a></nav>
    <router-outlet></router-outlet>
  `,
})
class AppShell {}

@Component({ selector: 'user-page', template: html`<h1>User {{ id }}</h1>` })
class UserPage {
  @Input() id?: string;   // from :id
  @Input() tab?: string;  // from ?tab=
}

@App({
  declarations: [AppShell, HomePage, UserPage, NotFoundPage],
  providers: [provideRouter([
    { path: '', component: HomePage },
    { path: 'users/:id', component: UserPage },
    { path: 'docs/**', loadComponent: () => import('./docs.page').then((m) => m.DocsPage) },
    { path: '**', component: NotFoundPage },
  ], { base: '/' })],
})
class FluxApp {}
```

- **Routes** are tried in order; the first match wins. `:name` captures a segment (URI-decoded), a trailing `**` matches the rest, `''` is the root. Leading, trailing and repeated slashes are ignored.
- **`<router-outlet>`** shows the matched component (one outlet per app). The previous component is removed, so its `fxOnDestroy` runs; navigating to the same route with other params keeps the instance and only updates its inputs.
- **Params and query** are set as the routed component's `@Input()`s of the same name, before its first render, and `fxOnChanges` sees them. Values are always strings (declare the inputs as `string` or `string | undefined`). Path params win over query params; an input whose param disappears from the URL is set to `undefined`.
- **Links**: clicks on same-origin `<a href>` anywhere in the page, shadow roots included, are handled by the router when the path matches a route. Modified clicks (ctrl, meta, shift, alt, middle button), `target` other than `_self`, `download`, `rel="external"`, other origins, paths outside the base and paths no route matches are left to the browser.
- **`Router`**: `injector(Router)` from `@microphi/di` gives `navigate(url, { replace })` (an app path like `/users/42?tab=posts#bio`, `#bio`, `?tab=posts`, or a same-origin URL under the base; resolves `true` once shown), `route` / `route$` (`{ route, path, params, query, fragment }`, `route$` also emits on fragment-only changes), `link(path)` (the href with the base) and `destroy()`. Back and forward follow `popstate`.
- **Lazy routes**: `loadComponent` is called on the first visit only; the imported module defines its custom element then. Lazy components need not be listed in `@App({ declarations })`. A failed load is reported (`FLUX023`) and retried on the next visit; a navigation made while one loads supersedes it.
- **Guards**: `canActivate: [authGuard]` on a route runs its guards in order before the route is shown, lazy routes before `loadComponent`, on every navigation: links, `navigate()`, the first load, back and forward. A guard gets the target `ActivatedRoute` (params, query), may call `injector(Service)`, and answers `true`, `false` or a redirect path, directly, as a `Promise` or as an `Observable` (its first value). `false` cancels the navigation and keeps the page shown (on back/forward the address bar is put back); a path navigates there instead, and the refused URL never enters the history. A guard that throws cancels and reports `FLUX027`; guards that keep redirecting stop after 10 (`FLUX028`). A navigation superseded while a guard is pending is dropped.

  ```typescript
  const authGuard: CanActivate = () =>
    injector(AuthStore).isAuth$.pipe(map((signedIn) => signedIn || '/login'));

  provideRouter([
    { path: 'login', component: LoginPage },
    { path: 'p/featured', component: FeaturedPage, canActivate: [authGuard] },
  ]);
  ```
- **Fragments**: `#id` is looked up in the document and in every open shadow root (`findById(id)` is exported), which the browser alone never does. A `#id` link on the page shown scrolls without re-rendering; a URL with a fragment (on load, after a navigation, on back/forward) scrolls once the element has rendered, waiting up to `fragmentTimeout` ms (default 1000). A navigation without a fragment scrolls to the top.
- **Base**: `base` defaults to the path of `<base href>`, else `/`. Links in templates are ordinary hrefs, so with a base they include it (or are relative to `<base href>`); `navigate()` paths do not.

The server must answer every app path with the app's `index.html` (Vite's dev server does).

### Devtools (development only)

`enableDevtools()` exposes the running app on `window.__flux` as plain JSON, for the console and for agents driving a browser (`page.evaluate(() => window.__flux.inspect('task-item'))`). It lives in its own entry, so a production build that only calls it under a dev flag ships none of it; until it is called the core records nothing (the hooks cost the core about 150 bytes gzipped; the devtools about 5 KB gzipped).

```typescript
import { enableDevtools } from '@microphi/flux/lib/devtools';

if (import.meta.env.DEV) {
  enableDevtools();   // before bootstrap, so first renders are recorded
}
```

| Call | Returns |
| --- | --- |
| `help()` | a short description of the API, for whoever finds `__flux` without these docs |
| `tree({ inputs? })` | the component tree through shadow roots: `{ id, selector, mounted, inputs, children }`; `id` is the element's `fxId` (also its `fx-id` attribute) |
| `find(target)` | every component matching: `[{ id, selector }]` |
| `inspect(target)` | one component: `inputs`, `outputs`, `state` (own properties), `getters`, `bindings`, `events`, `parent`, `children` |
| `errors({ since?, component?, limit? })` | the last 100 errors reported while rendering, in event handlers or by the router: `{ seq, code, name, message, component, binding }` (they are still logged with `console.error`) |
| `updates({ since?, component?, limit? })` | the last 500 re-renders: `{ seq, id, selector, reason, changed, applied, appliedCount }` |
| `route()` | `{ route, path, params, query, fragment, component }`, or `null` without a `<router-outlet>` |
| `highlight(target?, { ms? })` | outlines the component on the page (3 s by default, `0` keeps it); `highlight()` removes it |
| `element(target)` | the element itself, not JSON: `element('task-item').controller` is the instance |
| `clear()` | empties `errors` and `updates`, returns the last `seq` to pass as `since` |

A target is an id, a selector (`'task-item'`, first match), any CSS selector (searched through shadow roots; the closest component around the match wins), an element, or a `{ id }` from another result. Nothing matching throws `FLUX030`.

- **Bindings** read as written in the template (`[class.active]="filter === option"`), with the element they write to, `dependsOn` (the component properties whose assignment re-evaluates them, as tracked by their last evaluation, getters and methods included), `locals` (`fx-for` names), `value` (what the DOM shows) and `scope` for bindings inside `fx-for` rows and `fx-if` branches. `stale: true` means evaluating it now gives something else than what the DOM shows: state changed without an assignment it depends on, the case `markForCheck()` is for. `error` is the message when evaluating it throws.
- **Updates** say why a component re-rendered: `mount`, `changes` (the assigned names are in `changed`), `(click)` and the like (a template event handler ran, so every binding was re-evaluated), `@HostListener(event)`, or `markForCheck()`; `applied` lists the bindings that wrote a new value (at most 20). An update with `appliedCount: 0` re-evaluated but changed nothing.
- **Values** are summarised to stay small and serialisable: strings over 300 characters, arrays and objects over 30 entries and nesting deeper than 4 are cut; what JSON cannot carry becomes `{ $type: ... }` (`undefined`, `function`, `element`, `component`, `cycle`, `Map`, `Set`, `Date`, `BehaviorSubject` with its `value`, `more`, `throws`). `inspect` evaluates getters and re-evaluates bindings to compute `stale`, as a render would.
- `enableDevtools({ global, errorBuffer, updateBuffer })` changes the global name and buffer sizes; `disableDevtools()` removes it all. The global is not declared on `Window`; type it with `FluxDevtools`.

## flux-check: type-checking templates

Part of `@microphi/flux-language-service` (developed in the microphi repository, not published to npm yet: inside that repository the `flux-check` binary is linked by `npm install` once the package is built).

```sh
npm i -D @microphi/flux-language-service typescript
```

Type-checks a project like `tsc --noEmit`, plus every `@Component` template in it against its component class, and exits 1 on errors:

```sh
flux-check -p tsconfig.json
```

```
src/components/task-item.component.ts:105:111 - error TS2551: Property 'titel' does not exist on type 'Task'. Did you mean 'title'?

105       <span class="title" fx-if="!editing">{{ task.titel }}</span>
                                                     ~~~~~
```

What is checked:

| Template | Checked as |
|---|---|
| `{{ expr }}`, `attr="a {{ expr }}"` | the expression against the component |
| `[value]="expr"` | assignable to the element's property (`HTMLInputElement['value']`), or to the child component's `@Input` |
| `[attr.x]`, `[class.x]`, `[style.x]` | the expression |
| `(event)="handler($event)"` | statements against the component; `$event` is the DOM event (`HTMLElementEventMap`) with `target` typed as the element |
| `(name)` on a flux component | `$event` is `CustomEvent<T>` for its `@Output() name = new EventEmitter<T>()`; a name that is neither an `@Output` nor a DOM event is an error |
| `(name)` on other elements | a name outside `HTMLElementEventMap` is `CustomEvent<any>` |
| `fx-for="item of items; track expr"` | `items` iterable; `item` and `index: number` typed inside |
| `fx-if` / `fx-else` | narrows like an `if` (`fx-if="user"` makes `user.name` safe inside) |
| `value \| pipe:arg` | against `FluxPipes` (below); undeclared pipes take and return anything |
| `name$` outside handlers | as the Observable's latest value, as the renderer reads it |

Templates reach only the component: `Math` or another global is an error, as it is at run time. Private members are errors too.

Inline templates (`template:`, a string or `` html`...` ``) and `templateUrl` templates are both checked. The renderer fetches `templateUrl` relative to the page, so on disk the file is looked up next to the component, then in the project directory; a URL starting with `/` is looked up in the project directory, then in its `public/` folder (where Vite serves `/`). Errors are reported in the `.html` file. A URL found nowhere is a warning (`TS90001`), not an error.

Declare pipe types by augmenting `FluxPipes`, which also types `registerPipe`:

```ts
declare module '@microphi/flux' {
  interface FluxPipes {
    plural: (count: number, one: string, many: string) => string;
  }
}
```

The checker generates a TypeScript "type-check block" per component (what the renderer does, as code), appends it to the component's file inside the compiler, and maps diagnostics back to the template. It is also available as a library: `checkProject(tsconfigPath)` / `checkProgram(rootNames, options, host)` from `@microphi/flux-language-service/check`.

#### Components from libraries

A published package ships only `.d.ts` files, where the `@Component` decorators (selector, inputs, outputs) are gone. A component library therefore ships a manifest of its exported components, and `flux-check` reads the manifests of the packages a project uses, so their elements are checked like the project's own: inputs typed, `$event.detail` typed from the `@Output`, and an output preferred over a DOM event of the same name (`(toggle)` on `<fx-switch>` is the switch's, not the popover `ToggleEvent`).

In the library, write the manifest after the build and point `package.json` at it:

```json
{
  "fluxComponents": "flux-components.json",
  "files": ["lib", "flux-components.json"],
  "scripts": { "build": "tsc -p tsconfig.build.json && flux-check -p tsconfig.build.json --manifest flux-components.json" }
}
```

The manifest lists each exported component with a selector: `{ selector, name, inputs, outputs }`, imported from the package name. A project's own component wins over a library's with the same selector. [`@microphi/flux-ui`](https://github.com/microph1/microphi/tree/master/packages/flux-ui) ships one.

## @microphi/di: services, injection, testing

### Install

```sh
npm i @microphi/di reflect-metadata
```

`reflect-metadata` is a peer dependency (di imports it itself). Enable legacy decorators in `tsconfig.json`:

```json
{
  "compilerOptions": {
    "experimentalDecorators": true
  }
}
```

### How to use

Decorate a class with `@Injectable()`:

```typescript
import { Injectable } from '@microphi/di';

@Injectable()
export class Greeter {
  sayHello(name: string) {
    return `Hello ${name}`;
  }
}
```

Inject it with `@Inject(<Class>)`. The consumer must be `@Injectable()` too: that is what resolves its constructor parameters.

```typescript
import { Inject, Injectable } from '@microphi/di';

@Injectable()
export class Consumer {
  constructor(@Inject(Greeter) private greeter: Greeter) {
    this.greeter.sayHello('consumer');
  }
}
```

Register the providers on a root class and bootstrap it:

```typescript
import { bootstrap, DI } from '@microphi/di';

@DI({
  providers: [Greeter, Consumer],
})
class App {}

const app = bootstrap(App);
```

Every provider is a singleton. Get one programmatically with `injector`:

```typescript
import { injector } from '@microphi/di';

const greeter = injector(Greeter);
```

A dependency cycle (`A` injects `B` injects `A`) throws `DI003` when one of its classes is first instantiated, naming the path (`A -> B -> A`). It cannot be caught when the classes are declared: `@Inject(B)` reads `B` at that point, so a cycle written directly fails earlier with a `ReferenceError` (or `B` is `undefined` across an import cycle). A cycle the container can see closes through providers, e.g. `{ provide: A, useClass: AImpl }` where `AImpl` injects something that injects `A`.

#### Providing a custom implementation

```typescript
@DI({
  providers: [
    { provide: Greeter, useClass: LoudGreeter },
  ],
})
class App {}
```

The token can be an abstract class: `@Injectable() abstract class Clock { abstract now(): number; }`, injected with `@Inject(Clock)` and provided with `{ provide: Clock, useClass: SystemClock }`.

A provider is one of three shapes, all keyed by `provide`; the last provider for a token wins:

| Provider | `injector(Token)` returns |
|---|---|
| `{ provide: Token, useClass: Impl }` | a singleton instance of `Impl`, built on first use |
| `{ provide: Token, useValue: value }` | `value` as is (a config object, a fake, any value, `undefined` included) |
| `{ provide: Token, useFactory: (a, b) => value, deps: [A, B] }` | what the factory returns, called once on first use with the instances of `deps`, in order (cycles through `deps` throw `DI003`) |

`provide` must be `@Injectable()` in all three. The shapes are exported as `ClassProvider<T>`, `ValueProvider<T>` and `FactoryProvider<T>`.

### Aspects

Method decorators that work on any class, injectable or not.

#### `@Before(fn)`

Runs `fn` with the method's arguments before the method. If `fn` returns a value, it replaces the arguments (return an array for several); returning `undefined` keeps the originals.

```typescript
class Greeter {
  @Before<string>((name) => name.toUpperCase())
  sayHello(name: string) {
    return `Hello ${name}`;
  }
}

new Greeter().sayHello('bob'); // Hello BOB
```

#### `@After(fn)`

Runs `fn` with the method's return value; whatever `fn` returns is what the caller gets.

```typescript
class Greeter {
  @After<string>((greeting) => `${greeting}!`)
  sayHello(name: string) {
    return `Hello ${name}`;
  }
}
```

#### `@Cache(options?)`

Caches the value returned by the method, per instance, keyed by its arguments.

```typescript
class SongDb {
  @Cache({ ttl: 60_000, trackBy: (id: string) => id })
  async fetchCoverArt(id: string) {
    return fetch(`/cover/${id}`);
  }
}
```

- `ttl`: time to live in ms, default 5 minutes
- `trackBy`: builds the cache key from the arguments, default `JSON.stringify(args)`
- `cacheErrors`: default `true`; with `false` a rejected `Promise` or errored `Observable` is evicted, so the next call runs again (successes stay cached for the `ttl`)

The returned value itself is cached, so for a `Promise` concurrent callers share the same pending call, and a rejection is cached for the `ttl` too. An `Observable` is cached as is: a cold one re-runs its work on every subscription unless it is shared (e.g. `shareReplay(1)`).

The ttl is measured with `Date.now()` unless the instance has a clock under `CacheClockSymbol` (`{ now(): number }`, which any rxjs scheduler satisfies): set it to a `TestScheduler` and the ttl runs on virtual time. `@microphi/store` does this with the store's scheduler.

### Testing

`TestBed.configure()` resets the container and registers the given providers, so each test starts with fresh singletons and its own overrides. The container itself is module-level state: test files are isolated from each other by the test runner, but tests in the same file must not run concurrently (`it.concurrent`).

```typescript
import { Inject, Injectable, TestBed } from '@microphi/di';

@Injectable()
class HttpService {}

@Injectable()
class UserService {
  constructor(@Inject(HttpService) public http: HttpService) {}
}

describe('UserService', () => {
  let service: UserService;

  beforeEach(() => {
    TestBed.configure({
      providers: [
        UserService,
        { provide: HttpService, useClass: class { /* test implementation */ } },
      ],
    });

    service = TestBed.inject(UserService);
  });

  it('should exist', () => {
    expect(service).toBeTruthy();
  });
});
```

#### `Mocked`

`Mocked(Class, options?)` builds a class whose methods are all mocks: `vi.fn()` under vitest, `jest.fn()` under jest, no-op functions otherwise.

```typescript
import { Mocked, TestBed } from '@microphi/di';

TestBed.configure({
  providers: [
    UserService,
    {
      provide: HttpService,
      useClass: Mocked(HttpService, {
        get: () => of({ id: 1 }), // custom implementation
        post: 'NO_MOCK',          // keep the real method
      }),
    },
  ],
});
```

For more examples see its [tests](https://github.com/microph1/microphi/blob/master/packages/di/src/testing/mocked.spec.ts).

## Error catalog

### @microphi/flux

Every error flux throws is a `FluxError`: `error.code` is one of the codes below, and the message starts with the code and ends with a link here.

The same catalog ships as JSON in the package, `@microphi/flux/errors.json` (`{ errors: [{ code, title, status, cause, fix, docs }] }`), generated from this file by `npm run build:errors`.

#### FLUX001

**No longer thrown since the compiled renderer:** a call to a missing method is now `FLUX005`.

**An event binding calls a method that does not exist.**

`(click)="save()"` looks `save` up on the component's controller, then on its parent controller (inside `fx-for`).

Fix: check the method name in the template and that it is a method of the component class.

#### FLUX002

**No longer thrown since the compiled renderer:** `[[property]]` was removed, see `FLUX011`.

**A `[[property]]` binding targets an element with no controller.**

`[[prop]]` sets an input on a child component; the child element exists but its component was never registered, so it has no controller.

Fix: import the child component (its module must run, so its `@Component` registers the custom element) before the parent renders.

#### FLUX003

**A template expression does not parse.**

Every binding (`{{ }}`, `[prop]`, `[[input]]`, `(event)`) is parsed by flux's own expression parser, which supports a subset of JavaScript: literals, array/object literals, names, `a.b`, `a?.b`, `a[k]`, calls, `! - +`, arithmetic, comparisons, `&& || ??`, `c ? a : b`, assignment and pipes (`value | name:arg`). The message gives the column of the problem.

Fix: rewrite the expression within that subset; move anything more complex into a component method or getter.

#### FLUX004

**A template expression accesses `__proto__`, `constructor` or `prototype`.**

Those properties lead from any value to `Function`, i.e. to running arbitrary code, so templates may not reach them.

Fix: expose the value you need through a component property or method.

#### FLUX005

**A template expression calls something that is not a function.**

`save()` was looked up (locals first, then the component) and the value found is not a function, often because of a typo or a missing method.

Fix: check the name in the template and declare the method on the component.

#### FLUX006

**A template expression uses a pipe that is not registered.**

`{{ value | currency }}` looks `currency` up among the pipes registered with `registerPipe` when the expression runs.

Fix: call `registerPipe('currency', fn)` before the component renders.

#### FLUX007

**A template expression assigns through `null` or `undefined`.**

`(click)="form.name = 'x'"` needs `form` to be an object when the handler runs.

Fix: initialise the object in the component (e.g. `form = { name: '' }`).

#### FLUX008

**An `fx-else` element does not follow an `fx-if` element.**

`fx-else` belongs to the `fx-if` element immediately before it; only whitespace and comments may sit between them.

Fix: move the `fx-else` element right after its `fx-if` element.

#### FLUX009

**An `fx-for` attribute is not valid.**

The syntax is `fx-for="item of items"`, optionally followed by `; track <expression>`.

Fix: e.g. `fx-for="user of users; track user.id"`.

#### FLUX010

**An `fx-for` list produced the same track key twice.**

Rows are keyed by the `track` expression, or by the item itself when there is none, so equal items (`[1, 1]`) or equal ids collide. Only the first row for a key is rendered; this is reported with `console.error`, not thrown.

Fix: add `; track item.id` (or another property unique per row).

#### FLUX011

**A template uses the removed `[[input]]` syntax.**

`[input]="expr"` now sets a child component's `@Input` directly, with the value as is (objects included), so `[[input]]` is no longer needed.

Fix: replace `[[input]]="expr"` with `[input]="expr"`.

#### FLUX012

**A component's `templateUrl` could not be loaded.**

The fetch failed or returned a non-2xx status; the component renders empty. Reported with `console.error`, not thrown.

Fix: check the URL and that the server serves the file.

#### FLUX013

**`markForCheck()` was given something that is not a flux component.**

It schedules an update of the component instance it receives, so it needs the instance a `@Component` class created (the element's `controller`).

Fix: call `markForCheck(this)` from inside the component, or pass `element.controller`.

#### FLUX014

**An `@Output()` EventEmitter emitted before its component had an element.**

The emitter dispatches on the component's host element, which it receives once the element is created; the constructor runs before that.

Fix: emit from event handlers, lifecycle hooks (`fxOnInit` and later) or asynchronous code, not from the constructor.

#### FLUX015

**An `@Output()` property is not an EventEmitter.**

`@Output()` marks an event of the component; flux connects the property's EventEmitter to the host element when the element is created.

Fix: initialise it: `@Output() changed = new EventEmitter<T>();`.

#### FLUX016

**`whenSettled` timed out: the prerendered markup never stopped changing.**

Prerendering waits until the markup, shadow roots included, is the same across consecutive checks. A component that changes its own state on a timer (a clock started in `fxOnInit`, an animation loop) keeps it changing.

Fix: start timers in `fxOnViewInit` and skip them when there is no browser to show them, or render the component on the client only; raise `timeout` if the page is just slow to render.

#### FLUX017

**A prerendered component's markup does not match its template (a warning).**

With hydration enabled (`enableHydration()` from `@microphi/flux/lib/hydrate`), a component adopts the nodes the server rendered into its declarative shadow root. Its template must produce the same elements, text and comments in the same order; when they differ the component is rendered again from scratch, which works but restarts what the adoption preserves (CSS animations, focus, scroll). Rows and branches that differ because the data differs are replaced quietly and do not warn.

Fix: prerender with the same build of the components the client runs, and call `enableHydrationMarkers()` (from `@microphi/flux/lib/ssr`) on the server before rendering.
#### FLUX020

**A route definition is invalid.**

Each route needs a string `path` and exactly one of `component` and `loadComponent`. In the path, `**` may only be the last segment, and each `:param` must be named like a property (`:id`, `:postId`) and appear once.

Fix: e.g. `{ path: 'users/:id', component: UserPage }`, `{ path: 'docs/**', loadComponent: () => import('./docs.page').then((m) => m.DocsPage) }`.

#### FLUX021

**A route's component is not a flux component.**

The router creates the routed component by its `@Component` selector, so the class must be decorated with `@Component`. For a route given `component`, this is thrown by `provideRouter`; for `loadComponent`, it is reported with `console.error` when the route is visited, and the outlet stays empty.

Fix: route to the `@Component` class; make `loadComponent` resolve to the class itself, not the module: `() => import('./docs.page').then((m) => m.DocsPage)`.

#### FLUX022

**No route matches the URL.**

The routes are tried in order and none matched the path (relative to the base). The outlet is emptied. Reported with `console.error`, not thrown.

Fix: add a route for the path, or a catch-all `{ path: '**', component: NotFoundPage }` as the last route.

#### FLUX023

**A route's `loadComponent()` failed.**

The promise it returned rejected, typically because the chunk could not be downloaded. The outlet is emptied and the next visit to the route calls `loadComponent()` again. Reported with `console.error`, not thrown.

Fix: check the `import()` path and that the server serves the chunk.

#### FLUX024

**`router.navigate()` was given a URL outside the app.**

`navigate()` takes an app path (`/users/42`, relative to the base), `#fragment`, `?query`, or an absolute URL on the same origin under the base; anything else is another page or site.

Fix: use `location.assign(url)` to leave the app, or pass the path within the app.

#### FLUX025

**A second `<router-outlet>` was connected.**

The router shows one routed component in one outlet; nested routes and named outlets are not supported yet.

Fix: keep a single `<router-outlet>`, usually in the app's shell component.

#### FLUX026

**A route's `canActivate` is not a list of functions.**

Thrown when the router is created. `canActivate` takes guard functions, checked in order: `canActivate: [authGuard]`, not `canActivate: authGuard` or a class.

Fix: pass an array of functions `(route: ActivatedRoute) => boolean | string | Promise<...> | Observable<...>`.

#### FLUX027

**A route guard threw.**

A `canActivate` guard threw, rejected, or its Observable errored. The navigation is cancelled as if the guard returned `false`. Reported with `console.error`, not thrown.

Fix: handle the failure in the guard and return `false` or a redirect path such as `'/login'`.

#### FLUX028

**Route guards redirected too many times in a row.**

Guards redirected 10 navigations in a row, typically a guard on the redirect target that redirects back (`/login` guarded by the guard that sends to `/login`). The router stops there and reports it with `console.error`.

Fix: let the redirect target through, e.g. leave `canActivate` off the login route.

#### FLUX030

**A devtools call names no component on the page.**

`__flux.inspect()`, `element()` and `highlight()` take a component's id (its `fxId`), its selector, a CSS selector matched inside shadow roots, or an element; none of them matched a connected flux component.

Fix: list what is there with `__flux.tree()` or `__flux.find(selector)` and pass an `id` from it; ids change when an element is recreated (e.g. an `fx-for` row whose key changed, a route change).

#### FLUX031

**An `fx-let` attribute is not valid.**

The syntax is `fx-let="name = expression"`, several separated by `;`; each name is a plain identifier and each expression is a template expression (pipes included).

Fix: e.g. `fx-let="user = user$; count = items.length"`.

#### FLUX032

**`destroyed()` or `takeUntilDestroyed()` was given something that is not a flux component.**

They end with the life of a `@Component` instance, so they need that instance; called with another object (a service, a plain class, `undefined`) there is no life to end and the subscription would never complete.

Fix: pass the component itself, usually `takeUntilDestroyed(this)` inside a `@Component` class; a service should complete its streams itself.

### @microphi/di

Every error the container throws is a `DiError`: `error.code` is one of the codes below, and the message starts with the code and ends with a link here.

#### DI001

**A class not decorated with `@Injectable()` was provided or injected.**

The container only knows classes that `@Injectable()` registered.

```typescript
@Injectable()          // ← missing
export class UserService {}
```

Fix: decorate the class with `@Injectable()`. With `{ provide, useClass }` the `provide` class must be decorated; `useClass` does not need to be.

#### DI002

**An `@Injectable()` class was injected but nothing provides it.**

`@Injectable()` registers the class; the container only instantiates it once it is listed in the `providers` of `@DI()` (or of `TestBed.configure` in tests).

```typescript
@DI({ providers: [UserService] })
class App {}
```

Fix: add the class to `providers`. `TestBed.configure` replaces every provider, so a test must list everything it injects, including the dependencies of the class under test (or provide mocks for them).

#### DI003

**Cyclic dependency.**

Two classes `@Inject` each other, directly or through other classes, so neither can be built first. Thrown when one of them is first instantiated (by `injector`, `bootstrap` or `TestBed.inject`), not when they are declared; the message lists the path, e.g. `A -> B -> A`.

A cycle the container sees closes through a provider, e.g. `{ provide: A, useClass: AImpl }` where `AImpl` injects `B` and `B` injects `A`. A cycle written directly between two classes never reaches the container: `@Inject(B)` reads `B` before it is defined, so it fails at declaration with a `ReferenceError` (`Cannot access 'B' before initialization`), or `B` is `undefined` when the classes sit in modules that import each other.

Fix: break the cycle, typically by moving the logic both need into a third service both inject.

#### DI004

**A provider resolved to no class.**

A `{ provide, useClass }` provider was registered with an undefined `useClass`, usually because of a circular import evaluated before the class was defined.

Fix: check the import of the `useClass` class; move it out of the import cycle.
