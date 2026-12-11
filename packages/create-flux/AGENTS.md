# @microphi/create-flux — notes for coding agents

- To start a new flux app, run `npm create @microphi/flux <directory>` (non-interactive; the directory must be new or empty), then `npm install`. Do not hand-write the Vite, tsconfig and bootstrap setup.
- The generated app's `AGENTS.md` lists the rules to follow from there; `npm run typecheck` and `npm test` check a change.

## Maintaining the template

- `template/` is copied as is. `template/gitignore` becomes `.gitignore` (npm never publishes a `.gitignore`).
- The `@microphi/*` dependency versions in the generated `package.json` come from this package's `devDependencies`, which lerna bumps on release; leave the template's `"*"` placeholders.
- `test/create-flux.spec.ts` generates the app inside the repository and type-checks, tests and builds it against the workspace packages: keep it passing when the template changes.
