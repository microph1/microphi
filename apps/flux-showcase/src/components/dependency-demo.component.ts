import { Component, OnDestroy, OnInit, css, html, markForCheck } from '@microphi/flux';
import { controls } from './shared.styles';

/**
 * Dependency tracking, live. Every 2 seconds a timer assigns a new `items`
 * list and pushes onto `log` in place. A binding re-runs when a property it
 * read during its last evaluation is assigned, even inside a getter or a
 * method, so the first three rows follow; `log` is never assigned, so its row
 * stays stale until markForCheck re-checks every binding.
 */
@Component({
  selector: 'dependency-demo',
  style: controls + css`
    section {
      padding: 18px 20px;
      border: 1px solid var(--line);
      border-radius: var(--radius);
      font-size: 13.5px;
    }

    h2 {
      margin: 0 0 6px;
      font-size: 13px;
      letter-spacing: 0.12em;
      text-transform: uppercase;
      color: var(--muted);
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

    tr.mutated td:nth-child(2) {
      color: var(--danger);
    }

    code {
      font: 12.5px var(--mono);
      color: var(--text);
    }
  `,
  template: html`
    <section>
      <h2>Dependency tracking</h2>
      <p>Every 2 seconds a timer assigns a new <code>items</code> list and pushes onto <code>log</code> in place.</p>

      <table>
        <tr><th>binding</th><th>shows</th><th>should be</th></tr>
        <tr><td><code>items.length</code></td><td>{{ items.length }}</td><td>{{ ticks + 3 }}</td></tr>
        <tr><td><code>even.length</code> (getter)</td><td>{{ even.length }}</td><td>{{ (ticks + 3 - (ticks + 3) % 2) / 2 }}</td></tr>
        <tr><td><code>countOdd()</code> (method)</td><td>{{ countOdd() }}</td><td>{{ (ticks + 3 + (ticks + 3) % 2) / 2 }}</td></tr>
        <tr class="mutated"><td><code>log.length</code> (pushed in place)</td><td>{{ log.length }}</td><td>{{ ticks }}</td></tr>
      </table>
      <p>Getters and methods follow what they read. A mutation in place is not an assignment: the last row needs <code>markForCheck</code>.</p>

      <button (click)="recheck()">markForCheck(this)</button>
    </section>
  `,
})
export class DependencyDemo implements OnInit, OnDestroy {
  items: number[] = [1, 2, 3];
  log: number[] = [];
  ticks = 0;

  private timer?: ReturnType<typeof setInterval>;

  get even(): number[] {
    return this.items.filter((n) => n % 2 === 0);
  }

  countOdd(): number {
    return this.items.filter((n) => n % 2 === 1).length;
  }

  fxOnInit() {
    this.timer = setInterval(() => {
      // outside any template event handler
      this.ticks++;
      this.items = [...this.items, this.items.length + 1];
      this.log.push(this.ticks);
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
