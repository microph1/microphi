import { Component, Input, OnChanges, OnDestroy, OnInit, OnViewInit, css, html, takeUntilDestroyed } from '@microphi/flux';
import { Observable, Subject, catchError, combineLatest, defer, from, isObservable, map, of, switchMap, timer } from 'rxjs';
import { tokens as t } from '../tokens';
import { helpOpen$, keyParts, registerShortcuts, shortcuts$ } from '../shortcuts/shortcuts';
import { Command, CommandSource, closePalette, commandLists$, commandSources$, paletteOpen$, togglePalette } from './commands';
import { fuzzyScore } from './fuzzy';

interface Item {
  command: Command;
  /** its position in the flat list the arrows move through */
  index: number;
}

interface Section {
  name: string;
  items: Item[];
}

const HELP_ID = 'fx:keyboard-shortcuts';

let nextId = 0;

/**
 * The command palette: a fuzzy filter over the registered commands, plus the
 * commands sources look up as you type, on a native modal `<dialog>` (focus
 * stays in it and goes back where it was on close). Opens on `keys` (default
 * `mod+k`) and on `openPalette()`. Put one in the app shell.
 */
@Component({
  selector: 'fx-command-palette',
  style: css`
    :host { display: contents; }

    .palette {
      box-sizing: border-box;
      width: min(36rem, calc(100vw - 2rem));
      max-height: min(70vh, 34rem);
      margin: 12vh auto auto;
      padding: 0;
      overflow: hidden;
      border: 0;
      border-radius: ${t.radiusL};
      color: ${t.text};
      background: ${t.surface};
      box-shadow: 0 0 0 1px ${t.borderStrong}, ${t.shadow};
    }

    .palette[open] { display: flex; flex-direction: column; animation: fx-rise ${t.duration} ${t.ease} both; }
    .palette::backdrop { background: ${t.scrim}; backdrop-filter: blur(6px); }

    .field {
      display: flex;
      align-items: center;
      gap: 10px;
      height: 52px;
      padding: 0 16px;
      box-shadow: inset 0 -1px 0 ${t.border};
    }

    .spinner {
      flex-shrink: 0;
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: ${t.textFaint};
    }

    .spinner.busy { background: ${t.accent}; animation: fx-blink 700ms ease-in-out infinite alternate; }

    input {
      flex: 1;
      min-width: 0;
      height: 100%;
      border: 0;
      outline: none;
      color: inherit;
      background: transparent;
      font: inherit;
      font-size: 1rem;
    }

    input::placeholder { color: ${t.textFaint}; }

    .list { flex: 1; overflow-y: auto; padding: 6px; }
    .group + .group { margin-top: 6px; padding-top: 6px; box-shadow: inset 0 1px 0 ${t.border}; }

    .group-head {
      padding: 6px 10px 4px;
      font-size: ${t.textXs};
      font-weight: 600;
      letter-spacing: 0.14em;
      text-transform: uppercase;
      color: ${t.textFaint};
    }

    .option {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 9px 10px;
      border-radius: ${t.radiusS};
      font-size: ${t.textS};
      cursor: pointer;
    }

    .option.on { background: ${t.fillHover}; box-shadow: inset 2px 0 0 ${t.accent}; }
    .label { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .hint { color: ${t.textMuted}; font-size: ${t.textXs}; white-space: nowrap; }
    .keys { display: flex; gap: 4px; flex-shrink: 0; }

    kbd {
      min-width: 20px;
      padding: 1px 6px;
      border-radius: 6px;
      background: ${t.fill};
      box-shadow: inset 0 0 0 1px ${t.borderStrong};
      font-family: ${t.fontMono};
      font-size: 0.72rem;
      text-align: center;
      color: ${t.textMuted};
    }

    kbd.word { min-width: 0; padding: 1px 0; background: none; box-shadow: none; font-family: inherit; }

    .none { margin: 0; padding: 18px 10px; color: ${t.textMuted}; font-size: ${t.textS}; }

    .foot {
      padding: 8px 16px;
      box-shadow: inset 0 1px 0 ${t.border};
      color: ${t.textFaint};
      font-size: ${t.textXs};
    }

    @keyframes fx-rise { from { opacity: 0; transform: translateY(10px) scale(0.98); } }
    @keyframes fx-blink { to { opacity: 0.3; } }

    @media (prefers-reduced-motion: reduce) {
      .palette[open], .spinner.busy { animation: none; }
    }

    @media (hover: none) {
      .esc, .foot, .keys { display: none; }
    }
  `,
  template: html`
    <dialog #dialog class="palette" [attr.aria-label]="label" (close)="closed()" (click)="backdrop($event)">
      <div class="field">
        <span class="spinner" [class.busy]="loading" aria-hidden="true"></span>
        <input #field type="text" spellcheck="false" autocomplete="off"
               role="combobox" aria-autocomplete="list" aria-expanded="true"
               [attr.aria-controls]="id + '-list'" [attr.aria-activedescendant]="activeId()"
               [attr.aria-label]="label" [placeholder]="placeholder"
               (input)="typed()" (keydown)="key($event)">
        <kbd class="esc">esc</kbd>
      </div>
      <div #list class="list" role="listbox" [id]="id + '-list'" [attr.aria-label]="label">
        <div class="group" role="group" fx-for="section of sections; track section.name" [attr.aria-label]="section.name">
          <div class="group-head" aria-hidden="true">{{ section.name }}</div>
          <div class="option" role="option" fx-for="item of section.items; track item.command.id"
               [id]="optionId(item.index)" [class.on]="item.index === active"
               [attr.aria-selected]="item.index === active ? 'true' : 'false'"
               (click)="run(item.command)" (mousemove)="hover(item.index)">
            <span class="label">{{ item.command.label }}</span>
            <span class="hint" fx-if="item.command.hint">{{ item.command.hint }}</span>
            <span class="keys" fx-if="item.command.keys?.length">
              <kbd fx-for="part of caps(item.command); track index" [class.word]="part === 'then' || part === 'or'">{{ part }}</kbd>
            </span>
          </div>
        </div>
        <p class="none" fx-if="sections.length === 0">{{ loading ? loadingText : emptyText }}</p>
      </div>
      <div class="foot" aria-hidden="true">↑ ↓ choose · enter runs · esc closes</div>
    </dialog>
  `,
})
export class CommandPalette implements OnInit, OnViewInit, OnChanges<CommandPalette>, OnDestroy {
  /** the shortcut that opens and closes it; empty for none */
  @Input() keys = 'mod+k';
  /** group names in the order they are listed, comma separated; other groups follow in the order they appear */
  @Input() groups = '';
  /** the group the "Keyboard shortcuts" entry goes in; empty to leave it out */
  @Input() helpGroup = 'Actions';
  @Input() label = 'Command palette';
  @Input() placeholder = 'Type a command or search…';
  @Input() emptyText = 'Nothing matches';
  @Input() loadingText = 'Looking…';
  /** milliseconds of pause in typing before the sources are asked */
  @Input() debounce = 200;

