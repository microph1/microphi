/**
 * The long-form pages: one per package of the ecosystem (/ecosystem/<slug>)
 * and the docs (/docs/<slug>; the introduction is /docs itself). Prose takes
 * `code` and [links](/path); the head of
 * each page (title, description) is in scripts/pages.mjs, for the prerender.
 */
import { PERFORMANCE_DOC } from './performance-doc';
import { footprintOf, kilobytes } from './footprints';

const gzip = (name: string): string => kilobytes(footprintOf(name).js.gzip);

export interface DocSection {
  heading: string;
  /** paragraphs, before the list, the table and the code */
  text?: string[];
  list?: string[];
  /** a two-column table: term, what it does */
  rows?: [string, string][];
  code?: string;
  /** paragraphs after the code */
  after?: string[];
}

export interface Doc {
  slug: string;
  kicker: string;
  /** the package name, or the guide's title */
  title: string;
  tagline: string;
  lead: string[];
  install?: string;
  sections: DocSection[];
  /** where the source lives */
  source: string;
  npm?: string;
}

const REPO = 'https://github.com/microph1/microphi/tree/master';

const pkg = (name: string) => ({
  source: `${REPO}/packages/${name}#readme`,
  npm: `https://www.npmjs.com/package/@microphi/${name}`,
});

