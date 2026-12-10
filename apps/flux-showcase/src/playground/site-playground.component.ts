import { Component, OnDestroy, OnInit, OnViewInit, css, html } from '@microphi/flux';
import './code-editor.component';
import { compile, preloadCompiler } from './compile';
import { EXAMPLES, Example } from './examples';
import type { LogLevel, PreviewMessage, RunMessage } from './protocol';

type Tab = 'code' | 'html';
type Status = 'loading compiler' | 'compiling' | 'running' | 'ok' | 'errors';

interface LogEntry {
  id: number;
  level: LogLevel;
  text: string;
}

const RUN_DELAY = 700;

/**
 * Write a flux component, see it run. The code is transpiled here (TypeScript
 * is loaded on first use) and executed in a preview iframe that is reloaded
 * on every run: custom elements can be defined only once per document.
 */
@Component({
  selector: 'site-playground',
  style: css`
    :host {
      display: block;
      padding: 96px 24px 32px;
    }

    header {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: end;
      gap: 18px;
      max-width: 1480px;
      margin: 0 auto 18px;
    }

    .kicker {
      font: 500 12px var(--mono);
      letter-spacing: 0.3em;
      text-transform: uppercase;
      color: var(--amber);
    }

    h1 {
      margin: 6px 0 0;
      font: 400 clamp(22px, 2.6vw, 32px) / 1.15 var(--display);
    }

    .controls {
      display: flex;
      flex-wrap: wrap;
      gap: 10px;
      align-items: center;
    }

    button {
      font: 600 12px var(--font);
      letter-spacing: 0.14em;
      text-transform: uppercase;
      color: var(--muted);
      background: rgba(7, 2, 15, 0.6);
      border: 1px solid var(--line);
      border-radius: 2px;
      padding: 8px 14px;
      cursor: pointer;
    }

    button:hover {
      color: var(--text);
    }

    button.active {
      color: var(--cyan);
      border-color: rgba(0, 229, 255, 0.5);
    }

    button.run {
      color: var(--accent-ink);
      background: var(--magenta);
      border-color: var(--magenta);
      box-shadow: 0 0 22px -4px rgba(255, 43, 214, 0.7);
    }

    button:focus-visible {
      outline: 2px solid var(--cyan);
      outline-offset: 2px;
    }

    .split {
      display: grid;
      grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr);
      gap: 16px;
      max-width: 1480px;
      height: calc(100vh - 210px);
      min-height: 520px;
      margin: 0 auto;
    }

    @media (max-width: 960px) {
      .split {
        grid-template-columns: 1fr;
        height: auto;
      }

      .pane {
        height: 70vh;
      }
    }

    .pane {
      display: flex;
      flex-direction: column;
      min-height: 0;
      border: 1px solid var(--line);
      border-radius: 6px;
      overflow: hidden;
      box-shadow: 0 30px 80px -40px rgba(255, 43, 214, 0.4);
    }

    .tabs,
    .bar {
      display: flex;
      align-items: center;
      gap: 2px;
      padding: 6px 8px;
      background: rgba(7, 2, 15, 0.9);
      border-bottom: 1px solid var(--line);
      font: 12px var(--mono);
      color: var(--muted);
    }

    .tabs button {
      border: 0;
      background: none;
      text-transform: none;
      letter-spacing: 0;
      font: 13px var(--mono);
    }

    .tabs button.active {
      color: var(--magenta-hot);
      background: rgba(255, 43, 214, 0.08);
    }

    .hint {
      margin-left: auto;
      padding-right: 6px;
    }

    code-editor {
      flex: 1;
      min-height: 0;
    }

    .bar {
      justify-content: space-between;
      padding: 10px 14px;
    }

    .status {
      text-transform: uppercase;
      letter-spacing: 0.14em;
      color: var(--cyan);
    }

    .status.errors {
      color: var(--amber-deep);
    }

    iframe {
      flex: 1;
      min-height: 0;
      width: 100%;
      border: 0;
      background: var(--ink-950);
    }

    .console {
      flex: 0 0 auto;
      max-height: 34%;
      overflow: auto;
      margin: 0;
      padding: 8px 0;
      list-style: none;
      font: 12.5px/1.5 var(--mono);
      background: rgba(7, 2, 15, 0.92);
      border-top: 1px solid var(--line);
    }

    .console li {
      padding: 2px 14px;
      white-space: pre-wrap;
      color: var(--ink-200);
    }

    .console li.warn {
      color: var(--amber);
    }

    .console li.error {
      color: var(--amber-deep);
      background: rgba(255, 122, 60, 0.06);
    }

    .console .empty {
      color: var(--muted);
    }
  `,
  template: html`
    <header>
      <div>
        <div class="kicker">Playground</div>
        <h1>Write a component. Watch it run.</h1>
      </div>
      <div class="controls">
        <button fx-for="example of examples; track example.name" [class.active]="example.name === current" (click)="load(example)">{{ example.name }}</button>
        <button class="run" (click)="run()">Run ▸</button>
      </div>
    </header>

    <div class="split">
      <div class="pane">
        <div class="tabs" role="tablist">
          <button role="tab" [class.active]="tab === 'code'" [attr.aria-selected]="tab === 'code' ? 'true' : 'false'" (click)="tab = 'code'">component.ts</button>
          <button role="tab" [class.active]="tab === 'html'" [attr.aria-selected]="tab === 'html' ? 'true' : 'false'" (click)="tab = 'html'">index.html</button>
          <span class="hint">Ctrl / ⌘ + Enter runs</span>
        </div>
        <code-editor fx-if="tab === 'code'" language="ts" label="Component code" [value]="code" (changed)="editCode($event.detail)" (run)="run()"></code-editor>
        <code-editor fx-else language="html" label="Page body" [value]="body" (changed)="editBody($event.detail)" (run)="run()"></code-editor>
      </div>

      <div class="pane">
        <div class="bar"><span>preview</span><span class="status" [class.errors]="status === 'errors'">{{ status }}</span></div>
        <iframe #frame title="Preview" src="/preview.html"></iframe>
        <ol class="console" aria-label="Console" aria-live="polite">
          <li class="empty" fx-if="logs.length === 0">console output and errors appear here</li>
          <li fx-for="entry of logs; track entry.id" [class.warn]="entry.level === 'warn'" [class.error]="entry.level === 'error'">{{ entry.text }}</li>
        </ol>
      </div>
    </div>
  `,
})
export class SitePlayground implements OnInit, OnViewInit, OnDestroy {
  examples = EXAMPLES;
  current = EXAMPLES[0].name;
  code = EXAMPLES[0].code;
  body = EXAMPLES[0].html;
  tab: Tab = 'code';
  status: Status = 'loading compiler';
  logs: LogEntry[] = [];

