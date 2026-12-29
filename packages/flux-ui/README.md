# @microphi/flux-ui

UI components for [`@microphi/flux`](../flux): what `@angular/material` is to `@angular/core`. flux stays a framework; this is the component library on top of it. Every component is a native custom element with its own shadow DOM, themed through CSS custom properties, with no icon font and no global stylesheet to load.

**No runtime dependencies** (peers: `@microphi/flux`, `rxjs`).

| | |
|---|---|
| `confirm()`, `prompt()` + `<fx-dialog-host>` | promise-based modal dialogs |
| `showBeside()` + `menuStyles` | an anchored popover menu, closed by a press outside, Escape or a scroll |
| `sheetStyles` + `mountOnce()` | a modal panel, docked to the bottom on phones |
| `<fx-sheet>` | a non-modal side or bottom sheet for reading alongside the page |
| `registerShortcuts()` + `<fx-shortcuts-help>` | keyboard shortcuts with guards and sequences, and the `?` overlay listing them |
| `registerCommands()` + `<fx-command-palette>` | a ⌘K command palette: fuzzy filter, async sources, keyboard first |
| `<fx-switch>` | an on/off switch |
| `<fx-pager>` | "26–50 of 238" with previous and next |
| `<fx-shelf>` | a titled horizontal scroller of cards, with loading and empty states |
| `dragReorder()` + `applyMove()` | pointer-event drag reordering by a handle, within and across lists |

## Install

```bash
npm i @microphi/flux-ui @microphi/flux @microphi/di rxjs reflect-metadata
```

List the components you use in your app's declarations:

```typescript
import { App } from '@microphi/flux';
import { DialogHost, ShortcutsHelp, Switch } from '@microphi/flux-ui';

@App({ declarations: [AppShell, DialogHost, ShortcutsHelp, Switch] })
export class MyApp {}
```

## Dialogs

Put one `<fx-dialog-host></fx-dialog-host>` in your shell, then ask from anywhere:

```typescript
import { confirm, prompt } from '@microphi/flux-ui';

if (await confirm('Delete playlist', 'This cannot be undone.', { confirm: 'Delete', danger: true })) {
  // ...
}
const name = await prompt('Rename playlist', { value: playlist.name, confirm: 'Rename' });
```

`confirm` resolves `true`, or `false` when cancelled, dismissed with Escape or the backdrop. `prompt` resolves the trimmed text, or `null` when dismissed or left empty. Opening a dialog while one shows dismisses the first. Labels: `confirm` and `cancel` options (default `Confirm`/`Save` and `Cancel`).

## Popover menus

