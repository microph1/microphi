import { injector } from '@microphi/di';
import { Changes, Component, EventEmitter, Input, OnChanges, OnDestroy, OnInit, Output, css, html, markForCheck } from '@microphi/flux';
import { Subscription } from 'rxjs';
import { Todo, TodoStore } from './todo.store';

@Component({
  selector: 'todo-list', // a custom element name: must contain a dash
  style: css`
    :host { display: block; }
    li.done { text-decoration: line-through; }
  `,
  template: html`
    <h2>{{ heading }} ({{ open.length }} open)</h2>
    <ul fx-if="todos.length > 0">
      <li fx-for="todo of todos; track todo.id" [class.done]="todo.done" (click)="toggle(todo)">
        {{ index + 1 }}. {{ todo.text }}
      </li>
    </ul>
    <p fx-else>Nothing to do</p>
    <input #draft [value]="text" (input)="text = draft.value" (keydown)="onKey($event)">
    <button [disabled]="text.length === 0" (click)="add()">Add</button>
  `,
})
export class TodoList implements OnInit, OnChanges<TodoList>, OnDestroy {
  /** set by a parent with [heading]="expr", or the heading="..." attribute */
  @Input() heading = 'Todos';

  /** a parent listens with (added)="onAdded($event.detail)" */
  @Output() added = new EventEmitter<Todo>();

  /** state: initialise every property the template reads, so it is watched */
  todos: Todo[] = [];
  text = '';
  headingChanges = 0;

  /** assigned from #draft */
  draft!: HTMLInputElement;

  private store?: TodoStore;
  private subscription?: Subscription;

  /** getters are tracked: {{ open.length }} re-renders when todos is assigned */
  get open(): Todo[] {
    return this.todos.filter((todo) => !todo.done);
  }

  fxOnInit() {
    // services come from the container in fxOnInit or later: the element may
    // be created (and its constructor run) before bootstrap() provided them
    this.store = injector(TodoStore);
    this.subscription = this.store.todos().subscribe((todos) => this.todos = todos);
  }

  fxOnChanges(changes: Partial<Changes<TodoList>>) {
    // batched @Input changes; the first call comes before the first render
    if (changes.heading) {
      this.headingChanges++;
    }
  }

  fxOnDestroy() {
    this.subscription?.unsubscribe();
  }

  onKey(event: KeyboardEvent) {
    if (event.key === 'Enter') {
      this.add();
    }
  }

  add() {
    if (!this.text) {
      return;
    }
    const todo = this.store!.add(this.text);
    this.text = '';
    this.added.emit(todo);
  }

  toggle(todo: Todo) {
    // in-place mutation is picked up after an event handler
    todo.done = !todo.done;
  }

  /** called from outside a template handler: mutate, then markForCheck */
  completeAll() {
    this.todos.forEach((todo) => todo.done = true);
    markForCheck(this);
  }
}
