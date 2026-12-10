# flux showcase

A small task board with a focus timer, built with [`@microphi/flux`](../../packages/flux) to show what the framework does:

- compiled templates: each second only the bindings that read `now$` re-run (the clock, the "ago" labels)
- keyed `fx-for` rows (`track task.id`) moved with `moveBefore`: a row being renamed keeps its focus while it moves
- `fx-if` / `fx-else`, `[prop]` objects passed to child components, `@Output()` events (`(taskMove)="move(task, $event.detail)"`, typed by flux-check), pipes with arguments
- `markForCheck(this)` for state mutated in a `setInterval`
- `@HydrateFrom(localStorage)` for tasks, filter and completed sessions
- a CSP without `unsafe-eval`: templates compile without `eval`

It runs on the flux and di sources, so changes to the library show up live.

```sh
cd apps/flux-showcase
npx vite            # dev server
npx vite build      # production build into dist/
```

`npm run check` runs `flux-check`: the project and every template, type-checked. It uses the built declarations: run `npm run build` in `packages/flux`, `packages/di` and `packages/flux-language-service` first.

`npm run e2e` runs the Playwright tests in `e2e/` against a dev server on port 5318 (started for you); the first time, install the browser with `npx playwright install chromium`. They drive the page clock, so timer-based behaviour (the dependency-tracking panel) is tested without waiting.
