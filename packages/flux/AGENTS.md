# @microphi/flux — notes for coding agents

Experimental web-component framework. Full docs: [README.md](README.md); every error code: [ERRORS.md](ERRORS.md).

## Rules

- It is **not Angular**: no modules, no `*ngIf`/`@if`, no zones. Repeat and toggle an element with attributes on the element itself: `<li fx-for="user of users; track user.id">`, `<p fx-if="cond">` followed by `<p fx-else>`. Inside a row, `user` and `index` are locals and the component's own properties stay reachable.
- Requires `"experimentalDecorators": true`; components are resolved through `@microphi/di`.
- A component is `@Component({ selector, template })` on a class; the selector must contain a dash (custom element rule). List every component in `@App({ declarations })`.
- Template syntax: `{{ expr }}` (also in attribute values), `{{ value | pipe:arg }}` (pipes via `registerPipe`), `[prop]="expr"`, `[attr.x]`, `[class.x]`, `[style.x]`, `(event)="handler(item, $event)"`, `#ref`. `[[x]]` no longer exists (`FLUX011`): `[x]` sets a child's `@Input` directly, objects included.
- Run `flux-check -p tsconfig.json` (`@microphi/flux-language-service`) to type-check templates; declare pipe types by augmenting `FluxPipes`.
- Expressions are a JavaScript subset parsed by flux (no `eval`): no arrow functions, `new`, template literals, `typeof` or regex literals. Move anything more complex into a component method or getter. `__proto__`, `constructor` and `prototype` are rejected (`FLUX004`).
- Re-rendering follows property assignment, tracked through getters and methods too: `this.items = [...this.items, x]` updates every binding that read `items`; `this.items.push(x)` shows up by itself only inside a template event handler. Anywhere else (timer, subscription, service callback) call `markForCheck(this)` after mutating in place. State outside the component (a service) is not tracked either.
- Events are `@Output() name = new EventEmitter<T>()`, emitted with `this.name.emit(value)`; never dispatch `CustomEvent`s on the host by hand, or flux-check cannot type them. A parent listens with `(name)="handler($event.detail)"`.
- Inputs are `@Input()` properties; react to them in `fxOnChanges(changes)`, which receives `{ [input]: { name, oldValue, newValue } }`. Lifecycle: `fxOnInit`, `fxOnViewInit`, `fxOnChanges`, `fxOnDestroy`.
- Styles in the template are scoped by the shadow DOM; use `registerGlobalStyles(...urls)` for shared CSS.

## Testing

Tests run in jsdom (jest-environment-jsdom): create the element with `document.createElement(selector)`, append it to `document.body`, then `await new Promise((r) => setTimeout(r))` before asserting on its `shadowRoot`; do the same after changing a property, since updates are batched in a microtask. `compileTemplate(source)` can be used directly to assert that a template throws a given `FluxError` code.

## Prerendering

- `@microphi/flux/lib/ssr` exports `enableHydrationMarkers()`, `whenSettled(root)` and `serializeChildrenWithShadowRoots(root)`: render in a server DOM (happy-dom) with the markers on, wait, serialize to Declarative Shadow DOM. Never import it from client code.
- To adopt that markup on the client, call `enableHydration()` from `@microphi/flux/lib/hydrate` before `bootstrap`; without it a prerendered component replaces its content. Prerender with the same component build the client runs, or the components re-render and warn `FLUX017`.
- Components must import and mount without a browser: guard `window`/`navigator`/`location` use in `fxOnViewInit` and handlers, not at module level. A timer started in `fxOnInit` that changes the markup makes `whenSettled` throw `FLUX016`.
- `[value]`, `[checked]` and other property bindings are not in the HTML; only attributes and text are.
## Routing

- Provide it with `@App({ providers: [provideRouter(routes, { base? })] })` and put one `<router-outlet>` in the shell's template. Never add listeners for `click`/`popstate`/`hashchange` or call `history.pushState` by hand for in-app navigation: links and `injector(Router).navigate('/path')` do it.
- Routes: `{ path: 'users/:id', component: UserPage }`, `{ path: 'x', loadComponent: () => import('./x.page').then((m) => m.XPage) }` (resolve to the class, not the module), `{ path: '**', component: NotFoundPage }` last. First match wins.
- A routed component gets `:params` and query params as `@Input()`s with the same name (strings, or `undefined` when absent); react in `fxOnChanges`, since the instance is reused when only params change. Anything else is on `injector(Router).route` / `route$`.
- `#id` links work across shadow roots through the router; to find such an element yourself use `findById(id)`, not `document.getElementById`.
- Tests: `TestBed.configure({ providers: [provideRouter(routes)] })`, set the URL first with `history.replaceState(null, '', '/path')`, mock `window.scrollTo` and `Element.prototype.scrollIntoView` (jsdom lacks them), and call `injector(Router).destroy()` in `afterEach` so routers from earlier tests stop listening.