  frame?: HTMLIFrameElement;

  private pending?: RunMessage;
  private timer?: ReturnType<typeof setTimeout>;
  private ids = 0;
  private generation = 0;

  private readonly onMessage = (event: MessageEvent<PreviewMessage>) => {
    if (event.source !== this.frame?.contentWindow || event.origin !== location.origin) {
      return;
    }
    const message = event.data;

    if (message.type === 'ready' && this.pending) {
      this.frame.contentWindow!.postMessage(this.pending, location.origin);
      this.pending = undefined;
    } else if (message.type === 'log') {
      this.log(message.level, message.text);
      if (message.level === 'error') {
        this.status = 'errors';
      }
    } else if (message.type === 'ran' && this.status === 'running') {
      this.status = 'ok';
    }
  };

  fxOnInit() {
    addEventListener('message', this.onMessage);
    void preloadCompiler();
  }

  fxOnViewInit() {
    void this.run();
  }

  fxOnDestroy() {
    removeEventListener('message', this.onMessage);
    clearTimeout(this.timer);
  }

  load(example: Example) {
    this.current = example.name;
    this.code = example.code;
    this.body = example.html;
    void this.run();
  }

  editCode(code: string) {
    this.code = code;
    this.schedule();
  }

  editBody(body: string) {
    this.body = body;
    this.schedule();
  }

  async run() {
    clearTimeout(this.timer);
    const generation = ++this.generation;

    this.status = this.status === 'loading compiler' ? 'loading compiler' : 'compiling';
    const result = await compile(this.code);
    if (generation !== this.generation) {
      // a newer run started while this one compiled
      return;
    }

    this.logs = [];
    if (!result.ok) {
      this.status = 'errors';
      for (const error of result.errors) {
        this.log('error', error.line ? `component.ts:${error.line}:${error.column}  ${error.message}` : error.message);
      }
      return;
    }

    this.status = 'running';
    this.pending = { type: 'run', code: result.code, html: this.body };
    // a fresh document: the iframe posts 'ready', then receives the code
    if (this.frame) {
      this.frame.src = `/preview.html?run=${generation}`;
    }
  }

  private schedule() {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.run(), RUN_DELAY);
  }

  private log(level: LogLevel, text: string) {
    this.logs = [...this.logs, { id: ++this.ids, level, text }];
  }
}
