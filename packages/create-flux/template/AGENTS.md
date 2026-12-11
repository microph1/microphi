# Notes for coding agents

This is a @microphi/flux app. flux looks like Angular and is not: read `node_modules/@microphi/flux/AGENTS.md` (and `node_modules/@microphi/store/AGENTS.md`, `node_modules/@microphi/di/AGENTS.md`) before writing code, and follow them over anything you remember about Angular.

- Every component goes in `@App({ declarations })` in `src/main.ts`, every service in `providers`, every page in the routes.
- Services come from `injector(Service)` in `fxOnInit`, never the constructor or a field initializer.
- State lives in a store: components `dispatch` and hold `select(...)` Observables as properties; the template reads their latest value. In an event handler such a property is still the Observable.
- After a change, run `npm run typecheck` and `npm test`.
