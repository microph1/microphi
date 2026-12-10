import { TestBed, injector } from '@microphi/di';
import { BehaviorSubject } from 'rxjs';
import { App } from '../lib/app.decorator';
import { Component } from '../lib/component.decorator';
import { devtools as hook } from '../lib/devtools-hook';
import { FluxError } from '../lib/errors';
import { Input } from '../lib/input.decorator';
import { markForCheck } from '../lib/mark-for-check';
import { EventEmitter, Output } from '../lib/output.decorator';
import { Router, provideRouter } from '../lib/router/router';
import { FluxDevtools, disableDevtools, enableDevtools, summarise } from './index';

/** components render a few tasks deep: parent, then children set through inputs */
const settle = async () => {
  for (let i = 0; i < 3; i++) {
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
};

interface Task { id: number; title: string; done: boolean }

@Component({
  selector: 'dt-item',
  template: '<span class="title">{{ task.title }}</span><button class="toggle" (click)="toggle.emit()">toggle</button>',
})
class DtItem {
  @Input() task!: Task;
  @Input() marked = false;
  @Output() toggle = new EventEmitter();
}

@Component({
  selector: 'dt-board',
  template: `
    <h1>{{ title }}</h1>
    <p id="count">{{ open.length }}</p>
    <ul><li fx-for="task of tasks; track task.id"><dt-item [task]="task" [marked]="index === 0" (toggle)="flip(task)"></dt-item></li></ul>
    <p id="empty" fx-if="tasks.length === 0">none</p>
    <button id="add" (click)="add('new')">add</button>
    <slot></slot>
  `,
})
class DtBoard {
  title = 'Board';
  tasks: Task[] = [{ id: 1, title: 'write', done: false }, { id: 2, title: 'test', done: true }];
  count$ = new BehaviorSubject(3);
  @Output() changed = new EventEmitter<number>();

  get open(): Task[] {
    return this.tasks.filter((task) => !task.done);
  }

  add(title: string) {
    this.tasks = [...this.tasks, { id: this.tasks.length + 1, title, done: false }];
  }

  flip(task: Task) {
    this.tasks = this.tasks.map((other) => other === task ? { ...task, done: !task.done } : other);
  }
}

@Component({ selector: 'dt-values', template: '<p>{{ label }}</p>' })
class DtValues {
  label = 'values';
  data: unknown = null;
}

@Component({ selector: 'dt-broken', template: '<p class="bad">{{ missing() }}</p><button (click)="nope()">x</button>' })
class DtBroken {}

@Component({ selector: 'dt-user', template: '<p>user {{ id }}</p>' })
class DtUser {
  @Input() id?: string;
}

@Component({ selector: 'dt-shell', template: '<router-outlet></router-outlet>' })
class DtShell {}

@App({ declarations: [DtItem, DtBoard, DtValues, DtBroken, DtUser, DtShell] })
class DevtoolsApp {}

type Board = HTMLElement & { controller: DtBoard; fxId: string };

async function mountBoard(): Promise<Board> {
  const board = document.createElement('dt-board') as Board;
  // append(), not appendChild(): a flux element's appendChild() targets its shadow root
  board.append(document.createElement('dt-values'));
  document.body.appendChild(board);
  await settle();
  return board;
}

/** window.__flux; not declared globally, so a consumer's Window type stays untouched */
const page = window as unknown as { __flux?: FluxDevtools };

const roundTrips = (value: unknown) => expect(JSON.parse(JSON.stringify(value))).toEqual(value);

describe('devtools', () => {
  let errorLog: jest.SpyInstance;

  beforeAll(() => {
    history.replaceState(null, '', '/users/7?tab=posts#bio');
    window.scrollTo = jest.fn();
    Element.prototype.scrollIntoView = jest.fn();
    TestBed.configure({ providers: [provideRouter([{ path: 'users/:id', component: DtUser }]), DevtoolsApp] });
  });

  afterAll(() => {
    injector(Router).destroy();
  });

  beforeEach(() => {
    document.body.innerHTML = '';
    errorLog = jest.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    disableDevtools();
    errorLog.mockRestore();
  });

  describe('without enableDevtools()', () => {
    it('registers nothing and records nothing', async () => {
      expect(page.__flux).toBeUndefined();
      expect(hook).toBeUndefined();

      document.body.appendChild(document.createElement('dt-broken'));
      await settle();
      expect(errorLog).toHaveBeenCalled();

      const api = enableDevtools();
      expect(api.errors()).toEqual([]);
      expect(api.updates()).toEqual([]);
    });

    it('is removed by disableDevtools()', () => {
      enableDevtools();
      expect(page.__flux).toBeDefined();
      disableDevtools();
      expect(page.__flux).toBeUndefined();
    });

    it('can be exposed under another global, and enabling twice returns the same API', () => {
      const api = enableDevtools({ global: '__fluxdev' });
      expect((window as unknown as Record<string, unknown>)['__fluxdev']).toBe(api);
      expect(page.__flux).toBeUndefined();
      expect(enableDevtools()).toBe(api);
    });
  });

  describe('with enableDevtools()', () => {
    let flux: FluxDevtools;

    beforeEach(() => {
      flux = enableDevtools();
    });

    it('exposes the API on window.__flux, with help()', () => {
      expect(page.__flux).toBe(flux);
      const help = flux.help();
      for (const name of ['tree()', 'inspect(', 'errors(', 'updates(', 'route()', 'highlight(', 'markForCheck']) {
        expect(help).toContain(name);
      }
    });

    describe('tree()', () => {
      it('lists components through shadow roots and light DOM, with stable ids and inputs', async () => {
        const board = await mountBoard();
        const tree = flux.tree();
        roundTrips(tree);

        expect(tree).toHaveLength(1);
        const [root] = tree;
        expect(root).toMatchObject({ id: board.fxId, selector: 'dt-board', mounted: true, inputs: {} });
        expect(root.children.map((child) => child.selector)).toEqual(['dt-item', 'dt-item', 'dt-values']);
        expect(root.children[0].inputs).toEqual({ task: { id: 1, title: 'write', done: false }, marked: true });
        expect(root.children[1].inputs['marked']).toBe(false);

        // ids are the elements' fxId, the same on every call
        const item = board.shadowRoot!.querySelector('dt-item') as HTMLElement & { fxId: string };
        expect(root.children[0].id).toBe(item.fxId);
        expect(flux.tree()[0].children[0].id).toBe(item.fxId);
        expect(item.getAttribute('fx-id')).toBe(item.fxId);
      });

      it('can leave the inputs out', async () => {
        await mountBoard();
        expect(flux.tree({ inputs: false })[0].children[0].inputs).toEqual({});
      });
    });

    describe('find() and the targets of inspect()', () => {
      it('accepts an id, a selector, a CSS selector inside a shadow root, an element or a { id }', async () => {
        const board = await mountBoard();
        const item = board.shadowRoot!.querySelector('dt-item') as HTMLElement & { fxId: string };

        expect(flux.find('dt-item')).toHaveLength(2);
        expect(flux.find(item.fxId)).toEqual([{ id: item.fxId, selector: 'dt-item' }]);
        expect(flux.find('#count')).toEqual([{ id: board.fxId, selector: 'dt-board' }]);
        expect(flux.find('.toggle')).toHaveLength(2);
        expect(flux.inspect(item.shadowRoot!.querySelector('.title')!).id).toBe(item.fxId);
        expect(flux.inspect({ id: board.fxId }).selector).toBe('dt-board');
        expect(flux.inspect('DT-BOARD').id).toBe(board.fxId);
        expect(flux.element('#count')).toBe(board);
        expect(flux.element(item.fxId).controller).toBe((item as unknown as { controller: DtItem }).controller);
      });

      it('throws FLUX030 when nothing matches', async () => {
        await mountBoard();
        expect(flux.find('nothing-here')).toEqual([]);
        expect(flux.find('[[[')).toEqual([]);
        expect(() => flux.inspect('nothing-here')).toThrow(FluxError);
        try {
          flux.inspect('nothing-here');
        } catch (error) {
          expect((error as FluxError).code).toBe('FLUX030');
          expect((error as FluxError).message).toContain('__flux.tree()');
        }
      });
    });

    describe('inspect()', () => {
      it('returns state, getters, inputs, outputs, relations and events as JSON', async () => {
        const board = await mountBoard();
        const info = flux.inspect('dt-board');
        roundTrips(info);

        expect(info).toMatchObject({
          id: board.fxId,
          selector: 'dt-board',
          class: 'DtBoard',
          connected: true,
          mounted: true,
          parent: null,
          outputs: [{ property: 'changed', event: 'changed' }],
          inputs: {},
        });
        expect(info.state['title']).toBe('Board');
        expect(info.state['tasks']).toEqual([{ id: 1, title: 'write', done: false }, { id: 2, title: 'test', done: true }]);
        expect(info.state['count$']).toEqual({ $type: 'BehaviorSubject', value: 3 });
        expect(info.state).not.toHaveProperty('changed');
        expect(info.state).not.toHaveProperty('nativeElement');
        expect(info.getters['open']).toEqual([{ id: 1, title: 'write', done: false }]);
        expect(info.children.map((child) => child.selector)).toEqual(['dt-item', 'dt-item', 'dt-values']);

        expect(info.events).toEqual([
          { binding: '(toggle)="flip(task)"', element: '<dt-item>', scope: 'fx-for="task of tasks; track task.id"' },
          { binding: '(click)="add(\'new\')"', element: '<button#add>' },
        ]);

        const child = flux.inspect(info.children[0]);
        expect(child.parent).toEqual({ id: board.fxId, selector: 'dt-board' });
        expect(child.inputs).toEqual({ task: { id: 1, title: 'write', done: false }, marked: true });
      });

      it('lists the bindings with what each one depends on and the value shown', async () => {
        await mountBoard();
        const { bindings } = flux.inspect('dt-board');
        const find = (binding: string, scope?: string) => bindings.find((info) => info.binding === binding && info.scope === scope);

        expect(find('{{ title }}')).toEqual({ binding: '{{ title }}', kind: 'text', element: '<h1>', dependsOn: ['title'], value: 'Board' });
        // read through the `open` getter
        expect(find('{{ open.length }}')).toMatchObject({ element: '<p#count>', dependsOn: expect.arrayContaining(['open', 'tasks']), value: 1 });
        expect(find('fx-for="task of tasks; track task.id"')).toMatchObject({ kind: 'for', element: '<li>', dependsOn: ['tasks'], rows: 2 });
        expect(find('fx-if="tasks.length === 0"')).toMatchObject({ kind: 'if', element: '<p#empty>', dependsOn: ['tasks'], branch: null });

        const row = find('[task]="task"', 'fx-for="task of tasks; track task.id" [1]');
        expect(row).toMatchObject({ kind: 'prop', element: '<dt-item>', dependsOn: [], locals: ['task'], value: { id: 2, title: 'test', done: true } });
        expect(find('[marked]="index === 0"', 'fx-for="task of tasks; track task.id" [0]')).toMatchObject({ locals: ['index'], value: true });
        expect(bindings.some((info) => info.stale || info.error)).toBe(false);
      });

      it('flags bindings the DOM shows out of date after an in-place mutation, until markForCheck()', async () => {
        const board = await mountBoard();
        board.controller.tasks.push({ id: 3, title: 'pushed', done: false });
        await settle();

        const stale = flux.inspect('dt-board').bindings.filter((info) => info.stale).map((info) => info.binding);
        expect(stale).toEqual(['{{ open.length }}', 'fx-for="task of tasks; track task.id"']);

        markForCheck(board.controller);
        await settle();
        expect(flux.inspect('dt-board').bindings.filter((info) => info.stale)).toEqual([]);
        expect(flux.updates({ component: 'dt-board' }).at(-1)).toMatchObject({ reason: 'markForCheck()', changed: null });
      });

      it('reports a binding that throws as error', async () => {
        document.body.appendChild(document.createElement('dt-broken'));
        await settle();
        const [binding] = flux.inspect('dt-broken').bindings;
        expect(binding).toMatchObject({ binding: '{{ missing() }}', element: '<p.bad>' });
        expect(binding).not.toHaveProperty('stale');
        expect(binding.error).toContain('FLUX005');
        expect(binding).not.toHaveProperty('value');
      });
    });

    describe('serialisation', () => {
      it('summarises cycles, DOM nodes, large arrays and what JSON cannot carry', async () => {
        const values = document.createElement('dt-values') as HTMLElement & { controller: DtValues };
        document.body.appendChild(values);
        await settle();

        const cyclic: Record<string, unknown> = { name: 'loop' };
        cyclic['self'] = cyclic;
        class Point { constructor(public x: number, public y: number) {} }
        const throwing = Object.defineProperty({}, 'boom', { enumerable: true, get: () => { throw new Error('getter failed'); } });

        values.controller.data = {
          cyclic,
          node: document.body,
          text: document.createTextNode('hi'),
          component: values.controller,
          big: Array.from({ length: 1000 }, (_, i) => i),
          long: 'x'.repeat(1000),
          missing: undefined,
          nan: NaN,
          fn: function named() { return 1; },
          map: new Map([['a', 1]]),
          set: new Set([1, 2]),
          date: new Date(0),
          point: new Point(1, 2),
          error: new FluxError('FLUX013', 'bad'),
          subject: new BehaviorSubject({ ok: true }),
          throwing,
          deep: { a: { b: { c: { d: { e: 1 } } } } },
        };

        const { state } = flux.inspect(values);
        roundTrips(state);
        const data = state['data'] as Record<string, unknown>;

        expect(data['cyclic']).toEqual({ name: 'loop', self: { $type: 'cycle', class: 'Object' } });
        expect(data['node']).toEqual({ $type: 'element', tag: 'body' });
        expect(data['text']).toEqual({ $type: 'text', value: 'hi' });
        expect(data['component']).toEqual({ $type: 'component', id: (values as unknown as { fxId: string }).fxId, selector: 'dt-values' });
        expect(data['big']).toHaveLength(31);
        expect((data['big'] as unknown[])[30]).toEqual({ $type: 'more', count: 970 });
        expect(data['long']).toMatch(/^x{300}… \(1000 chars\)$/);
        expect(data['missing']).toEqual({ $type: 'undefined' });
        expect(data['nan']).toEqual({ $type: 'number', value: 'NaN' });
        expect(data['fn']).toEqual({ $type: 'function', name: 'named' });
        expect(data['map']).toEqual({ $type: 'Map', size: 1, entries: [['a', 1]] });
        expect(data['set']).toEqual({ $type: 'Set', size: 2, values: [1, 2] });
        expect(data['date']).toEqual({ $type: 'Date', value: '1970-01-01T00:00:00.000Z' });
        expect(data['point']).toEqual({ $class: 'Point', x: 1, y: 2 });
        expect(data['error']).toMatchObject({ $type: 'Error', name: 'FluxError', code: 'FLUX013' });
        expect(data['subject']).toEqual({ $type: 'BehaviorSubject', value: { ok: true } });
        expect(data['throwing']).toEqual({ boom: { $type: 'throws', message: 'getter failed' } });
        expect(data['deep']).toEqual({ a: { b: { c: { $type: 'object', class: 'Object', keys: 1 } } } });
      });

      it('stops at a budget on huge graphs', () => {
        const wide = Array.from({ length: 100 }, () => Array.from({ length: 100 }, (_, i) => i));
        const result = summarise(wide, { depth: 5, keys: 100, items: 100, string: 10 });
        expect(JSON.stringify(result)).toContain('"$type":"truncated"');
      });
    });

    describe('errors()', () => {
      it('records binding and event-handler errors with component and binding, still logging them', async () => {
        const broken = document.createElement('dt-broken') as HTMLElement & { fxId: string };
        document.body.appendChild(broken);
        await settle();

        const [render] = flux.errors();
        roundTrips(render);
        expect(render).toMatchObject({
          code: 'FLUX005',
          name: 'FluxError',
          component: { id: broken.fxId, selector: 'dt-broken' },
          binding: '{{ missing() }}',
        });
        expect(render.message).toMatch(/^FLUX005: /);
        expect(render.message).not.toContain('\n');
        expect(errorLog).toHaveBeenCalledWith(expect.objectContaining({ code: 'FLUX005' }));

        // jsdom reports the listener's exception on window, as a browser does
        broken.shadowRoot!.querySelector('button')!.click();
        const handler = flux.errors().at(-1)!;
        expect(handler).toMatchObject({ code: 'FLUX005', binding: '(click)="nope()"', component: { selector: 'dt-broken' } });
        expect(flux.errors().filter((error) => error.binding === '(click)="nope()"')).toHaveLength(1);
      });

      it('records FluxErrors thrown out of the app, and filters by since and component', async () => {
        await mountBoard();
        const start = flux.clear();
        window.dispatchEvent(new ErrorEvent('error', { error: new FluxError('FLUX024', 'navigate("x") leaves the app') }));
        window.dispatchEvent(new ErrorEvent('error', { error: new Error('not flux') }));

        const errors = flux.errors({ since: start });
        expect(errors).toHaveLength(1);
        expect(errors[0]).toMatchObject({ code: 'FLUX024', component: null, binding: null });
        expect(flux.errors({ since: errors[0].seq })).toEqual([]);
        expect(flux.errors({ component: 'dt-board' })).toEqual([]);
      });

      it('keeps a bounded buffer', async () => {
        disableDevtools();
        flux = enableDevtools({ errorBuffer: 2 });
        for (let i = 0; i < 4; i++) {
          document.body.appendChild(document.createElement('dt-broken'));
        }
        await settle();
        const errors = flux.errors();
        expect(errors).toHaveLength(2);
        expect(errors[1].seq).toBeGreaterThan(errors[0].seq);
        expect(flux.errors({ limit: 1 })).toEqual([errors[1]]);
      });
    });

    describe('updates()', () => {
      it('attributes each re-render to its cause and lists the bindings that changed', async () => {
        const board = await mountBoard();
        const mounts = flux.updates().filter((update) => update.reason === 'mount').map((update) => update.selector);
        expect(mounts).toEqual(expect.arrayContaining(['dt-board', 'dt-item', 'dt-item', 'dt-values']));

        const since = flux.clear();
        board.controller.title = 'Renamed';
        await settle();
        const [assigned] = flux.updates({ since });
        roundTrips(assigned);
        expect(assigned).toEqual({
          seq: since + 1,
          at: expect.any(Number),
          id: board.fxId,
          selector: 'dt-board',
          reason: 'changes',
          changed: ['title'],
          applied: [{ binding: '{{ title }}', value: 'Renamed' }],
          appliedCount: 1,
        });

        const clicked = flux.clear();
        board.shadowRoot!.querySelector<HTMLButtonElement>('#add')!.click();
        await settle();
        const updates = flux.updates({ since: clicked });
        expect(updates[0]).toMatchObject({ selector: 'dt-board', reason: '(click)', changed: null });
        expect(updates[0].applied.map((applied) => applied.binding)).toEqual(expect.arrayContaining(['{{ open.length }}', '[task]="task"']));
        // the new row's item mounts; the existing rows' items get nothing new
        expect(updates.filter((update) => update.selector === 'dt-item').map((update) => update.reason)).toEqual(['mount']);
      });

      it('shows an update that changed nothing in the DOM', async () => {
        const board = await mountBoard();
        const since = flux.clear();
        board.controller.title = 'Board';
        board.controller.tasks = [...board.controller.tasks];
        await settle();
        expect(flux.updates({ since, component: board })).toMatchObject([{ reason: 'changes', changed: ['title', 'tasks'], appliedCount: 0, applied: [] }]);
      });

      it('filters by component and limit, and keeps a bounded buffer', async () => {
        disableDevtools();
        flux = enableDevtools({ updateBuffer: 3 });
        await mountBoard();
        expect(flux.updates()).toHaveLength(3);
        expect(flux.updates({ component: 'dt-values' }).map((update) => update.selector)).toEqual(['dt-values']);
        expect(flux.updates({ limit: 1 })).toHaveLength(1);
      });
    });

    describe('route()', () => {
      it('is null without a router outlet on the page', async () => {
        await mountBoard();
        expect(flux.route()).toBeNull();
      });

      it('describes the current route and the routed component', async () => {
        document.body.appendChild(document.createElement('dt-shell'));
        await settle();
        const user = flux.find('dt-user');
        expect(user).toHaveLength(1);

        const route = flux.route();
        roundTrips(route);
        expect(route).toEqual({
          route: 'users/:id',
          path: '/users/7',
          params: { id: '7' },
          query: { tab: 'posts' },
          fragment: 'bio',
          component: user[0],
        });
      });
    });

    describe('highlight()', () => {
      it('outlines a component until removed', async () => {
        const board = await mountBoard();
        const result = flux.highlight('dt-board', { ms: 0 });
        expect(result).toEqual({ id: board.fxId, selector: 'dt-board', rect: { x: 0, y: 0, width: 0, height: 0 } });

        const overlay = document.getElementById('flux-devtools-highlight')!;
        expect(overlay.textContent).toBe(`<dt-board> ${board.fxId}`);
        expect(overlay.style.position).toBe('fixed');

        expect(flux.highlight()).toBeNull();
        expect(document.getElementById('flux-devtools-highlight')).toBeNull();
      });

      it('removes the outline after ms', async () => {
        jest.useFakeTimers();
        try {
          document.body.appendChild(document.createElement('dt-values'));
          await jest.advanceTimersByTimeAsync(10);
          flux.highlight('dt-values', { ms: 500 });
          expect(document.getElementById('flux-devtools-highlight')).not.toBeNull();
          jest.advanceTimersByTime(500);
          expect(document.getElementById('flux-devtools-highlight')).toBeNull();
        } finally {
          jest.useRealTimers();
        }
      });
    });
  });
});
