import { mount, settle } from '../../test-app';
import { DialogHost } from './dialog-host.component';
import { confirm, dialog$, prompt } from './dialog';

describe('dialogs', () => {
  let host: HTMLElement & { controller: DialogHost };
  const root = () => host.shadowRoot!;

  beforeEach(async () => {
    document.body.innerHTML = '';
    host = await mount<DialogHost>('fx-dialog-host');
  });

  it('confirm() shows the dialog and resolves true when confirmed', async () => {
    const answer = confirm('Delete playlist', 'This cannot be undone.', { confirm: 'Delete', danger: true });
    await settle();

    expect(root().querySelector('h2')?.textContent).toBe('Delete playlist');
    const ok = root().querySelector<HTMLButtonElement>('button.ok')!;
    expect(ok.textContent?.trim()).toBe('Delete');
    expect(ok.classList.contains('danger')).toBe(true);

    root().querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    await expect(answer).resolves.toBe(true);
    await settle();
    expect(root().querySelector('form')).toBeNull();
  });

  it('confirm() resolves false on cancel and on Escape', async () => {
    const cancelled = confirm('Leave?', 'Unsaved changes.');
    await settle();
    root().querySelector<HTMLButtonElement>('button.cancel')!.click();
    await expect(cancelled).resolves.toBe(false);

    const escaped = confirm('Leave?', 'Unsaved changes.');
    await settle();
    root().querySelector('.scrim')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await expect(escaped).resolves.toBe(false);
  });

  it('prompt() resolves the trimmed text, or null when left empty', async () => {
    const named = prompt('Rename', { value: 'Old name' });
    await settle();
    const field = root().querySelector<HTMLInputElement>('input.field')!;
    expect(field.value).toBe('Old name');
    field.value = '  New name  ';
    root().querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    await expect(named).resolves.toBe('New name');

    const empty = prompt('Rename');
    await settle();
    root().querySelector<HTMLInputElement>('input.field')!.value = '   ';
    root().querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    await expect(empty).resolves.toBeNull();
  });

  it('a new dialog dismisses the one showing', async () => {
    const first = prompt('First');
    const second = confirm('Second', 'replaces the first');

    await expect(first).resolves.toBeNull();
    expect(dialog$.value?.title).toBe('Second');
    dialog$.value?.resolve(true);
    await expect(second).resolves.toBe(true);
  });
});
