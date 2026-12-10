import { bootstrap } from '@microphi/di';
import { App } from '../lib/app.decorator';
import { Component } from '../lib/component.decorator';
import { FluxError } from '../lib/errors';
import { Input } from '../lib/input.decorator';
import { serializeChildrenWithShadowRoots, serializeWithShadowRoots } from './serialize';
import { whenSettled } from './settle';

/*
 * jsdom does not parse <template shadowrootmode>, so a "prerendered" element
 * is built by hand: created before its component is defined, with an open
 * shadow root already holding the server markup, which is what the browser
 * hands to the constructor after parsing Declarative Shadow DOM.
 */
function prerendered(selector: string, markup: string): HTMLElement {
  const element = document.createElement(selector);
  element.attachShadow({ mode: 'open' }).innerHTML = markup;
  document.body.appendChild(element);
  return element;
}

// both exist before their components are defined below
const instant = prerendered('ssr-instant', '<p class="server">from the server</p>');
const slow = prerendered('ssr-slow', '<p class="server">from the server</p>');

// ssr-slow's templateUrl resolves only when the test says so
let releaseTemplate!: (body: string) => void;
const template = new Promise<string>((resolve) => releaseTemplate = resolve);
(globalThis as { fetch?: unknown }).fetch = () => template.then((body) => ({ ok: true, text: () => body }));

@Component({
  selector: 'ssr-item',
  style: ':host { display: block; }',
  template: '<span>{{ label }}</span>',
})
class SsrItem {
  @Input() label = '';
}

@Component({
  selector: 'ssr-list',
  style: 'ul { margin: 0; }',
  template: `
    <h1 title="a &quot;quoted&quot; title">{{ title }}</h1>
    <ul><li fx-for="item of items"><ssr-item [label]="item"></ssr-item></li></ul>
    <p fx-if="items.length === 0">empty</p>
  `,
})
class SsrList {
  title = 'Tasks & <notes>';
  items = ['one', 'two'];
}

@Component({ selector: 'ssr-instant', template: '<p class="client">{{ text }}</p>' })
class SsrInstant {
  text = 'from the client';
}

@Component({ selector: 'ssr-slow', templateUrl: '/slow.html' })
class SsrSlow {
  text = 'from the client';
}

@Component({ selector: 'ssr-ticking', template: '<p>{{ ticks }}</p>' })
class SsrTicking {
  ticks = 0;
  private timer?: ReturnType<typeof setInterval>;

  fxOnInit() {
    this.timer = setInterval(() => this.ticks++, 1);
  }

  fxOnDestroy() {
    clearInterval(this.timer);
  }
}

@App({ declarations: [SsrItem, SsrList, SsrInstant, SsrSlow, SsrTicking] })
class SsrApp {}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('server rendering', () => {

  beforeAll(() => {
    bootstrap(SsrApp);
  });

  describe('serializeWithShadowRoots', () => {

    it('writes every shadow root as a declarative template, nested', async () => {
      const list = document.createElement('ssr-list');
      document.body.appendChild(list);
      await whenSettled(list);

      const html = serializeWithShadowRoots(list, { skipAttributes: ['fx-id'] });

      expect(html.startsWith('<ssr-list fx-component="ssr-list"><template shadowrootmode="open"><style>ul { margin: 0; }</style>')).toBe(true);
      expect(html).toContain('<h1 title="a &quot;quoted&quot; title">Tasks &amp; &lt;notes&gt;</h1>');
      expect(html).toContain('<li><ssr-item fx-component="ssr-item"><template shadowrootmode="open"><style>:host { display: block; }</style><span>one</span></template></ssr-item></li>');
      expect(html).toContain('<span>two</span>');
      // block anchors are kept, the false fx-if renders nothing
      expect(html).toContain('<!--fx-for-->');
      expect(html).not.toContain('empty');
      expect(html).not.toContain('fx-id');
      expect(html.match(/shadowrootmode/g)).toHaveLength(3);

      list.remove();
    });

    it('serializes only the children when asked', () => {
      const div = document.createElement('div');
      div.innerHTML = '<br><img alt="x"><script>if (a < b) {}</script>';
      expect(serializeChildrenWithShadowRoots(div)).toBe('<br><img alt="x"><script>if (a < b) {}</script>');
    });
  });

  describe('a prerendered element', () => {

    it('replaces the server markup with the live view, once', async () => {
      await settle();

      expect(instant.shadowRoot!.querySelector('.server')).toBeNull();
      expect(instant.shadowRoot!.querySelectorAll('.client')).toHaveLength(1);
      expect(instant.shadowRoot!.textContent).toBe('from the client');
    });

    it('keeps the server markup on screen until its template has loaded', async () => {
      await settle();
      expect(slow.shadowRoot!.querySelector('.server')?.textContent).toBe('from the server');

      releaseTemplate('<p class="client">{{ text }}</p>');
      await settle();

      expect(slow.shadowRoot!.querySelector('.server')).toBeNull();
      expect(slow.shadowRoot!.querySelector('.client')?.textContent).toBe('from the client');
    });

    it('still renders into a fresh shadow root when not prerendered', async () => {
      const element = document.createElement('ssr-instant');
      document.body.appendChild(element);
      await settle();

      expect(element.shadowRoot!.innerHTML).toBe('<p class="client">from the client</p>');
    });
  });

  describe('whenSettled', () => {

    it('fails with FLUX016 when the markup never stops changing', async () => {
      const ticking = document.createElement('ssr-ticking');
      document.body.appendChild(ticking);

      const error = await whenSettled(ticking, { timeout: 50 }).catch((e: unknown) => e);
      ticking.remove();

      expect(error).toBeInstanceOf(FluxError);
      expect((error as FluxError).code).toBe('FLUX016');
    });
  });
});
