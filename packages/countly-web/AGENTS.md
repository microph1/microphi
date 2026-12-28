# @microphi/countly-web — notes for coding agents

Class-based Countly Web SDK (private). Full docs: [README.md](README.md).

## Rules

- The core (`@microphi/countly-web`) imports no feature. Features live on their own subpaths (`/sessions`, `/events`, `/views`, `/users`, `/consent`); a new one needs a subpath in `package.json` `exports`, an entry in `scripts/size.mjs` (budget = measured + 10%) and a marker in `scripts/treeshake.mjs`.
- A feature extends `Feature<Options>` with `static override readonly id` (also its storage namespace and consent gate) and `static requires` if it needs others. Register interceptors and signal handlers in the constructor; touch the DOM only in `start()` and undo it in `stop()`.
- Use the protected helpers (`addEvent`, `enqueue`, `flush`, `storage`, `exclusive`, `on`/`emit`), always with the feature's gate (`'events'`, `'views'`, ...). Never `fetch` or write `localStorage` directly.
- Config and options are camelCase (`appKey`, `cookieTimeout`). Validate and truncate input like the reference SDK (keys 128, values 256); warn and ignore bad input, do not throw to the page.
- Users call `countly.get(Class)`; it throws if the class was not listed. Options are `[Class, options]`.
- Anything that talks to the page (history, listeners) must be restored in `stop()`.
- Modern browsers only: no polyfills, no legacy global, no `Countly.q`.

## Testing

- Unit specs sit beside the code (`*.spec.ts`, vitest). Use `installBrowser()` from `src/testing/fake-browser.ts` (one fake tab: storage, Web Locks, page events, a recording `fetch`; pass the same `MemStorage` to model several tabs) with `vi.useFakeTimers`; never wait on real time. Assert on `b.sent`, `b.events()`.
- `npm run test:browser` runs the Playwright suite in `tests/browser` against `tests/server.mjs` (fake `/i`); build first. Pages load features by id from `/lib/features/<id>.js`.