export const PACKAGE_DOCS: Doc[] = [
  {
    slug: 'styles',
    kicker: 'In the browser',
    title: '@microphi/styles',
    tagline: 'Flex-first, fluid SCSS utilities',
    lead: [
      'Utility classes prefixed `fx-`, built with flex layout as the default rather than an afterthought: none of the libraries around treated it that way while we were building microgamma, so this one does.',
      'Spacing and type are fluid. They come from a [Utopia](https://utopia.fyi) scale, so a heading or a gap grows smoothly with the viewport instead of jumping at each breakpoint.',
    ],
    install: `npm i @microphi/styles utopia-core-scss

// styles.scss
@use '@microphi/styles/scss/main';`,
    sections: [
      {
        heading: 'Layout in the markup',
        text: ['A row that stacks into a column on narrow screens, and two children sharing it:'],
        code: `<div class="fx-flex fx-flex-col md:fx-flex-row
            fx-justify-between fx-items-center fx-gap-4">
  <div class="fx-w-50">Half width</div>
  <div class="fx-grow-1">The rest</div>
</div>`,
      },
      {
        heading: 'What is in it',
        rows: [
          ['Display', '`fx-flex`, `fx-grid`, `fx-block`, `fx-hidden`'],
          ['Flex', '`fx-flex-row`, `fx-flex-col`, `fx-flex-wrap`, `fx-grow-1`, `fx-shrink-0`, `fx-justify-between`, `fx-items-center`, `fx-fill-row`'],
          ['Grid', '`fx-grid-cols-3`, `fx-col-span-2`, `fx-col-start-1`, `fx-row-span-2`, `fx-place-self-center`'],
          ['Spacing', '`fx-p-4`, `fx-px-2`, `fx-mt-1`, `fx-m-a`, `fx-gap-4`, `fx-gap-row-2`'],
          ['Sizing', '`fx-w-50`, `fx-w-full`, `fx-h-full`, `fx-vh-50`, `fx-min-w-*`, `fx-max-h-*`'],
          ['Position', '`fx-relative`, `fx-absolute`, `fx-sticky`, `fx-inset-0`, `fx-z-10`'],
          ['Type', '`fx-text-{step}`, `fx-headline-1`, `fx-title`, `fx-body-1`, `fx-caption`, `fx-uppercase`'],
        ],
      },
      {
        heading: 'Responsive variants',
        text: [
          'Layout utilities take a breakpoint prefix and apply from that width up: `sm:` 640px, `md:` 768px, `lg:` 1024px, `xl:` 1280px, `xxl:` 1536px. The breakpoints are a `!default` map, so a project can bring its own.',
        ],
        code: `<div class="fx-grid fx-grid-cols-1 sm:fx-grid-cols-2
            lg:fx-grid-cols-3 fx-gap-4">...</div>`,
      },
      {
        heading: 'The fluid scale',
        text: [
          'Spacing classes resolve to Utopia space variables (`--fx-3xs` to `--fx-2xl`), and `fx-text-{step}` to type steps (`--fx-typography--4` to `--fx-typography-6`): generate both with Utopia and the `fx` prefix. The semantic classes map to fixed steps: `fx-title` is step 1, `fx-body-1` step -1, `fx-caption` step -3.',
          'A project whose Utopia variables have other names maps them when it loads the library:',
        ],
        code: `@use '@microphi/styles/scss/main' with (
  $typography-vars: (
    0: var(--step-0),
    1: var(--step-1),
    -1: var(--step--1),
  )
);`,
      },
    ],
    ...pkg('styles'),
  },
  {
    slug: 'di',
    kicker: 'Everywhere',
    title: '@microphi/di',
    tagline: 'Dependency injection, with a dependency graph',
    lead: [
      'The container every other package is built on. Classes declare what they need with decorators, the container resolves the graph, and every provider is a singleton.',
      'It runs the same in the browser, on Node and in a Worker: flux components inject services from it, endpoints inject their storage from it, and tests swap any of them out with a `TestBed`.',
    ],
    install: 'npm i @microphi/di reflect-metadata',
    sections: [
      {
        heading: 'Injectables and the root',
        text: [
          'Decorate a class with `@Injectable()` and ask for its dependencies with `@Inject(Class)`. Register the providers on a root class with `@DI` and bootstrap it; `injector(Class)` hands out the instance anywhere after that.',
        ],
        code: `@Injectable()
export class Greeter {
  sayHello(name: string) { return 'Hello ' + name; }
}

@Injectable()
export class Consumer {
  constructor(@Inject(Greeter) private greeter: Greeter) {}
}

@DI({ providers: [Greeter, Consumer] })
class App {}

bootstrap(App);
injector(Greeter).sayHello('ada');`,
      },
      {
        heading: 'Abstract tokens, swapped implementations',
        text: [
          'A token can be an abstract class, so code depends on a contract and the app picks the implementation: `{ provide: Clock, useClass: SystemClock }` in production, a fixed clock in a test. flux uses the same move for its router, endpoint for its platform handler, sql for its driver.',
        ],
        code: `@Injectable()
export abstract class Clock {
  abstract now(): number;
}

@DI({ providers: [{ provide: Clock, useClass: SystemClock }] })
class App {}`,
      },
      {
        heading: 'Cycles are an error, with the path',
        text: [
          'The container keeps the dependency graph. A cycle that closes through providers (A is provided by an implementation that injects something that injects A) throws `DI003` the first time one of its classes is built, naming the path: `A -> B -> A`. No stack overflow, no half-built singleton.',
        ],
      },
      {
        heading: 'Aspects',
        text: ['Method decorators that work on any class, injectable or not:'],
        rows: [
          ['`@Before(fn)`', 'runs with the arguments first; what it returns replaces them'],
          ['`@After(fn)`', 'runs with the return value; what it returns is what the caller gets'],
          ['`@Cache({ ttl, trackBy, cacheErrors })`', 'caches the result per instance and per arguments; concurrent callers of a pending Promise share it'],
        ],
        code: `class SongDb {
  @Cache({ ttl: 60_000, trackBy: (id: string) => id })
  async fetchCoverArt(id: string) {
    return fetch('/cover/' + id);
  }
}`,
        after: [
          'The ttl reads `Date.now()` unless the instance carries a clock under `CacheClockSymbol`: give it an rxjs `TestScheduler` and the ttl runs on virtual time.',
        ],
      },
      {
        heading: 'Testing',
        text: [
          '`TestBed.configure()` resets the container and registers the providers given, so every test starts from fresh singletons with its own overrides. `Mocked(Class, overrides?)` builds a class whose methods are all mocks: `vi.fn()` under vitest, `jest.fn()` under jest.',
        ],
        code: `beforeEach(() => {
  TestBed.configure({
    providers: [
      UserService,
      {
        provide: HttpService,
        useClass: Mocked(HttpService, {
          get: () => of({ id: 1 }),   // a custom implementation
          post: 'NO_MOCK',            // keep the real one
        }),
      },
    ],
  });
  service = TestBed.inject(UserService);
});`,
      },
    ],
    ...pkg('di'),
  },
  {
    slug: 'store',
    kicker: 'Everywhere',
    title: '@microphi/store',
    tagline: 'State management in pure RxJS',
    lead: [
      'A store is a class. Each action is an `@Effect()` method that returns an Observable and an `@Reduce()` method that folds what it emits into the state; the store wires them by name and checks, when it is built, that none is missing.',
      'No action objects, no switch statements, no framework: it is RxJS all the way down, and it runs wherever RxJS does.',
      'And it is where testing gets easy: reducers and effects are plain methods you call directly, while loading, errors, concurrency and timing belong to the store. Your tests cover your state logic and nothing else. [Jump to testing](#testing-only-your-logic).',
    ],
    install: 'npm i @microphi/store @microphi/di rxjs reflect-metadata',
    sections: [
      {
        heading: 'State, actions, effects and reducers',
        text: [
          'The actions are an interface: each takes the arguments `dispatch` takes and returns an Observable. A reducer is named `on` + the action in PascalCase, and receives the state and the value the effect emitted. `implements makeStore<...>` makes the compiler check that every pair exists.',
        ],
        code: `interface UsersActions {
  findAll: () => Observable<string[]>;
  findOne: (id: string) => Observable<string>;
}

class UsersStore extends Store<UsersState, UsersActions>
  implements makeStore<UsersState, UsersActions> {

  constructor() {
    super({ users: [] });   // serializable: each instance gets a deep copy
  }

  @Effect()
  findAll() {
    return fromFetch('/api/users').pipe(switchMap((r) => r.json()));
  }

  @Reduce()
  onFindAll(state: UsersState, users: string[]) {
    return { ...state, users };
  }
}`,
      },
      {
        heading: 'Dispatch and select',
        text: [
          '`dispatch` is typed against the actions interface: a wrong name or a wrong argument does not compile. `select` projects the state and emits only when the projection changes.',
        ],
        code: `const store = new UsersStore();

store.select(({ users }) => users).subscribe(render);

store.dispatch('findAll');
store.dispatch('findOne', 'alice');`,
      },
      {
        heading: 'Loading and errors, for free',
        text: [
          'Every action is treated as async, so every action has a loading state: `getLoadingFor(\'findOne\')` is a boolean stream, `loading$` carries the whole event. An effect that errors is logged and reported on `loading$`, the state is left alone, and the action can be dispatched again: one failed request does not kill the store.',
          'An effect that emits more than once (a socket, a polling loop) reduces every value, so the state follows it after the dispatch that started it.',
        ],
      },
      {
        heading: 'A concurrency strategy per action',
        text: ['When an action is dispatched again while its last effect is still running, the strategy passed to `@Effect` decides:'],
        rows: [
          ['`switchMap` (default)', 'the pending effect is cancelled; only the latest one reduces'],
          ['`mergeMap`', 'effects run in parallel; each reduces as it completes'],
          ['`concatMap`', 'effects run one after another, in dispatch order'],
          ['`exhaustMap`', 'a dispatch made while the effect runs is dropped (no effect, no reducer, no loading event): for work that must not run twice at once, like a token refresh'],
        ],
      },
      {
        heading: 'Operators as decorators',
        text: [
          '`@Cache` skips the effect for arguments it has seen within the ttl, `@DebounceTime(ms)` debounces dispatches, `@DelayTime(ms)` delays each result (with `concatMap`, a rate limit). They read the store\'s scheduler, so a test provides a `TestScheduler` as `StoreScheduler` and drives ttls and delays with marbles instead of real waits.',
        ],
        code: `@Effect('switchMap')
@DebounceTime(300)
search(query: string) {
  return fromFetch('/api/search?q=' + query).pipe(switchMap((r) => r.json()));
}`,
      },
      {
        heading: 'Testing: only your logic',
        text: [
          '`@Effect` and `@Reduce` only record metadata: they leave the methods exactly as you wrote them. Everything around them (the loading events, catching errors, the concurrency strategy, `@DebounceTime`, `@DelayTime`) runs in the pipeline `dispatch` feeds, and that pipeline is the store\'s job, tested once in the package.',
          'What is left to you is two kinds of plain method, and you test them by calling them. The examples below use this store, whose API service is injected:',
        ],
        code: `@Injectable()
export class TodosStore extends Store<TodosState, TodosActions> {
  constructor(@Inject(TodosApi) private api: TodosApi) {
    super({ todos: [], query: '' });
  }

  @Effect('switchMap')
  @DebounceTime(300)
  search(query: string) { return this.api.search(query); }

  @Reduce()
  onSearch(state: TodosState, todos: Todo[]) {
    return { ...state, todos };
  }

  @Effect('mergeMap')
  toggle(id: string) { return this.api.toggle(id); }

  @Reduce()
  onToggle(state: TodosState, todo: Todo) {
    return { ...state, todos: state.todos.map((t) => t.id === todo.id ? todo : t) };
  }
}`,
        after: [
          'A whole test of it, store and mocked API included, is a few lines: build it with `TestBed`, call the method, check the result. No dispatch, no waiting on the store, no timers:',
        ],
      },
      {
        heading: 'A first test',
        code: `import { Mocked, TestBed } from '@microphi/di';
import { of } from 'rxjs';

describe('TodosStore', () => {
  const a = { id: '1', title: 'write the tests', done: false };
  let store: TodosStore;
  let api: TodosApi;

  beforeEach(() => {
    TestBed.configure({
      providers: [TodosStore, { provide: TodosApi, useClass: Mocked(TodosApi) }],
    });
    store = TestBed.inject(TodosStore);
    api = TestBed.inject(TodosApi);
  });

  it('puts the todos it found in the state', () => {
    expect(store.onSearch({ todos: [], query: 'write' }, [a]))
      .toEqual({ todos: [a], query: 'write' });
  });

  it('asks the API to toggle', () => {
    vi.mocked(api.toggle).mockReturnValue(of({ ...a, done: true }));

    let toggled: Todo | undefined;
    store.toggle('1').subscribe((todo) => toggled = todo);

    expect(api.toggle).toHaveBeenCalledWith('1');
    expect(toggled?.done).toBe(true);
  });
});`,
      },
      {
        heading: 'Reducers: any state in, state out',
        text: [
          'A reducer is a pure function of the state and a value. Hand it whatever state the case needs, written out in the test: no chain of dispatches to get there, no subscription, nothing asynchronous. The edge cases (an empty list, an id that is not there, a state that "cannot happen") each cost one line.',
        ],
        code: `beforeEach(() => {
  TestBed.configure({
    providers: [TodosStore, { provide: TodosApi, useClass: Mocked(TodosApi) }],
  });
  store = TestBed.inject(TodosStore);
  api = TestBed.inject(TodosApi);
});

it('replaces the toggled todo and keeps the rest', () => {
  const state = { todos: [a, b], query: 'x' };

  expect(store.onToggle(state, { ...b, done: true }))
    .toEqual({ todos: [a, { ...b, done: true }], query: 'x' });
});

it('ignores a todo it does not have', () => {
  const state = { todos: [a], query: '' };

  expect(store.onToggle(state, b)).toEqual(state);
});`,
      },
      {
        heading: 'Effects: just the call',
        text: [
          'An effect is a method that returns an Observable. Call it, subscribe, and check what it emits and what it asked of its services: the services are mocks from `Mocked`, so nothing touches the network. `@DebounceTime(300)` on `search` does not apply here, because it belongs to dispatch: the call answers at once, and the test needs no timers.',
        ],
        code: `it('searches through the API', () => {
  vi.mocked(api.search).mockReturnValue(of([a]));

  let todos: Todo[] | undefined;
  store.search('a').subscribe((value) => todos = value);

  expect(todos).toEqual([a]);
  expect(api.search).toHaveBeenCalledWith('a');
});`,
        after: [
          '`@Cache` is the exception: it wraps the method itself, so it applies to direct calls too. It caches per store instance, and `TestBed.configure` in `beforeEach` builds a new store for every test, so every test starts with an empty cache.',
        ],
      },
      {
        heading: 'What you do not have to test',
        text: ['Dispatch any action and the store provides all of this. None of it shows up in the tests for your effects and reducers:'],
        rows: [
          ['Loading state', '`getLoadingFor(action)` goes `true` on dispatch and `false` when the effect answers; `loading$` carries the payload and the response'],
          ['Errors', 'a failed effect is logged and reported on `loading$` with its `error`; the state is left as it was and the action can be dispatched again'],
          ['Concurrency', '`switchMap`, `mergeMap`, `concatMap` or `exhaustMap` per action: cancelling, ordering and dropping are not code you write'],
          ['Timing', '`@DebounceTime`, `@DelayTime` and the ttl of `@Cache`, on the store\'s scheduler'],
          ['Wiring', 'a missing effect or reducer throws when the store is built; a wrong action name or argument does not compile'],
        ],
      },
      {
        heading: 'When you do want the timing',
        text: [
          'To check how actions behave over time, for example that a search debounces as you type, provide a `TestScheduler` as `StoreScheduler`. Every store then keeps time on it, and the whole pipeline (debounce, delay, cache ttl) runs on virtual time: 400 ms in a marble diagram, not 400 ms of waiting.',
        ],
        code: `it('debounces the search as you type', () => {
  TestBed.configure({
    providers: [
      TodosStore,
      { provide: TodosApi, useClass: Mocked(TodosApi, { search: (q: string) => of(q === 'ab' ? [b] : [a]) }) },
      { provide: StoreScheduler, useClass: TestScheduler },
    ],
  });
  const scheduler = TestBed.inject(StoreScheduler) as unknown as TestScheduler;
  const store = TestBed.inject(TodosStore);

  scheduler.run(({ expectObservable }) => {
    store.dispatch('search', 'a');
    scheduler.schedule(() => store.dispatch('search', 'ab'), 100);

    // 'a' is dropped; 'ab' lands 300 ms after the last keystroke
    expectObservable(store.select((s) => s.todos)).toBe('a 399ms b', { a: [], b: [b] });
  });
});`,
        after: [
          'The `TestScheduler` here is the one from `@datakitchen/rxjs-marbles`, which plugs rxjs marbles into vitest and jest assertions.',
        ],
      },
    ],
    ...pkg('store'),
  },
  {
    slug: 'list',
    kicker: 'Everywhere',
    title: '@microphi/list',
    tagline: 'Ordered list, lookup by id',
    lead: [
      'A `Map` of entities plus an array of ids: iteration follows the array, lookups by id go straight to the map. The ordered collection you keep rebuilding with `findIndex`, done once.',
    ],
    install: 'npm i @microphi/list rxjs',
    sections: [
      {
        heading: 'How to use',
        text: ['Give it the id field and, optionally, the initial items. It is iterable, in order.'],
        code: `const users = new List<User>('id', [
  { id: 'a', name: 'alice' },
  { id: 'b', name: 'bob' },
]);

users.get('a');   // { id: 'a', name: 'alice' }
users.has('c');   // false
users.size;       // 2

[...users].map((u) => u.name);`,
      },
      {
        heading: 'Where things go',
        text: ['Every method takes one item or many. What happens depends on whether the id is new:'],
        rows: [
          ['`upsert(...items)`', 'new: appended; existing: replaced in place'],
          ['`append(...items)`', 'new: appended; existing: replaced and moved to the end'],
          ['`prepend(...items)`', 'new: added at the start; existing: replaced and moved to the start'],
          ['`delete(...items)`', 'removed'],
          ['`clear()`', 'removes everything'],
        ],
      },
      {
        heading: 'Watching changes',
        text: ['Every mutation emits on `operations$`, with the operation, the payload and a timestamp: enough to sync a view, a cache or another process.'],
        code: `users.operations$.subscribe(({ op, payload }) => {
  console.log(op, payload);  // 'upsert' | 'append' | 'prepend' | 'delete' | 'clear'
});`,
        after: ['`@microphi/json-db` keeps its documents in one.'],
      },
    ],
    ...pkg('list'),
  },
  {
    slug: 'debug',
    kicker: 'Everywhere',
    title: '@microphi/debug',
    tagline: 'Namespaced debug logging',
    lead: [
      'A `console.log` per namespace, off unless the namespace is switched on. Logs stay in the code, where they help the next person, and out of the output until someone asks for them.',
    ],
    install: 'npm i @microphi/debug',
    sections: [
      {
        heading: 'How to use',
        text: [
          'Each namespace gets its own colour, and each line is prefixed with the time, or with the milliseconds since the previous line when they come less than a second apart: a cheap profiler.',
        ],
        code: `const d = getDebugger('musicbox:player');

d('loading', { track: 42 });`,
      },
      {
        heading: 'Switching it on',
        text: [
          'A comma-separated list of regular expressions: on Node in the `DEBUG` variable, in the browser in `localStorage.debug`. On a Worker without `nodejs_compat` there is neither, and every namespace is off.',
        ],
        code: `DEBUG=musicbox:.*,db node app.js

// in the browser console
localStorage.debug = 'musicbox:.*';`,
      },
      {
        heading: 'Shipping logs elsewhere',
        text: [
          '`onMessage` receives every message, matching or not, as long as `DEBUG` is set: send them to a server, a file, a ring buffer for crash reports. On Node, importing `@microphi/debug/console-to-file` sends every `console.log` to the file in `CONSOLE_LOG_FILE`.',
        ],
        code: `onMessage(({ formattedTime, namespace, args }) => {
  buffer.push({ formattedTime, namespace, args });
});`,
      },
    ],
    ...pkg('debug'),
  },
  {
    slug: 'endpoint',
    kicker: 'On the server',
    title: '@microphi/endpoint',
    tagline: 'One API class, any platform',
    lead: [
      'Decorate a class with `@Endpoint` and its methods with `@Lambda`. The metadata those decorators record binds each method to a platform at run time (AWS Lambda, Express, Cloudflare Workers or MCP tools for agents), and generates the `functions` block of `serverless.yml` at deploy time.',
      'The endpoint is a plain injectable: it injects its services from `@microphi/di`, and a test calls its methods with plain arguments.',
    ],
    install: 'npm i @microphi/endpoint @microphi/di @microphi/debug reflect-metadata',
    sections: [
      {
        heading: 'An endpoint',
        code: `@Endpoint({ name: 'books', basePath: '/api', cors: true })
@Injectable()
export class BooksEndpoint {
  constructor(@Inject(Library) private library: Library) {}

  @Lambda({ method: 'GET', path: '/books/{isbn}' })
  findOne(@Path('isbn') isbn: string) {
    return this.library.get(isbn);
  }

  @Lambda({ method: 'POST', path: '/books' })
  create(@Body(Book) book: z.infer<typeof Book>) {
    return this.library.upsert(book);
  }
}`,
        after: [
          'Parameters come from `@Path`, `@Body`, `@Header` and `@Query`. Each takes an optional [Standard Schema](https://standardschema.dev) (zod, valibot, arktype): the value is validated before the method runs and the method gets the schema\'s output, coerced and defaulted. Invalid input is a 400 that lists every issue.',
        ],
      },
      {
        heading: 'Choose the platform when you deploy',
        text: ['`@Serverless` names the endpoints and provides the handler for the platform; nothing in the endpoint changes.'],
        rows: [
          ['`AwsEventHandler`', 'AWS Lambda: export each method as a function handler'],
          ['`ExpressEventHandler`', 'Express: mount each lambda from its metadata'],
          ['`WorkerEventHandler`', 'Cloudflare Workers, or any Fetch API runtime'],
          ['`McpEventHandler`', 'Model Context Protocol tools'],
          ['`LambdaTestingHandler`', 'tests: arguments pass straight through'],
        ],
        code: `@Serverless({
  service: [BooksEndpoint, AuthorsEndpoint],
  providers: [{ provide: LambdaDefaultHandler, useClass: WorkerEventHandler }],
})
class App {}

export default worker(App);`,
      },
      {
        heading: 'On a Worker',
        list: [
          'Paths use the AWS notation: `{id}` is a segment, `{path+}` the rest; literal segments win over parameters, so `/books/new` is tried before `/books/{isbn}`.',
          'A method answers with its value as JSON, with 204 when it returns nothing, or with the `Response` it returns, untouched.',
          'No match is a 404, a known path with the wrong method a 405 with `Allow`. `route(request)` returns `undefined` instead, to fall through to static assets.',
          'Only the Fetch API is used, so the same router runs, and is tested, on Node.',
        ],
      },
      {
        heading: 'The same endpoint, for agents',
        text: [
          'With `McpEventHandler`, every `@Lambda` becomes an MCP tool: `books_findOne`, described by its `description` and its route, with an input schema built from the parameter schemas (`.describe()` included). Errors, validation ones too, come back as results the model can read and retry from.',
        ],
        code: `const { tools, call } = mcpTools(BooksEndpoint);

server.setRequestHandler(ListToolsRequestSchema, () => ({ tools }));
server.setRequestHandler(CallToolRequestSchema, (req, extra) =>
  call(req.params.name, req.params.arguments, extra));`,
      },
      {
        heading: 'Errors',
        text: [
          'Throw `HttpError(404, ...)` for anything that is not a 500. Its message is `[404] ...`, the form API Gateway matches, and every handler answers it with that status; anything else is a 500.',
        ],
      },
    ],
    ...pkg('endpoint'),
  },
  {
    slug: 'sql',
    kicker: 'On the server',
    title: '@microphi/sql',
    tagline: 'SQLite storage from decorated entities',
    lead: [
      'Tables are classes: `@Entity`, `@PrimaryKey`, `@Column`, `@JsonColumn`. Group them with `@SqlStorage` and the same async storage runs over Node\'s built-in `node:sqlite`, libSQL / Turso or Cloudflare D1.',
    ],
    install: 'npm i @microphi/sql @microphi/di reflect-metadata',
    sections: [
      {
        heading: 'Entities',
        code: `@Entity('books')
export class Book {
  @PrimaryKey() isbn!: string;
  @Column({ type: 'TEXT', nullable: false }) title!: string;
  @Column({ type: 'REAL' }) rating?: number;
  @Column({ type: 'BOOLEAN' }) inPrint?: boolean;
  @JsonColumn() genres?: string[];
}

@SqlStorage([Book])
@Injectable()
export class Library extends SqliteStorage {}`,
        after: [
          'Every table also gets `created` and `modified` timestamps; `created` survives upserts. Pass `type` explicitly when the code is bundled by esbuild (wrangler, tsx, vite): it does not emit the metadata `@Column()` would infer it from.',
        ],
      },
      {
        heading: 'Drivers',
        rows: [
          ['`NodeSqliteDriver`', 'Node ≥ 22.13, from `@microphi/sql/node` so Worker bundles never see a `node:` import'],
          ['`D1Driver`', 'a Cloudflare D1 binding; tables come from a wrangler migration, written by `schemaSql([Book])`'],
          ['`LibsqlDriver`', 'a `@libsql/client` client: native for `file:` databases, `/web` for Lambda, Workers and Deno'],
        ],
        text: ['Anything else that speaks SQLite works by extending `SqlDriver`: `all`, `first`, `run`, an atomic `batch` and its parameter limit.'],
      },
      {
        heading: 'The driver is a provider',
        text: [
          '`SqlDriver` is an injectable token and `SqliteStorage` injects it: the app provides the connection, the storage never knows which one it got, and a test provides an in-memory database through `TestBed`.',
        ],
        code: `class Db extends D1Driver {
  constructor() { super(env.DB); }
}

@DI({ providers: [{ provide: SqlDriver, useClass: Db }, Library] })
class App {}`,
      },
      {
        heading: 'The storage API',
        rows: [
          ['`get`, `getAll`, `getByIds`, `has`', 'reads by key; `getByIds` chunks to the driver\'s parameter limit'],
          ['`getPaged({ where, whereParams, orderBy, limit, offset })`', 'a filtered, ordered page'],
          ['`getCount`, `getDistinctColumnPaged`, `countDistinctColumn`', 'counts and distinct values'],
          ['`upsert(...docs)`', 'insert or replace, atomically: one transaction, or one D1 batch'],
          ['`remove`, `execDelete`, `deleteAll`', 'deletes'],
          ['`migrate()`', 'creates every missing table; libSQL also has a file migrator, one transaction per file'],
        ],
        after: ['`where` and `orderBy` are trusted SQL: values go through the params, never into the string. Table and column names are always quoted.'],
      },
    ],
    ...pkg('sql'),
  },
  {
    slug: 'json-db',
    kicker: 'On the server',
    title: '@microphi/json-db',
    tagline: 'A JSON file database with search',
    lead: [
      'Documents as JSON files on disk, full-text search through [minisearch](https://github.com/lucaong/minisearch). Storage for CLIs, prototypes and small services, with no server to run and files you can read, diff and commit.',
    ],
    install: 'npm i @microphi/json-db @microphi/list minisearch rxjs',
    sections: [
      {
        heading: 'How to use',
        code: `// stores users under .data/users/
const users = new JsonStorage<User>('users', '.data');

await users.upsert({ id: '1', name: 'superman' }, { id: '2', name: 'batman' });

await users.get('2');
users.has('1');      // true
users.getCount();    // 2

await users.remove('1');`,
        after: [
          'Each document is `<basePath>/<entity>/<id>.json`. An `index.json` beside them tracks every document with its `created` and `modified` time.',
        ],
      },
      {
        heading: 'Full-text search',
        text: ['Pass minisearch options and documents are indexed as they are written, updated and removed:'],
        code: `const users = new JsonStorage<User>('users', '.data', {
  fields: ['name'],
  idField: 'id',
});

users.search('batman', { fields: ['name'] });`,
      },
      {
        heading: 'Writes in bursts',
        text: [
          'Index updates queue through RxJS and `index.json` is written once writes have been quiet for three seconds (configurable, with its own scheduler for tests), so an import of ten thousand documents does not rewrite the index ten thousand times.',
        ],
      },
    ],
    ...pkg('json-db'),
  },
];

