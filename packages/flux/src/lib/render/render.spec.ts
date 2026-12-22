import { bootstrap } from '@microphi/di';
import { BehaviorSubject, EMPTY, Observable, map } from 'rxjs';
import { App } from '../app.decorator';
import { Component, OnChanges, OnInit, Changes } from '../component.decorator';
import { FluxError } from '../errors';
import { Input } from '../input.decorator';
import { ViewChild } from '../decorators/view-child.decorator';
import { registerPipe } from '../pipes';
import { markForCheck } from '../mark-for-check';
import { compileTemplate } from './template-compiler';

/** lets the template load, the first render and any batched update run */
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

const codeOf = (fn: () => unknown): string | undefined => {
  try {
    fn();
  } catch (error) {
    return error instanceof FluxError ? error.code : `not a FluxError: ${error}`;
  }
  return undefined;
};

registerPipe('upper', (value: string) => String(value).toUpperCase());

@Component({
  selector: 'render-child',
  template: '<span class="child">{{ userName }}:{{ user?.name }}</span>',
})
class RenderChild implements OnChanges<RenderChild> {
  @Input() userName!: string;
  @Input() user!: { name: string };
  fxOnChanges = jest.fn<void, [Partial<Changes<RenderChild>>]>();
}

@Component({
  selector: 'render-text',
  template: `
    <p id="greeting">Hello {{ name | upper }}, {{ count + 1 }}</p>
    <p id="spied">{{ spy(a) }}</p>
    <p id="other">{{ b }}</p>
    <p id="broken">{{ missing() }}</p>
    <p id="after-broken">{{ b }}</p>
  `,
})
class RenderText {
  name = 'ada';
  count = 1;
  a = 'a';
  b = 'b';
  spy = jest.fn((value: string) => value);
}

@Component({
  selector: 'render-attrs',
  template: `
    <a id="link" href="/users/{{ id }}" title="{{ title }}" [attr.aria-label]="label" [attr.aria-pressed]="pressed" [class.active]="active" [style.color]="color"></a>
    <input id="field" [value]="text" [disabled]="locked">
    <div id="html" [innerHTML]="markup"></div>
    <render-child id="child" [userName]="name" [user]="user"></render-child>
    <input #searchBox id="ref">
  `,
})
class RenderAttrs {
  id = 7;
  title: string | false = 'Seven';
  label: string | null = 'user link';
  pressed: boolean | null = true;
  active = true;
  color: string | null = 'red';
  text = 'typed';
  locked = true;
  markup = '<b>bold</b>';
  name = 'Ada';
  user = { name: 'Lovelace' };
  searchBox!: HTMLInputElement;
  @ViewChild('searchBox') box!: HTMLInputElement;
}

@Component({
  selector: 'render-events',
  template: `
    <button id="toggle" (click)="open = !open">{{ open ? 'open' : 'closed' }}</button>
    <button id="push" (click)="items.push(items.length + 1)">add</button>
    <ul><li fx-for="item of items">{{ item }}</li></ul>
    <button id="many" (click)="inc(); inc()">{{ total }}</button>
    <div id="emitter" (valueChange)="received = $event.detail">{{ received }}</div>
  `,
})
class RenderEvents {
  open = false;
  items = [1, 2];
  total = 0;
  received = '';
  inc() {
    this.total++;
  }
}

interface User { id: number; name: string; tags: string[]; active: boolean }

@Component({
  selector: 'render-for',
  template: `
    <ul id="users">
      <li fx-for="user of users; track user.id" (click)="select(user, index)">{{ index }}:{{ user.name }}{{ suffix }}</li>
    </ul>
    <ul id="nested">
      <li fx-for="user of users; track user.id"><b fx-for="tag of user.tags">{{ user.name }}-{{ tag }}</b></li>
    </ul>
    <ul id="filtered">
      <li fx-for="user of users; track user.id" fx-if="user.active">{{ user.name }}</li>
    </ul>
    <p id="empty" fx-if="users.length === 0">none</p>
    <p id="some" fx-else>{{ users.length }} users</p>
    <ol id="dupes"><li fx-for="n of numbers">{{ n }}</li></ol>
  `,
})
class RenderFor {
  suffix = '';
  users: User[] = [
    { id: 1, name: 'ada', tags: ['x'], active: true },
    { id: 2, name: 'bob', tags: ['y', 'z'], active: false },
  ];
  numbers = [1, 2, 3];
  selected: [User, number] | null = null;
  select(user: User, index: number) {
    this.selected = [user, index];
  }
}

