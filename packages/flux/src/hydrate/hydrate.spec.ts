import { bootstrap } from '@microphi/di';
import { App } from '../lib/app.decorator';
import { Component } from '../lib/component.decorator';
import { FluxError } from '../lib/errors';
import { Input } from '../lib/input.decorator';
import { hydration } from '../lib/render/hydration';
import { serializeChildrenWithShadowRoots, whenSettled } from '../ssr';
import { enableHydration } from './index';
import { markers } from './markers';

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

@Component({
  selector: 'hy-values',
  template: '<p title="{{ title }}" [class.on]="on" [style.color]="color">{{ text }}</p><i>{{ empty }}</i><input [value]="value"><button (click)="count = count + 1">{{ count }}</button>',
})
class HyValues {
  title = 'a title';
  on = true;
  color = 'red';
  text = 'hello';
  empty = '';
  value = 'typed';
  count = 0;
}

interface Item {
  id: number;
  name: string;
}

@Component({
  selector: 'hy-child',
  template: '<span class="label">{{ label.toUpperCase() }}</span>',
})
class HyChild {
  @Input() label!: string;
}

@Component({
  selector: 'hy-list',
  template: `
    <ul><li fx-for="item of items; track item.id"><hy-child [label]="item.name"></hy-child></li></ul>
    <p class="then" fx-if="open">open</p>
    <p class="else" fx-else>closed</p>
  `,
})
class HyList {
  items: Item[] = [{ id: 1, name: 'one' }, { id: 2, name: 'two' }, { id: 3, name: 'three' }];
  open = true;
}

@Component({
  selector: 'hy-let',
  template: `
    <h1 class="name" fx-let="label = name.toUpperCase()">{{ label }}</h1>
    <p class="shown" fx-let="n = count" fx-if="n > 0">{{ n }} items</p>
    <p class="empty" fx-else>none</p>
  `,
})
class HyLet {
  name = 'blue';
  count = 2;
}

@App({ declarations: [HyValues, HyChild, HyList, HyLet] })
class HyApp {}

/** renders a component as the server does and returns its shadow root's HTML, markers included */
async function serverRender(selector: string): Promise<string> {
  hydration.markers = markers;
  const element = document.createElement(selector);
  document.body.appendChild(element);
  await whenSettled(element);
  const html = serializeChildrenWithShadowRoots(element.shadowRoot!, { skipAttributes: ['fx-id'] });
  element.remove();
  hydration.markers = null;
  return html;
}

/** jsdom does not parse <template shadowrootmode>: attach those roots by hand, outermost first */
function attachDeclarativeRoots(root: ParentNode): void {
  for (const template of Array.from(root.querySelectorAll('template[shadowrootmode]')) as HTMLTemplateElement[]) {
    const shadow = template.parentElement!.attachShadow({ mode: 'open' });
    shadow.append(template.content);
    template.remove();
    attachDeclarativeRoots(shadow);
  }
}

/**
 * What the browser hands flux after parsing the prerendered page: an element
 * with its declarative shadow root, upgraded when it joins the document.
 * `before` runs after the upgrade and before the mount.
 */
async function hydrate<T>(selector: string, html: string, before?: (controller: T, root: ShadowRoot) => void) {
  const inert = document.implementation.createHTMLDocument('');
  const holder = inert.createElement('div');
  holder.innerHTML = `<${selector}><template shadowrootmode="open">${html}</template></${selector}>`;
  attachDeclarativeRoots(holder);

  const element = document.adoptNode(holder.firstElementChild!) as HTMLElement & { controller: T };
  document.body.appendChild(element);
  const root = element.shadowRoot!;
  before?.(element.controller, root);

  const mutations: MutationRecord[] = [];
  const observer = new MutationObserver((records) => mutations.push(...records));
  observer.observe(root, { subtree: true, childList: true, attributes: true, characterData: true });
  await settle();
  await settle();
  mutations.push(...observer.takeRecords());
  observer.disconnect();

  return { element, root, controller: element.controller, mutations };
}

const comments = (root: Node): string[] => {
  const found: string[] = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_COMMENT);
  while (walker.nextNode()) {
    found.push((walker.currentNode as Comment).data);
  }
  return found;
};

