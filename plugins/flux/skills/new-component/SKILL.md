---
name: new-component
description: Scaffold a new @microphi/flux component with its jsdom test, then type-check it with flux-check.
argument-hint: <selector> [what it should do]
disable-model-invocation: true
---

Create a new @microphi/flux component. Arguments: `$ARGUMENTS` (the first word is the custom element selector, which must contain a dash; the rest, if any, describes what the component does).

1. Load the `flux` skill's rules (this plugin's `flux` skill) and follow them.
2. Find where the project keeps components (look for existing `@Component` files and their naming, e.g. `*.component.ts`) and the `@App({ declarations })` class. If the flux MCP server's `scaffold_component` tool is available, you may start from its output.
3. Write `<name>.component.ts`: a class named after the selector in PascalCase, `@Component({ selector, style: css\`...\`, template: html\`...\` })`, every template property initialised, `@Input`s with defaults, `@Output() x = new EventEmitter<T>()` for events, services through `injector()` in `fxOnInit`.
4. Write `<name>.component.spec.ts` next to it with the project's runner (jest or vitest): an `@App({ declarations: [...] })` in the file, `TestBed.configure` for services (`Mocked` for doubles), create and append the element, settle with `await new Promise((r) => setTimeout(r))`, assert on `element.shadowRoot`. Cover rendering, each input, each output and each event handler.
5. Add the class to `@App({ declarations })`.
6. Run `flux-check -p tsconfig.json` (or the project's `check` script) and the new test; fix until both pass. Report the files created and the results.
