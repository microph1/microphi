import { FluxUiError } from '../errors';
import { applyMove, dragReorder } from './drag-reorder';

describe('applyMove', () => {
  const lists = { queue: ['a', 'b', 'c'], upNext: ['x'] };

  it('moves within a list and across lists, leaving the inputs untouched', () => {
    expect(applyMove(lists, { from: { list: 'queue', index: 0 }, to: { list: 'queue', index: 2 } }))
      .toEqual({ queue: ['b', 'c', 'a'], upNext: ['x'] });
    expect(applyMove(lists, { from: { list: 'queue', index: 1 }, to: { list: 'upNext', index: 0 } }))
      .toEqual({ queue: ['a', 'c'], upNext: ['b', 'x'] });
    expect(lists).toEqual({ queue: ['a', 'b', 'c'], upNext: ['x'] });
  });

  it('throws FXUI001 for a list it was not given', () => {
    const move = () => applyMove(lists, { from: { list: 'queue', index: 0 }, to: { list: 'history', index: 0 } });
    expect(move).toThrow(FluxUiError);
    expect(move).toThrow(/^FXUI001/);
  });
});

describe('dragReorder', () => {
  /** three rows 40px tall from y=0, each with a handle */
  function rows() {
    document.body.innerHTML = '';
    return ['a', 'b', 'c'].map((name, index) => {
      const row = document.createElement('div');
      row.className = 'row';
      row.dataset['list'] = 'queue';
      row.dataset['index'] = String(index);
      row.getBoundingClientRect = () => ({ top: index * 40, height: 40, bottom: index * 40 + 40, left: 0, right: 100, width: 100, x: 0, y: index * 40, toJSON: () => ({}) });
      const handle = document.createElement('span');
      handle.setPointerCapture = () => undefined;
      row.appendChild(handle);
      document.body.appendChild(row);
      return { row, handle };
    });
  }

  const pointer = (type: string, clientY: number) => Object.assign(new MouseEvent(type, { bubbles: true, cancelable: true, clientY, button: 0 }), { pointerId: 1 }) as unknown as PointerEvent;

  function start(handle: HTMLElement, clientY: number, from: number) {
    const down = pointer('pointerdown', clientY);
    Object.defineProperty(down, 'currentTarget', { value: handle });
    return dragReorder(down, { list: 'queue', index: from });
  }

  it('resolves the move to where the row is dropped', async () => {
    const [{ handle, row }] = rows();
    const drop = start(handle, 20, 0);

    handle.dispatchEvent(pointer('pointermove', 100));
    expect(row.classList.contains('dragging')).toBe(true);
    expect(document.querySelectorAll('.drop-after')).toHaveLength(1);
    handle.dispatchEvent(pointer('pointerup', 100));

    await expect(drop).resolves.toEqual({ from: { list: 'queue', index: 0 }, to: { list: 'queue', index: 2 } });
    expect(row.classList.contains('dragging')).toBe(false);
    expect(row.style.transform).toBe('');
  });

  it('resolves null when it is dropped where it was, or cancelled', async () => {
    const [, { handle }] = rows();
    const stay = start(handle, 60, 1);
    handle.dispatchEvent(pointer('pointermove', 70));
    handle.dispatchEvent(pointer('pointerup', 70));
    await expect(stay).resolves.toBeNull();

    const cancelled = start(handle, 60, 1);
    handle.dispatchEvent(pointer('pointermove', 5));
    handle.dispatchEvent(pointer('pointercancel', 5));
    await expect(cancelled).resolves.toBeNull();
  });
});
