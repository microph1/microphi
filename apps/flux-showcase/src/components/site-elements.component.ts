import { Component, OnDestroy, OnViewInit, css, html } from '@microphi/flux';
import { codeStyles, highlight } from '../highlight';

type Host = 'html' | 'react' | 'vue';

interface Found {
  tag: string;
  count: number;
}

/** where <task-composer> can be loaded from by any page: the dev server serves the source, a build serves the bundle */
export const COMPOSER_URL = new URL(import.meta.env.DEV ? '/src/elements/task-composer.ts' : '/elements/task-composer.js', location.origin).href;

const USAGE: Record<Host, string> = {
  html: `<!-- any page: a CMS, a server-rendered template, a static file -->
<script type="module" src="${COMPOSER_URL}"></script>

<task-composer></task-composer>

<script>
  document.querySelector('task-composer')
    .addEventListener('taskSubmit', (event) => console.log(event.detail));
</script>`,
  react: `// React 19 renders custom elements and sets their properties
export function Row({ task }: { task: Task }) {
  return <task-item task={task} />;
}`,
  vue: `<!-- vite: vue({ template: { compilerOptions: {
       isCustomElement: (tag) => tag.includes('-') } } }) -->
<template>
  <task-item :task.prop="task" @taskToggle="toggle(task)" />
</template>`,
};

const OUTLINE = '1px solid #00e5ff';
const GLOW = '0 0 0 1px rgba(0, 229, 255, .5), 0 0 24px rgba(0, 229, 255, .45)';

/** every element under `root`, through shadow roots */
function* walk(root: Element | ShadowRoot): Generator<Element> {
  for (const element of Array.from(root.children)) {
    yield element;
    if (element.shadowRoot) {
      yield* walk(element.shadowRoot);
    }
    yield* walk(element);
  }
}

/**
 * The feature only Lit shares among the frameworks compared: every component
 * is a real custom element. The readout lists the ones on this very page.
 */
