# @microphi/flux — notes for coding agents

Experimental web-component framework. Full docs: [README.md](README.md); every error code: [ERRORS.md](ERRORS.md), also as JSON in `errors.json` (`code`, `title`, `status`, `cause`, `fix`, `docs`): look a `FLUXnnn` code up there before guessing a fix.

## Rules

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

## Testing

Tests run in jsdom (jest-environment-jsdom). Components render only once every component of an `@App` is defined, so the test file declares one: `@App({ declarations: [MyComponent] }) class TestApp {}` (no `bootstrap()` needed; provide services with `TestBed.configure`). Create the element with `document.createElement(selector)`, append it to `document.body`, then `await new Promise((r) => setTimeout(r))` before asserting on its `shadowRoot` (`element.controller` is the component instance); do the same after changing a property or attribute and after dispatching an `input` event, since updates are batched (a `[disabled]` button ignores `click()` until the update ran). `compileTemplate(source)` can be used directly to assert that a template throws a given `FluxError` code. A worked component and test: `examples/todo-list/` in the repository. `@App` declares components through a wrapping subclass: `element.controller instanceof MyComponent` is false, so find elements by selector and use the controller by duck typing.

## Prerendering

- `@microphi/flux/lib/ssr` exports `enableHydrationMarkers()`, `whenSettled(root)` and `serializeChildrenWithShadowRoots(root)`: render in a server DOM (happy-dom) with the markers on, wait, serialize to Declarative Shadow DOM. Never import it from client code.
- To adopt that markup on the client, call `enableHydration()` from `@microphi/flux/lib/hydrate` before `bootstrap`; without it a prerendered component replaces its content. Prerender with the same component build the client runs, or the components re-render and warn `FLUX017`.
- Components must import and mount without a browser: guard `window`/`navigator`/`location` use in `fxOnViewInit` and handlers, not at module level. A timer started in `fxOnInit` that changes the markup makes `whenSettled` throw `FLUX016`.
- `[value]`, `[checked]` and other property bindings are not in the HTML; only attributes and text are.
## Routing

- Provide it with `@App({ providers: [provideRouter(routes, { base? })] })` and put one `<router-outlet>` in the shell's template. Never add listeners for `click`/`popstate`/`hashchange` or call `history.pushState` by hand for in-app navigation: links and `injector(Router).navigate('/path')` do it.
- Routes: `{ path: 'users/:id', component: UserPage }`, `{ path: 'x', loadComponent: () => import('./x.page').then((m) => m.XPage) }` (resolve to the class, not the module), `{ path: '**', component: NotFoundPage }` last. First match wins.
- Guards: put access checks in `canActivate: [guard]` on the route, never in a shell that watches `route$` and redirects (the page would already be routed and initialised). A guard returns `true`, `false` or a redirect path (`'/login'`), directly, as a Promise or as an Observable; it may call `injector(Service)`. Leave the guard off its redirect target, or guards loop (`FLUX028`).
- A routed component gets `:params` and query params as `@Input()`s with the same name (strings, or `undefined` when absent); react in `fxOnChanges`, since the instance is reused when only params change. Anything else is on `injector(Router).route` / `route$`.
- `#id` links work across shadow roots through the router; to find such an element yourself use `findById(id)`, not `document.getElementById`.
- Tests: `TestBed.configure({ providers: [provideRouter(routes)] })`, set the URL first with `history.replaceState(null, '', '/path')`, mock `window.scrollTo` and `Element.prototype.scrollIntoView` (jsdom lacks them), and call `injector(Router).destroy()` in `afterEach` so routers from earlier tests stop listening.

## Debugging a running app (devtools)

- Enable it in development only, before bootstrap: `import { enableDevtools } from '@microphi/flux/lib/devtools'; if (import.meta.env.DEV) enableDevtools();`. Never enable it unconditionally in production code.
- In a browser you drive (Playwright, DevTools MCP), use `window.__flux` through `page.evaluate` instead of walking shadow roots by hand; every call returns JSON. Start with `__flux.help()` and `__flux.tree()`, then `__flux.inspect('selector-or-id')`.
- "Why didn't it update?": `inspect(x).bindings` gives each binding's `dependsOn` and `stale`. A stale binding means state changed without an assignment it depends on: assign a new value (`this.items = [...this.items, x]`) or call `markForCheck(this)`; do not add manual DOM updates. `updates({ since: __flux.clear() })` around an action shows which components re-rendered and why.
- After an action, check `__flux.errors()` rather than scraping the console: entries carry the `FLUX0xx` code, the component and the template binding. Look the code up in ERRORS.md.
- `__flux.element(x).controller` reaches the instance for a quick experiment in the page; fix the code afterwards, the change does not persist.
- `FLUX030` means the target matched no component: re-read ids from `tree()`, they change when elements are recreated.
