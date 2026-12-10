# @microphi/flux-mcp — notes for coding agents

MCP server for `@microphi/flux` projects. Full docs: [README.md](README.md); every error code: [ERRORS.md](ERRORS.md).

## Using the tools

- Read `flux://docs/AGENTS.md` before writing flux code: it is not Angular.
- Run `check` after every edit to a component, a template or anything a template reads, and before saying the work is done. `tsc` alone does not check templates. Pass `file` to see only the file you edited; `counts.projectErrors` still tells you whether anything else broke.
- `check` skips errors inside `.d.ts` files for speed; run it once with `libCheck: true` before finishing if you touched declaration files or dependencies.
- Use `list_components` to find a component by selector, its inputs and output event names (bind `(event)`, not the property, when `@Output('name')` renames it), and whether it is in an `@App`'s `declarations` (`declaredIn` empty means it will not render).
- Use `scaffold_component` for new components, then add its `importStatement` and `declarations` to the `@App` it names yourself: the tool never edits existing files.
- A runtime `FLUXnnn` error: `explain_error`. TypeScript codes from `check` are not FLUX codes.

## Pitfalls

- Relative paths are resolved against the server's `--root`, not the agent's working directory; pass absolute paths when unsure.
- Error results start with a `FLUXMCPnnn` code; the message says what to change. Do not retry the same arguments.

## Testing (in this repo)

Specs call the tool handlers directly with a `ToolContext` and a throwaway project from `src/testing/project.ts` (`createProject(files)`, which resolves `@microphi/flux` to this repo's build). The stdio test spawns `lib/bin/flux-mcp.js`, which `vitest.setup.mts` builds first; `packages/flux` must be built.
