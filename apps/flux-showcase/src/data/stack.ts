/** the microphi packages beside flux, by where they run: the stack page and the home page's summary */
export interface Package {
  name: string;
  /** what it is, one line */
  tagline: string;
  body: string;
  code: string;
  /** a page on this site instead of the package README */
  home?: string;
}

export interface Layer {
  id: string;
  kicker: string;
  title: string;
  intro: string;
  packages: Package[];
}

export const GITHUB = 'https://github.com/microph1/microphi/tree/master/packages';

export const LAYERS: Layer[] = [
  {
    id: 'browser',
    kicker: 'In the browser',
    title: 'Views and styles',
    intro: 'Native custom elements for the UI, a flex-first stylesheet to lay them out, and keyboard shortcuts for the Angular apps you already have.',
    packages: [
      {
        name: '@microphi/flux',
        tagline: 'Web components with Angular\'s ergonomics',
        body: 'Decorated custom elements, compiled templates with dependency tracking, a router, prerendering and hydration. This site.',
        home: '/',
        code: `@Component({
  selector: 'user-card',
  template: html\`<h3>{{ user.name }}</h3>\`,
})
export class UserCard {
  @Input() user!: User;
}`,
      },
      {
        name: '@microphi/styles',
        tagline: 'Flex-first, fluid SCSS utilities',
        body: 'fx- utility classes with flex layout as the default, and spacing and type that scale smoothly with the viewport on a Utopia fluid scale: no breakpoint jumps.',
        code: `@use '@microphi/styles/scss/main';

<div class="fx-flex fx-flex-col md:fx-flex-row
            fx-justify-between fx-gap-4">
  <div class="fx-w-50">Half width</div>
  <div class="fx-grow-1">The rest</div>
</div>`,
      },
      {
        name: '@microphi/ngx-shortcuts',
        tagline: 'Keyboard shortcuts for Angular',
        body: 'mod+k bindings and g-p sequences, scoped to components, typing-safe, with a generated help overlay. Builds for Angular 17 to 22.',
        code: `registerShortcuts([
  { keys: 'space', description: 'Play / pause',
    group: 'Player', action: () => this.toggle() },
  { keys: 'g l', description: 'Go to library',
    group: 'Navigation', action: () => this.library() },
]);`,
      },
    ],
  },
  {
    id: 'core',
    kicker: 'Everywhere',
    title: 'The shared core',
    intro: 'The same container, store and data structures in the browser, on Node and in a Worker. Learn them once.',
    packages: [
      {
        name: '@microphi/di',
        tagline: 'Dependency injection, with a dependency graph',
        body: 'Injectable singletons, cycle detection with a real error, @Before / @After / @Cache aspects, and a TestBed with Mocked<T> for tests.',
        code: `@Injectable()
export class Greeter {
  constructor(@Inject(Clock) private clock: Clock) {}
}

TestBed.configure({
  providers: [Greeter, { provide: Clock, useClass: Mocked(Clock) }],
});`,
      },
      {
        name: '@microphi/store',
        tagline: 'State management in pure RxJS',
        body: 'Effects and reducers as decorated methods, a per-action concurrency strategy, @Cache / @Debounce operators and a loading$ stream.',
        code: `class UsersStore extends Store<UsersState, UsersActions> {
  @Effect()
  findAll() { return this.api.users(); }

  @Reduce()
  onFindAll(state: UsersState, users: string[]) {
    return { ...state, users };
  }
}

store.dispatch('findAll');`,
      },
      {
        name: '@microphi/list',
        tagline: 'Ordered list, lookup by id',
        body: 'An array\'s order with a Map\'s lookups: get, has and update by id in constant time, and iterate in order.',
        code: `const users = new List<User>('id', [
  { id: 'a', name: 'alice' },
]);

users.get('a');  // { id: 'a', name: 'alice' }`,
      },
      {
        name: '@microphi/debug',
        tagline: 'Namespaced debug logging',
        body: 'A console wrapper per namespace, switched on with the DEBUG variable, so logs stay in the code and out of the output.',
        code: `const d = getDebugger('musicbox:player');

d('loading', { track: 42 });`,
      },
    ],
  },
  {
    id: 'server',
    kicker: 'On the server',
    title: 'APIs and storage',
    intro: 'Endpoints that deploy to Lambda, Express or a Worker, storage from SQLite to a folder of JSON files, and authentication.',
    packages: [
      {
        name: '@microphi/endpoint',
        tagline: 'API endpoints from decorators',
        body: 'One decorated class runs on AWS Lambda, Express, Cloudflare Workers or as MCP tools, with Standard Schema validation; its metadata also writes the serverless.yml functions.',
        code: `@Endpoint({ name: 'books', cors: true })
@Injectable()
export class BooksEndpoint {
  constructor(@Inject(Library) private library: Library) {}

  @Lambda({ method: 'GET', path: '/books/{isbn}' })
  findOne(@Path('isbn') isbn: string) {
    return this.library.get(isbn);
  }
}`,
      },
      {
        name: '@microphi/sql',
        tagline: 'SQLite storage from decorated entities',
        body: 'Tables from @Entity classes, over node:sqlite, libSQL / Turso or Cloudflare D1, with chunked reads, atomic upserts and migrations.',
        code: `@Entity('books')
export class Book {
  @PrimaryKey() isbn!: string;
  @Column({ type: 'TEXT' }) title!: string;
}

@SqlStorage([Book])
@Injectable()
export class Library extends SqliteStorage {}`,
      },
      {
        name: '@microphi/json-db',
        tagline: 'A JSON file database with search',
        body: 'Documents in files, full-text search through minisearch: storage for tools, prototypes and small services, with no server to run.',
        code: `const users = new JsonStorage<User>('users', '.data');

await users.upsert({ id: '1', name: 'superman' });
await users.get('1');`,
      },
      {
        name: '@microphi/workos',
        tagline: 'WorkOS AuthKit for APIs and apps',
        body: 'Verify access tokens in an API, sign in from the browser, and a fake WorkOS for tests.',
        code: `const auth = new WorkosVerifier({ clientId });

// 401 when anonymous or invalid
const userId = await auth.requireUser(
  request.headers.get('authorization'));`,
      },
    ],
  },
];
