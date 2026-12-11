# flux app

A [@microphi/flux](https://www.microphi.io) app: native custom elements, a router, and state in [@microphi/store](https://www.microphi.io/stack/store).

```sh
npm run dev        # http://localhost:5173
npm test           # vitest + jsdom
npm run build      # type-check, then build into dist/
```

| File | |
|---|---|
| `src/main.ts` | the `@App`: components, services and routes, then `bootstrap` |
| `src/app-shell.component.ts` | navigation and `<router-outlet>` |
| `src/home-page.component.ts` | a store selection rendered straight from an Observable property |
| `src/counter.store.ts` | effects and reducers; `counter.store.spec.ts` tests them by calling them |
| `src/home-page.component.spec.ts` | a component test: create the element, click, read its shadow root |

The production build is static: serve `dist/` from any host that falls back to `index.html` for unknown paths, so routes like `/about` load on refresh.

Docs: https://www.microphi.io · rules for coding agents: `node_modules/@microphi/flux/AGENTS.md`.