const FLUX = {
  source: `${REPO}/packages/flux#readme`,
  npm: 'https://www.npmjs.com/package/@microphi/flux',
};

export const GUIDE_DOCS: Doc[] = [
  {
    slug: 'introduction',
    kicker: 'Getting started',
    title: 'Introduction',
    tagline: 'Web components built around RxJS',
    lead: [
      'flux is a framework for building user interfaces out of native custom elements. You write a decorated class and a template; flux compiles the template once, defines the class as a real element with its own shadow DOM, and keeps it up to date as your properties change.',
      'It is part of microphi, a set of small TypeScript packages that share one dependency-injection container and one decorator-driven design, from the browser to the database.',
    ],
    install: 'npm i @microphi/flux @microphi/di rxjs reflect-metadata',
    sections: [
      {
        heading: 'Why flux',
        rows: [
          ['Native custom elements', 'every component is registered with `customElements.define`: no wrapper, no runtime adapter. Use it from plain HTML, a CMS, React or Vue; inputs are properties, outputs are DOM events.'],
          ['RxJS built in', 'a property holding an Observable renders as its latest value. flux subscribes while the element is on the page and unsubscribes when it leaves: no async pipe, no `subscribe`, no `takeUntil`.'],
          ['Compiled, fine-grained updates', 'a template becomes a list of bindings once. An assignment re-runs only the bindings that read it, through getters and methods; keyed rows move instead of re-rendering.'],
          ['Typed templates', '`flux-check` type-checks every template against its component, with errors on the template\'s own line and column.'],
          ['Small, and CSP-safe', `the same counter app ships in ${gzip('flux')} KB gzipped, DI and RxJS included, against ${gzip('Angular')} KB for Angular and ${gzip('React')} KB for React ([the method](/docs/performance)). No \`eval\`, no \`new Function\`: pages run under a strict Content Security Policy.`],
          ['Prerendered, then hydrated', 'render to Declarative Shadow DOM at build time, and let the client adopt the markup. [Prerendering and hydration](/docs/ssr).'],
        ],
      },
      {
        heading: 'What a component looks like',
        code: `import { Component, html } from '@microphi/flux';

@Component({
  selector: 'fx-counter',
  template: html\`
    <button (click)="counter = counter - 1">-</button>
    <span>{{ counter }}</span>
    <button (click)="counter = counter + 1">+</button>
  \`,
})
export class FxCounter {
  counter = 0;
}`,
        after: [
          'Then `<fx-counter></fx-counter>` anywhere in the page. [Try it in the playground](/playground), or follow the [quick start](/docs/quick-start).',
        ],
      },
      {
        heading: 'Status',
        text: [
          'flux is experimental: the API is settling and breaking changes are announced in the changelog. This site runs on it, prerendered and hydrated, and every example on it is type-checked and tested.',
        ],
      },
    ],
    ...FLUX,
  },
  {
    slug: 'quick-start',
    kicker: 'Getting started',
    title: 'Quick start',
    tagline: 'From an empty folder to a running component',
    lead: [
      'flux needs TypeScript with legacy decorators, RxJS and `@microphi/di`. Any bundler works; the examples use Vite.',
    ],
    install: 'npm i @microphi/flux @microphi/di rxjs reflect-metadata',
    sections: [
      {
        heading: 'Enable decorators',
        text: [
          'flux reads its decorators the TypeScript way: turn on `experimentalDecorators` in `tsconfig.json`.',
        ],
        code: `{
  "compilerOptions": {
    "experimentalDecorators": true
  }
}`,
      },
      {
        heading: 'Write a component',
        text: [
          'A component is a class decorated with `@Component`, with a selector that contains a dash (the custom element rule) and a template. Styles in the template are scoped by the shadow DOM, and `<slot>` works as usual.',
        ],
        code: `import { Component, html } from '@microphi/flux';

@Component({
  selector: 'fx-counter',
  template: html\`
    <style>
      .row { display: flex; gap: 6px; }
    </style>

    <div class="row">
      <button (click)="decrease()">-</button>
      <span>{{ counter }}</span>
      <button (click)="increase()">+</button>
    </div>
  \`,
})
export class FxCounterComponent {
  counter = 0;

  increase() { this.counter++; }
  decrease() { this.counter--; }
}`,
      },
      {
        heading: 'Bootstrap the app',
        text: [
          'List every component in `@App({ declarations })` and the services from `@microphi/di` in `providers`, then call `bootstrap`. Components render once every component of the app is defined.',
        ],
        code: `import 'reflect-metadata';
import { App, bootstrap } from '@microphi/flux';
import { FxCounterComponent } from './fx-counter.component';

@App({
  declarations: [FxCounterComponent],
  providers: [], // @microphi/di providers
})
class FluxApp {}

bootstrap(FluxApp);`,
        after: [
          'Put `<fx-counter></fx-counter>` in `index.html` and start the dev server.',
        ],
      },
      {
        heading: 'Check the templates',
        text: [
          '`flux-check`, from `@microphi/flux-language-service`, type-checks the project and every template against its component. Run it in CI and after every change.',
        ],
        code: `$ npm i -D @microphi/flux-language-service
$ npx flux-check -p tsconfig.json`,
      },
      {
        heading: 'Next',
        list: [
          '[Components](/docs/components): inputs, outputs, services and styles.',
          '[Templates and rendering](/docs/templates): bindings, lists, Observables and what re-renders when.',
          '[Routing](/router) and [prerendering](/docs/ssr), when the app grows into a site.',
          'Using a coding agent? Point it at [/llms-full.txt](/agents) first.',
        ],
      },
    ],
    ...FLUX,
  },
  {
    slug: 'components',
    kicker: 'Guide',
    title: 'Components',
    tagline: 'Decorated classes, defined as native elements',
    lead: [
      'A flux component is a class and a template. flux defines it as a custom element whose shadow root holds the rendered template; the instance is the element\'s controller.',
    ],
    sections: [
      {
        heading: 'Inputs and outputs',
        text: [
          'An `@Input()` is a property a parent sets with `[name]="expr"` (objects included); react to changes in `fxOnChanges`. An `@Output()` is an `EventEmitter`: `emit(value)` dispatches a `CustomEvent` on the host, and a parent listens with `(name)="handler($event.detail)"`, typed by `flux-check`.',
        ],
        code: `@Component({
  selector: 'task-item',
  template: html\`<p (click)="toggled.emit(task.id)">{{ task.title }}</p>\`,
})
export class TaskItem {
  @Input() task!: Task;
  @Output() toggled = new EventEmitter<string>();
}

// in a parent template
<task-item [task]="task" (toggled)="toggle($event.detail)"></task-item>`,
        after: [
          'Events do not bubble by default: `new EventEmitter<number>({ bubbles: true, composed: true })` lets one cross shadow roots. `@Output(\'track-ended\')` names the event explicitly.',
        ],
      },
      {
        heading: 'Services',
        text: [
          'Components get no constructor injection (the constructor receives the host element). Get services from `@microphi/di` with `injector(Service)` in `fxOnInit` or later, and list them in `@App({ providers })`. See [@microphi/di](/ecosystem/di).',
        ],
        code: `fxOnInit() {
  this.left$ = injector(TimerStore).select((s) => s.left);
}`,
      },
      {
        heading: 'Styles',
        text: [
          'A `<style>` in the template, or the `style` / `styleUrls` options, apply inside the shadow root only. `registerGlobalStyles(...urls)` adds stylesheets to every component\'s shadow root; custom properties set on the page inherit into every component, which is how this site themes them all. `html` and `css` are no-op template tags, there for editor highlighting.',
        ],
      },
      {
        heading: 'Using components outside flux',
        text: [
          'A flux component is a real element, so any page can use it: load the module that defines it and write the tag. Set inputs as properties and listen to outputs as DOM events, from plain JavaScript, React or Vue. The [home page](/#elements) has a live example.',
        ],
      },
      {
        heading: 'Testing',
        text: [
          'Tests run in jsdom. Declare an `@App` with the components under test, provide services with `TestBed.configure` (and `Mocked` classes, both from `@microphi/di`), create the element with `document.createElement`, append it, wait a task, then assert on its `shadowRoot`; `element.controller` is the instance.',
        ],
        code: `@App({ declarations: [TaskItem] }) class TestApp {}

const element = document.createElement('task-item') as HTMLElement & { controller: TaskItem };
document.body.append(element);
element.controller.task = { id: '1', title: 'Write the test' };
await new Promise((resolve) => setTimeout(resolve));

expect(element.shadowRoot!.textContent).toContain('Write the test');`,
      },
    ],
    ...FLUX,
  },
  {
    slug: 'templates',
    kicker: 'Guide',
    title: 'Templates and rendering',
    tagline: 'Compiled once, updated where it changed',
    lead: [
      'A template is HTML with bindings. flux compiles it once per component into a list of bindings, evaluates them with its own small expression parser (no `eval`), and re-evaluates only the ones whose inputs changed.',
    ],
    sections: [
      {
        heading: 'Lists and conditions',
        text: [
          'Repeat and toggle an element with attributes on the element itself. On one element `fx-for` applies first, so `fx-if` filters rows. Rows are keyed by `track`: when the list changes, existing rows are kept and moved, not re-created, and a moved row keeps its focus and running animations where the browser has `moveBefore`.',
        ],
        code: `<ul>
  <li fx-for="user of users; track user.id" fx-if="user.active" (click)="select(user)">
    {{ index }}. {{ user.name | upper }}
  </li>
</ul>
<p fx-if="users.length === 0">No users</p>
<p fx-else>{{ users.length }} users</p>`,
      },
      {
        heading: 'Observables in templates',
        text: [
          'A property holding an Observable (a `Subject`, a store\'s `select(...)`, any stream) reads as its latest value: `{{ users$ }}` renders the users. flux subscribes while the element is in the document, unsubscribes when it is removed, and swaps the subscription when another Observable is assigned. Initialise the property (`user$: Observable<User> = EMPTY`): only owned properties are watched.',
          'In an event handler the property is still the Observable, so `(input)="query$.next($event.target.value)"` works. To pass the value, read it with `| async` or name it with `fx-let` on an enclosing element:',
        ],
        code: `<section fx-let="album = album$" fx-if="album">
  <h1>{{ album.title }}</h1>
  <button (click)="play(album)">Play</button>
</section>
<p fx-else>loading</p>`,
      },
      {
        heading: 'What re-renders, and when',
        text: [
          'When a property is assigned, only the bindings that read it during their last evaluation are re-evaluated (reads inside getters and methods count), and the DOM is touched only where a value differs. Changes made in the same task are batched into one update.',
          'After an event handler every binding is re-evaluated, so in-place mutations from handlers (`items.push(x)`) show up. Anywhere else (a timer, a subscription, a service callback) assign a new reference (`this.items = [...this.items, x]`) or call `markForCheck(this)`. State read from outside the component also needs `markForCheck(this)` when it changes.',
          'Only properties the instance owns are watched: declare `note: string | undefined = undefined`, not `note?: string`. The [task board on the home page](/#demo) shows the dependency tracking live.',
        ],
      },
      {
        heading: 'Expressions',
        text: [
          'Expressions are a JavaScript subset: literals, array and object literals, `a.b`, `a?.b`, `a[k]`, calls, `! - +`, arithmetic, comparisons, `&& || ??`, `c ? a : b`, assignment and pipes. Member access on `null` or `undefined` yields `undefined`. There are no arrow functions, `new`, template literals, `typeof` or regex literals: move anything more complex into a method or a getter.',
        ],
      },
      {
        heading: 'Type-checking',
        text: [
          '`flux-check -p tsconfig.json` type-checks every template against its component: names, members, calls, `[prop]` against the element or the child `@Input`, `$event`, `fx-for` locals, `fx-if` narrowing, and pipes declared in `FluxPipes`.',
        ],
        code: `declare module '@microphi/flux' {
  interface FluxPipes {
    upper: (value: string) => string;
  }
}`,
        after: [
          'Every binding is listed in the [template syntax](/docs/template-syntax) reference.',
        ],
      },
    ],
    ...FLUX,
  },
  {
    slug: 'ssr',
    kicker: 'Guide',
    title: 'Prerendering and hydration',
    tagline: 'Pixels before JavaScript, and no flash when it arrives',
    lead: [
      'Web components are usually invisible until their script runs: crawlers and link previews see an empty tag, and people see a blank page on a slow connection. flux renders the app ahead of time into HTML the browser paints on its own, then lets the client adopt that markup instead of throwing it away.',
      'Every page of this site is built that way. Turn JavaScript off and it is all still here.',
    ],
    sections: [
      {
        heading: 'Declarative Shadow DOM',
        text: [
          'A flux component renders into a shadow root, and HTML can now carry one: `<template shadowrootmode="open">` becomes a real shadow root as the parser reads it, styles included. `@microphi/flux/ssr` serializes a rendered page that way, every root nested in its host with its component\'s `<style>`.',
        ],
        code: `<site-hero>
  <template shadowrootmode="open">
    <style>:host { display: block } ...</style>
    <h1>Web components built around RxJS</h1>
  </template>
</site-hero>`,
      },
      {
        heading: 'Rendering on the server',
        text: [
          'Render the app in a server DOM such as happy-dom, wait for it to settle, serialize. The SSR entry is not part of the main one, so it costs the client nothing.',
        ],
        code: `import { enableHydrationMarkers, serializeChildrenWithShadowRoots, whenSettled } from '@microphi/flux/ssr';
import './main';

enableHydrationMarkers();   // before anything renders: rows and branches are marked

export async function render(body: HTMLElement) {
  await whenSettled(body);  // until the markup stops changing, shadow roots included
  return serializeChildrenWithShadowRoots(body);
}`,
        after: [
          '`whenSettled` throws `FLUX016` when a component keeps changing its markup on a timer, instead of hanging the build.',
        ],
      },
      {
        heading: 'Taking over on the client',
        rows: [
          ['Replace (default)', 'a component that finds a declarative shadow root keeps it on screen, then swaps in the live view in one step. Nothing to import; animations restart and focus is lost.'],
          ['Hydrate (opt-in, ~1 KB gzip)', '`enableHydration()` before the app starts: each component adopts the server\'s nodes, so running animations, focus and scroll survive.'],
        ],
        code: `import { enableHydration } from '@microphi/flux/hydrate';

enableHydration();
bootstrap(App);`,
      },
      {
        heading: 'What hydration keeps, and what it redoes',
        list: [
          'A text or attribute binding whose value the server already shows is not written again.',
          'Property bindings (a child\'s `@Input`, an input\'s `value`) are always applied: HTML does not carry them.',
          '`fx-for` rows are adopted by their track key, and moved, added or removed as needed; `fx-if` branches are adopted when the client picks the same one.',
          'A row or a branch that differs is rendered fresh on its own; a component whose markup does not match its template is rendered again and warns `FLUX017`.',
          'State the client reads from storage (`@HydrateFrom`) replaces what the server rendered.',
        ],
      },
      {
        heading: 'Static, or on request',
        text: [
          'The same `render` works at build time (static pages, as this site does: one happy-dom process per page, each with its own title, description and canonical URL, plus a sitemap) or per request in a server. For content that changes per visitor, render on request; for docs, marketing and blogs, prerender and serve from a CDN.',
          'The [site\'s own build](/docs/this-site) is the worked example.',
        ],
      },
    ],
    source: `${REPO}/packages/flux#prerendering`,
    npm: 'https://www.npmjs.com/package/@microphi/flux',
  },
  {
    slug: 'template-syntax',
    kicker: 'API',
    title: 'Template syntax',
    tagline: 'Every binding a template can hold',
    lead: [
      'The complete list. The [templates guide](/docs/templates) explains how they render; `flux-check` type-checks each of them.',
    ],
    sections: [
      {
        heading: 'Bindings',
        rows: [
          ['`{{ expr }}`', 'text interpolation, also inside attribute values: `href="/users/{{ id }}"`'],
          ['`{{ value | pipe:arg }}`', 'through a pipe registered with `registerPipe(\'pipe\', (value, arg) => ...)`'],
          ['`[value]="expr"`', 'sets the DOM property as is (objects included); on a flux component, its `@Input`'],
          ['`[attr.aria-label]="expr"`', 'sets the attribute; `null`, `undefined` or `false` removes it'],
          ['`[class.active]="expr"`', 'toggles the class'],
          ['`[style.color]="expr"`', 'sets the style property; `null`, `undefined` or `false` removes it'],
          ['`(click)="select(item, $event)"`', 'event binding; statements may assign (`open = !open`) and be separated by `;`'],
          ['`#name`', 'assigns the element to `this.name` (and to any `@ViewChild(\'name\')` property)'],
        ],
      },
      {
        heading: 'Structure',
        rows: [
          ['`fx-for="user of users; track user.id"`', 'repeats the element; `user` and `index` are locals'],
          ['`fx-if="expr"` / `fx-else`', 'renders the element only when `expr` is truthy; an `fx-else` element right after it renders otherwise'],
          ['`fx-let="user = user$; count = user?.tags.length"`', 'names values for the element and its content, each name seeing the ones before; applied after `fx-for` and before `fx-if`, and shadows a property of the same name'],
        ],
      },
      {
        heading: 'Built-in pipes',
        rows: [
          ['`{{ user$ | async }}`', 'an Observable property\'s latest value (`undefined` until it emits); in an event handler, the value the bindings show when the event fires'],
        ],
        after: [
          '`async` only knows the Observables the component holds in its own properties; for any other stream it gives `undefined`. A plain `{{ user$ }}` already renders the latest value: `async` matters in event handlers.',
        ],
      },
      {
        heading: 'Component options',
        rows: [
          ['`selector`', 'the custom element tag name; must contain a dash'],
          ['`template` / `templateUrl`', 'an inline template, or a URL fetched at runtime'],
          ['`style` / `styleUrls`', 'component styles, inline or linked'],
        ],
      },
    ],
    ...FLUX,
  },
  {
    slug: 'decorators',
    kicker: 'API',
    title: 'Decorators and lifecycle',
    tagline: 'What a component class can declare',
    lead: [
      'Everything here is imported from `@microphi/flux`.',
    ],
    sections: [
      {
        heading: 'Decorators',
        code: `@Component({ selector: 'fx-player', template: html\`<canvas #canvas></canvas>\` })
export class FxPlayerComponent {
  @Input() src!: string;                          // settable via [src]="..."

  @Output() ended = new EventEmitter<number>();   // a parent listens with (ended)="..."

  @ViewChild('canvas') canvas!: HTMLCanvasElement; // linked from #canvas

  @HydrateFrom(localStorage) volume = 1;          // persisted in the given Storage

  @HostListener('click')
  toggle(event: MouseEvent) { /* a click inside the component */ }
}`,
        rows: [
          ['`@Input()`', 'a property a parent sets with `[name]`; changes arrive in `fxOnChanges`'],
          ['`@Output(name?)`', 'an `EventEmitter<T>`: `emit(value)` dispatches a `CustomEvent<T>` on the host; emitting from the constructor throws `FLUX014`'],
          ['`@ViewChild(\'ref\')`', 'the element marked `#ref`, set once the template has rendered (`fxOnViewInit`)'],
          ['`@HostListener(\'click\')`', 'listens on the shadow root, so it hears events from the rendered template; bind other events in the template'],
          ['`@HydrateFrom(storage, { parser?, serializer? })`', 'a property persisted in a `Storage` under `<ClassName>_###_<property>`, as JSON unless you pass a parser and serializer; written back on every change'],
        ],
      },
      {
        heading: 'Lifecycle',
        text: [
          'Implement any of `OnInit`, `OnViewInit`, `OnChanges`, `OnDestroy`:',
        ],
        rows: [
          ['`fxOnInit()`', 'when the component\'s life starts: the element is connected'],
          ['`fxOnViewInit()`', 'after the template is rendered; again, after `fxOnInit`, when a removed element comes back'],
          ['`fxOnChanges(changes)`', 'when `@Input`s change (batched, first call before the first render), with `{ [input]: { name, oldValue, newValue } }`'],
          ['`fxOnDestroy()`', 'when its life ends: the element was removed and not put back in the same task'],
        ],
        after: [
          'Moving an element (a reordered `fx-for` row) disconnects and reconnects it at once, so its life goes on. A removed element connected again later starts a new life: `fxOnInit`, then `fxOnViewInit`.',
        ],
      },
      {
        heading: 'Subscriptions you make yourself',
        text: [
          'Template Observables need none of this. A subscription made for a side effect ends with the component\'s life through `takeUntilDestroyed(this)`, with no `Subscription` field and no `fxOnDestroy`; `destroyed(this)` is the Observable behind it.',
        ],
        code: `fxOnInit() {
  injector(PlayerStore).track$
    .pipe(takeUntilDestroyed(this))
    .subscribe((track) => navigator.mediaSession.metadata = new MediaMetadata(track));
}`,
      },
      {
        heading: 'Functions',
        rows: [
          ['`bootstrap(App)`', 'starts an `@App({ declarations, providers })`'],
          ['`markForCheck(this)`', 're-evaluates every binding in the next update, after an in-place mutation outside an event handler'],
          ['`registerPipe(name, fn)`', 'a pipe for `{{ value | name }}`; declare its type in `FluxPipes`'],
          ['`registerGlobalStyles(...urls)`', 'stylesheets added to every component\'s shadow root'],
          ['`provideRouter(routes, options?)`', 'the [router](/router); `injector(Router)` reads and drives it'],
          ['`findById(id)`', 'finds an element by id across shadow roots'],
        ],
      },
    ],
    ...FLUX,
  },
  PERFORMANCE_DOC,
  {
    slug: 'this-site',
    kicker: 'Resources',
    title: 'How this site is built',
    tagline: 'flux, end to end, on a CDN',
    lead: [
      'www.microphi.io is a flux app, and it is meant to be read as one: every page is a component, every page is prerendered, and its source is in the repository next to the framework.',
    ],
    sections: [
      {
        heading: 'Components and routes',
        text: [
          'The shell is one component with a `<router-outlet>`, the top navigation and the footer; the home page is in the main bundle, and the docs, the [ecosystem](/ecosystem), the [router](/router), [playground](/playground) and [agents](/agents) pages are lazy routes, each its own chunk. The docs and package pages are one component, `site-doc`, reading the page from data by its route parameter, inside `docs-shell`, the sidebar every docs page shares.',
          'Pages that moved keep their old address: a route with a `canActivate` guard that answers the new path redirects in the app, and the prerender writes a small page at the old path that points browsers and crawlers to the new one.',
        ],
        code: `provideRouter([
  { path: '', component: SiteHome },
  { path: 'docs', loadComponent: docPage },
  { path: 'docs/:doc', loadComponent: docPage },
  { path: 'ecosystem', loadComponent: ecosystemPage },
  { path: 'ecosystem/:doc', loadComponent: docPage },
  // moved: /stack/di is now /ecosystem/di
  { path: 'stack/:doc', component: SiteNotFound, canActivate: [moved((route) => \`/ecosystem/\${route.params['doc']}\`)] },
  { path: '**', component: SiteNotFound },
])`,
      },
      {
        heading: 'Prerendered, then hydrated',
        text: [
          '`npm run build:ssg` builds the client, builds a server bundle, and renders each page in its own happy-dom process (the server DOM and the defined elements are process-wide). Each page gets its own `<title>`, description, canonical URL and Open Graph tags; the build also writes `sitemap.xml`, `robots.txt` and a `404.html`. The client calls `enableHydration()`, so the hero\'s entrance animation does not replay when the script arrives. [More on SSR](/docs/ssr).',
        ],
      },
      {
        heading: 'Hosting',
        text: [
          'Static files in S3 behind CloudFront. A CloudFront Function maps `/docs` to `/docs/index.html` and redirects the bare domain to www; an unknown path answers the prerendered 404 page with a 404 status. Hashed assets are cached for a year, pages revalidate on every request.',
          'A push to master that touches the site or flux runs the end-to-end suite and deploys, through a GitHub OIDC role that can write the bucket and invalidate the distribution, and nothing else.',
        ],
      },
      {
        heading: 'Tested the way it is served',
        text: [
          'Playwright runs against the prerendered build served by a small Node server that evaluates the very CloudFront Function that runs in production. With JavaScript off, every page must paint its route; with it on, every page must hydrate without a console error, keep focus, and keep the task board working.',
        ],
      },
      {
        heading: 'Telemetry, lightly',
        text: [
          'Page views, errors and load timings go out as plain OpenTelemetry (traces and logs over OTLP/HTTP), from a chunk loaded only once the page is idle, only on the live site, and not at all when the browser sends Global Privacy Control. No cookies.',
        ],
      },
      {
        heading: 'Made for agents too',
        text: [
          'The build publishes `llms.txt`, `llms-full.txt` and `errors.json`, every flux error code with its cause and fix, which the [agents page](/agents) reads at run time.',
        ],
      },
    ],
    source: `${REPO}/apps/flux-showcase`,
  },
];

export const DOCS = [...PACKAGE_DOCS, ...GUIDE_DOCS];
