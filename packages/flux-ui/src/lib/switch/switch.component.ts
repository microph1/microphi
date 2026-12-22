import { Component, EventEmitter, Input, Output, css, html } from '@microphi/flux';
import { tokens as t } from '../tokens';

/** An on/off switch. Emits `(toggle)` with the state asked for; the owner decides whether it sticks. */
@Component({
  selector: 'fx-switch',
  style: css`
    :host { display: inline-flex; }

    button {
      position: relative;
      width: 44px;
      height: 26px;
      padding: 0;
      border: 0;
      border-radius: 999px;
      background: ${t.fill};
      box-shadow: inset 0 0 0 1px ${t.borderStrong};
      cursor: pointer;
      transition: background ${t.durationFast} ${t.ease}, box-shadow ${t.durationFast} ${t.ease};
    }

    button::after {
      content: '';
      position: absolute;
      top: 3px;
      left: 3px;
      width: 20px;
      height: 20px;
      border-radius: 50%;
      background: ${t.textMuted};
      transition: transform ${t.duration} ${t.ease}, background ${t.durationFast} ${t.ease};
    }

    button.on { background: ${t.on}; box-shadow: none; }
    button.on::after { transform: translateX(18px); background: #fff; }
    button:focus-visible { outline: 2px solid ${t.accent}; outline-offset: 2px; }
    button[disabled] { opacity: 0.4; cursor: default; }

    @media (prefers-reduced-motion: reduce) {
      button, button::after { transition: none; }
    }
  `,
  template: html`
    <button type="button" role="switch" [class.on]="checked" [attr.aria-checked]="checked ? 'true' : 'false'"
            [attr.aria-label]="label" [disabled]="disabled" (click)="toggle.emit(!checked)"></button>
  `,
})
export class Switch {
  @Input() checked = false;
  @Input() disabled = false;
  /** the accessible name: the switch has no visible text */
  @Input() label = '';
  @Output() toggle = new EventEmitter<boolean>();
}
