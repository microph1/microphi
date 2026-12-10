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

<!-- include: packages/flux/examples/todo-list/todo.store.ts -->

`todo-list.component.ts`:

<!-- include: packages/flux/examples/todo-list/todo-list.component.ts -->

What the example relies on:

- **Initialise every property the template reads** (`todos: Todo[] = []`, `text = ''`, `note: string | undefined = undefined`). Only properties the instance owns after construction (and `@Input`s) are watched; with `useDefineForClassFields: false` a property declared without an initializer (`note?: string`) is not owned until assigned, and assigning it later does not re-render.
- **Services through `injector(Service)` in `fxOnInit` or later**, not in field initializers or the constructor: an element in the page can be created before `bootstrap()` has provided them. The component constructor receives the host element as its only argument.
- **In-place mutation** (`todo.done = !todo.done`) re-renders when it happens in a template event handler. Anywhere else assign a new reference or call `markForCheck(this)`.
- **Events** are `@Output() name = new EventEmitter<T>()`; the parent reads the value as `$event.detail`.
- **Imports**: every flux symbol (`Component`, `Input`, `Output`, `EventEmitter`, `ViewChild`, `HostListener`, `HydrateFrom`, `registerPipe`, `markForCheck`, `Changes`, the `On*` lifecycle interfaces, `Router`, `provideRouter`, `html`, `css`) comes from `@microphi/flux`; `injector`, `Injectable`, `Inject`, `TestBed` and `Mocked` from `@microphi/di`.

### A second example: parent and child

A child with `@Input`s and an `@Output`, a parent passing `[value]` down and listening to `(rated)`, a typed pipe, `@ViewChild`, `@HydrateFrom` and a property assigned from a timer (`packages/flux/examples/rating/`, also checked and tested):

<!-- include: packages/flux/examples/rating/star-rating.component.ts -->

<!-- include: packages/flux/examples/rating/rating-panel.component.ts -->

- Register pipes (`registerPipe`) at module level, before any component using them renders, and declare their types by augmenting `FluxPipes` so `flux-check` checks the arguments.
- `@ViewChild('name')` and `#name` are set once the template rendered: read them in `fxOnViewInit` or later.
- `@HydrateFrom(storage)` stores the value as JSON under the key `<ClassName>_###_<property>` (here `RatingPanel_###_rating`). The key uses the class name at run time, so a minifier that renames classes changes it between builds.
- `@HostListener(event)` is typed for `'click'` only and listens on the component's shadow root: it gets the events coming from the rendered template, not events dispatched on the host element itself. For other events bind them in the template (`(keydown)="onKey($event)"`), as `star-rating` does.

### Testing a component

`todo-list.component.spec.ts` (jest + jsdom; with vitest use `vi.fn()` / `vi.Mock`):

<!-- include: packages/flux/examples/todo-list/todo-list.component.spec.ts -->

The rules the test follows:

- Declare an `@App({ declarations: [...] })` in the test file: components wait for one before their first render. `bootstrap()` is not needed when `TestBed.configure` provides the services.
- `element.controller` is the component instance; `element.shadowRoot` holds the rendered template.
- Updates are batched: `await` a macrotask (`setTimeout`) after creating the element, after setting a property or an attribute, and after an `input` event before relying on a binding it changes (a `[disabled]` button stays disabled, and ignores `click()`, until the update ran).
- `Mocked(Class, { method: impl })` mocks methods only (every method becomes `jest.fn()` / `vi.fn()`); a service whose state the component reads should expose it through a method, or be provided with `useClass` of a small fake.
