import { Component, HydrateFrom, OnDestroy, OnInit, css, html } from '@microphi/flux';
import { BehaviorSubject } from 'rxjs';
import { SAMPLE_TASKS } from '../model';
import type { Counts, Filter, Task } from '../model';
import { controls } from './shared.styles';

/**
 * The board. State changes only by assignment (`this.tasks = ...`), never in
 * place, so every change re-renders exactly the bindings that read it.
 * `visible` and `counts` are computed once per change in commit() rather than
 * in getters, which would also stay live but recompute on every read.
 */
@Component({
  selector: 'flux-tasks',
  style: controls + css`
    :host {
      display: block;
      max-width: 1040px;
      margin: 0 auto;
      padding: 40px 24px 64px;
    }

    header {
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      gap: 16px;
      margin-bottom: 28px;
    }

    h1 {
      margin: 0;
      font-size: 30px;
      letter-spacing: -0.02em;
    }

    h1 span {
      color: var(--accent);
    }

    header p {
      margin: 2px 0 0;
      color: var(--muted);
    }

    header time {
      font: 15px var(--mono);
      color: var(--muted);
    }

    main {
      display: grid;
      grid-template-columns: minmax(0, 1fr) 300px;
      gap: 24px;
      align-items: start;
    }

    @media (max-width: 820px) {
      main {
        grid-template-columns: minmax(0, 1fr);
      }
    }

    .filters {
      display: flex;
      gap: 6px;
      margin: 18px 0 12px;
    }

    .filters button {
      text-transform: capitalize;
    }

    .filters button.active {
      background: var(--text);
      border-color: var(--text);
      color: var(--bg);
    }

    .badge {
      margin-left: 4px;
      font: 12px var(--mono);
      opacity: 0.7;
    }

    ul {
      list-style: none;
      margin: 0;
      padding: 0;
      display: grid;
      gap: 8px;
    }

    .empty {
      margin: 0;
      padding: 36px;
      border: 1px dashed var(--line);
      border-radius: var(--radius);
      text-align: center;
      color: var(--muted);
    }

    .summary {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-top: 14px;
      color: var(--muted);
      font-size: 14px;
    }

    aside {
      display: grid;
      gap: 16px;
      position: sticky;
      top: 24px;
    }

    .extras {
      display: grid;
      gap: 16px;
      margin-top: 32px;
    }

    .notes {
      padding: 18px 20px;
      border: 1px solid var(--line);
      border-radius: var(--radius);
      font-size: 13.5px;
      color: var(--muted);
    }

    .notes h2 {
      margin: 0 0 8px;
      font-size: 13px;
      letter-spacing: 0.12em;
      text-transform: uppercase;
    }

    .notes ul {
      gap: 8px;
    }

    .notes li::before {
      content: '→ ';
      color: var(--accent);
    }

    code {
      font: 12.5px var(--mono);
      color: var(--text);
    }
  `,
  template: html`
    <header>
      <div>
        <h1>flux<span>tasks</span></h1>
        <p>A small task board built with @microphi/flux</p>
      </div>
      <time>{{ now$ | clock }}</time>
    </header>

    <main>
      <section>
        <task-composer (taskSubmit)="add($event.detail)"></task-composer>

        <nav class="filters" aria-label="Filter tasks">
          <button fx-for="option of filters" [class.active]="filter === option" [attr.aria-pressed]="filter === option ? 'true' : 'false'" (click)="show(option)">
            {{ option }}<span class="badge">{{ counts[option] }}</span>
          </button>
        </nav>

        <ul fx-if="visible.length > 0">
          <li fx-for="task of visible; track task.id">
            <task-item
              [task]="task"
              [now]="now$"
              [first]="index === 0"
              [last]="index === visible.length - 1"
              [focused]="focused?.id === task.id"
              (taskToggle)="toggle(task)"
              (taskRename)="rename(task, $event.detail)"
              (taskMove)="move(task, $event.detail)"
              (taskFocus)="focus(task)"
              (taskRemove)="remove(task)"></task-item>
          </li>
        </ul>
        <p class="empty" fx-else>{{ filter === 'done' ? 'Nothing finished yet.' : 'Nothing to do. Enjoy it.' }}</p>

        <footer class="summary" fx-if="tasks.length > 0">
          <span>{{ counts.active | plural:'task':'tasks' }} left</span>
          <button class="link" [disabled]="counts.done === 0" (click)="clearDone()">Clear done</button>
        </footer>

        <div class="extras">
          <section class="notes">
            <h2>What to look at</h2>
            <ul>
              <li>Each second only the bindings that read <code>now$</code> run: the clock and the "ago" labels.</li>
              <li>Rows are keyed by <code>track task.id</code>: a new row fades in; a moved or toggled row is the same element and does not. Moves use <code>moveBefore</code> where available, so a row being renamed keeps its focus while it moves.</li>
              <li>The timer mutates its state in a <code>setInterval</code> and calls <code>markForCheck(this)</code>.</li>
              <li>Tasks, the filter and sessions use <code>@HydrateFrom(localStorage)</code>: reload the page.</li>
              <li>The page runs under a CSP without <code>unsafe-eval</code>: templates compile without <code>eval</code>.</li>
            </ul>
          </section>

          <dependency-demo></dependency-demo>
        </div>
      </section>

      <aside>
        <focus-timer [task]="focused"></focus-timer>
      </aside>
    </main>
  `,
})
export class FluxTasks implements OnInit, OnDestroy {
  @HydrateFrom(localStorage) tasks: Task[] = SAMPLE_TASKS;
  @HydrateFrom(localStorage) filter: Filter = 'all';

