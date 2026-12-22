import { Component, css, html } from '@microphi/flux';
import { BehaviorSubject, Observable } from 'rxjs';
import { codeStyles, highlight, highlightHtml } from '../highlight';

const STORE = `class TimerStore extends Store<TimerState, TimerActions> {
  @Effect() start() { return interval(1000); }
  @Reduce() onStart(state: TimerState) {
    return { ...state, left: state.left - 1 };
  }
}`;

const COMPONENT = `@Component({ selector: 'focus-timer', template })
export class FocusTimer {
  left$: Observable<number> = EMPTY;
  running$: Observable<boolean> = EMPTY;

  fxOnInit() {
    const store = injector(TimerStore);
    this.left$ = store.select((s) => s.left);
    this.running$ = store.getLoadingFor('start');
  }

  start() {
    injector(TimerStore).dispatch('start');
  }
}`;

const TEMPLATE = `<time>{{ left$ | clock }}</time>
<button fx-if="!running$" (click)="start()">start</button>`;

const NOT_WRITTEN = ['| async', '.subscribe(...)', 'takeUntil(this.destroy$)', 'ngOnDestroy() { ... }', 'markForCheck()'];

/** how many probes hold a subscription right now: the proof that removal unsubscribes */
const open$ = new BehaviorSubject(0);

/** a stream that counts its subscribers, so the page can show them come and go */
function ticker(): Observable<number> {
  return new Observable<number>((subscriber) => {
    open$.next(open$.value + 1);
    let value = 0;
    subscriber.next(value);
    const id = setInterval(() => subscriber.next(++value), 700);
    return () => {
      clearInterval(id);
      open$.next(open$.value - 1);
    };
  });
}

/** one subscriber: a bar driven by an Observable property, nothing else */
@Component({
  selector: 'stream-probe',
  style: css`
    :host {
      display: grid;
      grid-template-columns: 74px 1fr;
      align-items: center;
      gap: 12px;
      font: 12px var(--mono);
      color: var(--muted);
    }

    .track {
      position: relative;
      height: 6px;
      border-radius: 3px;
      background: rgba(255, 255, 255, 0.06);
      overflow: hidden;
    }

    .fill {
      position: absolute;
      inset: 0 auto 0 0;
      background: linear-gradient(90deg, var(--magenta), var(--cyan));
      box-shadow: var(--glow-cyan);
      transition: width 600ms cubic-bezier(0.2, 0.8, 0.2, 1);
    }
  `,
  template: html`
    <span>tick {{ tick$ ?? 0 }}</span>
    <span class="track"><span class="fill" [style.width]="width(tick$)"></span></span>
  `,
})
export class StreamProbe {
  tick$: Observable<number> = ticker();

  width(tick: number | undefined): string {
    return `${((tick ?? 0) % 10) * 10 + 10}%`;
  }
}

