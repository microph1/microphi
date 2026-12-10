import { Component, css, html } from '@microphi/flux';
import { controls } from './shared.styles';

const MAX = 120;

/** emits `taskSubmit` with the trimmed title */
@Component({
  selector: 'task-composer',
  style: controls + css`
    form {
      display: flex;
      gap: 8px;
    }

    .hint {
      margin: 6px 2px 0;
      color: var(--muted);
      font-size: 13px;
    }

    .hint.low {
      color: var(--danger);
    }
  `,
  template: html`
    <form (submit)="submit($event)">
      <input
        placeholder="What needs doing?"
        aria-label="New task"
        maxlength="${MAX}"
        [value]="draft"
        (input)="draft = $event.target.value">
      <button class="primary" [disabled]="!draft.trim()">Add</button>
    </form>
    <p class="hint" fx-if="draft.length > max - 40" [class.low]="max - draft.length < 10">
      {{ max - draft.length }} characters left
    </p>
  `,
})
export class TaskComposer {
  draft = '';
  max = MAX;
  nativeElement!: HTMLElement;

  submit(event: Event) {
    event.preventDefault();

    const title = this.draft.trim();
    if (!title) {
      return;
    }

    this.nativeElement.dispatchEvent(new CustomEvent('taskSubmit', { detail: title }));
    this.draft = '';
  }
}