@Component({
  selector: 'site-elements',
  style: codeStyles + css`
    :host {
      display: grid;
      grid-template-columns: minmax(0, 1fr) minmax(0, 1.15fr);
      gap: 40px;
      align-items: start;
    }

    @media (max-width: 900px) {
      :host {
        grid-template-columns: minmax(0, 1fr);
      }
    }

    .readout {
      border: 1px solid rgba(0, 229, 255, 0.35);
      border-radius: var(--radius);
      background: rgba(7, 2, 15, 0.7);
      box-shadow: 0 0 40px -18px rgba(0, 229, 255, 0.6);
    }

    .readout header {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      padding: 14px 18px;
      border-bottom: 1px solid rgba(0, 229, 255, 0.2);
      font: 500 12px var(--mono);
      letter-spacing: 0.2em;
      text-transform: uppercase;
      color: var(--cyan);
    }

    .readout header b {
      font: 400 26px var(--display);
      letter-spacing: 0;
      color: var(--cyan);
      text-shadow: var(--glow-cyan);
    }

    .readout ul {
      margin: 0;
      padding: 10px 18px 14px;
      list-style: none;
      columns: 2;
      column-gap: 24px;
      /* the count fills in after the page renders: hold its height (seven rows of 25px) so the sections below don't shift under a scroll to them */
      min-height: calc(7 * 25px + 24px);
      box-sizing: border-box;
    }

    .readout li {
      display: flex;
      justify-content: space-between;
      padding: 4px 0;
      font: 13px var(--mono);
      color: var(--ink-200);
      break-inside: avoid;
    }

    .readout li span {
      color: var(--muted);
    }

    .readout footer {
      padding: 0 18px 18px;
    }

    button {
      font: 600 12px var(--font);
      letter-spacing: 0.14em;
      text-transform: uppercase;
      border-radius: 2px;
      cursor: pointer;
    }

    .reveal {
      width: 100%;
      padding: 11px;
      color: var(--cyan);
      background: rgba(0, 229, 255, 0.06);
      border: 1px solid rgba(0, 229, 255, 0.45);
    }

    .reveal.on,
    .reveal:hover {
      color: var(--accent-ink);
      background: var(--cyan);
      box-shadow: var(--glow-cyan);
    }

    .tabs {
      display: flex;
      gap: 2px;
      margin-bottom: -1px;
    }

    .tabs button {
      padding: 8px 16px;
      color: var(--muted);
      background: none;
      border: 1px solid transparent;
      border-bottom: 0;
    }

    .tabs button.active {
      color: var(--magenta-hot);
      background: rgba(7, 2, 15, 0.78);
      border-color: var(--line);
    }

    button:focus-visible {
      outline: 2px solid var(--cyan);
      outline-offset: 2px;
    }

    .try {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 16px;
      margin-top: 12px;
    }

    .try button {
      padding: 9px 14px;
      color: var(--accent-ink);
      background: var(--magenta);
      border: 0;
    }

    .try a {
      font: 600 12px var(--font);
      letter-spacing: 0.14em;
      text-transform: uppercase;
      color: var(--cyan);
      text-decoration: none;
    }

    .try a:hover {
      text-shadow: var(--glow-cyan);
    }

    .points {
      margin: 0 0 26px;
      padding: 0;
      list-style: none;
      display: grid;
      gap: 12px;
      color: var(--ink-200);
    }

    .points li {
      padding-left: 22px;
      position: relative;
    }

    .points li::before {
      content: '';
      position: absolute;
      left: 0;
      top: 0.62em;
      width: 10px;
      height: 2px;
      background: var(--cyan);
      box-shadow: var(--glow-cyan);
    }

    .points b {
      color: var(--text);
    }
  `,
  template: html`
    <div>
      <ul class="points">
        <li><b>Registered with the browser.</b> Each component is defined with <code>customElements.define</code>: no wrapper element, no runtime adapter.</li>
        <li><b>Encapsulated.</b> Its own shadow DOM: styles don't leak in or out.</li>
        <li><b>Framework-agnostic.</b> Drop it into plain HTML, a CMS, React or Vue: inputs are properties, outputs are DOM events.</li>
        <li><b>Among the nine frameworks compared, only flux and Lit do this by default.</b> The others reach custom elements through an opt-in API or an add-on.</li>
      </ul>

      <div class="readout">
        <header><span>Live on this page</span><b>{{ total }}</b></header>
        <ul>
          <li fx-for="found of elements; track found.tag">&lt;{{ found.tag }}&gt;<span>× {{ found.count }}</span></li>
        </ul>
        <footer>
          <button class="reveal" [class.on]="revealed" [attr.aria-pressed]="revealed ? 'true' : 'false'" (click)="toggleReveal()">{{ revealed ? 'Hide them' : 'Reveal them on the page' }}</button>
        </footer>
      </div>
    </div>

    <div>
      <div class="tabs" role="group" aria-label="Host">
        <button fx-for="host of hosts" [class.active]="selected === host" [attr.aria-pressed]="selected === host ? 'true' : 'false'" (click)="selected = host">{{ labels[host] }}</button>
      </div>
      <pre [innerHTML]="code[selected]"></pre>
      <div class="try" fx-if="selected === 'html'">
        <button (click)="copy()">{{ copied ? 'Copied' : 'Copy snippet' }}</button>
        <a href="/try/task-composer.html" target="_blank" rel="noopener">Open it on a bare page ↗</a>
      </div>
    </div>
  `,
})
export class SiteElements implements OnViewInit, OnDestroy {
  hosts: Host[] = ['html', 'react', 'vue'];
  labels: Record<Host, string> = { html: 'Plain HTML', react: 'React', vue: 'Vue' };
  selected: Host = 'html';
  code: Record<Host, string> = {
    html: highlight(USAGE.html),
    react: highlight(USAGE.react),
    vue: highlight(USAGE.vue),
  };

  elements: Found[] = [];
  total = 0;
  revealed = false;
  copied = false;

  async copy() {
    await navigator.clipboard.writeText(USAGE.html);
    this.copied = true;
    setTimeout(() => {
      this.copied = false;
    }, 1800);
  }

  private scan?: ReturnType<typeof setTimeout>;

  fxOnViewInit() {
    // the rest of the page renders in microtasks: count once it has
    this.scan = setTimeout(() => this.count(), 300);
  }

  fxOnDestroy() {
    clearTimeout(this.scan);
  }

  toggleReveal() {
    this.revealed = !this.revealed;
    this.count();
    for (const element of this.customElements()) {
      const style = (element as HTMLElement).style;
      style.outline = this.revealed ? OUTLINE : '';
      style.outlineOffset = this.revealed ? '-1px' : '';
      style.boxShadow = this.revealed ? GLOW : '';
    }
  }

  private customElements(): Element[] {
    return [...walk(document.body)].filter((element) => customElements.get(element.localName));
  }

  private count() {
    const counts = new Map<string, number>();
    for (const element of this.customElements()) {
      counts.set(element.localName, (counts.get(element.localName) ?? 0) + 1);
    }
    this.elements = [...counts].map(([tag, count]) => ({ tag, count })).sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
    this.total = [...counts.values()].reduce((sum, count) => sum + count, 0);
  }
}
