import { Component, OnDestroy, OnInit, css, html, markForCheck } from '@microphi/flux';
import { controls } from './shared.styles';

/**
 * A known limitation, shown live: a binding re-runs when a name written in
 * its expression is assigned. `{{ items.length }}` names `items`;
 * `{{ even.length }}` names only the getter, and `{{ countOdd() }}` only the
 * method, so assigning `items` from a timer leaves them stale until
 * something re-checks every binding (a template event handler, or
 * markForCheck).
 */
@Component({
  selector: 'dependency-demo',
  style: controls + css`
    section {
      padding: 18px 20px;
      border: 1px dashed var(--danger);
      border-radius: var(--radius);
      font-size: 13.5px;
    }

    h2 {
      margin: 0 0 6px;
      font-size: 13px;
      letter-spacing: 0.12em;
      text-transform: uppercase;
      color: var(--danger);
    }

    p {
      margin: 0 0 12px;
      color: var(--muted);
    }

    table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 12px;
    }

    td {
      padding: 4px 0;
      border-bottom: 1px solid var(--line);
    }

    th {
      text-align: left;
      font-weight: 500;
      color: var(--muted);
      padding-bottom: 4px;
    }

    td:nth-child(n + 2),
    th:nth-child(n + 2) {
      text-align: right;
      font: 600 14px var(--mono);
    }

    td.stale {
      color: var(--danger);
    }

    code {
      font: 12.5px var(--mono);
      color: var(--text);
    }
  `,
  template: html`
    <section>
      <h2>Limitation: getters</h2>
      <p>A timer assigns a new <code>items</code> list every 2 seconds. Only the binding that names <code>items</code> follows it.</p>

      <table>
        <tr><th>binding</th><th>shows</th><th>should be</th></tr>
        <tr><td><code>items.length</code></td><td>{{ items.length }}</td><td>{{ items.length }}</td></tr>
        <tr><td><code>even.length</code> (getter)</td><td class="stale">{{ even.length }}</td><td>{{ (items.length - items.length % 2) / 2 }}</td></tr>
        <tr><td><code>countOdd()</code> (method)</td><td class="stale">{{ countOdd() }}</td><td>{{ (items.length + items.length % 2) / 2 }}</td></tr>
      </table>
      <p>The "should be" column computes the same numbers inline from <code>items</code>, so it stays current.</p>

      <button (click)="recheck()">markForCheck(this)</button>
    </section>
  `,
})
export class DependencyDemo implements OnInit, OnDestroy {
  items: number[] = [1, 2, 3];

  private timer?: ReturnType<typeof setInterval>;

  get even(): number[] {
    return this.items.filter((n) => n % 2 === 0);
  }

  countOdd(): number {
    return this.items.filter((n) => n % 2 === 1).length;
  }

  fxOnInit() {
    this.timer = setInterval(() => {
      // a proper assignment, outside any template event handler
      this.items = [...this.items, this.items.length + 1];
    }, 2000);
  }

  fxOnDestroy() {
    clearInterval(this.timer);
  }

  recheck() {
    // any template event handler already re-checks everything; this says it explicitly
    markForCheck(this);
  }
}
