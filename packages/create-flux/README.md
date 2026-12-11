# @microphi/create-flux

Start a [@microphi/flux](../flux) app:

```sh
npm create @microphi/flux my-app
cd my-app
npm install
npm run dev
```

What you get:

- `@App` with a router (`/` and `/about`) and a shell with `<router-outlet>`
- a [`@microphi/store`](../store) store, selected into a component as an Observable property (no subscribe, no cleanup)
- vitest + jsdom tests: the store's reducers and effects called directly, and a component test against its shadow root
- `tsc --noEmit` before every build, and an `index.html` with a strict Content-Security-Policy (no `unsafe-eval`: flux templates compile without it)
- an `AGENTS.md` pointing coding agents at the installed packages' own rules

The `@microphi/*` versions are the ones this release was tested with. The template is generated, type-checked, tested and built on every pull request.
