[![CI](https://github.com/microph1/microphi/actions/workflows/main.yml/badge.svg)](https://github.com/microph1/microphi/actions/workflows/main.yml) [![lerna--lite](https://img.shields.io/badge/maintained%20with-lerna--lite-e137ff)](https://github.com/lerna-lite/lerna-lite)

# Microphi

Monorepo for the microphi (μφ) project: small, decorator-driven TypeScript libraries.

## Packages

| Package | | Description |
|---|---|---|
| [`@microphi/di`](packages/di) | [![npm](https://img.shields.io/npm/v/@microphi/di)](https://www.npmjs.com/package/@microphi/di) | Handcrafted DI container: `@Injectable`, `@Inject`, `@DI`, aspects (`@Before`, `@After`, `@Cache`) and a `TestBed` |
| [`@microphi/endpoint`](packages/endpoint) | [![npm](https://img.shields.io/npm/v/@microphi/endpoint)](https://www.npmjs.com/package/@microphi/endpoint) | API endpoint decorators (`@Endpoint`, `@Lambda`, `@Body`, `@Path`) served on AWS Lambda, Express, Cloudflare Workers or as MCP tools, with Standard Schema validation (formerly `@microgamma/apigator`) |
| [`@microphi/store`](packages/store) | [![npm](https://img.shields.io/npm/v/@microphi/store)](https://www.npmjs.com/package/@microphi/store) | Pure RxJS state manager driven by `@Effect` / `@Reduce` decorators |
| [`@microphi/flux`](packages/flux) | [![npm](https://img.shields.io/npm/v/@microphi/flux)](https://www.npmjs.com/package/@microphi/flux) | Web-component framework: `@Component`, template bindings, `fx-for` / `fx-if` |
| [`@microphi/flux-ui`](packages/flux-ui) | [![npm](https://img.shields.io/npm/v/@microphi/flux-ui)](https://www.npmjs.com/package/@microphi/flux-ui) | UI components for flux: dialogs, popover menus, sheets, keyboard shortcuts, switch, pager, shelf, drag reordering |
| [`@microphi/flux-language-service`](packages/flux-language-service) | [![npm](https://img.shields.io/npm/v/@microphi/flux-language-service)](https://www.npmjs.com/package/@microphi/flux-language-service) | `flux-check`: type-checks flux templates against their components, and a TypeScript language service plugin |
| [`@microphi/countly-web`](packages/countly-web) | [![npm](https://img.shields.io/npm/v/@microphi/countly-web)](https://www.npmjs.com/package/@microphi/countly-web) | Class-based, modular Countly Web SDK for modern browsers: import only the features you use |
| [`@microphi/styles`](packages/styles) | [![npm](https://img.shields.io/npm/v/@microphi/styles)](https://www.npmjs.com/package/@microphi/styles) | Flex-first SCSS utilities |
| [`@microphi/json-db`](packages/json-db) | [![npm](https://img.shields.io/npm/v/@microphi/json-db)](https://www.npmjs.com/package/@microphi/json-db) | Small file-based JSON database with full-text search ([minisearch](https://github.com/lucaong/minisearch)) |
| [`@microphi/sql`](packages/sql) | [![npm](https://img.shields.io/npm/v/@microphi/sql)](https://www.npmjs.com/package/@microphi/sql) | Decorator-driven SQLite storage (`@Entity`, `@Column`, `@PrimaryKey`) over `node:sqlite` or Cloudflare D1 |
| [`@microphi/workos`](packages/workos) | [![npm](https://img.shields.io/npm/v/@microphi/workos)](https://www.npmjs.com/package/@microphi/workos) | WorkOS AuthKit for APIs and browser apps: verify access tokens, a framework-free browser session with an Angular layer, and a fake WorkOS for tests and local dev |
| [`@microphi/list`](packages/list) | [![npm](https://img.shields.io/npm/v/@microphi/list)](https://www.npmjs.com/package/@microphi/list) | List with array ordering and direct lookup by id (Map + id array) |
| [`@microphi/debug`](packages/debug) | [![npm](https://img.shields.io/npm/v/@microphi/debug)](https://www.npmjs.com/package/@microphi/debug) | Namespaced `console.log` wrapper, filtered by the `DEBUG` env var |


## For AI coding agents

Every package ships an `AGENTS.md` in its npm tarball: the rules and pitfalls of its API, and the test doubles to use, so agents read them from `node_modules/@microphi/<package>/AGENTS.md`. Errors thrown by `di`, `store`, `list` and `flux` carry a stable code (`DI002`, `STORE004`, ...) and end with a link to that package's `ERRORS.md`, which explains the cause and the fix.

## Development

Requires Node 24 and npm.

```sh
npm install
npm run build      # build every package (dependents need their deps' lib/ output)
npm run lint:ci
npm run test:ci    # vitest for node packages, jest for flux
```

## Releasing

Commits follow [Conventional Commits](https://www.conventionalcommits.org/). Every push to `master` runs `lerna publish --conventional-commits`, which versions changed packages independently, tags them, creates GitHub releases and publishes to npm through trusted publishing (OIDC).

If tags were created but the npm publish failed, run the **Test - Build - Version and Deploy** workflow manually: it publishes whatever versions in `package.json` are not on npm yet.
