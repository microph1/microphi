export interface Example {
  name: string;
  code: string;
  html: string;
}

/** starting points; each one is a whole program: components, @App, bootstrap */
export const EXAMPLES: Example[] = [
  {
    name: 'Counter',
    html: '<my-counter start="3"></my-counter>',
    code: `import { App, Component, Input, bootstrap, css, html } from '@microphi/flux';

@Component({
  selector: 'my-counter',
  style: css\`
    button { font: inherit; padding: 6px 14px; }
    strong { color: #ff2bd6; font-size: 2em; margin: 0 12px; }
  \`,
  template: html\`
    <button (click)="count = count - 1">−</button>
    <strong>{{ count }}</strong>
    <button (click)="count = count + 1">+</button>
    <p fx-if="count > 9">That's a lot of clicks.</p>
  \`,
})
class MyCounter {
  // attributes are strings: start="3" arrives as '3'
  @Input() start = '0';
  count = 0;

  fxOnInit() {
    this.count = Number(this.start);
  }
}

@App({ declarations: [MyCounter] })
class Playground {}

bootstrap(Playground);
`,
  },
  {
    name: 'Todo list',
    html: '<todo-list></todo-list>',
    code: `import { App, Component, EventEmitter, Input, Output, bootstrap, html } from '@microphi/flux';

interface Todo { id: number; title: string; done: boolean }

@Component({
  selector: 'todo-item',
  template: html\`
    <label>
      <input type="checkbox" [checked]="todo.done" (change)="toggled.emit(todo.id)">
      <span [style.text-decoration]="todo.done ? 'line-through' : null">{{ todo.title }}</span>
    </label>
  \`,
})
class TodoItem {
  @Input() todo!: Todo;
  @Output() toggled = new EventEmitter<number>();
}

@Component({
  selector: 'todo-list',
  template: html\`
    <form (submit)="add($event)">
      <input [value]="draft" (input)="draft = $event.target.value" placeholder="What needs doing?">
    </form>
    <todo-item fx-for="todo of todos; track todo.id" [todo]="todo" (toggled)="toggle($event.detail)"></todo-item>
    <p>{{ left }} left</p>
  \`,
})
class TodoList {
  draft = '';
  todos: Todo[] = [{ id: 1, title: 'Try the playground', done: true }];

  // a getter: dependency tracking re-renders it when todos is assigned
  get left() {
    return this.todos.filter((todo) => !todo.done).length;
  }

  add(event: Event) {
    event.preventDefault();
    if (this.draft.trim()) {
      this.todos = [...this.todos, { id: Date.now(), title: this.draft.trim(), done: false }];
      this.draft = '';
    }
  }

  toggle(id: number) {
    this.todos = this.todos.map((todo) => todo.id === id ? { ...todo, done: !todo.done } : todo);
  }
}

@App({ declarations: [TodoItem, TodoList] })
class Playground {}

bootstrap(Playground);
`,
  },
  {
    name: 'Clock (RxJS)',
    html: '<neon-clock></neon-clock>',
    code: `import { App, Component, OnDestroy, bootstrap, css, html } from '@microphi/flux';
import { BehaviorSubject } from 'rxjs';

@Component({
  selector: 'neon-clock',
  style: css\`
    time { font: 600 3em monospace; color: #00e5ff; text-shadow: 0 0 12px #00e5ff; }
  \`,
  // an Observable reads as its latest value in templates
  template: html\`<time>{{ now$ }}</time>\`,
})
class NeonClock implements OnDestroy {
  now$ = new BehaviorSubject(new Date().toLocaleTimeString());
  private timer = setInterval(() => this.now$.next(new Date().toLocaleTimeString()), 1000);

  fxOnDestroy() {
    clearInterval(this.timer);
  }
}

@App({ declarations: [NeonClock] })
class Playground {}

bootstrap(Playground);
`,
  },
];
