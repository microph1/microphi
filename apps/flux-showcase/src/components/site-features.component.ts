import { Component, css, html } from '@microphi/flux';
import { codeStyles, highlight } from '../highlight';

interface Feature {
  title: string;
  body: string;
  code: string;
}

const FEATURES: Feature[] = [
  {
    title: 'Decorators, not boilerplate',
    body: 'A component is a class: @Component for the element, @Input and @Output for its API, @ViewChild and @HostListener for its DOM, and services injected by @microphi/di. No modules to register it in.',
    code: `@Component({
  selector: 'task-item',
  template: html\`<p (click)="toggled.emit()">{{ task.title }}</p>\`,
})
export class TaskItem {
  @Input() task!: Task;
  @Output() toggled = new EventEmitter();
}`,
  },
  {
    title: 'Templates that compile once',
    body: 'Each template becomes a list of bindings. A change re-runs only what read it; keyed rows move instead of re-rendering.',
    code: `template: html\`
  <li fx-for="task of open; track task.id">
    {{ index }}. {{ task.title | upper }}
  </li>
  <p fx-if="open.length === 0">All done</p>
\``,
  },
  {
    title: 'Type-checked templates',
    body: 'flux-check type-checks every template against its component, with errors on the exact line and column of the template.',
    code: `$ npx flux-check -p tsconfig.json
task-item.ts:3:54 - error TS2551:
  Property 'titel' does not exist on type 'Task'.
  Did you mean 'title'?`,
  },
  {
    title: 'Dependency tracking',
    body: 'Bindings follow what they read, through getters and methods. Assign, and exactly the right parts of the page update.',
    code: `get open() {
  return this.tasks.filter((task) => !task.done);
}

// {{ open.length }} re-renders: the getter read tasks
this.tasks = [...this.tasks, task];`,
  },
  {
    title: 'RxJS built in',
    body: 'Any Observable in a template reads as its latest value, subscribed while the component is on the page and unsubscribed when it leaves. A store\'s select() fits straight in.',
    code: `now$ = new BehaviorSubject(Date.now());

// template: the clock ticks, nothing else re-renders
// {{ now$ | clock }}`,
  },
  {
    title: 'Testable by design',
    body: 'Services come from @microphi/di: override any provider per test with TestBed, or mock a whole class with Mocked. Components are plain elements: create one, set its inputs, assert on its shadow root.',
    code: `TestBed.configure({
  providers: [
    TaskService,
    { provide: TaskApi, useClass: Mocked(TaskApi, {
      load: () => of(tasks), // the rest are jest.fn() / vi.fn()
    }) },
  ],
});
const service = TestBed.inject(TaskService);`,
  },
  {
    title: 'CSP-safe by construction',
    body: 'No eval, no new Function: the expression compiler is a small parser, so pages run under a strict Content Security Policy.',
    code: `<meta http-equiv="Content-Security-Policy"
      content="script-src 'self'">
// this page runs under exactly that`,
  },
];

/** what comes in the box, one card per feature, each with a small sample */
@Component({
  selector: 'site-features',
  style: codeStyles + css`
    :host {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(min(100%, 440px), 1fr));
      gap: 18px;
    }

    article {
      display: flex;
      flex-direction: column;
      padding: 22px 22px 20px;
      background: linear-gradient(180deg, rgba(24, 10, 61, 0.7), rgba(7, 2, 15, 0.75));
      border: 1px solid var(--line);
      border-top: 2px solid var(--magenta-dim);
      border-radius: var(--radius);
      transition: border-color 200ms, box-shadow 200ms, transform 200ms;
    }

    article:hover {
      border-top-color: var(--magenta);
      box-shadow: 0 -8px 40px -20px rgba(255, 43, 214, 0.7);
      transform: translateY(-2px);
    }

    .index {
      font: 500 12px var(--mono);
      letter-spacing: 0.2em;
      color: var(--amber);
    }

    h3 {
      margin: 6px 0 8px;
      font: 600 19px var(--font);
      color: var(--text);
    }

    p {
      margin: 0 0 16px;
      font-size: 14.5px;
      color: var(--ink-200);
    }

    pre {
      margin-top: auto;
      font-size: 12px;
    }
  `,
  template: html`
    <article fx-for="feature of features; track feature.title">
      <span class="index">0{{ index + 1 }}</span>
      <h3>{{ feature.title }}</h3>
      <p>{{ feature.body }}</p>
      <pre [innerHTML]="feature.code"></pre>
    </article>
  `,
})
export class SiteFeatures {
  features: Feature[] = FEATURES.map((feature) => ({ ...feature, code: highlight(feature.code) }));
}
