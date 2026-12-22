import { Subject } from 'rxjs';
import { mount, settle } from '../../test-app';
import { helpOpen$, registerShortcuts } from '../shortcuts/shortcuts';
import { CommandPalette } from './command-palette.component';
import { Command, closePalette, openPalette, paletteOpen$, registerCommandSource, registerCommands } from './commands';
import { fuzzyScore } from './fuzzy';

describe('fuzzyScore', () => {
  it('ranks a prefix over a word start over a substring over scattered letters', () => {
    const prefix = fuzzyScore('set', 'Settings')!;
    const wordStart = fuzzyScore('set', 'Open settings')!;
    const inside = fuzzyScore('set', 'Reset zoom')!;
    const scattered = fuzzyScore('sgs', 'Settings')!;

    expect(prefix).toBeGreaterThan(wordStart);
    expect(wordStart).toBeGreaterThan(inside);
    expect(inside).toBeGreaterThan(scattered);
  });

  it('needs every letter in order, case-blind, and matches anything when empty', () => {
    expect(fuzzyScore('gt', 'Settings')).toBeNull();
    expect(fuzzyScore('STG', 'settings')).not.toBeNull();
    expect(fuzzyScore('  ', 'anything')).toBe(0);
  });
});

describe('<fx-command-palette>', () => {
  let element: HTMLElement & { controller: CommandPalette };
  let off: Array<() => void>;
  const root = () => element.shadowRoot!;
  const labels = () => [...root().querySelectorAll('.option .label')].map((label) => label.textContent);
  const heads = () => [...root().querySelectorAll('.group-head')].map((head) => head.textContent);
  const field = () => root().querySelector<HTMLInputElement>('input')!;
  const dialog = () => root().querySelector('dialog')!;
  const press = (key: string, init: KeyboardEventInit = {}) =>
    field().dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, composed: true, ...init }));
  const type = async (text: string) => {
    field().value = text;
    field().dispatchEvent(new Event('input', { bubbles: true }));
    await settle();
  };
  const command = (label: string, group: string, extra: Partial<Command> = {}): Command =>
    ({ id: label, label, group, run: jest.fn(), ...extra });

  beforeEach(async () => {
    document.body.innerHTML = '';
    off = [];
    element = await mount<CommandPalette>('fx-command-palette', { groups: 'Go to, Actions', 'help-group': '', debounce: '0' });
  });

  afterEach(async () => {
    closePalette();
    off.forEach((unregister) => unregister());
    element.remove();
    await settle();
  });

  it('opens on mod+k and on openPalette(), with the commands in group order', async () => {
    off.push(registerCommands([command('Sign out', 'Actions'), command('Home', 'Go to'), command('Settings', 'Go to')]));

    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true, cancelable: true }));
    await settle();

    expect(paletteOpen$.value).toBe(true);
    expect(dialog().hasAttribute('open')).toBe(true);
    expect(heads()).toEqual(['Go to', 'Actions']);
    expect(labels()).toEqual(['Home', 'Settings', 'Sign out']);

    closePalette();
    await settle();
    expect(dialog().hasAttribute('open')).toBe(false);
    openPalette();
    await settle();
    expect(dialog().hasAttribute('open')).toBe(true);
  });

  it('filters fuzzily, best first, and says when nothing matches', async () => {
    off.push(registerCommands([command('Reset zoom', 'Actions'), command('Settings', 'Go to'), command('Open settings', 'Actions')]));
    openPalette();
    await settle();

    await type('set');
    expect(labels()).toEqual(['Settings', 'Open settings', 'Reset zoom']);

    await type('xyz');
    expect(labels()).toEqual([]);
    expect(root().querySelector('.none')?.textContent).toBe('Nothing matches');
  });

  it('moves with the arrows, wrapping, and runs the active command on enter', async () => {
    const home = command('Home', 'Go to');
    const settings = command('Settings', 'Go to');
    off.push(registerCommands([home, settings]));
    openPalette();
    await settle();

    press('ArrowUp');
    await settle();
    expect(root().querySelector('.option.on .label')?.textContent).toBe('Settings');
    press('ArrowDown');
    await settle();
    expect(root().querySelector('.option.on .label')?.textContent).toBe('Home');
    expect(field().getAttribute('aria-activedescendant')).toBe(root().querySelector('.option.on')!.id);

    press('Enter');
    await settle();
    expect(home.run).toHaveBeenCalledTimes(1);
    expect(paletteOpen$.value).toBe(false);
  });

  it('closes on escape and gives the focus back', async () => {
    const button = document.createElement('button');
    document.body.appendChild(button);
    button.focus();
    openPalette();
    await settle();

    press('Escape');
    await settle();

    expect(paletteOpen$.value).toBe(false);
    expect(document.activeElement).toBe(button);
  });

  it('reads a function of commands each time it opens', async () => {
    let mode = 'dark';
    off.push(registerCommands(() => [command('Theme: dark', 'Actions', { hint: mode === 'dark' ? 'current' : undefined })]));
    openPalette();
    await settle();
    expect(root().querySelector('.hint')?.textContent).toBe('current');

    closePalette();
    mode = 'light';
    openPalette();
    await settle();
    expect(root().querySelector('.hint')).toBeNull();
  });

  it('asks the sources as you type, limits them, and a newer query cancels the older one', async () => {
    const lookups = new Map<string, Subject<Command[]>>();
    off.push(registerCommandSource({
      limit: 2,
      search: (query) => {
        const found = new Subject<Command[]>();
        lookups.set(query, found);
        return found;
      },
    }));
    openPalette();
    await settle();
    expect(lookups.has('')).toBe(true);

    await type('dr');
    expect(root().querySelector('.none')?.textContent).toBe('Looking…');
    await type('dri');
    expect(lookups.get('dr')!.observed).toBe(false);

    lookups.get('dri')!.next([command('Driver A', 'Drivers'), command('Driver B', 'Drivers'), command('Driver C', 'Drivers')]);
    await settle();
    expect(labels()).toEqual(['Driver A', 'Driver B']);
    expect(root().querySelector('.spinner.busy')).toBeNull();
  });

  it('takes promises, and lists nothing for a source that fails', async () => {
    off.push(registerCommandSource({ search: async (query) => query ? [command(`Found ${query}`, 'Projects')] : [] }));
    off.push(registerCommandSource({ search: () => Promise.reject(new Error('offline')) }));
    openPalette();
    await settle();

    await type('box');
    await settle();

    expect(labels()).toEqual(['Found box']);
  });

  it('offers the shortcuts overlay when a ? shortcut is registered', async () => {
    element.setAttribute('help-group', 'Actions');
    off.push(registerShortcuts([{ keys: '?', description: 'Shortcuts', group: 'General', action: () => helpOpen$.next(true) }]));
    await settle();
    openPalette();
    await settle();

    expect(labels()).toEqual(['Keyboard shortcuts']);
    expect([...root().querySelectorAll('.option kbd')].map((kbd) => kbd.textContent)).toEqual(['?']);
    press('Enter');
    expect(helpOpen$.value).toBe(true);
    helpOpen$.next(false);
  });
});
