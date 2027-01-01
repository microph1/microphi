# @microphi/flux-ui — notes for coding agents

UI components for `@microphi/flux`. Full docs: [README.md](README.md); error codes: [ERRORS.md](ERRORS.md). The flux rules (`node_modules/@microphi/flux/AGENTS.md`) apply to everything here.

## Rules

- Elements use the `fx-` prefix: `<fx-command-palette>`, `<fx-dialog-host>`, `<fx-sheet>`, `<fx-shortcuts-help>`, `<fx-switch>`, `<fx-pager>`, `<fx-shelf>`. List each one you use in `@App({ declarations })`; never define your own element with these names.
- Dialogs: one `<fx-dialog-host>` in the app shell, then `await confirm(title, message, { danger })` / `await prompt(title, { value })` anywhere. Never build a modal of your own for a yes/no or a single field, and never use `window.confirm`/`window.prompt`.
- Menus: a `popover="manual"` element styled with `menuStyles`, shown with `showBeside(menu, trigger, onClose?, { gap? })` (`gap` defaults to 6px, `0` for flush); it closes itself (press outside, Escape, scroll). Don't position menus with `position: absolute` inside rows.
- Shortcuts: `registerShortcuts([...])` in `fxOnInit`, and call the function it returns in `fxOnDestroy` (it is not a Subscription, so `takeUntilDestroyed` does not apply). Guard keys that must not fire while a menu or dialog is up with `when: () => !popoverOpen()`. Never add your own `keydown` listener on `document` for app shortcuts.
- Command palette: one `<fx-command-palette groups="...">` in the shell; add commands with `registerCommands([...])` (or a function, read on each open) and async lookups with `registerCommandSource({ search, limit })`, both in `fxOnInit`, calling what they return in `fxOnDestroy`. Never bind your own `mod+k`; open it with `openPalette()`.
- Content to read alongside the page (details, help, an "about" panel) goes in a non-modal `<fx-sheet [open]="x" (closed)="x = false">`, not a modal dialog; dialogs are for decisions.
- `<fx-switch>` does not flip itself: handle `(toggle)` and set `[checked]`.
- Drag reordering: rows carry `data-list` and `[attr.data-index]="index"`, the handle calls `dragReorder($event, { list, index })` on `(pointerdown)`, and the result goes through `applyMove(lists, move)` (new arrays: assign them). Empty lists need a `data-placeholder` row with `data-index="0"`.
- Theme only through the `--fx-*` custom properties on `:root` (listed in the README); don't override the components' inner classes from outside (shadow DOM blocks it anyway). Reuse `tokens` in your own component styles to match.
- Everything imports without a browser (prerendering, jsdom tests): no `window`/`document` use at module level.

## Testing

- Under jest + jsdom, mount the elements with `document.createElement('fx-switch')` after `bootstrap()` of an `@App` that declares them, then wait a macrotask (`await new Promise((r) => setTimeout(r))`) before reading `element.shadowRoot`.
- Press shortcuts with `pressShortcut('mod+k')` (a field as second argument to press inside it), never hand-built KeyboardEvents.
- Test a dialog by answering it: `dialog$.value?.resolve(true)` (or `'text'` for a prompt, `null` to dismiss).
- jsdom has no popover API: stub `showPopover`/`hidePopover` on the menu element.
- Remove mounted elements (`element.remove()` then a macrotask) before a test file ends, so `fxOnDestroy` runs while jsdom is still up.
