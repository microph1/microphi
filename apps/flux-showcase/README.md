# flux showcase

A small task board with a focus timer, built with [`@microphi/flux`](../../packages/flux) to show what the framework does:

- compiled templates: each second only the bindings that read `now$` re-run (the clock, the "ago" labels)
- keyed `fx-for` rows (`track task.id`) moved with `moveBefore`: a row being renamed keeps its focus while it moves
- `fx-if` / `fx-else`, `[prop]` objects passed to child components, camelCase custom events (`(taskToggle)`), pipes with arguments
- `markForCheck(this)` for state mutated in a `setInterval`
- `@HydrateFrom(localStorage)` for tasks, filter and completed sessions
- a CSP without `unsafe-eval`: templates compile without `eval`

It runs on the flux and di sources, so changes to the library show up live.

```sh
cd apps/flux-showcase
npx vite            # dev server
npx vite build      # production build into dist/
```

Type-checking (`npx tsc -p tsconfig.json`) uses the built declarations: run `npm run build` in `packages/flux` and `packages/di` first.