@Component({
  selector: 'render-observable',
  template: '<p id="obs">{{ name$ | upper }}</p>',
})
class RenderObservable {
  name$ = new BehaviorSubject('first');
}

/** a store-like source: the component holds a derived Observable, not a Subject */
const counter$ = new BehaviorSubject(1);

@Component({
  selector: 'render-stream',
  template: '<p id="double">{{ double$ }}</p>',
})
class RenderStream {
  double$: Observable<number> = counter$.pipe(map((count) => count * 2));
}

/** the Observable arrives in fxOnInit, where components get their services */
@Component({
  selector: 'render-late-stream',
  template: '<p id="late">{{ value$ ?? "none" }}</p>',
})
class RenderLateStream implements OnInit {
  value$: Observable<number> = EMPTY;

  fxOnInit() {
    this.value$ = counter$.pipe(map((count) => count * 10));
  }
}

interface Details { title: string; images: string[] }

/** event handlers see Observables as streams: `| async` and fx-let pass their values */
@Component({
  selector: 'render-let',
  template: `
    <button id="async" (click)="got = (details$ | async)">a</button>
    <button id="path" (click)="got = (details$ | async)?.images">p</button>
    <button id="stream" (click)="typed$.next('typed')">s</button>
    <button id="pending" (click)="got = (never$ | async) ?? 'nothing yet'">n</button>
    <section fx-let="d = details$; count = d?.images.length ?? 0">
      <h2 id="title">{{ d?.title }} ({{ count }})</h2>
      <button id="let" (click)="got = d.images">l</button>
    </section>
    <p id="guarded" fx-let="d = details$" fx-if="d">{{ d.title }}</p>
    <p id="fallback" fx-else>loading</p>
    <ul><li fx-for="tag of tags" fx-let="tag = tag.toUpperCase()" (click)="got = tag">{{ tag }}</li></ul>
    <p id="shadow" fx-let="title = 'local'">{{ title }}</p>
  `,
})
class RenderLet {
  details$ = new BehaviorSubject<Details | undefined>({ title: 'Blue', images: ['a.jpg', 'b.jpg'] });
  typed$ = new BehaviorSubject('');
  never$ = new Observable<string>();
  tags = ['x', 'y'];
  title = 'component';
  got: unknown = null;
}

interface Task { title: string; done: boolean }

@Component({
  selector: 'render-tracking',
  template: `
    <p id="getter">{{ open.length }}</p>
    <p id="method">{{ countDone() }}</p>
    <ul><li fx-for="task of open">{{ task.title }}</li></ul>
    <p id="if" fx-if="hasDone">some done</p>
    <p id="branch">{{ useA ? a : b }}</p>
    <p id="private">{{ secretTotal }}</p>
  `,
})
class RenderTracking {
  tasks: Task[] = [{ title: 'a', done: false }, { title: 'b', done: true }];
  useA = true;
  a = 'A';
  b = 'B';
  #secret = 10;

  get open(): Task[] {
    return this.tasks.filter((task) => !task.done);
  }

  get hasDone(): boolean {
    return this.tasks.some((task) => task.done);
  }

  get secretTotal(): number {
    return this.#secret + this.tasks.length;
  }

  countDone(): number {
    return this.tasks.filter((task) => task.done).length;
  }
}

@Component({
  selector: 'render-unset',
  template: '<p id="project">{{ project?.name ?? "none" }}</p><p id="early">{{ early }}</p>',
})
class RenderUnset {
  // declared, never initialised: not on the instance when the constructor runs
  project?: { name: string };
  early?: string;

  fxOnInit() {
    // a plain property before the view exists
    this.early = 'set in fxOnInit';
  }
}

@App({
  declarations: [RenderChild, RenderUnset, RenderText, RenderAttrs, RenderEvents, RenderFor, RenderObservable, RenderStream, RenderLateStream, RenderLet, RenderTracking],
})
class RenderApp {}

