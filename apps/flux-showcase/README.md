# flux showcase

The developer-facing site for [`@microphi/flux`](../../packages/flux), itself a flux app (synthwave in the rain: the palette of the other projects, with a neon-noir bend). It is routed with the flux router: `flux-site` is the shell (nav, `<router-outlet>`, footer), `/` shows `site-home`, `/router` and `/router/:name` lazy-load `site-router` (its own chunk; params and query arrive as inputs), anything else shows `site-not-found`. In-page links (`/#size`, the hero's `#demo`) reach sections inside shadow roots through the router. The home page sections, each a flux component:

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

`npm run e2e` runs the Playwright tests in `e2e/` against a dev server on port 5318 (started for you; `E2E_PORT=5338 npm run e2e` picks another port, e.g. when another checkout already serves 5318, which would otherwise be reused); the first time, install the browser with `npx playwright install chromium`. They drive the page clock, so timer-based behaviour (the dependency-tracking panel) is tested without waiting.

## Playground

`/playground` (a lazy route) compiles the visitor's TypeScript in the page with TypeScript's `transpileModule` (loaded on first visit, its own ~920 KB gzip chunk) and runs it in `preview.html`, an iframe reloaded on every run so custom elements can be defined again. Only `preview.html` allows `blob:` scripts in its CSP; imports of `@microphi/flux`, `@microphi/di`, `rxjs` and `rxjs/operators` are rewritten to the modules the preview provides, anything else is refused.

## Embeddable element

`src/elements/task-composer.ts` builds to a stable URL, `/elements/task-composer.js`: one module script and a `<task-composer>` tag work on any page (see `try/task-composer.html`). Loading it from another origin needs the host to send `Access-Control-Allow-Origin` for `/elements/` and `/assets/`, as module scripts are fetched with CORS.
