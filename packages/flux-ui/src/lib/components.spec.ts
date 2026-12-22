import { mount, settle } from '../test-app';
import { Pager } from './pager/pager.component';
import { Shelf } from './shelf/shelf.component';
import { Switch } from './switch/switch.component';

describe('<fx-switch>', () => {
  it('reflects checked and asks for the opposite state', async () => {
    const element = await mount<Switch>('fx-switch', { label: 'Shuffle' });
    const asked: boolean[] = [];
    element.addEventListener('toggle', (event) => asked.push((event as CustomEvent<boolean>).detail));
    const button = element.shadowRoot!.querySelector('button')!;

    expect(button.getAttribute('aria-checked')).toBe('false');
    expect(button.getAttribute('aria-label')).toBe('Shuffle');

    button.click();
    element.controller.checked = true;
    await settle();
    button.click();

    expect(asked).toEqual([true, false]);
    expect(button.getAttribute('aria-checked')).toBe('true');
    expect(button.classList.contains('on')).toBe(true);
  });
});

describe('<fx-pager>', () => {
  it('shows nothing when everything fits on one page', async () => {
    const element = await mount<Pager>('fx-pager', { total: '10', size: '25' });
    expect(element.shadowRoot!.querySelector('nav')).toBeNull();
  });

  it('shows the range and turns pages', async () => {
    const element = await mount<Pager>('fx-pager');
    Object.assign(element.controller, { total: 238, size: 25, page: 1 });
    await settle();
    const turned: number[] = [];
    element.addEventListener('turn', (event) => turned.push((event as CustomEvent<number>).detail));
    const [previous, next] = element.shadowRoot!.querySelectorAll('button');

    expect(element.shadowRoot!.querySelector('span')?.textContent).toBe('26–50 of 238');
    previous.click();
    next.click();
    expect(turned).toEqual([0, 2]);
  });

  it('disables next on the last page', async () => {
    const element = await mount<Pager>('fx-pager');
    Object.assign(element.controller, { total: 60, size: 25, page: 2 });
    await settle();
    const [, next] = element.shadowRoot!.querySelectorAll('button');
    expect(element.shadowRoot!.querySelector('span')?.textContent).toBe('51–60 of 60');
    expect(next.disabled).toBe(true);
  });
});

describe('<fx-shelf>', () => {
  it('shows skeleton plates while loading, then its cards', async () => {
    const element = await mount<Shelf>('fx-shelf', { heading: 'Recently played' });
    element.innerHTML = '<div class="card">a</div>';
    element.controller.loading = true;
    await settle();
    const root = element.shadowRoot!;

    expect(root.querySelector('.heading')?.textContent).toBe('Recently played');
    expect(root.querySelectorAll('.plate')).toHaveLength(6);
    expect(root.querySelector('slot')).toBeNull();

    element.controller.loading = false;
    await settle();
    expect(root.querySelectorAll('.plate')).toHaveLength(0);
    expect(root.querySelector('slot')).not.toBeNull();
  });

  it('says so when empty, and offers refresh and see all', async () => {
    const element = await mount<Shelf>('fx-shelf');
    Object.assign(element.controller, { empty: true, emptyText: 'No albums yet.', refreshable: true, href: '/albums' });
    await settle();
    const root = element.shadowRoot!;
    let refreshed = 0;
    element.addEventListener('refresh', () => refreshed++);

    expect(root.querySelector('.empty')?.textContent).toBe('No albums yet.');
    expect(root.querySelector('a.see-all')?.getAttribute('href')).toBe('/albums');
    root.querySelector<HTMLButtonElement>('.icon-button')!.click();
    expect(refreshed).toBe(1);
  });
});