async function mount<T>(selector: string): Promise<{ element: HTMLElement & { controller: T }; root: ShadowRoot; controller: T }> {
  const element = document.createElement(selector) as HTMLElement & { controller: T };
  document.body.appendChild(element);
  await settle();
  return { element, root: element.shadowRoot!, controller: element.controller };
}

const text = (root: ShadowRoot | Element, selector: string) => root.querySelector(selector)?.textContent?.trim();
const texts = (root: ShadowRoot, selector: string) => Array.from(root.querySelectorAll(selector)).map((node) => node.textContent?.trim());

describe('compiled renderer', () => {

  let errors: jest.SpyInstance;

  beforeAll(() => {
    bootstrap(RenderApp);
  });

  beforeEach(() => {
    document.body.innerHTML = '';
    errors = jest.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    errors.mockRestore();
  });

  describe('text', () => {

    it('interpolates expressions and pipes', async () => {
      const { root } = await mount<RenderText>('render-text');
      expect(text(root, '#greeting')).toEqual('Hello ADA, 2');
    });

    it('re-evaluates only the bindings that read a changed property', async () => {
      const { root, controller } = await mount<RenderText>('render-text');
      controller.spy.mockClear();

      controller.b = 'B';
      await settle();

      expect(text(root, '#other')).toEqual('B');
      expect(controller.spy).not.toHaveBeenCalled();

      controller.a = 'A';
      await settle();

      expect(text(root, '#spied')).toEqual('A');
      expect(controller.spy).toHaveBeenCalledTimes(1);
    });

    it('batches changes made in the same task into one update', async () => {
      const { root, controller } = await mount<RenderText>('render-text');
      controller.spy.mockClear();

      controller.a = '1';
      controller.a = '2';
      controller.a = '3';
      await settle();

      expect(text(root, '#spied')).toEqual('3');
      expect(controller.spy).toHaveBeenCalledTimes(1);
    });

    it('logs a broken binding and renders the rest', async () => {
      const { root } = await mount<RenderText>('render-text');
      expect(errors).toHaveBeenCalledWith(expect.objectContaining({ code: 'FLUX005' }));
      expect(text(root, '#broken')).toEqual('');
      expect(text(root, '#after-broken')).toEqual('b');
    });
  });

  describe('properties declared without an initializer', () => {

    it('re-renders when a declared but unset field is assigned later', async () => {
      const { root, controller } = await mount<RenderUnset>('render-unset');
      expect(text(root, '#project')).toEqual('none');

      await Promise.resolve();
      controller.project = { name: 'cabinet' };
      await settle();

      expect(text(root, '#project')).toEqual('cabinet');
    });

    it('keeps watching a field first assigned in fxOnInit', async () => {
      const { root, controller } = await mount<RenderUnset>('render-unset');
      expect(text(root, '#early')).toEqual('set in fxOnInit');

      controller.early = 'changed';
      await settle();

      expect(text(root, '#early')).toEqual('changed');
    });
  });

  describe('attributes and properties', () => {

    it('interpolates attributes and applies [attr], [class] and [style]', async () => {
      const { root } = await mount<RenderAttrs>('render-attrs');
      const link = root.querySelector('#link') as HTMLAnchorElement;

      expect(link.getAttribute('href')).toEqual('/users/7');
      expect(link.getAttribute('title')).toEqual('Seven');
      expect(link.getAttribute('aria-label')).toEqual('user link');
      expect(link.classList.contains('active')).toBe(true);
      expect(link.style.color).toEqual('red');
    });

    it('removes attributes, classes and styles bound to false or null', async () => {
      const { root, controller } = await mount<RenderAttrs>('render-attrs');
      controller.title = false;
      controller.label = null;
      controller.active = false;
      controller.color = null;
      await settle();

      const link = root.querySelector('#link') as HTMLAnchorElement;
      expect(link.hasAttribute('title')).toBe(false);
      expect(link.hasAttribute('aria-label')).toBe(false);
      expect(link.classList.contains('active')).toBe(false);
      expect(link.style.color).toEqual('');
    });

    it('writes an ARIA state bound to a boolean as "true" or "false", and removes it for null', async () => {
      const { root, controller } = await mount<RenderAttrs>('render-attrs');
      const link = root.querySelector('#link') as HTMLAnchorElement;
      expect(link.getAttribute('aria-pressed')).toEqual('true');

      controller.pressed = false;
      await settle();
      expect(link.getAttribute('aria-pressed')).toEqual('false');

      controller.pressed = null;
      await settle();
      expect(link.hasAttribute('aria-pressed')).toBe(false);
    });

    it('sets DOM properties, resolving names the parser lowercased', async () => {
      const { root } = await mount<RenderAttrs>('render-attrs');
      const field = root.querySelector('#field') as HTMLInputElement;

      expect(field.value).toEqual('typed');
      expect(field.disabled).toBe(true);
      expect(root.querySelector('#html')!.innerHTML).toEqual('<b>bold</b>');
    });

    it('leaves no binding syntax in the DOM', async () => {
      const { root } = await mount<RenderAttrs>('render-attrs');
      const attributes = Array.from(root.querySelectorAll('*')).flatMap((node) => node.getAttributeNames());
      expect(attributes.filter((name) => /^[[(#]/.test(name))).toEqual([]);
    });

    it('passes values to a child component input as they are, and calls its fxOnChanges', async () => {
      const { root, controller } = await mount<RenderAttrs>('render-attrs');
      await settle();
      const child = root.querySelector('#child') as HTMLElement & { controller: RenderChild };

      expect(child.controller.user).toBe(controller.user);
      expect(text(child.shadowRoot!, '.child')).toEqual('Ada:Lovelace');
      expect(child.controller.fxOnChanges).toHaveBeenCalledWith(expect.objectContaining({
        userName: { name: 'userName', oldValue: undefined, newValue: 'Ada' },
      }));

      controller.name = 'Grace';
      await settle();
      await settle();

      expect(text(child.shadowRoot!, '.child')).toEqual('Grace:Lovelace');
      expect(child.controller.fxOnChanges).toHaveBeenLastCalledWith({
        userName: { name: 'userName', oldValue: 'Ada', newValue: 'Grace' },
      });
    });

    it('stores #refs on the component under their declared name', async () => {
      const { root, controller } = await mount<RenderAttrs>('render-attrs');
      expect(controller.searchBox).toBe(root.querySelector('#ref'));
      expect(controller.box).toBe(controller.searchBox);
    });
  });

  describe('events', () => {

    it('runs assignments and re-renders', async () => {
      const { root } = await mount<RenderEvents>('render-events');
      const toggle = root.querySelector('#toggle') as HTMLButtonElement;

      expect(toggle.textContent).toEqual('closed');
      toggle.click();
      await settle();
      expect(toggle.textContent).toEqual('open');
    });

    it('listens to camelCase custom events as written in the template', async () => {
      const { root } = await mount<RenderEvents>('render-events');
      const emitter = root.querySelector('#emitter') as HTMLElement;

      emitter.dispatchEvent(new CustomEvent('valueChange', { detail: 'hello' }));
      await settle();
      expect(emitter.textContent).toEqual('hello');
    });

    it('re-renders after a handler mutates state in place', async () => {
      const { root } = await mount<RenderEvents>('render-events');
      (root.querySelector('#push') as HTMLButtonElement).click();
      await settle();
      expect(texts(root, 'li')).toEqual(['1', '2', '3']);
    });

    it('runs ; separated statements', async () => {
      const { root } = await mount<RenderEvents>('render-events');
      const many = root.querySelector('#many') as HTMLButtonElement;
      many.click();
      await settle();
      expect(many.textContent).toEqual('2');
    });
  });

  describe('fx-for', () => {

    it('renders a row per item with item, index and the component scope', async () => {
      const { root, controller } = await mount<RenderFor>('render-for');
      expect(texts(root, '#users li')).toEqual(['0:ada', '1:bob']);

      controller.suffix = '!';
      await settle();
      expect(texts(root, '#users li')).toEqual(['0:ada!', '1:bob!']);
    });

    it('passes row locals to event handlers', async () => {
      const { root, controller } = await mount<RenderFor>('render-for');
      (root.querySelectorAll('#users li')[1] as HTMLElement).click();
      expect(controller.selected).toEqual([controller.users[1], 1]);
    });

    it('keeps row elements by track key when items move, and updates indexes', async () => {
      const { root, controller } = await mount<RenderFor>('render-for');
      const [ada, bob] = Array.from(root.querySelectorAll('#users li'));

      controller.users = [{ ...controller.users[1] }, { ...controller.users[0] }];
      await settle();

      const rows = Array.from(root.querySelectorAll('#users li'));
      expect(rows[0]).toBe(bob);
      expect(rows[1]).toBe(ada);
      expect(texts(root, '#users li')).toEqual(['0:bob', '1:ada']);
    });

    it('moves connected rows with moveBefore when the browser has it', async () => {
      const { root, controller } = await mount<RenderFor>('render-for');
      const nodeProto = Node.prototype as Node & { moveBefore?: (node: Node, child: Node | null) => void };
      const moveBefore = jest.fn(function(this: Node, node: Node, child: Node | null) {
        this.insertBefore(node, child);
      });
      nodeProto.moveBefore = moveBefore;

      try {
        const [ada, bob] = Array.from(root.querySelectorAll('#users li'));
        controller.users = [controller.users[1], controller.users[0]];
        await settle();

        expect(moveBefore).toHaveBeenCalled();
        expect(Array.from(root.querySelectorAll('#users li'))).toEqual([bob, ada]);
      } finally {
        delete nodeProto.moveBefore;
      }
    });

    it('adds and removes rows', async () => {
      const { root, controller } = await mount<RenderFor>('render-for');
      const ada = root.querySelector('#users li');

      controller.users = [controller.users[0], { id: 3, name: 'cy', tags: [], active: true }];
      await settle();

      expect(texts(root, '#users li')).toEqual(['0:ada', '1:cy']);
      expect(root.querySelector('#users li')).toBe(ada);
    });

    it('nests, with the outer row locals visible inside', async () => {
      const { root } = await mount<RenderFor>('render-for');
      expect(texts(root, '#nested b')).toEqual(['ada-x', 'bob-y', 'bob-z']);
    });

    it('filters rows with fx-if on the same element', async () => {
      const { root, controller } = await mount<RenderFor>('render-for');
      expect(texts(root, '#filtered li')).toEqual(['ada']);

      controller.users = controller.users.map((user) => ({ ...user, active: !user.active }));
      await settle();
      expect(texts(root, '#filtered li')).toEqual(['bob']);
    });

    it('renders an item only once per duplicate key and reports FLUX010', async () => {
      const { root, controller } = await mount<RenderFor>('render-for');
      controller.numbers = [1, 1, 2];
      await settle();

      expect(texts(root, '#dupes li')).toEqual(['1', '2']);
      expect(errors).toHaveBeenCalledWith(expect.objectContaining({ code: 'FLUX010' }));
    });
  });

  describe('fx-if / fx-else', () => {

    it('switches between the branches', async () => {
      const { root, controller } = await mount<RenderFor>('render-for');
      expect(root.querySelector('#empty')).toBeNull();
      expect(text(root, '#some')).toEqual('2 users');

      controller.users = [];
      await settle();
      expect(text(root, '#empty')).toEqual('none');
      expect(root.querySelector('#some')).toBeNull();
    });
  });

  describe('observables', () => {

    it('reads a Subject as its latest value', async () => {
      const { root, controller } = await mount<RenderObservable>('render-observable');
      expect(text(root, '#obs')).toEqual('FIRST');

      controller.name$.next('second');
      await settle();
      expect(text(root, '#obs')).toEqual('SECOND');
    });

    it('reads any Observable as its latest value, not only a Subject', async () => {
      counter$.next(1);
      const { root } = await mount<RenderStream>('render-stream');
      expect(text(root, '#double')).toEqual('2');

      counter$.next(5);
      await settle();
      expect(text(root, '#double')).toEqual('10');
    });

    it('unsubscribes when the element is removed and subscribes again when it is back', async () => {
      counter$.next(1);
      const observers = () => (counter$ as unknown as { observers: unknown[] }).observers.length;
      const before = observers();

      const { element, root } = await mount<RenderStream>('render-stream');
      expect(observers()).toEqual(before + 1);

      element.remove();
      expect(observers()).toEqual(before);

      counter$.next(3);
      document.body.appendChild(element);
      expect(observers()).toEqual(before + 1);
      await settle();
      expect(text(root, '#double')).toEqual('6');
    });

    it('subscribes an Observable assigned in fxOnInit, and swaps it when another is assigned', async () => {
      counter$.next(2);
      const observers = () => (counter$ as unknown as { observers: unknown[] }).observers.length;
      const before = observers();

      const { element, root, controller } = await mount<RenderLateStream>('render-late-stream');
      expect(text(root, '#late')).toEqual('20');
      expect(observers()).toEqual(before + 1);

      const other$ = new BehaviorSubject(7);
      controller.value$ = other$;
      await settle();
      expect(text(root, '#late')).toEqual('7');
      expect(observers()).toEqual(before);

      other$.next(8);
      await settle();
      expect(text(root, '#late')).toEqual('8');

      element.remove();
      expect(other$.observed).toBe(false);
    });
  });

  describe('observables in event handlers', () => {

    const click = (root: ShadowRoot, selector: string) => (root.querySelector(selector) as HTMLElement).click();

    it('passes the latest value with | async, read when the event fires', async () => {
      const { root, controller } = await mount<RenderLet>('render-let');
      controller.details$.next({ title: 'Kind of', images: ['c.jpg'] });
      click(root, '#async');
      expect(controller.got).toEqual({ title: 'Kind of', images: ['c.jpg'] });
    });

    it('reads a property path on the value', async () => {
      const { root, controller } = await mount<RenderLet>('render-let');
      click(root, '#path');
      expect(controller.got).toEqual(['a.jpg', 'b.jpg']);
    });

    it('follows an Observable assigned after the view was built', async () => {
      const { root, controller } = await mount<RenderLet>('render-let');
      controller.details$ = new BehaviorSubject<Details | undefined>({ title: 'New', images: ['n.jpg'] });
      await settle();
      click(root, '#path');
      expect(controller.got).toEqual(['n.jpg']);
    });

    it('still hands the stream itself to a handler that calls it', async () => {
      const { root, controller } = await mount<RenderLet>('render-let');
      click(root, '#stream');
      expect(controller.typed$.value).toEqual('typed');
    });

    it('reads an Observable that has not emitted as undefined', async () => {
      const { root, controller } = await mount<RenderLet>('render-let');
      click(root, '#pending');
      expect(controller.got).toEqual('nothing yet');
    });

    it('names values with fx-let, for bindings and handlers, each name seeing the ones before', async () => {
      const { root, controller } = await mount<RenderLet>('render-let');
      expect(text(root, '#title')).toEqual('Blue (2)');

      click(root, '#let');
      expect(controller.got).toEqual(['a.jpg', 'b.jpg']);

      controller.details$.next({ title: 'Green', images: ['g.jpg'] });
      await settle();
      expect(text(root, '#title')).toEqual('Green (1)');
      click(root, '#let');
      expect(controller.got).toEqual(['g.jpg']);
    });

    it('applies fx-let before fx-if, with the fx-else moving along', async () => {
      const { root, controller } = await mount<RenderLet>('render-let');
      expect(text(root, '#guarded')).toEqual('Blue');
      expect(root.querySelector('#fallback')).toBeNull();

      controller.details$.next(undefined);
      await settle();
      expect(root.querySelector('#guarded')).toBeNull();
      expect(text(root, '#fallback')).toEqual('loading');
    });

    it('applies fx-let after fx-for, shadowing the row local', async () => {
      const { root, controller } = await mount<RenderLet>('render-let');
      expect(texts(root, 'li')).toEqual(['X', 'Y']);

      (root.querySelectorAll('li')[1] as HTMLElement).click();
      expect(controller.got).toEqual('Y');

      controller.tags = ['z'];
      await settle();
      expect(texts(root, 'li')).toEqual(['Z']);
    });

    it('shadows a component property of the same name', async () => {
      const { root } = await mount<RenderLet>('render-let');
      expect(text(root, '#shadow')).toEqual('local');
    });

    it('leaves no fx-let attribute in the DOM', async () => {
      const { root } = await mount<RenderLet>('render-let');
      expect(root.querySelector('[fx-let]')).toBeNull();
    });
  });

  describe('template errors', () => {

    it.each([
      ['<p fx-else>x</p>', 'FLUX008'],
      ['<p fx-if="a">x</p><b>y</b><p fx-else>z</p>', 'FLUX008'],
      ['<li fx-for="items">x</li>', 'FLUX009'],
      ['<li fx-for="item in items">x</li>', 'FLUX009'],
      ['<child-el [[value]]="x"></child-el>', 'FLUX011'],
      ['<p>{{ a + }}</p>', 'FLUX003'],
      ['<p fx-let="user">x</p>', 'FLUX031'],
      ['<p fx-let="a == b">x</p>', 'FLUX031'],
      ['<p fx-let=" ; ">x</p>', 'FLUX031'],
    ])('%s throws %s', (template, code) => {
      expect(codeOf(() => compileTemplate(template))).toEqual(code);
    });

    it('accepts fx-else after whitespace and comments', () => {
      expect(() => compileTemplate('<p fx-if="a">x</p>\n  <!-- otherwise -->\n  <p fx-else>y</p>')).not.toThrow();
    });
  });

  describe('dependency tracking', () => {

    const assignTasks = (controller: RenderTracking, tasks: Task[]) => {
      // outside any template event handler: only tracked dependencies re-render
      controller.tasks = tasks;
    };

    it('updates getter and method bindings when what they read is assigned', async () => {
      const { root, controller } = await mount<RenderTracking>('render-tracking');
      expect([text(root, '#getter'), text(root, '#method')]).toEqual(['1', '1']);

      assignTasks(controller, [...controller.tasks, { title: 'c', done: false }, { title: 'd', done: true }]);
      await settle();

      expect([text(root, '#getter'), text(root, '#method')]).toEqual(['2', '2']);
    });

    it('re-runs fx-for and fx-if whose expression is a getter', async () => {
      const { root, controller } = await mount<RenderTracking>('render-tracking');
      expect(texts(root, 'li')).toEqual(['a']);
      expect(text(root, '#if')).toEqual('some done');

      assignTasks(controller, [{ title: 'x', done: false }, { title: 'y', done: false }]);
      await settle();

      expect(texts(root, 'li')).toEqual(['x', 'y']);
      expect(root.querySelector('#if')).toBeNull();
    });

    it('follows the branch the last evaluation took', async () => {
      const { root, controller } = await mount<RenderTracking>('render-tracking');
      expect(text(root, '#branch')).toEqual('A');

      controller.useA = false;
      await settle();
      expect(text(root, '#branch')).toEqual('B');

      // `b` became a dependency once the other branch ran
      controller.b = 'B2';
      await settle();
      expect(text(root, '#branch')).toEqual('B2');
    });

    it('works with getters over #private fields', async () => {
      const { root, controller } = await mount<RenderTracking>('render-tracking');
      expect(text(root, '#private')).toEqual('12');

      assignTasks(controller, []);
      await settle();
      expect(text(root, '#private')).toEqual('10');
    });

    it('still needs markForCheck for in-place mutations', async () => {
      const { root, controller } = await mount<RenderTracking>('render-tracking');

      controller.tasks.push({ title: 'c', done: false });
      await settle();
      expect(text(root, '#getter')).toEqual('1');

      markForCheck(controller);
      await settle();
      expect(text(root, '#getter')).toEqual('2');
    });
  });

  describe('markForCheck', () => {

    it('renders in-place mutations made outside an event handler once called', async () => {
      const { root, controller } = await mount<RenderEvents>('render-events');

      controller.items.push(3);
      await settle();
      expect(texts(root, 'li')).toEqual(['1', '2']);

      markForCheck(controller);
      await settle();
      expect(texts(root, 'li')).toEqual(['1', '2', '3']);
    });

    it('batches with other changes into one update', async () => {
      const { root, controller } = await mount<RenderText>('render-text');
      controller.spy.mockClear();

      markForCheck(controller);
      markForCheck(controller);
      controller.b = 'B';
      await settle();

      expect(controller.spy).toHaveBeenCalledTimes(1);
      expect(text(root, '#other')).toEqual('B');
    });

    it('throws FLUX013 for something that is not a component', () => {
      expect(codeOf(() => markForCheck({}))).toEqual('FLUX013');
    });
  });
});
