# @microphi/countly-web — notes for coding agents

Class-based Countly Web SDK. Full docs: [README.md](README.md).

## Rules

- The core (`@microphi/countly-web`) imports no feature. Features live on their own subpaths (`/sessions`, `/events`, `/views`, `/users`, `/consent`, `/otel`); a new one needs a subpath in `package.json` `exports`, an entry in `scripts/size.mjs` (budget = measured + 10%) and a marker in `scripts/treeshake.mjs`.
- A feature extends `Feature<Options>` with `static override readonly id` (also its storage namespace and consent gate) and `static requires` if it needs others. Register interceptors and signal handlers in the constructor; touch the DOM only in `start()` and undo it in `stop()`.
- Use the protected helpers (`addEvent`, `enqueue`, `flush`, `storage`, `exclusive`, `on`/`emit`), always with the feature's gate (`'events'`, `'views'`, ...). Never `fetch` or write `localStorage` directly.
- Config and options are camelCase (`appKey`, `cookieTimeout`). Validate and truncate input like the reference SDK (keys 128, values 256); warn and ignore bad input, do not throw to the page.
- Users call `countly.get(Class)`; it throws if the class was not listed. Options are `[Class, options]`.
- Anything that talks to the page (history, listeners) must be restored in `stop()`.
- Modern browsers only: no polyfills, no legacy global, no `Countly.q`.

## Testing

- Unit specs sit beside the code (`*.spec.ts`, vitest). Use `installBrowser()` from `src/testing/fake-browser.ts` (one fake tab: storage, Web Locks, page events, a recording `fetch`; pass the same `MemStorage` to model several tabs) with `vi.useFakeTimers`; never wait on real time. Assert on `b.sent`, `b.events()`.
- `npm run test:browser` runs the Playwright suite in `tests/browser` against `tests/server.mjs` (fake `/i`); build first. Pages load features by id from `/lib/features/<id>.js`.

## Otel (`/otel`)

- Never import an `@opentelemetry/*` package: the exporters are duck-typed and the enum values inlined. Telemetry goes out only through `enqueueJson` (the core's persisted queue); never `fetch` to `/v2/v1/*` directly.
- The wire contract is the Countly APM plugin's: OTLP/HTTP JSON, ids as lowercase hex, times as unix-nano decimal strings, ints as `intValue` strings, `X-Countly-App-Key` header (added at send time, never stored in the queue), `device.id` as the resource attribute of the device, route spans named `route_change` with `url.path`.
- Every `fetch`/XHR/history/listener patch must be undone in `stop()` (and only if still on top), and must skip the SDK's own requests (`isOwn`). Gate every record with `core.allowed(gate)` at record time and again when a batch is queued; with no consent a span is non-recording and gets no `traceparent`.
- `span()` runs the caller's code, so it is listed in `static unguarded`; no other method may throw into the page. The log method is `logRecord` because `log` is the feature's own logger.
- A feature reads another's data from its storage (`session.id` comes from the Sessions state), never by importing its class, so the bundles stay independent.