  readonly id = `fx-command-palette-${nextId++}`;
  dialog?: HTMLDialogElement;
  field?: HTMLInputElement;
  list?: HTMLElement;

  sections: Section[] = [];
  /** the index of the highlighted command, in list order */
  active = 0;
  /** sources are looking */
  loading = false;

  private query = '';
  private order: string[] = [];
  /** the registered commands, read when it opened */
  private local: Command[] = [];
  /** what the sources found for the current query */
  private found: Command[] = [];
  private results: Command[] = [];
  private returnFocus: HTMLElement | null = null;
  private unregister?: () => void;
  private readonly queries = new Subject<string>();

  fxOnChanges() {
    this.order = this.groups.split(',').map((name) => name.trim()).filter(Boolean);
    this.unregister?.();
    this.unregister = this.keys
      ? registerShortcuts([{ keys: this.keys, description: 'Command palette', group: 'General', allowInInputs: true, action: togglePalette }])
      : undefined;
    this.recompute();
  }

  fxOnInit() {
    if (!this.unregister) {
      this.fxOnChanges();
    }
    this.queries.pipe(
      switchMap((query) => this.lookup(query)),
      takeUntilDestroyed(this),
    ).subscribe((found) => {
      this.found = found;
      this.loading = false;
      this.recompute();
    });
  }

  fxOnViewInit() {
    paletteOpen$.pipe(takeUntilDestroyed(this)).subscribe((open) => open ? this.show() : this.hide());
  }

  fxOnDestroy() {
    this.unregister?.();
    this.unregister = undefined;
    this.hide();
  }

  typed() {
    this.query = this.field?.value ?? '';
    this.active = 0;
    this.loading = commandSources$.value.length > 0;
    this.queries.next(this.query.trim());
    this.recompute();
  }

  key(event: KeyboardEvent) {
    const count = this.results.length;
    switch (event.key) {
      case 'ArrowDown':
        this.active = count ? (this.active + 1) % count : 0;
        break;
      case 'ArrowUp':
        this.active = count ? (this.active + count - 1) % count : 0;
        break;
      case 'Home':
      case 'End':
        if (!event.ctrlKey && !event.metaKey) {
          // the caret's
          return;
        }
        this.active = event.key === 'Home' ? 0 : Math.max(0, count - 1);
        break;
      case 'Enter': {
        const command = this.results[this.active];
        if (command) {
          this.run(command);
        }
        break;
      }
      case 'Escape':
        closePalette();
        break;
      default:
        return;
    }
    event.preventDefault();
    this.reveal();
  }

  hover(index: number) {
    if (this.active !== index) {
      this.active = index;
    }
  }

