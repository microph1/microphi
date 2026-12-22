import { Component, Input, OnChanges, OnDestroy, OnInit, css, html } from '@microphi/flux';
import { BehaviorSubject, combineLatest, map } from 'rxjs';
import { iconButtonStyles, icons, modalStyles, tokens as t } from '../tokens';
import { Shortcut, helpOpen$, keyParts, shortcuts$ } from './shortcuts';

interface Row {
  keys: string[];
  description: string;
}

interface Group {
  name: string;
  rows: Row[];
}

/**
 * The `?` overlay: every shortcut registered right now, grouped. Put one on
 * the page and open it with `helpOpen$.next(true)` (usually from a `?`
 * shortcut). Groups follow `order` (comma separated), then the order they
 * were first registered in.
 */
@Component({
  selector: 'fx-shortcuts-help',
  style: css`
    ${modalStyles}
    ${iconButtonStyles}

    .scrim {
      z-index: 85;
      padding: calc(16px + env(safe-area-inset-top)) 16px calc(16px + env(safe-area-inset-bottom));
    }

    .panel {
      display: block;
      width: min(100%, 640px);
      max-height: 100%;
      overflow: auto;
      padding: 24px 26px;
    }

    header { display: flex; align-items: center; justify-content: space-between; margin-bottom: 14px; }

    .groups { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 8px 28px; }

    h3 {
      margin: 14px 0 6px;
      font-size: ${t.textXs};
      font-weight: 600;
      letter-spacing: 0.14em;
      text-transform: uppercase;
      color: ${t.textFaint};
    }

    dl { display: grid; grid-template-columns: auto 1fr; gap: 8px 14px; margin: 0; align-items: baseline; }
    .row { display: contents; }
    dt { display: flex; gap: 4px; white-space: nowrap; }
    dd { margin: 0; color: ${t.textMuted}; font-size: ${t.textS}; }

    kbd {
      min-width: 22px;
      padding: 2px 7px;
      border-radius: 6px;
      background: ${t.fill};
      box-shadow: inset 0 0 0 1px ${t.borderStrong}, inset 0 -1px 0 rgb(255 255 255 / 0.06);
      font-family: ${t.fontMono};
      font-size: 0.75rem;
      text-align: center;
      color: ${t.text};
    }

    kbd.then { min-width: 0; padding: 2px 0; background: none; box-shadow: none; font-family: inherit; color: ${t.textMuted}; }
  `,
  template: html`
    <div class="scrim" fx-if="open$" (click)="backdrop($event)">
      <section class="panel" role="dialog" aria-modal="true" [attr.aria-label]="heading">
        <header>
          <h2>{{ heading }}</h2>
          <button type="button" class="icon-button" aria-label="Close" (click)="close()">${icons.close}</button>
        </header>
        <div class="groups">
          <div fx-for="group of groups$; track group.name">
            <h3>{{ group.name }}</h3>
            <dl>
              <div class="row" fx-for="row of group.rows; track row.description">
                <dt><kbd fx-for="key of row.keys; track index" [class.then]="key === 'then'">{{ key }}</kbd></dt>
                <dd>{{ row.description }}</dd>
              </div>
            </dl>
          </div>
        </div>
      </section>
    </div>
  `,
})
export class ShortcutsHelp implements OnInit, OnChanges<ShortcutsHelp>, OnDestroy {
  @Input() heading = 'Keyboard shortcuts';
  /** group names shown first, in this order, comma separated */
  @Input() order = '';

  readonly open$ = helpOpen$;

  private readonly order$ = new BehaviorSubject<string[]>([]);

  readonly groups$ = combineLatest([shortcuts$, this.order$]).pipe(
    map(([list, order]) => groupsOf(list, order)),
  );

  fxOnChanges() {
    this.order$.next(this.order.split(',').map((name) => name.trim()).filter(Boolean));
  }

  fxOnInit() {
    document.addEventListener('keydown', this.escape, true);
  }

  fxOnDestroy() {
    document.removeEventListener('keydown', this.escape, true);
  }

  backdrop(event: Event) {
    if (event.target === event.currentTarget) {
      this.close();
    }
  }

  close() {
    helpOpen$.next(false);
  }

  /** Escape closes it wherever focus is: the overlay never takes focus from the page */
  private readonly escape = (event: KeyboardEvent) => {
    if (event.key === 'Escape' && helpOpen$.value) {
      event.preventDefault();
      this.close();
    }
  };
}

/** the newest registration wins for the same keys, as it does when pressed */
export function groupsOf(list: readonly Shortcut[], order: readonly string[] = []): Group[] {
  const byKeys = new Map(list.map((shortcut) => [shortcut.keys, shortcut]));
  const groups = new Map<string, Row[]>();
  for (const shortcut of byKeys.values()) {
    const rows = groups.get(shortcut.group) ?? [];
    rows.push({ keys: keyParts(shortcut.keys), description: shortcut.description });
    groups.set(shortcut.group, rows);
  }
  const rank = (name: string) => {
    const index = order.indexOf(name);
    return index < 0 ? order.length : index;
  };
  // Array.prototype.sort is stable: unranked groups keep their registration order
  return [...groups.entries()]
    .sort(([a], [b]) => rank(a) - rank(b))
    .map(([name, rows]) => ({ name, rows }));
}
