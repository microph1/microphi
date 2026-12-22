import { FluxUiError } from '../errors';

/** a position in one of the lists being reordered */
export interface ListPosition {
  list: string;
  index: number;
}

export interface ReorderMove {
  from: ListPosition;
  to: ListPosition;
}

/** how close to the scroller's edge, in px, a drag starts scrolling it */
const EDGE = 64;

/**
 * Drags a row by its handle with pointer events (mouse and touch alike) and
 * resolves to where it was dropped, or null when it did not move. Call it from
 * the handle's `(pointerdown)`: `dragReorder($event, { list: 'queue', index })`.
 *
 * Rows carry `data-list` and `data-index`; they are looked up in the handle's
 * shadow root (or document), so rows of several lists in one component can
 * trade places. An empty list shows a placeholder with `data-list`,
 * `data-index="0"` and `data-placeholder`, so a row can be dropped into it.
 * While dragging, the row has the class `dragging` and follows the pointer;
 * the row it would land before has `drop-before`, or the last one `drop-after`:
 * style those. The nearest scrolling ancestor scrolls near its edges.
 */
export function dragReorder(event: PointerEvent, from: ListPosition): Promise<ReorderMove | null> {
  const handle = event.currentTarget as HTMLElement;
  const row = handle.closest<HTMLElement>('[data-list]');
  const root = handle.getRootNode() as ShadowRoot | Document;
  if (!row || event.button !== 0) {
    return Promise.resolve(null);
  }
  event.preventDefault();
  handle.setPointerCapture(event.pointerId);

  const scroller = scrollParent(row);
  const startY = event.clientY;
  const startScroll = scroller?.scrollTop ?? 0;
  let pointerY = startY;
  let to = from;
  let marked: HTMLElement | undefined;
  let frame = 0;

  row.classList.add('dragging');

  const place = () => {
    const scrolled = (scroller?.scrollTop ?? 0) - startScroll;
    row.style.transform = `translateY(${pointerY - startY + scrolled}px)`;

    const targets = [...root.querySelectorAll<HTMLElement>('[data-list]')].filter((el) => el !== row);
    const before = targets.find((el) => {
      const box = el.getBoundingClientRect();
      return pointerY < box.top + box.height / 2;
    });
    const last = targets.at(-1);
    marked?.classList.remove('drop-before', 'drop-after');
    if (before) {
      marked = before;
      before.classList.add('drop-before');
      to = positionOf(before);
    } else if (last) {
      marked = last;
      last.classList.add('drop-after');
      const position = positionOf(last);
      // after the last row; a placeholder stands for an empty list, so its index stays 0
      to = { list: position.list, index: last.hasAttribute('data-placeholder') ? position.index : position.index + 1 };
    }
  };

  const autoScroll = () => {
    if (scroller) {
      const box = scroller.getBoundingClientRect();
      const top = Math.max(box.top, 0);
      const bottom = Math.min(box.bottom, window.innerHeight);
      const speed = pointerY < top + EDGE ? -(top + EDGE - pointerY) / 4 : pointerY > bottom - EDGE ? (pointerY - bottom + EDGE) / 4 : 0;
      if (speed) {
        scroller.scrollTop += speed;
        place();
      }
    }
    frame = requestAnimationFrame(autoScroll);
  };
  frame = requestAnimationFrame(autoScroll);

  const move = (e: PointerEvent) => {
    pointerY = e.clientY;
    place();
  };

  return new Promise((resolve) => {
    const end = (e: PointerEvent) => {
      cancelAnimationFrame(frame);
      handle.removeEventListener('pointermove', move);
      handle.removeEventListener('pointerup', end);
      handle.removeEventListener('pointercancel', end);
      marked?.classList.remove('drop-before', 'drop-after');
      row.classList.remove('dragging');
      row.style.transform = '';

      // within one list, the row's own slot is gone once it is lifted
      const index = to.list === from.list && to.index > from.index ? to.index - 1 : to.index;
      const moved = e.type === 'pointerup' && (to.list !== from.list || index !== from.index);
      resolve(moved ? { from, to: { list: to.list, index } } : null);
    };
    handle.addEventListener('pointermove', move);
    handle.addEventListener('pointerup', end);
    handle.addEventListener('pointercancel', end);
  });
}

/**
 * Applies a move to the lists it names, returning new arrays for all of them
 * (the inputs are left untouched): `lists = applyMove(lists, move)`.
 */
export function applyMove<T, L extends Record<string, readonly T[]>>(lists: L, { from, to }: ReorderMove): { [K in keyof L]: T[] } {
  const next = Object.fromEntries(Object.entries(lists).map(([name, items]) => [name, [...items]])) as Record<string, T[]>;
  const source = next[from.list];
  const target = next[to.list];
  if (!source || !target) {
    throw new FluxUiError('FXUI001', `applyMove() was given a move to or from a list named "${!source ? from.list : to.list}", but the lists are ${Object.keys(lists).join(', ')}; mark every row with a data-list that is one of them.`);
  }
  const [item] = source.splice(from.index, 1);
  target.splice(to.index, 0, item);
  return next as { [K in keyof L]: T[] };
}

function positionOf(el: HTMLElement): ListPosition {
  return { list: el.dataset['list'] ?? '', index: Number(el.dataset['index']) };
}

/** the nearest scrolling ancestor, across shadow roots */
function scrollParent(el: HTMLElement): HTMLElement | undefined {
  let node: Node | null = el.parentNode;
  while (node) {
    if (node instanceof HTMLElement) {
      const { overflowY } = getComputedStyle(node);
      if ((overflowY === 'auto' || overflowY === 'scroll') && node.scrollHeight > node.clientHeight) {
        return node;
      }
      node = node.parentNode;
    } else if (node instanceof ShadowRoot) {
      node = node.host;
    } else {
      node = null;
    }
  }
  return (document.scrollingElement as HTMLElement | null) ?? undefined;
}
