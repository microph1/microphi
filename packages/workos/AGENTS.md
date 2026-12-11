# @microphi/workos — notes for coding agents

WorkOS AuthKit for APIs and browser apps (framework-free, with an Angular layer), and a fake WorkOS. Full docs: [README.md](README.md).

## Rules

- ESM only, four entries: root (server), `/browser` (the AuthKit session), `/angular`, `/testing`. The root must not import Angular or the browser SDK; `/browser` must not import Angular or any UI framework.
- The browser logic lives in `AuthKitSession` (RxJS state, `fetch`); `/angular` only adapts it (signals, `HttpClient` config loader, interceptor, guards, providers). A browser behaviour change goes in the session, never in the Angular layer.
- In a non-Angular app, create one `AuthKitSession` and `await session.init()` before the router starts; use `session.fetch` (or `accessToken()`) for API calls.
- Relative imports carry `.js`: the output runs in plain Node ESM.
- No Angular decorators anywhere: the package is built by `tsc`, not ng-packagr. Provide classes with `useFactory`, write guards/interceptors as functions, use guards instead of components.
- `WorkosVerifier` throws `WorkosAuthError` with an HTTP `status`; never a framework error.
- `/testing` must stay loadable in a browser (the fake client is lazy-loaded by `AuthKitSession` when the config says `fake`) and in Node (`TestIssuer`).
- Tests never touch the network: stub `fetch` with `TestIssuer.fetch`. Angular specs start with `// @vitest-environment jsdom`, import `@angular/compiler` and init `BrowserTestingModule`; don't use `provideAuthKit()` in specs that call `init()` themselves (TestBed runs the initializer).
