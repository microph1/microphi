import { mount, settle } from '../../test-app';
import { pressShortcut } from '../shortcuts/shortcuts';
import { Sheet } from './sheet.component';

describe('<fx-sheet>', () => {
  let element: HTMLElement & { controller: Sheet };
  const panel = () => element.shadowRoot!.querySelector('aside');

  afterEach(async () => {
    element?.remove();
    await settle();
    delete (window as { matchMedia?: unknown }).matchMedia;
  });

  it('shows its content, without a backdrop, while open', async () => {
    element = await mount<Sheet>('fx-sheet', { heading: 'About' });
    element.innerHTML = '<p>reading</p>';
    expect(panel()).toBeNull();

    element.controller.show();
    await settle();

    expect(panel()?.getAttribute('role')).toBe('complementary');
    expect(panel()?.getAttribute('aria-label')).toBe('About');
    expect(element.shadowRoot!.querySelector('h2')?.textContent).toBe('About');
    expect(element.shadowRoot!.querySelector('.scrim')).toBeNull();
  });

  it('closes on the close button and on Escape, emitting closed', async () => {
    element = await mount<Sheet>('fx-sheet');
    let closed = 0;
    element.addEventListener('closed', () => closed++);

    element.controller.open = true;
    await settle();
    element.shadowRoot!.querySelector<HTMLButtonElement>('.icon-button')!.click();
    await settle();
    expect(panel()).toBeNull();

    element.controller.open = true;
    await settle();
    expect(pressShortcut('escape').defaultPrevented).toBe(true);
    await settle();
    expect(panel()).toBeNull();
    expect(closed).toBe(2);

    // closed: Escape is left to the page
    expect(pressShortcut('escape').defaultPrevented).toBe(false);
  });

  it('is a bottom sheet at or below the breakpoint', async () => {
    let query = '';
    (window as { matchMedia?: unknown }).matchMedia = (text: string) => {
      query = text;
      return { matches: true, addEventListener: () => undefined, removeEventListener: () => undefined };
    };
    element = await mount<Sheet>('fx-sheet', { breakpoint: '600' });
    element.controller.open = true;
    await settle();

    expect(query).toBe('(max-width: 600px)');
    expect(panel()?.classList.contains('bottom')).toBe(true);
  });
});
