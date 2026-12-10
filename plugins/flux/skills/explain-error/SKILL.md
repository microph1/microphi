---
name: explain-error
description: Explain a @microphi/flux (FLUXnnn) or @microphi/di (DInnn) error code, or a pasted flux error message, and fix it in the code that caused it.
argument-hint: <FLUXnnn | DInnn | error message>
disable-model-invocation: true
---

Explain and fix: `$ARGUMENTS`

1. Extract the code (`FLUX` or `DI` followed by digits) from the arguments; flux messages start with it (`FLUX005: ...`).
2. Look it up, in this order: `node_modules/@microphi/flux/errors.json` (matches the installed version; `errors[]` entries have `code`, `title`, `status`, `cause`, `fix`, `docs`), then [errors.md](errors.md) next to this skill (FLUX and DI codes). If the flux MCP server's `explain_error` tool is available it gives the same entry. A `status` of `retired` means the current version no longer produces it: say which code replaced it.
3. Reply with the title, the cause in one or two sentences and the fix, then find the code that triggers it (the message names the template expression, selector or route) and apply the fix. For template errors, run `flux-check -p tsconfig.json` afterwards.
4. If the code is in neither catalog, say so; do not invent an explanation.
