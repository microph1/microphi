# @microphi/flux-mcp

> MCP server for [`@microphi/flux`](../flux) projects: list components, type-check templates, explain FLUX errors, scaffold components

A [Model Context Protocol](https://modelcontextprotocol.io) server (stdio) that lets coding agents understand, check and extend a flux app on their own. The type checking is [`flux-check`](../flux-language-service) run in-process, with parsed files kept between calls.

## Run it

```sh
flux-mcp [--root <dir>]
```

`--root` is the directory relative paths in tool arguments are resolved against, and the default project; it defaults to the working directory. The project is found from a path the way `tsc -p` would: a `tsconfig.json` itself, or the nearest `tsconfig.json` at or above a directory or file.

### Claude Code

Project-scoped, in `.mcp.json` at the repository root (checked in, so everyone working on the repo gets it):

```json
{
  "mcpServers": {
    "flux": {
      "command": "npx",
      "args": ["flux-mcp", "--root", "."]
    }
  }
}
```

or `claude mcp add --scope project flux -- npx flux-mcp --root .`. Inside this monorepo, point at the build instead: `"command": "node", "args": ["packages/flux-mcp/lib/bin/flux-mcp.js", "--root", "apps/flux-showcase"]`.

Any other MCP client takes the same command and arguments.

## Tools

| Tool | Use it to |
|---|---|
| `list_components` | list every `@Component`: class, selector, file:line, inputs, outputs (event names), template kind, and the `@App` declaring it (empty `declaredIn`: not declared). Parses only, no type check. |
| `check` | type-check the project and every template (`flux-check`). Returns diagnostics with file, line, column, TypeScript code, message, the source line and, in a template, the component; `file` narrows the report to one component (its `templateUrl` file included). |
| `explain_error` | cause and fix of a runtime `FluxError` (`FLUX005`, or a pasted message/stack), from the installed flux `ERRORS.md`. |
| `scaffold_component` | generate a component (selector, class, inputs, outputs, inline or `templateUrl` template, style) plus the import and `@App` `declarations` entry to add. Writes only with `write: true`. |

Every tool returns `structuredContent` (with an output schema) and the same JSON as text after a one-line summary. Mistakes in the arguments come back as `isError` results whose message says what to do; the codes are in [ERRORS.md](ERRORS.md).

### Speed of `check`

Parsed source files (`lib.dom.d.ts` and the rest) are cached per project until their file changes on disk, and `.d.ts` files are not type-checked unless `libCheck: true` (as with `skipLibCheck`; errors inside declaration files are rarely what an edit broke). On `apps/flux-showcase` (15 templates, ~540 files in the program):

| | time |
|---|---|
| `flux-check` CLI | ~2.9 s |
| `check`, first call | ~0.8–1.0 s |
| `check`, later calls | ~0.13–0.2 s |
| `check` with `libCheck: true`, later calls | ~2 s (GC-dependent, up to ~5 s) |

## Resources

| URI | |
|---|---|
| `flux://docs/README.md` | the flux documentation |
| `flux://docs/AGENTS.md` | rules for agents writing flux code |
| `flux://docs/ERRORS.md` | every FLUX error code |

They are read from the `@microphi/flux` installed in the project (so they match the version in use), else from the one installed with flux-mcp.

## Library

```typescript
import { createServer } from '@microphi/flux-mcp';

await createServer('/path/to/app').connect(transport);
```
