# @microphi/flux [![npm](https://img.shields.io/npm/v/@microphi/flux)](https://www.npmjs.com/package/@microphi/flux)

> Web-component framework: `@Component`, template bindings, `fx-for` / `fx-if`

**No runtime dependencies** (peers: `@microphi/di`, `reflect-metadata`, `rxjs`).

Experimental: every component is a native custom element with its own shadow DOM, wired with decorators, with services from [`@microphi/di`](../di).

**RxJS is built in.** A property holding any Observable renders as its latest value: no async pipe, no `subscribe`, no `takeUntil`. flux subscribes while the element is in the document and unsubscribes when it is removed, so a [`@microphi/store`](../store) selection goes straight into the template:

```typescript
@Component({ selector: 'focus-timer', template: html`<time>{{ left$ | clock }}</time>` })
export class FocusTimer {
  left$: Observable<number> = EMPTY;

  fxOnInit() {
    this.left$ = injector(TimerStore).select((s) => s.left);
  }
}
```

In an event handler the property is still the Observable, so `(input)="query$.next($event.target.value)"` works. To pass the value, use `async` (`(click)="save(user$ | async)"`) or name it with `fx-let`. Details under [Template syntax](#template-syntax).

## Install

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

## Bootstrap an application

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

## Components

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

### Template syntax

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

### Type-checking templates

`flux-check -p tsconfig.json` (from [`@microphi/flux-language-service`](../flux-language-service)) type-checks the project and every template against its component class: names, members, calls, `[prop]` against the element or the child `@Input`, `$event`, `fx-for` locals, `fx-if` narrowing, and pipes declared in `FluxPipes`:

```ts
declare module '@microphi/flux' {
  interface FluxPipes {
    upper: (value: string) => string;
  }
}
```

### Rendering

A template is compiled once per component into a list of bindings. When a property is assigned, only the bindings that read it during their last evaluation are re-evaluated (reads inside getters and methods count: `{{ open.length }}` follows `tasks` when the `open` getter reads `this.tasks`), and the DOM is touched only where a value differs. Changes made in the same task are batched into one update. After an event handler runs every binding is re-evaluated, so in-place mutations from handlers (`items.push(x)`) show up; after an in-place mutation made elsewhere (a timer, a subscription, a service callback) either assign a new reference (`this.items = [...this.items, x]`) or call `markForCheck(this)`, which re-evaluates every binding in the next update. Only the component's own properties are tracked: state read from elsewhere (a service, a module variable) also needs `markForCheck(this)` when it changes. Watched are the properties the instance owns after construction (`@Input`s, and fields with an initializer under `useDefineForClassFields: false`) and every property the template reads, so a field declared without an initializer (`note?: string`) or first assigned in `fxOnInit` re-renders when assigned later. A property that only a getter or method reads, and the template never names, is watched only if it has an initializer.

### Decorators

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

### Lifecycle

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

### Prerendering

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
## Routing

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

## Devtools (development only)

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