  /** closes, gives focus back, then runs it: whatever it opens or focuses keeps it */
  run(command: Command) {
    closePalette();
    command.run();
  }

  /** a click on the backdrop (the dialog itself, outside its box) closes */
  backdrop(event: MouseEvent) {
    if (event.target === this.dialog) {
      closePalette();
    }
  }

  /** the dialog closed itself (Escape): keep the state in step */
  closed() {
    if (paletteOpen$.value) {
      closePalette();
    } else {
      this.restoreFocus();
    }
  }

  optionId(index: number): string {
    return `${this.id}-option-${index}`;
  }

  activeId(): string | null {
    return this.results.length ? this.optionId(Math.min(this.active, this.results.length - 1)) : null;
  }

  caps(command: Command): string[] {
    return (command.keys ?? []).flatMap((keys, index) => [...(index ? ['or'] : []), ...keyParts(keys)]);
  }

  private show() {
    const dialog = this.dialog;
    if (!dialog || dialog.open) {
      return;
    }
    this.returnFocus = deepActiveElement();
    this.local = this.registered();
    this.query = '';
    this.found = [];
    this.active = 0;
    this.loading = commandSources$.value.length > 0;
    this.queries.next('');
    this.recompute();

    if (typeof dialog.showModal === 'function') {
      dialog.showModal();
    } else {
      // jsdom
      dialog.setAttribute('open', '');
    }
    if (this.field) {
      this.field.value = '';
      this.field.focus();
    }
  }

  private hide() {
    const dialog = this.dialog;
    if (!dialog?.open && !dialog?.hasAttribute('open')) {
      return;
    }
    if (typeof dialog.close === 'function') {
      // fires close, which restores the focus
      dialog.close();
    } else {
      dialog.removeAttribute('open');
      this.restoreFocus();
    }
  }

  private restoreFocus() {
    // never leave focus in the closed palette: bare-key shortcuts would stay off
    this.field?.blur();
    const target = this.returnFocus;
    this.returnFocus = null;
    target?.focus?.();
  }

  /** the registered commands, and the "Keyboard shortcuts" entry */
  private registered(): Command[] {
    const commands = commandLists$.value.flatMap((list) => typeof list === 'function' ? list() : list);
    if (this.helpGroup && shortcuts$.value.some((shortcut) => shortcut.keys === '?')) {
      commands.push({ id: HELP_ID, label: 'Keyboard shortcuts', group: this.helpGroup, keys: ['?'], run: () => helpOpen$.next(true) });
    }
    return commands;
  }

  private lookup(query: string): Observable<Command[]> {
    const sources = commandSources$.value;
    if (!sources.length) {
      return of([]);
    }
    const ask = () => combineLatest(sources.map((source) => this.ask(source, query))).pipe(map((lists) => lists.flat()));
    // the first, empty query runs at once; what is typed waits for a pause
    return query ? timer(this.debounce).pipe(switchMap(ask)) : ask();
  }

  private ask(source: CommandSource, query: string): Observable<Command[]> {
    // defer: a search that throws lists nothing, like one that fails
    return defer(() => {
      const result = source.search(query);
      return isObservable(result) ? result : from(result);
    }).pipe(
      map((commands) => commands.slice(0, source.limit ?? 8)),
      catchError(() => of([])),
    );
  }

  /** what matches the query: local commands best first, then what was found, grouped in order */
  private recompute() {
    const query = this.query.trim();
    const local = this.local
      .map((command) => ({ command, score: fuzzyScore(query, command.label) }))
      .filter((match): match is { command: Command; score: number } => match.score !== null);
    if (query) {
      local.sort((a, b) => b.score - a.score);
    }
    const all = [...local.map(({ command }) => command), ...this.found];

    const names = [...new Set(all.map((command) => command.group))];
    const rank = (name: string) => {
      const index = this.order.indexOf(name);
      return index < 0 ? this.order.length : index;
    };
    names.sort((a, b) => rank(a) - rank(b));

    this.results = names.flatMap((name) => all.filter((command) => command.group === name));
    let index = 0;
    this.sections = names.map((name) => ({
      name,
      items: this.results.filter((command) => command.group === name).map((command) => ({ command, index: index++ })),
    }));
    this.active = Math.min(this.active, Math.max(0, this.results.length - 1));
  }

  /** keeps the highlighted line in view once it is rendered */
  private reveal() {
    const id = this.activeId();
    requestAnimationFrame(() => {
      const option = id ? this.list?.querySelector(`[id="${id}"]`) : null;
      option?.scrollIntoView?.({ block: 'nearest' });
    });
  }
}

/** the focused element, through shadow roots */
function deepActiveElement(): HTMLElement | null {
  let active = document.activeElement;
  while (active?.shadowRoot?.activeElement) {
    active = active.shadowRoot.activeElement;
  }
  return active instanceof HTMLElement ? active : null;
}