describe('hydration', () => {

  let errors: jest.SpyInstance;
  let warnings: jest.SpyInstance;

  beforeAll(() => {
    enableHydration();
    bootstrap(HyApp);
  });

  beforeEach(() => {
    document.body.innerHTML = '';
    errors = jest.spyOn(console, 'error');
    warnings = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  });

  afterEach(() => {
    errors.mockRestore();
    warnings.mockRestore();
  });

  it('writes markers for empty text, rows and branches on the server', async () => {
    const values = await serverRender('hy-values');
    expect(values).toContain('<i><!--fx-t--></i>');

    const list = await serverRender('hy-list');
    expect(list).toContain('<!--fx-r:n:1--><li>');
    expect(list).toContain('<!--fx-b:then--><p class="then">');
  });

  describe('value bindings', () => {

    it('adopts the server nodes and leaves what they already show alone', async () => {
      const html = await serverRender('hy-values');
      let before!: { p: Element; text: Node; input: Element };

      const { root, controller, mutations } = await hydrate<HyValues>('hy-values', html, (_, root) => {
        const p = root.querySelector('p')!;
        before = { p, text: p.firstChild!, input: root.querySelector('input')! };
      });

      expect(root.querySelector('p')).toBe(before.p);
      expect(root.querySelector('p')!.firstChild).toBe(before.text);
      expect(root.querySelector('input')).toBe(before.input);
      // only the empty text's marker turned back into a text node
      expect(mutations.filter((m) => m.type !== 'childList' || m.target.nodeName !== 'I')).toEqual([]);
      expect(comments(root)).toEqual([]);

      // a property HTML does not carry is applied anyway
      expect((root.querySelector('input') as HTMLInputElement).value).toBe('typed');

      // and the bindings are live: an event, then an assignment
      (root.querySelector('button') as HTMLButtonElement).click();
      await settle();
      expect(root.querySelector('button')!.textContent).toBe('1');

      controller.empty = 'filled';
      await settle();
      expect(root.querySelector('i')!.textContent).toBe('filled');
      expect(errors).not.toHaveBeenCalled();
    });

    it('patches, in place, values the client computes differently', async () => {
      const html = await serverRender('hy-values');
      let p!: Element;

      const { root } = await hydrate<HyValues>('hy-values', html, (controller, root) => {
        p = root.querySelector('p')!;
        Object.assign(controller, { text: 'client', title: 'other', on: false, color: 'blue' });
      });

      expect(root.querySelector('p')).toBe(p);
      expect(p.textContent).toBe('client');
      expect(p.getAttribute('title')).toBe('other');
      expect(p.classList.contains('on')).toBe(false);
      expect((p as HTMLElement).style.color).toBe('blue');
    });
  });

  describe('fx-for rows', () => {

    let html: string;
    beforeAll(async () => {
      html = await serverRender('hy-list');
    });

    async function rowsAfter(items: Item[]) {
      let server!: Element[];
      const { root, element } = await hydrate<HyList>('hy-list', html, (controller, root) => {
        server = Array.from(root.querySelectorAll('li'));
        controller.items = items;
      });
      const rows = Array.from(root.querySelectorAll('li'));
      const labels = rows.map((li) => (li.querySelector('hy-child') as HTMLElement).shadowRoot!.textContent);
      return { root, element, server, rows, labels };
    }

    it('claims every row when the keys are the same', async () => {
      const { server, rows, labels, root } = await rowsAfter([{ id: 1, name: 'one' }, { id: 2, name: 'two' }, { id: 3, name: 'three' }]);
      expect(rows).toEqual(server);
      rows.forEach((row, i) => expect(row).toBe(server[i]));
      expect(labels).toEqual(['ONE', 'TWO', 'THREE']);
      expect(comments(root).filter((data) => data.startsWith('fx-r') || data.startsWith('fx-b'))).toEqual([]);
    });

    it('moves claimed rows when the order differs', async () => {
      const { server, rows, labels } = await rowsAfter([{ id: 3, name: 'three' }, { id: 1, name: 'one' }, { id: 2, name: 'two' }]);
      expect(rows[0]).toBe(server[2]);
      expect(rows[1]).toBe(server[0]);
      expect(rows[2]).toBe(server[1]);
      expect(labels).toEqual(['THREE', 'ONE', 'TWO']);
    });

    it('adds rows the server did not render', async () => {
      const { server, rows, labels } = await rowsAfter([{ id: 1, name: 'one' }, { id: 2, name: 'two' }, { id: 3, name: 'three' }, { id: 4, name: 'four' }]);
      expect(rows.slice(0, 3)).toEqual(server);
      rows.slice(0, 3).forEach((row, i) => expect(row).toBe(server[i]));
      expect(server).not.toContain(rows[3]);
      expect(labels).toEqual(['ONE', 'TWO', 'THREE', 'FOUR']);
    });

    it('removes rows the client does not render', async () => {
      const { server, rows, labels } = await rowsAfter([{ id: 1, name: 'one' }, { id: 3, name: 'three' }]);
      expect(rows[0]).toBe(server[0]);
      expect(rows[1]).toBe(server[2]);
      expect(server[1].isConnected).toBe(false);
      expect(labels).toEqual(['ONE', 'THREE']);
    });

    it('updates a claimed row whose item changed, and its child component', async () => {
      const { server, rows, labels } = await rowsAfter([{ id: 1, name: 'uno' }, { id: 2, name: 'two' }, { id: 3, name: 'three' }]);
      expect(rows[0]).toBe(server[0]);
      expect(labels).toEqual(['UNO', 'TWO', 'THREE']);
    });

    it('mounts a nested component after its parent set its inputs, keeping its nodes', async () => {
      let span!: Element;
      const { rows } = await rowsAfter([{ id: 1, name: 'one' }, { id: 2, name: 'two' }, { id: 3, name: 'three' }]).then(async (result) => {
        span = (result.rows[0].querySelector('hy-child') as HTMLElement).shadowRoot!.querySelector('span')!;
        return result;
      });
      expect((rows[0].querySelector('hy-child') as HTMLElement).shadowRoot!.querySelector('span')).toBe(span);
      // a child mounted before its input arrived would have failed on label.toUpperCase()
      expect(errors).not.toHaveBeenCalled();
    });
  });

  describe('fx-if branches', () => {

    it('claims the branch when the client renders the same one', async () => {
      const html = await serverRender('hy-list');
      let then!: Element;
      const { root } = await hydrate<HyList>('hy-list', html, (_, root) => {
        then = root.querySelector('p.then')!;
      });
      expect(root.querySelector('p.then')).toBe(then);
      expect(root.querySelector('p.else')).toBeNull();
    });

    it('replaces the branch when the client renders the other one', async () => {
      const html = await serverRender('hy-list');
      let then!: Element;
      const { root, controller } = await hydrate<HyList>('hy-list', html, (controller, root) => {
        then = root.querySelector('p.then')!;
        controller.open = false;
      });
      expect(then.isConnected).toBe(false);
      expect(root.querySelector('p.then')).toBeNull();
      expect(root.querySelector('p.else')!.textContent).toBe('closed');
      expect(comments(root).filter((data) => data.startsWith('fx-b'))).toEqual([]);

      controller.open = true;
      await settle();
      expect(root.querySelector('p.then')!.textContent).toBe('open');
      expect(root.querySelector('p.else')).toBeNull();
    });
  });

  describe('fx-let', () => {

    it('claims the body, and the fx-if branch inside it', async () => {
      const html = await serverRender('hy-let');
      let name!: Element;
      let shown!: Element;
      const { root, mutations } = await hydrate<HyLet>('hy-let', html, (_, root) => {
        name = root.querySelector('h1.name')!;
        shown = root.querySelector('p.shown')!;
      });
      expect(root.querySelector('h1.name')).toBe(name);
      expect(root.querySelector('p.shown')).toBe(shown);
      expect(name.textContent).toBe('BLUE');
      expect(shown.textContent).toBe('2 items');
      // only the fx-if's branch marker goes: no element is replaced
      const replaced = mutations.flatMap((record) => [...Array.from(record.addedNodes), ...Array.from(record.removedNodes)]);
      expect(replaced.filter((node) => node.nodeType === Node.ELEMENT_NODE)).toEqual([]);
    });

    it('updates the claimed body when a value changes', async () => {
      const html = await serverRender('hy-let');
      const { root, controller } = await hydrate<HyLet>('hy-let', html, (controller) => {
        controller.count = 0;
      });
      expect(root.querySelector('p.shown')).toBeNull();
      expect(root.querySelector('p.empty')!.textContent).toBe('none');

      controller.name = 'green';
      await settle();
      expect(root.querySelector('h1.name')!.textContent).toBe('GREEN');
    });
  });

  describe('a mismatch', () => {

    it('renders the component again, warns FLUX017, and leaves nothing of the server markup', async () => {
      const { root, controller } = await hydrate<HyValues>('hy-values', '<div class="stale">from another build</div>');

      expect(warnings).toHaveBeenCalledWith(expect.any(FluxError));
      expect((warnings.mock.calls[0][0] as FluxError).code).toBe('FLUX017');
      expect(root.querySelector('.stale')).toBeNull();
      expect(root.querySelector('p')!.textContent).toBe('hello');

      controller.text = 'live';
      await settle();
      expect(root.querySelector('p')!.textContent).toBe('live');
    });

    it('replaces a single row whose markup does not match, and claims the others', async () => {
      const html = (await serverRender('hy-list')).replace('<li><hy-child', '<li><b>stale</b><hy-child');
      let server!: Element[];
      const { root } = await hydrate<HyList>('hy-list', html, (_, root) => {
        server = Array.from(root.querySelectorAll('li'));
      });
      const rows = Array.from(root.querySelectorAll('li'));

      expect(warnings).not.toHaveBeenCalled();
      expect(rows).toHaveLength(3);
      expect(rows[0]).not.toBe(server[0]);
      expect(root.querySelector('b')).toBeNull();
      expect(rows[1]).toBe(server[1]);
      expect(rows[2]).toBe(server[2]);
    });
  });
});
