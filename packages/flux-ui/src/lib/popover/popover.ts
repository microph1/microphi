/** default space kept between a menu and its trigger; EDGE is kept between the menu and the viewport's edges */
const GAP = 6;
const EDGE = 8;

let shown = 0;

/** a menu is up: shortcuts and other global keys should stand down (see `when` in `registerShortcuts`) */
export const popoverOpen = (): boolean => shown > 0;

export interface ShowBesideOptions {
  /** px between the trigger and the menu: 6 by default, 0 for flush */
  gap?: number;
}

/**
 * Shows `menu`, a `popover="manual"` element, beside `trigger`, and closes it
 * on a press outside both, on Escape, or when anything scrolls under it.
 * Returns the function that closes it; `onClose` runs once, however it closed.
 * `options.gap` is the space between trigger and menu (default 6).
 *
 * A popover renders in the top layer: `position: fixed` inside a list row
 * would be relative to any ancestor with a transform and land far from its
 * trigger. Manual, not auto: light dismiss would close it on the press that
 * then reopens it through the trigger.
 */
export function showBeside(menu: HTMLElement, trigger: HTMLElement, onClose: () => void = () => undefined, options: ShowBesideOptions = {}): () => void {
  let open = true;
  const events = ['pointerdown', 'keydown', 'scroll'] as const;

  const close = () => {
    if (!open) {
      return;
    }
    open = false;
    shown--;
    for (const type of events) {
      document.removeEventListener(type, dismiss, true);
    }
    if (menu.matches(':popover-open')) {
      menu.hidePopover();
    }
    onClose();
  };

  const dismiss = (event: Event) => {
    if (event.type === 'keydown' && (event as KeyboardEvent).key !== 'Escape') {
      return;
    }
    const path = event.composedPath();
    if (event.type === 'pointerdown' && (path.includes(menu) || path.includes(trigger))) {
      return;
    }
    if (event.type === 'scroll' && path.includes(menu)) {
      return;
    }
    close();
  };

  menu.showPopover();
  shown++;
  place(menu, trigger.getBoundingClientRect(), options.gap ?? GAP);
  for (const type of events) {
    document.addEventListener(type, dismiss, true);
  }
  return close;
}

/** below the trigger, or above it when there is more room there; scrolls only when neither side fits */
function place(menu: HTMLElement, trigger: DOMRect, gap: number) {
  menu.style.cssText = '';
  const { offsetHeight: height, offsetWidth: width } = menu;
  const below = window.innerHeight - trigger.bottom - gap - EDGE;
  const above = trigger.top - gap - EDGE;
  const down = height <= below || below >= above;
  const left = Math.min(Math.max(EDGE, trigger.right - width), window.innerWidth - width - EDGE);

  menu.style.left = `${left}px`;
  menu.style.maxHeight = `${Math.min(height, down ? below : above)}px`;
  // anchored on the trigger's side, so content that changes size grows away from it
  if (down) {
    menu.style.top = `${trigger.bottom + gap}px`;
  } else {
    menu.style.bottom = `${window.innerHeight - trigger.top + gap}px`;
  }
}
