import { Component, OnViewInit, css, html, takeUntilDestroyed } from '@microphi/flux';
import { iconButtonStyles, modalStyles, tokens as t } from '../tokens';
import { DialogRequest, dialog$ } from './dialog';

/**
 * Draws the one open `confirm()` or `prompt()` as a modal. Put one on the page,
 * once; Escape or the backdrop dismisses it.
 */
@Component({
  selector: 'fx-dialog-host',
  style: css`
    ${modalStyles}
    ${iconButtonStyles}

    .scrim { z-index: 80; }
    .panel { width: min(100%, 420px); padding: 24px; }
    p { margin: 0; color: ${t.textMuted}; font-size: ${t.textS}; line-height: 1.55; }
    .actions { margin-top: 6px; }

    button.cancel, button.ok {
      height: 40px;
      padding: 0 18px;
      border: 0;
      border-radius: 999px;
      font: inherit;
      font-weight: 600;
      font-size: ${t.textS};
      cursor: pointer;
    }

    button:focus-visible { outline: 2px solid ${t.accent}; outline-offset: 2px; }
    .cancel { background: none; color: ${t.textMuted}; }
    .cancel:hover { color: ${t.text}; background: ${t.fillHover}; }
    .ok { background: ${t.primary}; color: ${t.primaryText}; }
    .ok.danger { background: ${t.danger}; color: ${t.dangerText}; }
  `,
  template: html`
    <div class="scrim" fx-let="request = request$" fx-if="request" (click)="backdrop($event)" (keydown)="key($event)">
      <form class="panel" role="dialog" aria-modal="true" [attr.aria-label]="request.title" (submit)="submit($event)">
        <h2>{{ request.title }}</h2>
        <p fx-if="request.message">{{ request.message }}</p>
        <input #field class="field" fx-if="request.value !== undefined" type="text" autocomplete="off"
               [value]="request.value" [placeholder]="request.placeholder || ''">
        <div class="actions">
          <button type="button" class="cancel" (click)="answer(null)">{{ request.cancel }}</button>
          <button #ok type="submit" class="ok" [class.danger]="request.danger">{{ request.confirm }}</button>
        </div>
      </form>
    </div>
  `,
})
export class DialogHost implements OnViewInit {
  readonly request$ = dialog$;
  field?: HTMLInputElement;
  ok?: HTMLButtonElement;

  fxOnViewInit() {
    // focus the field, or the confirm button, each time a dialog opens
    this.request$.pipe(takeUntilDestroyed(this)).subscribe((request) => {
      if (!request) {
        return;
      }
      requestAnimationFrame(() => {
        if (request.value !== undefined && this.field) {
          this.field.focus();
          this.field.select();
        } else {
          this.ok?.focus();
        }
      });
    });
  }

  submit(event: Event) {
    event.preventDefault();
    const request = this.request$.value;
    if (!request) {
      return;
    }
    this.answer(request.value !== undefined ? (this.field?.value ?? '') : true);
  }

  backdrop(event: Event) {
    if (event.target === event.currentTarget) {
      this.answer(null);
    }
  }

  key(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      this.answer(null);
    }
  }

  answer(value: string | boolean | null) {
    const request: DialogRequest | null = this.request$.value;
    if (!request) {
      return;
    }
    this.request$.next(null);
    // a dismissed confirm answers false, a dismissed prompt null
    request.resolve(value === null && request.value === undefined ? false : value);
  }
}
