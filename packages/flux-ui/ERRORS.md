# @microphi/flux-ui errors

Every error thrown by `@microphi/flux-ui` is a `FluxUiError` whose message starts with one of these codes.

## FXUI001

**`applyMove()` was given a move naming a list it does not have.**

The `from.list` or `to.list` of the move (read from the rows' `data-list`) is not a key of the lists object passed to `applyMove`.

Fix: give every row and placeholder a `data-list` that is one of the keys passed, e.g. `applyMove({ queue, upNext }, move)` with rows marked `data-list="queue"` or `data-list="upNext"`.
