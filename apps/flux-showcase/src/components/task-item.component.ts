import { Component, EventEmitter, Input, Output, css, html } from '@microphi/flux';
import type { Task } from '../model';
import { controls } from './shared.styles';

/**
 * One row. It never changes the task itself: it emits `taskToggle`,
 * `taskRename` (detail: title), `taskMove` (detail: -1 | 1), `taskFocus` and
 * `taskRemove`, and the board passes the updated task back through [task].
 */
@Component({
  selector: 'task-item',
  style: controls + css`
    :host {
      animation: enter 320ms ease-out;
    }

    @keyframes enter {
      from {
        opacity: 0;
        transform: translateY(-8px);
      }
    }

    .row {
      display: grid;
      grid-template-columns: auto 1fr auto auto;
      align-items: center;
      gap: 12px;
      padding: 10px 12px;
      border: 1px solid var(--line);
      border-radius: var(--radius);
      background: var(--surface);
      transition: border-color 150ms, background 150ms;
    }

    .row:hover {
      border-color: #3c4356;
    }

    .row.focused {
      border-color: var(--accent);
      background: color-mix(in srgb, var(--accent) 7%, var(--surface));
    }

    .check {
      width: 26px;
      height: 26px;
      padding: 0;
      border-radius: 50%;
      color: transparent;
    }

    .done .check {
      background: var(--done);
      border-color: var(--done);
      color: var(--accent-ink);
    }

    .title {
      min-width: 0;
      overflow-wrap: anywhere;
      cursor: text;
    }

    .done .title {
      color: var(--muted);
      text-decoration: line-through;
    }

    input.title {
      padding: 4px 8px;
    }

    .age {
      color: var(--muted);
      font: 12px var(--mono);
      white-space: nowrap;
    }

    .actions {
      display: flex;
      gap: 2px;
      opacity: 0.45;
      transition: opacity 120ms;
    }

    .row:hover .actions,
    .row:focus-within .actions {
      opacity: 1;
    }

    .actions button {
      width: 30px;
      padding: 4px 0;
    }
  `,
  template: html`
    <div class="row" [class.done]="task.done" [class.focused]="focused">
      <button
        class="check"
        [attr.aria-pressed]="task.done ? 'true' : 'false'"
        [attr.aria-label]="task.done ? 'Mark as not done' : 'Mark as done'"
        (click)="taskToggle.emit()">✓</button>

      <span class="title" fx-if="!editing" title="Double-click to rename" (dblclick)="startEditing()">{{ task.title }}</span>
      <input class="title" fx-else #editor aria-label="Task title" [value]="task.title" (keydown)="onKey($event)" (blur)="commit($event.target.value)">

      <small class="age">{{ task.created | ago:now }}</small>

      <div class="actions">
        <button class="link" title="Focus on this task" aria-label="Focus on this task" (click)="taskFocus.emit()">◎</button>
        <button class="link" title="Move up" aria-label="Move up" [disabled]="first" (click)="taskMove.emit(-1)">↑</button>
        <button class="link" title="Move down" aria-label="Move down" [disabled]="last" (click)="taskMove.emit(1)">↓</button>
        <button class="link" title="Delete" aria-label="Delete" (click)="taskRemove.emit()">✕</button>
      </div>
    </div>
  `,
})
export class TaskItem {
  @Input() task!: Task;
  @Input() now = Date.now();
  @Input() first = false;
  @Input() last = false;
  @Input() focused = false;

  @Output() taskToggle = new EventEmitter();
  @Output() taskRename = new EventEmitter<string>();
  @Output() taskMove = new EventEmitter<-1 | 1>();
  @Output() taskFocus = new EventEmitter();
  @Output() taskRemove = new EventEmitter();

  editing = false;
  editor?: HTMLInputElement;

  startEditing() {
    this.editing = true;
    // the input exists once the fx-else branch has rendered
    setTimeout(() => {
      this.editor?.focus();
      this.editor?.select();
    });
  }

  onKey(event: KeyboardEvent) {
    if (event.key === 'Enter') {
      this.commit((event.target as HTMLInputElement).value);
    } else if (event.key === 'Escape') {
      this.editing = false;
    }
  }

  commit(value: string) {
    if (!this.editing) {
      return;
    }
    this.editing = false;

    const title = value.trim();
    if (title && title !== this.task.title) {
      this.taskRename.emit(title);
    }
  }
}
