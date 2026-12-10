# flux showcase

The developer-facing site for [`@microphi/flux`](../../packages/flux), itself a flux app (synthwave in the rain: the palette of the other projects, with a neon-noir bend). Sections, each a flux component:

- `site-hero`: the pitch, with sizes quoted from the measured data
- `site-elements`: native custom elements, with a live readout of the custom elements on the page and usage from HTML, React and Vue
- `site-features`: what comes in the box
- `size-chart`: the same counter app in nine frameworks, by gzip, brotli or minified size
- `flux-tasks`: the live demo described below

The size data lives in `src/data/footprints.json` and is produced by `node scripts/measure-footprints.mjs <samples>` from the production builds of the samples in `/opt/dev/frontend_footprints_experiments` (one app per framework, current versions; build each first). The script records versions and the measurement date; the chart's fine print states the method. Fonts (Michroma, Chakra Petch, JetBrains Mono; SIL OFL) are self-hosted in `public/fonts`, as the page CSP only allows same-origin resources.

The demo is a small task board with a focus timer, showing what the framework does:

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
