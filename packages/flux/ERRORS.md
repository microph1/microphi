# @microphi/flux errors

Every error flux throws is a `FluxError`: `error.code` is one of the codes below, and the message starts with the code and ends with a link here.

The same catalog ships as JSON in the package, `@microphi/flux/errors.json` (`{ errors: [{ code, title, status, cause, fix, docs }] }`), generated from this file by `npm run build:errors`.

## FLUX001

**No longer thrown since the compiled renderer:** a call to a missing method is now `FLUX005`.

**An event binding calls a method that does not exist.**

`(click)="save()"` looks `save` up on the component's controller, then on its parent controller (inside `fx-for`).

Fix: check the method name in the template and that it is a method of the component class.

## FLUX002

**No longer thrown since the compiled renderer:** `[[property]]` was removed, see `FLUX011`.

**A `[[property]]` binding targets an element with no controller.**

`[[prop]]` sets an input on a child component; the child element exists but its component was never registered, so it has no controller.

Fix: import the child component (its module must run, so its `@Component` registers the custom element) before the parent renders.

## FLUX003

**A template expression does not parse.**

Every binding (`{{ }}`, `[prop]`, `[[input]]`, `(event)`) is parsed by flux's own expression parser, which supports a subset of JavaScript: literals, array/object literals, names, `a.b`, `a?.b`, `a[k]`, calls, `! - +`, arithmetic, comparisons, `&& || ??`, `c ? a : b`, assignment and pipes (`value | name:arg`). The message gives the column of the problem.

Fix: rewrite the expression within that subset; move anything more complex into a component method or getter.

## FLUX004

**A template expression accesses `__proto__`, `constructor` or `prototype`.**

Those properties lead from any value to `Function`, i.e. to running arbitrary code, so templates may not reach them.

Fix: expose the value you need through a component property or method.

## FLUX005

**A template expression calls something that is not a function.**

`save()` was looked up (locals first, then the component) and the value found is not a function, often because of a typo or a missing method.

Fix: check the name in the template and declare the method on the component.

## FLUX006

**A template expression uses a pipe that is not registered.**

`{{ value | currency }}` looks `currency` up among the pipes registered with `registerPipe` when the expression runs.

Fix: call `registerPipe('currency', fn)` before the component renders.

## FLUX007

**A template expression assigns through `null` or `undefined`.**

`(click)="form.name = 'x'"` needs `form` to be an object when the handler runs.

Fix: initialise the object in the component (e.g. `form = { name: '' }`).

## FLUX008

**An `fx-else` element does not follow an `fx-if` element.**

`fx-else` belongs to the `fx-if` element immediately before it; only whitespace and comments may sit between them.

Fix: move the `fx-else` element right after its `fx-if` element.

## FLUX009

**An `fx-for` attribute is not valid.**

The syntax is `fx-for="item of items"`, optionally followed by `; track <expression>`.

Fix: e.g. `fx-for="user of users; track user.id"`.

## FLUX010

**An `fx-for` list produced the same track key twice.**

Rows are keyed by the `track` expression, or by the item itself when there is none, so equal items (`[1, 1]`) or equal ids collide. Only the first row for a key is rendered; this is reported with `console.error`, not thrown.

Fix: add `; track item.id` (or another property unique per row).

## FLUX011

**A template uses the removed `[[input]]` syntax.**

`[input]="expr"` now sets a child component's `@Input` directly, with the value as is (objects included), so `[[input]]` is no longer needed.

Fix: replace `[[input]]="expr"` with `[input]="expr"`.

## FLUX012

**A component's `templateUrl` could not be loaded.**

The fetch failed or returned a non-2xx status; the component renders empty. Reported with `console.error`, not thrown.

Fix: check the URL and that the server serves the file.

## FLUX013

**`markForCheck()` was given something that is not a flux component.**

