import { Component, EventEmitter, Input, OnChanges, OnDestroy, OnInit, Output, css, html } from '@microphi/flux';
import { registerShortcuts } from '../shortcuts/shortcuts';
import { iconButtonStyles, icons, tokens as t } from '../tokens';

/** how far, in px, the bottom sheet must be dragged down by its handle to close */
const SWIPE_CLOSE = 80;

/**
 * A non-modal sheet: no backdrop, the page underneath stays usable. Docked to
 * the side (right) when the viewport is wider than `breakpoint`, a bottom sheet
 * with a drag handle below it. The content is its children; the heading is
 * `heading` or a `slot="title"` element. Opens with `[open]` or `show()`,
 * closes with the close button, Escape, a swipe down on the handle or
 * `close()`, emitting `(closed)`.
 *
 * Positioned `absolute` within its nearest positioned ancestor (set `fixed` to
 * pin it to the viewport instead).
 */
@Component({
  selector: 'fx-sheet',
  style: css`
    ${iconButtonStyles}

    :host { display: contents; }

    aside {
      position: absolute;
      top: 12px;
      right: 12px;
      bottom: 12px;
      z-index: 60;
      width: min(420px, calc(100% - 24px));
      display: flex;
      flex-direction: column;
      gap: 14px;
      padding: 20px 22px;
      box-sizing: border-box;
      overflow: auto;
      border-radius: ${t.radiusL};
      background: ${t.surface};
      color: ${t.text};
      box-shadow: 0 0 0 1px ${t.borderStrong}, ${t.shadow};
      animation: fx-sheet-side ${t.duration} ${t.ease};
    }

    aside.fixed { position: fixed; }

    header { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
    h2 { margin: 0; font-family: ${t.fontDisplay}; font-size: ${t.textXl}; letter-spacing: -0.01em; }
    .handle { display: none; }

    aside.bottom {
      top: auto;
      left: 0;
      right: 0;
      bottom: 0;
      width: auto;
      max-height: 70%;
      border-radius: ${t.radiusL} ${t.radiusL} 0 0;
      padding-bottom: calc(20px + env(safe-area-inset-bottom));
      animation-name: fx-sheet-bottom;
    }

    aside.bottom .handle {
      display: block;
      align-self: center;
      width: 44px;
      height: 20px;
      margin: -12px 0 -6px;
      padding: 0;
      border: 0;
      background: none;
      cursor: grab;
      touch-action: none;
    }

    .handle::before {
      content: '';
      display: block;
      width: 36px;
      height: 4px;
      margin: 8px auto;
      border-radius: 2px;
      background: ${t.borderStrong};
    }

    @keyframes fx-sheet-side { from { opacity: 0; transform: translateX(16px); } }
    @keyframes fx-sheet-bottom { from { transform: translateY(100%); } }

    @media (prefers-reduced-motion: reduce) {
      aside { animation: none; }
    }
  `,
  template: html`
    <aside #panel fx-if="open" role="complementary" [attr.aria-label]="label || heading"
           [class.bottom]="narrow" [class.fixed]="fixed">
      <button type="button" class="handle" aria-label="Drag down to close" tabindex="-1"
              (pointerdown)="drag($event)"></button>
      <header>
        <div>
          <slot name="title"><h2 fx-if="heading">{{ heading }}</h2></slot>
        </div>
        <button type="button" class="icon-button" [attr.aria-label]="closeLabel" (click)="close()">${icons.close}</button>
      </header>
      <slot></slot>
    </aside>
  `,
})
export class Sheet implements OnInit, OnChanges<Sheet>, OnDestroy {
  /** shows the sheet; closing (button, Escape, swipe) sets it back to false */
  @Input() open = false;
  @Input() heading = '';
  /** the accessible name, when it should differ from the heading */
  @Input() label = '';
  @Input() closeLabel = 'Close';
  /** at or below this viewport width, in px, it is a bottom sheet */
  @Input() breakpoint = 760;
  /** position: fixed (the viewport) instead of absolute (the nearest positioned ancestor) */
  @Input() fixed = false;

  @Output() closed = new EventEmitter<void>();

  panel?: HTMLElement;
  /** a bottom sheet right now */
  narrow = false;

  private media?: MediaQueryList;
  private unregister?: () => void;
  private readonly follow = () => this.narrow = !!this.media?.matches;

  fxOnInit() {
    this.unregister = registerShortcuts([{
      keys: 'escape',
      description: `Close ${this.heading || 'the sheet'}`,
      group: 'General',
      allowInInputs: true,
      when: () => this.open,
      action: () => this.close(),
    }]);
  }

  fxOnChanges() {
    if (typeof matchMedia !== 'function') {
      return;
    }
    this.media?.removeEventListener('change', this.follow);
    this.media = matchMedia(`(max-width: ${this.breakpoint}px)`);
    this.media.addEventListener('change', this.follow);
    this.follow();
  }

  fxOnDestroy() {
    this.unregister?.();
    this.media?.removeEventListener('change', this.follow);
  }

  show() {
    this.open = true;
  }

  close() {
    if (!this.open) {
      return;
    }
    this.open = false;
    this.closed.emit();
  }

  /** a swipe down on the bottom sheet's handle: past SWIPE_CLOSE it closes, otherwise it springs back */
  drag(event: PointerEvent) {
    const panel = this.panel;
    const handle = event.currentTarget as HTMLElement;
    if (!panel || !this.narrow || event.button !== 0) {
      return;
    }
    event.preventDefault();
    handle.setPointerCapture?.(event.pointerId);
    const start = event.clientY;
    let moved = 0;

    const move = (e: PointerEvent) => {
      moved = Math.max(0, e.clientY - start);
      panel.style.transform = `translateY(${moved}px)`;
    };
    const end = () => {
      handle.removeEventListener('pointermove', move);
      handle.removeEventListener('pointerup', end);
      handle.removeEventListener('pointercancel', end);
      panel.style.transform = '';
      if (moved > SWIPE_CLOSE) {
        this.close();
      }
    };
    handle.addEventListener('pointermove', move);
    handle.addEventListener('pointerup', end);
    handle.addEventListener('pointercancel', end);
  }
}
