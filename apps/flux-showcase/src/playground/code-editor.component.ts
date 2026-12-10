import { Component, EventEmitter, Input, OnChanges, Output, css, html } from '@microphi/flux';
import { highlight, highlightHtml } from '../highlight';

/**
 * A plain textarea under a highlighted copy of its text: native editing,
 * selection and undo, with colours. Tab indents; Ctrl/Cmd+Enter runs.
 */
@Component({
  selector: 'code-editor',
  style: css`
    :host {
      display: block;
      position: relative;
      height: 100%;
      overflow: hidden;
      background: rgba(7, 2, 15, 0.85);
    }

    textarea,
    pre {
      position: absolute;
      inset: 0;
      margin: 0;
      padding: 16px 18px;
      font: 13px/1.6 var(--mono);
      font-variant-ligatures: none;
      tab-size: 2;
      white-space: pre;
      overflow: auto;
      border: 0;
    }

    pre {
      color: var(--ink-200);
      pointer-events: none;
    }

    textarea {
      resize: none;
      color: transparent;
      background: transparent;
      caret-color: var(--magenta-hot);
      outline: none;
    }

    textarea::selection {
      color: transparent;
      background: rgba(255, 43, 214, 0.3);
    }

    .t-comment { color: #6f5f99; font-style: italic; }
    .t-string { color: var(--amber); }
    .t-decorator { color: var(--magenta-hot); }
    .t-keyword { color: var(--cyan); }
    .t-number { color: var(--amber-deep); }
    .t-bind { color: var(--magenta-hot); }
    .t-attr { color: var(--cyan); }
  `,
  template: html`
    <pre #mirror aria-hidden="true" [innerHTML]="highlighted"></pre>
    <textarea
      #input
      spellcheck="false"
      autocapitalize="off"
      [attr.aria-label]="label"
      [value]="value"
      (input)="edit($event.target.value)"
      (keydown)="key($event)"
      (scroll)="sync()"></textarea>
  `,
})
export class CodeEditor implements OnChanges<CodeEditor> {
  @Input() value = '';
  @Input() language: 'ts' | 'html' = 'ts';
  @Input() label = 'Code';

  @Output() changed = new EventEmitter<string>();
  @Output() run = new EventEmitter();

  highlighted = '';
  mirror?: HTMLPreElement;
  input?: HTMLTextAreaElement;

  fxOnChanges() {
    this.render();
  }

  edit(value: string) {
    this.value = value;
    this.render();
    this.changed.emit(value);
  }

  key(event: KeyboardEvent) {
    const input = this.input;
    if (!input) {
      return;
    }

    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
      event.preventDefault();
      this.run.emit();
      return;
    }

    if (event.key === 'Tab' && !event.shiftKey) {
      event.preventDefault();
      // execCommand keeps the native undo stack
      document.execCommand('insertText', false, '  ');
    }
  }

  sync() {
    if (this.mirror && this.input) {
      this.mirror.scrollTop = this.input.scrollTop;
      this.mirror.scrollLeft = this.input.scrollLeft;
    }
  }

  private render() {
    // a trailing newline keeps the mirror as tall as the textarea
    const text = `${this.value}\n`;
    this.highlighted = this.language === 'html' ? highlightHtml(text) : highlight(text);
  }
}