  filters: Filter[] = ['all', 'active', 'done'];
  visible: Task[] = [];
  counts: Counts = { all: 0, active: 0, done: 0 };
  focused: Task | null = null;

  now$ = new BehaviorSubject(Date.now());
  private clock?: ReturnType<typeof setInterval>;

  fxOnInit() {
    this.commit(this.tasks);
    this.clock = setInterval(() => this.now$.next(Date.now()), 1000);
  }

  fxOnDestroy() {
    clearInterval(this.clock);
  }

  add(title: string) {
    const id = Math.max(0, ...this.tasks.map((task) => task.id)) + 1;
    this.commit([{ id, title, done: false, created: Date.now() }, ...this.tasks]);
  }

  toggle(task: Task) {
    this.update(task, { done: !task.done });
  }

  rename(task: Task, title: string) {
    this.update(task, { title });
  }

  remove(task: Task) {
    this.commit(this.tasks.filter((other) => other.id !== task.id));
  }

  clearDone() {
    this.commit(this.tasks.filter((task) => !task.done));
  }

  focus(task: Task) {
    this.focused = this.focused?.id === task.id ? null : task;
  }

  show(filter: Filter) {
    this.filter = filter;
    this.commit(this.tasks);
  }

  /** swaps the task with its neighbour in the visible list */
  move(task: Task, direction: -1 | 1) {
    const neighbour = this.visible[this.visible.indexOf(task) + direction];
    if (!neighbour) {
      return;
    }

    const tasks = [...this.tasks];
    const from = tasks.indexOf(task);
    const to = tasks.indexOf(neighbour);
    [tasks[from], tasks[to]] = [tasks[to], tasks[from]];
    this.commit(tasks);
  }

  private update(task: Task, changes: Partial<Task>) {
    this.commit(this.tasks.map((other) => other.id === task.id ? { ...other, ...changes } : other));
  }

  private commit(tasks: Task[]) {
    this.tasks = tasks;
    this.visible = tasks.filter((task) => this.filter === 'all' || (this.filter === 'done') === task.done);
    this.counts = {
      all: tasks.length,
      active: tasks.filter((task) => !task.done).length,
      done: tasks.filter((task) => task.done).length,
    };

    if (this.focused) {
      this.focused = tasks.find((task) => task.id === this.focused!.id) ?? null;
    }
  }
}