It schedules an update of the component instance it receives, so it needs the instance a `@Component` class created (the element's `controller`).

Fix: call `markForCheck(this)` from inside the component, or pass `element.controller`.

## FLUX014

**An `@Output()` EventEmitter emitted before its component had an element.**

The emitter dispatches on the component's host element, which it receives once the element is created; the constructor runs before that.

Fix: emit from event handlers, lifecycle hooks (`fxOnInit` and later) or asynchronous code, not from the constructor.

## FLUX015

**An `@Output()` property is not an EventEmitter.**

`@Output()` marks an event of the component; flux connects the property's EventEmitter to the host element when the element is created.

Fix: initialise it: `@Output() changed = new EventEmitter<T>();`.

## FLUX016

**`whenSettled` timed out: the prerendered markup never stopped changing.**

Prerendering waits until the markup, shadow roots included, is the same across consecutive checks. A component that changes its own state on a timer (a clock started in `fxOnInit`, an animation loop) keeps it changing.

Fix: start timers in `fxOnViewInit` and skip them when there is no browser to show them, or render the component on the client only; raise `timeout` if the page is just slow to render.

## FLUX017

**A prerendered component's markup does not match its template (a warning).**

With hydration enabled (`enableHydration()` from `@microphi/flux/lib/hydrate`), a component adopts the nodes the server rendered into its declarative shadow root. Its template must produce the same elements, text and comments in the same order; when they differ the component is rendered again from scratch, which works but restarts what the adoption preserves (CSS animations, focus, scroll). Rows and branches that differ because the data differs are replaced quietly and do not warn.

Fix: prerender with the same build of the components the client runs, and call `enableHydrationMarkers()` (from `@microphi/flux/lib/ssr`) on the server before rendering.
## FLUX020

**A route definition is invalid.**

Each route needs a string `path` and exactly one of `component` and `loadComponent`. In the path, `**` may only be the last segment, and each `:param` must be named like a property (`:id`, `:postId`) and appear once.

Fix: e.g. `{ path: 'users/:id', component: UserPage }`, `{ path: 'docs/**', loadComponent: () => import('./docs.page').then((m) => m.DocsPage) }`.

## FLUX021

**A route's component is not a flux component.**

The router creates the routed component by its `@Component` selector, so the class must be decorated with `@Component`. For a route given `component`, this is thrown by `provideRouter`; for `loadComponent`, it is reported with `console.error` when the route is visited, and the outlet stays empty.

Fix: route to the `@Component` class; make `loadComponent` resolve to the class itself, not the module: `() => import('./docs.page').then((m) => m.DocsPage)`.

## FLUX022

**No route matches the URL.**

The routes are tried in order and none matched the path (relative to the base). The outlet is emptied. Reported with `console.error`, not thrown.

Fix: add a route for the path, or a catch-all `{ path: '**', component: NotFoundPage }` as the last route.

## FLUX023

**A route's `loadComponent()` failed.**

The promise it returned rejected, typically because the chunk could not be downloaded. The outlet is emptied and the next visit to the route calls `loadComponent()` again. Reported with `console.error`, not thrown.

Fix: check the `import()` path and that the server serves the chunk.

## FLUX024

**`router.navigate()` was given a URL outside the app.**

`navigate()` takes an app path (`/users/42`, relative to the base), `#fragment`, `?query`, or an absolute URL on the same origin under the base; anything else is another page or site.

Fix: use `location.assign(url)` to leave the app, or pass the path within the app.

## FLUX025

**A second `<router-outlet>` was connected.**

The router shows one routed component in one outlet; nested routes and named outlets are not supported yet.

Fix: keep a single `<router-outlet>`, usually in the app's shell component.

## FLUX026

**A route's `canActivate` is not a list of functions.**

Thrown when the router is created. `canActivate` takes guard functions, checked in order: `canActivate: [authGuard]`, not `canActivate: authGuard` or a class.

Fix: pass an array of functions `(route: ActivatedRoute) => boolean | string | Promise<...> | Observable<...>`.

## FLUX027

**A route guard threw.**

A `canActivate` guard threw, rejected, or its Observable errored. The navigation is cancelled as if the guard returned `false`. Reported with `console.error`, not thrown.

Fix: handle the failure in the guard and return `false` or a redirect path such as `'/login'`.

## FLUX028

**Route guards redirected too many times in a row.**

Guards redirected 10 navigations in a row, typically a guard on the redirect target that redirects back (`/login` guarded by the guard that sends to `/login`). The router stops there and reports it with `console.error`.

Fix: let the redirect target through, e.g. leave `canActivate` off the login route.

## FLUX030

**A devtools call names no component on the page.**

`__flux.inspect()`, `element()` and `highlight()` take a component's id (its `fxId`), its selector, a CSS selector matched inside shadow roots, or an element; none of them matched a connected flux component.

Fix: list what is there with `__flux.tree()` or `__flux.find(selector)` and pass an `id` from it; ids change when an element is recreated (e.g. an `fx-for` row whose key changed, a route change).

## FLUX031

**An `fx-let` attribute is not valid.**

The syntax is `fx-let="name = expression"`, several separated by `;`; each name is a plain identifier and each expression is a template expression (pipes included).

Fix: e.g. `fx-let="user = user$; count = items.length"`.

## FLUX032

**`destroyed()` or `takeUntilDestroyed()` was given something that is not a flux component.**

They end with the life of a `@Component` instance, so they need that instance; called with another object (a service, a plain class, `undefined`) there is no life to end and the subscription would never complete.

Fix: pass the component itself, usually `takeUntilDestroyed(this)` inside a `@Component` class; a service should complete its streams itself.