`showBeside(menu, trigger, onClose?, { gap? }?)` shows a `popover="manual"` element in the top layer, below its trigger (above when there is more room), and returns the function that closes it. A press outside the menu and the trigger, Escape, or a scroll under it closes it; `onClose` runs once however it closed. `gap` is the space in px between trigger and menu (default 6, `0` for flush). `popoverOpen()` says whether one is up (use it in a shortcut's `when`). `menuStyles` styles the menu: `.menu`, `.head` (`b`, `span`), `.item` (button or link, with `.icon`, `.end`, `.on`), `.rule`, `.note`.

```typescript
@Component({
  selector: 'track-actions',
  style: css`${menuStyles}`,
  template: html`
    <button #trigger (click)="open()">More</button>
    <div #menu class="menu" popover="manual">
      <button class="item" (click)="queue()">Add to queue</button>
      <div class="rule"></div>
      <button class="item" (click)="remove()">Remove</button>
    </div>
  `,
})
export class TrackActions {
  menu!: HTMLElement;
  trigger!: HTMLElement;

  open() {
    showBeside(this.menu, this.trigger);
  }
}
```

## Sheets

`sheetStyles` styles a modal panel: centred on wide screens, docked to the bottom on phones (below 600px). Markup: `<div class="scrim"><div class="panel sheet">` with a `.sheet__head` (`h2`, `span`), `.field` inputs and `.actions`. `mountOnce('my-sheet')` appends one `<my-sheet>` to `<body>` the first time it is called, so any component can open a sheet the shell never declared.

### Non-modal sheet

`<fx-sheet>` is for content read alongside the page: no backdrop, the page stays usable. On a viewport wider than `breakpoint` (default 760px) it is docked to the right (inset 12px, `min(420px, 100% - 24px)` wide); at or below it, a bottom sheet (up to 70% high) with a drag handle that closes it when swiped down. The heading is `heading` or a `slot="title"` element, the content is its children.

```html
<fx-sheet heading="About" [open]="about" (closed)="about = false">
  <p>{{ description }}</p>
</fx-sheet>
```

Open it with `[open]` or `show()`; the close button, Escape (a shortcut registered while it is open) or the swipe close it and emit `(closed)`, as does `close()`. It is positioned `absolute` within its nearest positioned ancestor; set `fixed` to pin it to the viewport. Other inputs: `label` (accessible name), `closeLabel`. It slides in from the side or the bottom, not under `prefers-reduced-motion`.

## Keyboard shortcuts

```typescript
import { helpOpen$, popoverOpen, registerShortcuts } from '@microphi/flux-ui';

const unregister = registerShortcuts([
  { keys: '?', description: 'Show shortcuts', group: 'General', action: () => helpOpen$.next(true) },
  { keys: 'space', description: 'Play / pause', group: 'Playback', when: () => !popoverOpen(), action: () => player.toggle() },
  { keys: 'g a', description: 'Go to albums', group: 'Navigation', action: () => router.navigate('/albums') },
  { keys: 'mod+k', description: 'Search', group: 'General', allowInInputs: true, action: () => search.focus() },
]);
```

`keys` is a chord (`mod+k`, `shift+n`, `ctrl+y`, `?`, `space`, `escape`, `arrowright`) or a two-key sequence (`g a`, within one second); `mod` is ⌘ on a Mac and Ctrl elsewhere, while `ctrl` and `meta` are those keys on every platform (`ctrl+y` is Ctrl+Y on a Mac too). The newest registration wins for the same keys, so a page's bindings override the app's while it is open and the app's come back when it calls `unregister()`. `when` returning false lets the key through untouched. Keys typed in a field (through shadow roots) are ignored unless `allowInInputs`. A matched key's default is prevented. Same shape as [`@microphi/ngx-shortcuts`](../ngx-shortcuts) for Angular.

In tests, `pressShortcut(keys, target?)` presses a binding written the same way (`pressShortcut('mod+k')`, `pressShortcut('g a')`, `pressShortcut('mod+s', field)`) by dispatching keydown events, and returns the last one: `defaultPrevented` says whether a shortcut took it.

`<fx-shortcuts-help>` is the overlay listing every shortcut registered right now, grouped; open it with `helpOpen$.next(true)`, Escape or the backdrop closes it. Inputs: `heading` (default `Keyboard shortcuts`) and `order`, group names shown first (`order="General, Playback"`); other groups follow in registration order.

## Command palette

Put one `<fx-command-palette groups="Go to, Projects, Actions"></fx-command-palette>` in your shell. It opens on `mod+k` (input `keys`, empty for none) and on `openPalette()`; `paletteOpen$` holds its state, `closePalette()` and `togglePalette()` drive it. It is a native modal `<dialog>`: focus stays in it and goes back where it was on close.

```typescript
import { registerCommandSource, registerCommands } from '@microphi/flux-ui';

// in fxOnInit; call the returned functions in fxOnDestroy
registerCommands([
  { id: 'go:home', label: 'Home', group: 'Go to', keys: ['g h'], run: () => router.navigate('/') },
]);
// a function is read each time the palette opens, so hints can follow the state
registerCommands(() => [
  { id: 'theme:dark', label: 'Theme: dark', group: 'Actions', hint: theme === 'dark' ? 'current' : undefined, run: () => setTheme('dark') },
]);
// looked up as you type; also called with '' on open (recent items, or [])
registerCommandSource({
  limit: 5,
  search: (query) => api.projects(query).pipe(map((projects) => projects.map((p) => ({
    id: `project:${p.id}`, label: p.name, group: 'Projects', run: () => router.navigate(`/projects/${p.id}`),
  })))),
});
```

A command is `{ id, label, group, hint?, keys?, run }`. Registered commands are filtered with `fuzzyScore` (exported: every letter in order, a prefix beats a word start beats a substring beats scattered letters) and listed best first; sources are asked once typing pauses (`debounce`, default 200 ms), each limited to `limit` results (default 8), a newer query cancelling the lookup in flight, and a source that fails or throws lists nothing; a promise or an Observable both work. Groups follow `groups`, then the order they appear. Up and down move (wrapping), Ctrl/⌘+Home and End jump, Enter runs the highlighted command after closing, Escape and the backdrop close, the mouse highlights what it is over. `keys` show as key caps. When a `?` shortcut is registered it lists "Keyboard shortcuts", which opens `<fx-shortcuts-help>` (input `helpGroup`, default `Actions`, empty to leave it out). Other inputs: `label`, `placeholder`, `emptyText`, `loadingText`.

## Components

| Element | Inputs | Outputs |
|---|---|---|
| `<fx-switch>` | `checked`, `disabled`, `label` (the accessible name) | `(toggle)`: the state asked for; set `checked` to accept it |
| `<fx-pager>` | `page` (0-based), `size` (default 25), `total` | `(turn)`: the page index asked for |
| `<fx-shelf>` | `heading`, `href` + `seeAllText`, `loading`, `empty` + `emptyText`, `refreshable` + `refreshLabel` | `(refresh)` |

```html
<fx-switch label="Shuffle" [checked]="shuffle" (toggle)="setShuffle($event.detail)"></fx-switch>
<fx-pager [page]="page" [total]="total" (turn)="load($event.detail)"></fx-pager>
<fx-shelf heading="Recently played" href="/history" [loading]="loading$" [empty]="recent.length === 0">
  <album-card fx-for="album of recent; track album.id" [album]="album"></album-card>
</fx-shelf>
```

A shelf's cards are its content; their width is `--fx-shelf-card` (default `clamp(128px, 15vw, 164px)`).

## Drag reordering

```html
<li fx-for="track of queue; track track.id" data-list="queue" [attr.data-index]="index">
  <span class="handle" (pointerdown)="drag($event, 'queue', index)">⠿</span> {{ track.title }}
</li>
<li fx-if="upNext.length === 0" data-list="upNext" data-index="0" data-placeholder>Drop here</li>
```

```typescript
async drag(event: PointerEvent, list: string, index: number) {
  const move = await dragReorder(event, { list, index });
  if (move) {
    ({ queue: this.queue, upNext: this.upNext } = applyMove({ queue: this.queue, upNext: this.upNext }, move));
  }
}
```

`dragReorder` resolves the move (`{ from, to }`, indexes as they will be after the row is lifted), or `null` when the row did not move or the drag was cancelled. Rows are the elements with `data-list` in the handle's shadow root; an empty list shows a placeholder with `data-placeholder` and `data-index="0"`. While dragging, the row has `.dragging` and follows the pointer, the row it would land before `.drop-before` (or the last one `.drop-after`): style those. The nearest scrolling ancestor scrolls near its edges. `applyMove(lists, move)` returns new arrays and throws `FXUI001` for a list it was not given.

## Theming

Every component reads these custom properties and falls back to the default, so it renders without any stylesheet. Custom properties inherit into shadow roots: set them on `:root`. The defaults are a neutral dark theme; `tokens` exports the same list for your own components (`${tokens.surface}` in a `css` template).

| Property | Default | Used for |
|---|---|---|
| `--fx-surface` | `#16181f` | dialogs, sheets, menus |
| `--fx-fill` | `rgb(255 255 255 / 0.06)` | fields, the switch track, key caps |
| `--fx-fill-hover` | `rgb(255 255 255 / 0.08)` | hovered buttons and menu items |
| `--fx-skeleton` | `rgb(255 255 255 / 0.04)` | loading plates |
| `--fx-border` | `rgb(255 255 255 / 0.08)` | rules |
| `--fx-border-strong` | `rgb(255 255 255 / 0.14)` | panel and field outlines |
| `--fx-text` | `#f5f7fb` | text |
| `--fx-text-muted` | `rgb(245 247 251 / 0.62)` | secondary text, icons |
| `--fx-text-faint` | `rgb(245 247 251 / 0.4)` | notes, group headings |
| `--fx-accent` | `#22d3ee` | focus rings, the selected item |
| `--fx-on` | `var(--fx-accent)` | a switch that is on (a colour or a gradient) |
| `--fx-primary` / `--fx-primary-text` | `#f5f7fb` / `#0a0b0f` | a dialog's confirm button |
| `--fx-danger` / `--fx-danger-text` | `#e5484d` / `#fff` | a destructive confirm |
| `--fx-scrim` | `rgb(3 4 6 / 0.6)` | behind modals |
| `--fx-shadow` | `0 40px 90px -30px rgb(0 0 0 / 0.95)` | modal panels |
| `--fx-radius-s` / `-m` / `-l` | `8px` / `12px` / `18px` | fields / menus, cards / panels |
| `--fx-font-display` | `inherit` | dialog and sheet titles |
| `--fx-font-mono` | `ui-monospace, monospace` | key caps, the pager |
| `--fx-text-xs` / `-s` / `-xl` | `0.75rem` / `0.875rem` / `1.375rem` | type scale |
| `--fx-duration-fast` / `--fx-duration` | `120ms` / `220ms` | transitions |
| `--fx-ease` | `cubic-bezier(0.2, 0.8, 0.2, 1)` | transitions |
| `--fx-shelf-card` | `clamp(128px, 15vw, 164px)` | a shelf's card width |

Map your design system onto them once:

```css
:root {
  --fx-surface: var(--surface-raised);
  --fx-accent: var(--cyan);
  --fx-on: var(--brand-gradient);
  --fx-radius-l: var(--radius-l);
}
```

Animations stop under `prefers-reduced-motion: reduce`.

## Type-checking templates

The package ships `flux-components.json`, a manifest of its elements, so [`flux-check`](../flux-language-service) checks `<fx-switch [checked]>`, `<fx-pager (turn)>` and the rest like your own components: inputs typed, `$event.detail` typed from the output.

## Errors

`applyMove` throws a `FluxUiError` with code `FXUI001`; see [ERRORS.md](ERRORS.md).
