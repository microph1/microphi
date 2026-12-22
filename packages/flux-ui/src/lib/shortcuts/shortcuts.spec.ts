import { mount, settle } from '../../test-app';
import { Shortcut, helpOpen$, keyParts, pressShortcut, registerShortcuts, shortcuts$ } from './shortcuts';
import { ShortcutsHelp, groupsOf } from './shortcuts-help.component';

const press = (key: string, init: KeyboardEventInit = {}, target: EventTarget = document.body) => {
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, composed: true, ...init });
  target.dispatchEvent(event);
  return event;
};

const shortcut = (keys: string, action: jest.Mock, extra: Partial<Shortcut> = {}): Shortcut => ({
  keys, action, description: keys, group: 'General', ...extra,
});

describe('registerShortcuts', () => {
  let unregister: Array<() => void>;

  beforeEach(() => {
    unregister = [];
  });

  afterEach(() => unregister.forEach((off) => off()));

  const register = (...list: Shortcut[]) => unregister.push(registerShortcuts(list));

  it('runs the action of a matching chord and prevents the default', () => {
    const action = jest.fn();
    register(shortcut('shift+n', action));

    expect(press('n').defaultPrevented).toBe(false);
    const event = press('N', { shiftKey: true });

    expect(action).toHaveBeenCalledTimes(1);
    expect(event.defaultPrevented).toBe(true);
  });

  it('lets the key through when its guard says no', () => {
    const action = jest.fn();
    let playing = false;
    register(shortcut('space', action, { when: () => playing }));

    expect(press(' ').defaultPrevented).toBe(false);
    playing = true;
    press(' ');
    expect(action).toHaveBeenCalledTimes(1);
  });

  it('the newest registration wins, and the older one comes back when it is removed', () => {
    const app = jest.fn();
    const page = jest.fn();
    register(shortcut('k', app));
    const off = registerShortcuts([shortcut('k', page)]);

    press('k');
    off();
    press('k');

    expect(page).toHaveBeenCalledTimes(1);
    expect(app).toHaveBeenCalledTimes(1);
  });

  it('matches a two-key sequence', () => {
    const action = jest.fn();
    register(shortcut('g a', action));

    press('g');
    press('a');

    expect(action).toHaveBeenCalledTimes(1);
  });

  it('ignores keys typed in a field unless allowed', () => {
    const bare = jest.fn();
    const escape = jest.fn();
    register(shortcut('k', bare), shortcut('escape', escape, { allowInInputs: true }));
    const input = document.createElement('input');
    document.body.appendChild(input);

    press('k', {}, input);
    press('Escape', {}, input);

    expect(bare).not.toHaveBeenCalled();
    expect(escape).toHaveBeenCalledTimes(1);
    input.remove();
  });

  it('publishes what is registered', () => {
    register(shortcut('?', jest.fn()));
    expect(shortcuts$.value.map(({ keys }) => keys)).toContain('?');
  });

  it('binds a literal ctrl and meta, apart from mod', () => {
    const redo = jest.fn();
    const search = jest.fn();
    register(shortcut('ctrl+y', redo), shortcut('mod+k', search));

    press('y', { ctrlKey: true });
    press('k', { ctrlKey: true });
    press('k', { metaKey: true });

    expect(redo).toHaveBeenCalledTimes(1);
    expect(search).toHaveBeenCalledTimes(1);
  });

  it('reads mod as ⌘ on a Mac, where ctrl stays the control key', () => {
    const platform = Object.getOwnPropertyDescriptor(Navigator.prototype, 'platform')!;
    Object.defineProperty(navigator, 'platform', { value: 'MacIntel', configurable: true });
    try {
      const redo = jest.fn();
      const search = jest.fn();
      register(shortcut('ctrl+y', redo), shortcut('mod+k', search));

      press('k', { ctrlKey: true });
      press('k', { metaKey: true });
      press('y', { ctrlKey: true });
      press('y', { metaKey: true });

      expect(search).toHaveBeenCalledTimes(1);
      expect(redo).toHaveBeenCalledTimes(1);
      expect(keyParts('ctrl+y')).toEqual(['⌃', 'Y']);
      expect(keyParts('mod+k')).toEqual(['⌘', 'K']);
    } finally {
      delete (navigator as { platform?: string }).platform;
      Object.defineProperty(Navigator.prototype, 'platform', platform);
    }
  });

  it('presses shortcuts for tests with pressShortcut', () => {
    const search = jest.fn();
    const go = jest.fn();
    const save = jest.fn();
    register(shortcut('mod+k', search), shortcut('g a', go), shortcut('mod+s', save, { allowInInputs: true }));
    const input = document.createElement('input');
    document.body.appendChild(input);

    expect(pressShortcut('mod+k').defaultPrevented).toBe(true);
    pressShortcut('g a');
    pressShortcut('mod+s', input);
    expect(pressShortcut('shift+x').defaultPrevented).toBe(false);

    expect([search, go, save].map((fn) => fn.mock.calls.length)).toEqual([1, 1, 1]);
    input.remove();
  });

  it('spells keys as key caps', () => {
    expect(keyParts('g a')).toEqual(['G', 'then', 'A']);
    expect(keyParts('shift+arrowright')).toEqual(['Shift', '→']);
  });
});

describe('<fx-shortcuts-help>', () => {
  it('groups by the order given, then by registration, the newest binding winning', () => {
    const noop = jest.fn();
    const groups = groupsOf([
      { keys: 'j', description: 'next', group: 'Navigation', action: noop },
      { keys: 'space', description: 'play', group: 'Playback', action: noop },
      { keys: 'j', description: 'next row', group: 'Navigation', action: noop },
      { keys: '?', description: 'help', group: 'General', action: noop },
    ], ['General']);

    expect(groups.map(({ name }) => name)).toEqual(['General', 'Navigation', 'Playback']);
    expect(groups[1].rows).toEqual([{ keys: ['J'], description: 'next row' }]);
  });

  it('opens on helpOpen$ and closes on Escape', async () => {
    document.body.innerHTML = '';
    const off = registerShortcuts([{ keys: '?', description: 'Show shortcuts', group: 'General', action: () => helpOpen$.next(true) }]);
    const element = await mount<ShortcutsHelp>('fx-shortcuts-help');

    press('?', { shiftKey: true });
    await settle();
    expect(element.shadowRoot!.querySelector('dd')?.textContent).toBe('Show shortcuts');

    press('Escape');
    await settle();
    expect(helpOpen$.value).toBe(false);
    expect(element.shadowRoot!.querySelector('.panel')).toBeNull();
    off();
    // destroyed while jsdom is still up: fxOnDestroy removes its document listener
    element.remove();
    await settle();
  });
});
