# @microphi/flux — notes for coding agents

Experimental web-component framework. Full docs: [README.md](README.md); every error code: [ERRORS.md](ERRORS.md), also as JSON in `errors.json` (`code`, `title`, `status`, `cause`, `fix`, `docs`): look a `FLUXnnn` code up there before guessing a fix.

## Rules

- It is **not Angular**: no modules, no `*ngIf`/`@if`, no zones. Repeat and toggle an element with attributes on the element itself: `<li fx-for="user of users; track user.id">`, `<p fx-if="cond">` followed by `<p fx-else>`. Inside a row, `user` and `index` are locals and the component's own properties stay reachable.
- Requires `"experimentalDecorators": true`. Components get no constructor injection (the constructor receives the host element): get services from `@microphi/di` with `injector(Service)` in `fxOnInit` or later, and list them in `@App({ providers })`.
- A component is `@Component({ selector, template })` on a class; the selector must contain a dash (custom element rule). List every component in `@App({ declarations })`.
- Template syntax: `{{ expr }}` (also in attribute values), `{{ value | pipe:arg }}` (pipes via `registerPipe`), `[prop]="expr"`, `[attr.x]`, `[class.x]`, `[style.x]`, `(event)="handler(item, $event)"`, `#ref`. `[[x]]` no longer exists (`FLUX011`): `[x]` sets a child's `@Input` directly, objects included.
- Run `flux-check -p tsconfig.json` (`@microphi/flux-language-service`) to type-check templates; declare pipe types by augmenting `FluxPipes`.
- Expressions are a JavaScript subset parsed by flux (no `eval`): no arrow functions, `new`, template literals, `typeof` or regex literals. Move anything more complex into a component method or getter. `__proto__`, `constructor` and `prototype` are rejected (`FLUX004`).
- Re-rendering follows property assignment, tracked through getters and methods too: `this.items = [...this.items, x]` updates every binding that read `items`; `this.items.push(x)` shows up by itself only inside a template event handler. Anywhere else (timer, subscription, service callback) call `markForCheck(this)` after mutating in place. State outside the component (a service) is not tracked either. Only owned properties are watched: initialise every property the template reads (`note: string | undefined = undefined`, not `note?: string`).
- Events are `@Output() name = new EventEmitter<T>()`, emitted with `this.name.emit(value)`; never dispatch `CustomEvent`s on the host by hand, or flux-check cannot type them. A parent listens with `(name)="handler($event.detail)"`.
- Inputs are `@Input()` properties; react to them in `fxOnChanges(changes)`, which receives `{ [input]: { name, oldValue, newValue } }`. Lifecycle: `fxOnInit`, `fxOnViewInit`, `fxOnChanges`, `fxOnDestroy`.
- Styles in the template are scoped by the shadow DOM; use `registerGlobalStyles(...urls)` for shared CSS.
- `@HostListener` is typed for `'click'` only and hears events from the template (it listens on the shadow root); bind other events in the template. `@ViewChild` / `#ref` are set from `fxOnViewInit` on.

## Testing

Tests run in jsdom (jest-environment-jsdom). Components render only once every component of an `@App` is defined, so the test file declares one: `@App({ declarations: [MyComponent] }) class TestApp {}` (no `bootstrap()` needed; provide services with `TestBed.configure`). Create the element with `document.createElement(selector)`, append it to `document.body`, then `await new Promise((r) => setTimeout(r))` before asserting on its `shadowRoot` (`element.controller` is the component instance); do the same after changing a property or attribute and after dispatching an `input` event, since updates are batched (a `[disabled]` button ignores `click()` until the update ran). `compileTemplate(source)` can be used directly to assert that a template throws a given `FluxError` code. A worked component and test: `examples/todo-list/` in the repository.

## Routing

- Provide it with `@App({ providers: [provideRouter(routes, { base? })] })` and put one `<router-outlet>` in the shell's template. Never add listeners for `click`/`popstate`/`hashchange` or call `history.pushState` by hand for in-app navigation: links and `injector(Router).navigate('/path')` do it.
- Routes: `{ path: 'users/:id', component: UserPage }`, `{ path: 'x', loadComponent: () => import('./x.page').then((m) => m.XPage) }` (resolve to the class, not the module), `{ path: '**', component: NotFoundPage }` last. First match wins.
- A routed component gets `:params` and query params as `@Input()`s with the same name (strings, or `undefined` when absent); react in `fxOnChanges`, since the instance is reused when only params change. Anything else is on `injector(Router).route` / `route$`.
- `#id` links work across shadow roots through the router; to find such an element yourself use `findById(id)`, not `document.getElementById`.
- Tests: `TestBed.configure({ providers: [provideRouter(routes)] })`, set the URL first with `history.replaceState(null, '', '/path')`, mock `window.scrollTo` and `Element.prototype.scrollIntoView` (jsdom lacks them), and call `injector(Router).destroy()` in `afterEach` so routers from earlier tests stop listening.