/** the RxJS story, front and centre: store → component property → template */
@Component({
  selector: 'site-streams',
  style: codeStyles + css`
    :host {
      display: grid;
      grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr);
      gap: 36px;
      align-items: start;
    }

    @media (max-width: 960px) {
      :host {
        grid-template-columns: minmax(0, 1fr);
      }
    }

    ol {
      position: relative;
      margin: 0;
      padding: 0 0 0 34px;
      list-style: none;
      counter-reset: step;
    }

    /* the wire the value travels down */
    ol::before {
      content: '';
      position: absolute;
      top: 10px;
      bottom: 40px;
      left: 9px;
      width: 2px;
      background: linear-gradient(180deg, var(--amber), var(--magenta), var(--cyan));
      box-shadow: 0 0 12px rgba(255, 43, 214, 0.6);
    }

    li {
      position: relative;
      counter-increment: step;
    }

    li + li {
      margin-top: 22px;
    }

    li::before {
      content: counter(step);
      position: absolute;
      top: 0;
      left: -34px;
      width: 20px;
      height: 20px;
      display: grid;
      place-items: center;
      font: 600 11px var(--mono);
      color: var(--bg, #07020f);
      background: var(--amber);
      border-radius: 50%;
    }

    .label {
      display: block;
      margin-bottom: 8px;
      font: 500 12px var(--mono);
      letter-spacing: 0.16em;
      text-transform: uppercase;
      color: var(--amber);
    }

    .label em {
      font-style: normal;
      letter-spacing: 0;
      text-transform: none;
      color: var(--ink-200);
    }

    pre {
      font-size: 12.5px;
    }

    aside {
      display: flex;
      flex-direction: column;
      gap: 22px;
    }

    h3 {
      margin: 0 0 10px;
      font: 600 15px var(--font);
      color: var(--text);
    }

    .gone {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin: 0;
      padding: 0;
      list-style: none;
    }

    .gone li {
      padding: 6px 10px;
      font: 12.5px var(--mono);
      color: var(--muted);
      text-decoration: line-through;
      text-decoration-color: var(--magenta);
      text-decoration-thickness: 2px;
      border: 1px dashed var(--line);
      border-radius: 4px;
    }

    .gone li::before {
      content: none;
    }

    .gone li + li {
      margin-top: 0;
    }

    .live {
      padding: 18px 20px;
      border: 1px solid var(--line);
      border-top: 2px solid var(--cyan);
      border-radius: var(--radius);
      background: rgba(7, 2, 15, 0.7);
    }

    .live header {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      margin-bottom: 14px;
      font: 12px var(--mono);
      color: var(--muted);
    }

    .live strong {
      font: 600 22px var(--mono);
      color: var(--cyan);
      text-shadow: var(--glow-cyan);
    }

    .probes {
      display: grid;
      gap: 10px;
      min-height: 72px;
    }

    .buttons {
      display: flex;
      gap: 10px;
      margin-top: 16px;
    }

    button {
      padding: 7px 12px;
      font: 12px var(--mono);
      color: var(--text);
      background: transparent;
      border: 1px solid var(--line);
      border-radius: 4px;
      cursor: pointer;
    }

    button:hover:not(:disabled) {
      border-color: var(--cyan);
      color: var(--cyan);
    }

    button:disabled {
      opacity: 0.4;
      cursor: default;
    }

    .caveat {
      margin: 0;
      padding: 14px 16px;
      font-size: 14px;
      color: var(--ink-200);
      border-left: 2px solid var(--amber);
      background: rgba(255, 176, 0, 0.05);
    }

    code {
      font: 13px var(--mono);
      color: var(--text);
    }
  `,
  template: html`
    <ol>
      <li>
        <span class="label">The store <em>@microphi/store</em></span>
        <pre [innerHTML]="store"></pre>
      </li>
      <li>
        <span class="label">The component <em>a property holding the Observable</em></span>
        <pre [innerHTML]="component"></pre>
      </li>
      <li>
        <span class="label">The template <em>its latest value</em></span>
        <pre [innerHTML]="template"></pre>
      </li>
    </ol>

    <aside>
      <div>
        <h3>What you do not write</h3>
        <ul class="gone">
          <li fx-for="line of notWritten">{{ line }}</li>
        </ul>
      </div>

      <div class="live">
        <header>
          <span>live: each bar is a component with <code>tick$</code></span>
          <span>open subscriptions <strong>{{ open$ }}</strong></span>
        </header>
        <div class="probes">
          <stream-probe fx-for="probe of probes; track probe"></stream-probe>
        </div>
        <div class="buttons">
          <button (click)="add()" [disabled]="full">add one</button>
          <button (click)="remove()" [disabled]="probes.length === 0">remove one</button>
        </div>
      </div>

      <p class="caveat">
        In an event handler a property is still the Observable, so <code>(input)="query$.next(...)"</code> works.
        To pass the value, read it with <code>(click)="save(user$ | async)"</code>, or name it on an enclosing
        element with <code>fx-let="user = user$"</code> and write <code>(click)="save(user)"</code>.
        A subscription you make yourself, for a side effect, ends with the component:
        <code>.pipe(takeUntilDestroyed(this))</code>, no <code>fxOnDestroy</code>.
      </p>
    </aside>
  `,
})
export class SiteStreams {
  store = highlight(STORE);
  component = highlight(COMPONENT);
  template = highlightHtml(TEMPLATE);
  notWritten = NOT_WRITTEN;

  open$ = open$;
  probes = [1, 2];

  get full(): boolean {
    return this.probes.length === 3;
  }

  private next = 3;

  add() {
    this.probes = [...this.probes, this.next++];
  }

  remove() {
    this.probes = this.probes.slice(1);
  }
}
