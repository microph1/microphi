# @microphi/flux-mcp errors

Every error flux-mcp throws is a `FluxMcpError`: `error.code` is one of the codes below, and the message starts with the code and ends with a link here. The server returns it as a tool result with `isError: true`.

## FLUXMCP001

**No tsconfig.json was found for the project.**

`project` (or `file`, or `path`) is resolved against the server's root (`--root`, else its working directory); from there flux-mcp takes the path itself when it is a `.json` file, else the nearest `tsconfig.json` at or above it.

Fix: pass `project` as the path of the app's `tsconfig.json`, or start the server with `--root` set to the app's directory.

## FLUXMCP002

**The tsconfig.json could not be read.**

TypeScript could not open the file at all (it was removed, or is not readable). Syntax errors inside a readable tsconfig are not this error: `check` reports them as diagnostics on `tsconfig.json`.

Fix: make sure the file exists and is readable, or pass another tsconfig as `project`.

## FLUXMCP003

**`explain_error` found no FLUX code it knows.**

The input contains no `FLUXnnn` code (TypeScript codes such as `TS2339` from `check` are not FLUX codes), or the code is not in the `ERRORS.md` of the installed `@microphi/flux`.

Fix: pass the code (`FLUX005`) or the whole FluxError message; if the code is newer than the installed `@microphi/flux`, update it.

## FLUXMCP004

**`scaffold_component` was given a selector that is not a valid custom element name.**

Custom element names must start with a lowercase letter, contain a dash, use only lowercase letters, digits and dashes here, and not be one of the names the HTML spec reserves (`font-face`, `annotation-xml`, ...).

Fix: e.g. `user-card`.

## FLUXMCP005

**`scaffold_component` was given a class, input or output name that is not a valid identifier, or a name used twice.**

The names become a class and its properties, so they must be JavaScript identifiers, and an input and an output cannot share a name.

Fix: use names such as `UserCard`, `user`, `selected`, each once.

## FLUXMCP006

**`scaffold_component` would overwrite an existing file.**

With `write: true` it refuses to replace a file, and writes nothing (not even the `.html` of a `templateUrl` component).

Fix: pass `overwrite: true`, or another `path`.

## FLUXMCP007

**`scaffold_component` was given a selector or class name that the project already uses.**

Two components with one selector cannot both be registered as custom elements, and two classes with one name cannot both be declared in `@App`.

Fix: pick another selector or `className`, or edit the existing component (`list_components` shows where it is).

## FLUXMCP008

**The @microphi/flux docs could not be found.**

The resources and `explain_error` read `README.md`, `AGENTS.md` and `ERRORS.md` from the `@microphi/flux` installed in the project (resolved from the server's root), else from the one installed with flux-mcp. Neither was found, or the installed version does not ship the file.

Fix: `npm i @microphi/flux` in the project, or update it.
