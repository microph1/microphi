# @microphi/flux-language-service

> Type-checking for [`@microphi/flux`](../flux) templates

## `flux-check`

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

### Components from libraries

A published package ships only `.d.ts` files, where the `@Component` decorators (selector, inputs, outputs) are gone. A component library therefore ships a manifest of its exported components, and `flux-check` reads the manifests of the packages a project uses, so their elements are checked like the project's own: inputs typed, `$event.detail` typed from the `@Output`, and an output preferred over a DOM event of the same name (`(toggle)` on `<fx-switch>` is the switch's, not the popover `ToggleEvent`).

In the library, write the manifest after the build and point `package.json` at it:

```json
{
  "fluxComponents": "flux-components.json",
  "files": ["lib", "flux-components.json"],
  "scripts": { "build": "tsc -p tsconfig.build.json && flux-check -p tsconfig.build.json --manifest flux-components.json" }
}
```

The manifest lists each exported component with a selector: `{ selector, name, inputs, outputs }`, imported from the package name. A project's own component wins over a library's with the same selector. [`@microphi/flux-ui`](../flux-ui) ships one.

## Editor plugin (early experiment)

`src/index.ts` is a tsserver plugin loaded through [typescript-template-language-service-decorator](https://github.com/microsoft/typescript-template-language-service-decorator); it does not report anything yet. The plan is to serve the same diagnostics in the editor.

Register it in the `tsconfig.json` of a flux project:

```json
{
  "compilerOptions": {
    "plugins": [{ "name": "@microphi/flux-language-service" }]
  }
}
```

In VS Code select **TypeScript: Select TypeScript Version → Use Workspace Version**, then restart the TS server. Plugin output goes to the TS server log, prefixed with `[@flux]`; `.vscode/launch.json` attaches a debugger to the running TS server.
