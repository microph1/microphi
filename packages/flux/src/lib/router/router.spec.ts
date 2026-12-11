import { TestBed, injector } from '@microphi/di';
import { of } from 'rxjs';
import { App } from '../app.decorator';
import { Changes, Component, OnChanges, OnDestroy } from '../component.decorator';
import { FluxError } from '../errors';
import { Input } from '../input.decorator';
import { findById } from './fragment';
import { ActivatedRoute, ComponentType, Router, Routes, provideRouter } from './router';

const sleep = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms));
/** components render a few tasks deep: the shell, its outlet, the page, the page's children */
const settle = async () => {
  for (let i = 0; i < 4; i++) {
    await sleep();
  }
};

const destroyed: string[] = [];

@Component({ selector: 'home-page', template: '<h1>home</h1>' })
class HomePage implements OnDestroy {
  fxOnDestroy() {
    destroyed.push('home');
  }
}

@Component({ selector: 'user-page', template: '<h1>user {{ id }}</h1><p>{{ tab }}</p>' })
class UserPage implements OnChanges<UserPage>, OnDestroy {
  @Input() id?: string;
  @Input() tab?: string;
  changes: Partial<Changes<UserPage>>[] = [];

  fxOnChanges(changes: Partial<Changes<UserPage>>) {
    this.changes.push(changes);
  }

  fxOnDestroy() {
    destroyed.push('user');
  }
}

@Component({ selector: 'not-found-page', template: '<h1>not found</h1>' })
class NotFoundPage {}

@Component({ selector: 'section-child', template: '<h2 id="deep">deep</h2>' })
class SectionChild {}

@Component({ selector: 'sections-page', template: '<section id="top">top</section><section-child></section-child>' })
class SectionsPage {}

@Component({
  selector: 'router-shell',
  template: `
    <nav>
      <a id="to-user" href="/users/7?tab=posts">user</a>
      <a id="to-home" href="/">home</a>
      <a id="to-deep" href="#deep">deep</a>
      <a id="to-sections-deep" href="/sections#deep">sections deep</a>
      <a id="to-unknown" href="/elsewhere">elsewhere</a>
      <a id="to-blank" href="/users/1" target="_blank">blank</a>
      <a id="to-download" href="/users/1" download>download</a>
      <a id="to-other-origin" href="https://example.com/users/1">other</a>
    </nav>
    <router-outlet></router-outlet>
  `,
})
class RouterShell {}

@App({ declarations: [HomePage, UserPage, NotFoundPage, SectionChild, SectionsPage, RouterShell] })
class RouterApp {}

const lazyLoader = jest.fn(() => import('./lazy-page.fixture').then((m) => m.LazyPage));

const routes: Routes = [
  { path: '', component: HomePage },
  { path: 'users/:id', component: UserPage },
  { path: 'sections', component: SectionsPage },
  { path: 'lazy/:topic', loadComponent: lazyLoader },
];

let router: Router;
let shell: HTMLElement;

/** a fresh router at `url`, and the shell (nav + outlet) mounted */
async function start(url: string, routeTable: Routes = routes, options = {}) {
  history.replaceState(null, '', url);
  TestBed.configure({ providers: [provideRouter(routeTable, options), RouterApp] });
  router = injector(Router);
  shell = document.createElement('router-shell');
  document.body.appendChild(shell);
  await settle();
}

const outlet = () => shell.shadowRoot!.querySelector('router-outlet')!;
const page = () => outlet().firstElementChild as (HTMLElement & { controller: Record<string, unknown> }) | null;
const pageText = () => page()?.shadowRoot?.textContent?.trim();
const link = (id: string) => shell.shadowRoot!.getElementById(id) as HTMLAnchorElement;

/** clicks like a user would; returns whether the router took the click */
function click(anchor: HTMLAnchorElement, init: MouseEventInit = {}): boolean {
  const event = new MouseEvent('click', { bubbles: true, composed: true, cancelable: true, button: 0, ...init });
  let prevented = false;
  // registered after the router's listener: sees its decision, then stops jsdom's (unimplemented) navigation
  const spy = (e: Event) => {
    prevented = e.defaultPrevented;
    e.preventDefault();
  };
  document.addEventListener('click', spy);
  anchor.dispatchEvent(event);
  document.removeEventListener('click', spy);
  return prevented;
}

const codeOf = (fn: () => unknown) => {
  try {
    fn();
  } catch (error) {
    return error instanceof FluxError ? error.code : error;
  }
  return null;
};

describe('Router', () => {

  let scrollIntoView: jest.Mock;
  let scrollTo: jest.Mock;
  let consoleError: jest.SpyInstance;

  beforeEach(() => {
    destroyed.length = 0;
    lazyLoader.mockClear();
    scrollIntoView = jest.fn();
    Element.prototype.scrollIntoView = scrollIntoView;
    scrollTo = jest.fn();
    window.scrollTo = scrollTo as unknown as typeof window.scrollTo;
    consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    router?.destroy();
    document.body.innerHTML = '';
    consoleError.mockRestore();
  });

  describe('configuration', () => {

    it('needs exactly one of component and loadComponent (FLUX020)', () => {
      expect(codeOf(() => new Router([{ path: 'a' }]))).toBe('FLUX020');
      expect(codeOf(() => new Router([{ path: 'a', component: HomePage, loadComponent: lazyLoader }]))).toBe('FLUX020');
    });

    it('rejects a component that is not a flux component (FLUX021)', () => {
      class Plain {}
      expect(codeOf(() => new Router([{ path: 'a', component: Plain }]))).toBe('FLUX021');
    });

    it('defines <router-outlet> only when provideRouter is called', () => {
      expect(customElements.get('router-outlet')).toBeUndefined();
      provideRouter([]);
      expect(customElements.get('router-outlet')).toBeDefined();
    });
  });

  describe('rendering', () => {

    it('shows the component of the initial URL', async () => {
      await start('/');
      expect(page()!.tagName).toBe('HOME-PAGE');
      expect(pageText()).toBe('home');
      expect(router.route).toMatchObject({ path: '/', params: {}, query: {}, fragment: '' });
    });

    it('sets the route params and query as @Input()s, before the first render', async () => {
      await start('/users/42?tab=posts&ignored=1');
      expect(pageText()).toBe('user 42posts');
      const controller = page()!.controller as unknown as UserPage;
      expect(controller.changes).toHaveLength(1);
      expect(controller.changes[0]).toEqual({
        id: { name: 'id', oldValue: undefined, newValue: '42' },
        tab: { name: 'tab', oldValue: undefined, newValue: 'posts' },
      });
      expect(router.route.params).toEqual({ id: '42' });
      expect(router.route.query).toEqual({ tab: 'posts', ignored: '1' });
    });

    it('navigate() pushes a history entry, swaps the component and destroys the old one', async () => {
      await start('/');
      const before = history.length;
      const routes$: ActivatedRoute[] = [];
      router.route$.subscribe((route) => routes$.push(route));

      await expect(router.navigate('/users/1')).resolves.toBe(true);
      await settle();

      expect(location.pathname).toBe('/users/1');
      expect(history.length).toBe(before + 1);
      expect(pageText()).toBe('user 1');
      expect(destroyed).toEqual(['home']);
      expect(routes$.map((route) => route.path)).toEqual(['/', '/users/1']);
      expect(scrollTo).toHaveBeenCalledWith(0, 0);
    });

    it('navigate({ replace: true }) replaces the history entry', async () => {
      await start('/');
      const before = history.length;
      await router.navigate('/users/1', { replace: true });
      expect(location.pathname).toBe('/users/1');
      expect(history.length).toBe(before);
    });

    it('keeps the instance for the same route and updates its inputs, clearing the ones gone from the URL', async () => {
      await start('/users/1?tab=posts');
      const first = page();

      await router.navigate('/users/2');
      await settle();

      expect(page()).toBe(first);
      expect(destroyed).toEqual([]);
      expect(pageText()).toBe('user 2');
      const controller = first!.controller as unknown as UserPage;
      expect(controller.changes[1]).toEqual({
        id: { name: 'id', oldValue: '1', newValue: '2' },
        tab: { name: 'tab', oldValue: 'posts', newValue: undefined },
      });
    });

    it('shows the ** route when nothing else matches', async () => {
      await start('/nope/really', [...routes, { path: '**', component: NotFoundPage }]);
      expect(pageText()).toBe('not found');
      expect(router.route.route?.path).toBe('**');
    });

    it('reports FLUX022 and empties the outlet when no route matches and there is no ** route', async () => {
      await start('/');
      await expect(router.navigate('/nope')).resolves.toBe(false);
      expect(page()).toBeNull();
      expect(destroyed).toEqual(['home']);
      expect(router.route.route).toBeNull();
      expect(consoleError.mock.calls[0][0].code).toBe('FLUX022');
    });

    it('renders into an outlet connected after the router started', async () => {
      history.replaceState(null, '', '/users/5');
      TestBed.configure({ providers: [provideRouter(routes)] });
      router = injector(Router);
      expect(router.route.params).toEqual({ id: '5' });

      const late = document.createElement('router-outlet');
      document.body.appendChild(late);
      await settle();
      expect(late.firstElementChild!.shadowRoot!.textContent).toBe('user 5');
    });

    it('adopts the element already in the outlet for the route (prerendered markup) instead of replacing it', async () => {
      history.replaceState(null, '', '/users/7');
      TestBed.configure({ providers: [provideRouter(routes)] });
      router = injector(Router);

      const prerendered = document.createElement('router-outlet');
      const existing = document.createElement('user-page');
      prerendered.append(document.createTextNode('\n'), existing, document.createComment('stray'));
      document.body.appendChild(prerendered);
      await settle();

      expect(prerendered.firstElementChild).toBe(existing);
      expect(prerendered.childNodes.length).toBe(1);
      expect(existing.shadowRoot!.textContent).toBe('user 7');
    });

    it('replaces an element of another route already in the outlet', async () => {
      history.replaceState(null, '', '/users/7');
      TestBed.configure({ providers: [provideRouter(routes)] });
      router = injector(Router);

      const prerendered = document.createElement('router-outlet');
      const other = document.createElement('home-page');
      prerendered.append(other);
      document.body.appendChild(prerendered);
      await settle();

      expect(prerendered.firstElementChild).not.toBe(other);
      expect(prerendered.firstElementChild!.localName).toBe('user-page');
    });

    it('allows a single outlet (FLUX025)', async () => {
      await start('/');
      expect(codeOf(() => router.attach(document.createElement('div')))).toBe('FLUX025');
    });
  });

  describe('history', () => {

    it('follows back and forward (popstate)', async () => {
      await start('/');
      await router.navigate('/users/3');
      await settle();

      history.back();
      await settle();
      expect(location.pathname).toBe('/');
      expect(pageText()).toBe('home');
      expect(destroyed).toEqual(['home', 'user']);

      history.forward();
      await settle();
      expect(pageText()).toBe('user 3');
    });
  });

  describe('links', () => {

    it('intercepts a same-origin link inside a shadow root', async () => {
      await start('/');
      expect(click(link('to-user'))).toBe(true);
      await settle();
      expect(location.pathname + location.search).toBe('/users/7?tab=posts');
      expect(pageText()).toBe('user 7posts');
    });

    it('leaves to the browser modified clicks, other buttons, target, download, other origins and unknown paths', async () => {
      await start('/');
      expect(click(link('to-user'), { ctrlKey: true })).toBe(false);
      expect(click(link('to-user'), { metaKey: true })).toBe(false);
      expect(click(link('to-user'), { shiftKey: true })).toBe(false);
      expect(click(link('to-user'), { button: 1 })).toBe(false);
      expect(click(link('to-blank'))).toBe(false);
      expect(click(link('to-download'))).toBe(false);
      expect(click(link('to-other-origin'))).toBe(false);
      expect(click(link('to-unknown'))).toBe(false);
      expect(location.pathname).toBe('/');
    });

    it('ignores a click a handler already prevented', async () => {
      await start('/');
      const anchor = link('to-user');
      anchor.addEventListener('click', (event) => event.preventDefault());
      click(anchor);
      await settle();
      expect(location.pathname).toBe('/');
    });

    it('stops listening once destroyed', async () => {
      await start('/');
      router.destroy();
      expect(click(link('to-user'))).toBe(false);
    });
  });

  describe('lazy routes', () => {

    it('loads and defines the component on first visit only', async () => {
      await start('/');
      expect(customElements.get('lazy-page')).toBeUndefined();

      await expect(router.navigate('/lazy/router')).resolves.toBe(true);
      await settle();
      expect(customElements.get('lazy-page')).toBeDefined();
      expect(pageText()).toBe('lazy router');

      await router.navigate('/');
      await router.navigate('/lazy/again');
      await settle();
      expect(pageText()).toBe('lazy again');
      expect(lazyLoader).toHaveBeenCalledTimes(1);
    });

    it('reports a failed load (FLUX023) and tries again on the next visit', async () => {
      const failing = jest.fn()
        .mockRejectedValueOnce(new Error('chunk missing'))
        .mockResolvedValueOnce(HomePage);
      await start('/', [...routes, { path: 'flaky', loadComponent: failing }]);

      await expect(router.navigate('/flaky')).resolves.toBe(false);
      expect(consoleError.mock.calls[0][0].code).toBe('FLUX023');
      expect(page()).toBeNull();

      await expect(router.navigate('/flaky')).resolves.toBe(true);
      expect(failing).toHaveBeenCalledTimes(2);
    });

    it('reports a loader resolving to something that is not a component (FLUX021)', async () => {
      await start('/', [...routes, { path: 'bad', loadComponent: () => Promise.resolve(class NotAComponent {}) }]);
      await expect(router.navigate('/bad')).resolves.toBe(false);
      expect(consoleError.mock.calls[0][0].code).toBe('FLUX021');
    });

    it('drops a load superseded by a later navigation', async () => {
      let resolve!: (component: ComponentType) => void;
      const slow = () => new Promise<ComponentType>((r) => resolve = r);
      await start('/users/1', [...routes, { path: 'slow', loadComponent: slow }]);

      const first = router.navigate('/slow');
      await router.navigate('/');
      resolve(NotFoundPage);

      await expect(first).resolves.toBe(false);
      await settle();
      expect(pageText()).toBe('home');
      expect(location.pathname).toBe('/');
    });
  });

  describe('base path', () => {

    it('routes under the base and leaves the rest alone', async () => {
      await start('/app/users/3', routes, { base: '/app/' });
      expect(pageText()).toBe('user 3');
      expect(router.route.path).toBe('/users/3');
      expect(router.link('/users/4')).toBe('/app/users/4');

      await router.navigate('/users/4');
      expect(location.pathname).toBe('/app/users/4');

      // the shell's links are absolute, outside /app
      expect(click(link('to-user'))).toBe(false);
    });

    it('defaults to the path of <base href>', async () => {
      const base = document.createElement('base');
      base.href = '/shop/';
      document.head.appendChild(base);
      try {
        await start('/shop');
        expect(pageText()).toBe('home');
        expect(router.link('users/1')).toBe('/shop/users/1');
      } finally {
        base.remove();
      }
    });

    it('refuses to navigate out of the app (FLUX024)', async () => {
      await start('/app', routes, { base: '/app' });
      expect(codeOf(() => router.navigate('https://example.com/app'))).toBe('FLUX024');
      expect(codeOf(() => router.navigate(`${location.origin}/other`))).toBe('FLUX024');
      await expect(router.navigate(`${location.origin}/app/users/9`)).resolves.toBe(true);
    });
  });

  describe('fragments', () => {

    it('finds an id inside nested shadow roots', async () => {
      await start('/sections');
      const deep = findById('deep');
      expect(deep?.textContent).toBe('deep');
      expect(findById('missing')).toBeNull();
    });

    it('scrolls to a fragment in a shadow root on load', async () => {
      await start('/sections#deep');
      await sleep(20);
      expect(scrollIntoView).toHaveBeenCalledTimes(1);
      expect(scrollIntoView.mock.contexts[0]).toBe(findById('deep'));
      expect(scrollIntoView).toHaveBeenCalledWith({ behavior: 'auto' });
    });

    it('a #fragment link scrolls on the page shown, without rendering it again', async () => {
      await start('/sections');
      const shown = page();
      const before = history.length;

      expect(click(link('to-deep'))).toBe(true);
      await sleep(20);

      expect(page()).toBe(shown);
      expect(location.hash).toBe('#deep');
      expect(history.length).toBe(before + 1);
      expect(router.route.fragment).toBe('deep');
      expect(scrollIntoView.mock.contexts[0]).toBe(findById('deep'));
      expect(scrollIntoView).toHaveBeenCalledWith({ behavior: 'smooth' });
    });

    it('a link to another page with a fragment scrolls once that page has rendered', async () => {
      await start('/');
      expect(click(link('to-sections-deep'))).toBe(true);
      await settle();
      await sleep(60);
      expect(scrollIntoView.mock.contexts[0]).toBe(findById('deep'));
    });

    it('a #fragment link with no matching element is left to the browser on an unrouted page', async () => {
      await start('/nowhere');
      expect(click(link('to-deep'))).toBe(false);
    });

    it('gives up looking for a missing fragment after fragmentTimeout', async () => {
      await start('/sections#missing', routes, { fragmentTimeout: 60 });
      await sleep(150);
      expect(scrollIntoView).not.toHaveBeenCalled();
    });
  });
  describe('guards', () => {

    /** resolves when the test says so: a guard still thinking */
    function deferred<T>() {
      let resolve!: (value: T) => void;
      const promise = new Promise<T>((r) => resolve = r);
      return { promise, resolve };
    }

    it('rejects a canActivate that is not a list of functions (FLUX026)', () => {
      expect(codeOf(() => new Router([{ path: 'a', component: HomePage, canActivate: (() => true) as never }]))).toBe('FLUX026');
      expect(codeOf(() => new Router([{ path: 'a', component: HomePage, canActivate: [true as never] }]))).toBe('FLUX026');
    });

    it('checks the guards in order with the target route, and shows it when all pass', async () => {
      const calls: string[] = [];
      const seen: ActivatedRoute[] = [];
      await start('/users/42?tab=posts', [
        { path: 'users/:id', component: UserPage, canActivate: [
          (route) => { calls.push('sync'); seen.push(route); return true; },
          async () => { calls.push('promise'); return true; },
          () => { calls.push('observable'); return of(true, false); },
        ] },
      ]);
      expect(calls).toEqual(['sync', 'promise', 'observable']);
      expect(seen[0]).toMatchObject({ path: '/users/42', params: { id: '42' }, query: { tab: 'posts' } });
      expect(pageText()).toBe('user 42posts');
    });

    it('runs guards where injector() works, even on the first navigation', async () => {
      let routed: unknown;
      await start('/', [{ path: '', component: HomePage, canActivate: [() => (routed = injector(Router).route) !== undefined] }]);
      expect(routed).toBeDefined();
      expect(pageText()).toBe('home');
    });

    it('stops at the first guard that refuses: the link is cancelled, the page and the URL stay', async () => {
      const second = jest.fn(() => true);
      await start('/', [
        { path: '', component: HomePage },
        { path: 'users/:id', component: UserPage, canActivate: [() => false, second] },
      ]);
      const entries = history.length;

      expect(click(link('to-user'))).toBe(true);
      await settle();

      expect(second).not.toHaveBeenCalled();
      expect(pageText()).toBe('home');
      expect(location.pathname).toBe('/');
      expect(history.length).toBe(entries);
      expect(destroyed).toEqual([]);
      expect(await router.navigate('/users/1')).toBe(false);
    });

    it('redirects to the path a guard returns, without the refused URL in the history', async () => {
      await start('/', [
        { path: '', component: HomePage },
        { path: 'users/:id', component: UserPage, canActivate: [() => '/sections'] },
        { path: 'sections', component: SectionsPage },
      ]);
      const entries = history.length;

      click(link('to-user'));
      await settle();

      expect(page()!.tagName).toBe('SECTIONS-PAGE');
      expect(location.pathname).toBe('/sections');
      expect(history.length).toBe(entries + 1);
    });

    it('redirects the first navigation in place, as a guard on a deep link does', async () => {
      const entries = history.length;
      await start('/users/1', [
        { path: '', component: HomePage },
        { path: 'users/:id', component: UserPage, canActivate: [() => of('/')] },
      ]);
      expect(pageText()).toBe('home');
      expect(location.pathname).toBe('/');
      expect(history.length).toBe(entries);
    });

    it('shows nothing when the first navigation is refused', async () => {
      await start('/users/1', [{ path: 'users/:id', component: UserPage, canActivate: [() => false] }]);
      expect(page()).toBeNull();
      expect(router.route.route).toBeNull();
    });

    it('guards back and forward: a refused entry puts the shown URL back', async () => {
      let allowHome = true;
      await start('/', [
        { path: '', component: HomePage, canActivate: [() => allowHome] },
        { path: 'users/:id', component: UserPage },
      ]);
      click(link('to-user'));
      await settle();
      expect(location.pathname).toBe('/users/7');

      allowHome = false;
      history.back();
      await sleep(20);
      await settle();

      expect(page()!.tagName).toBe('USER-PAGE');
      expect(`${location.pathname}${location.search}`).toBe('/users/7?tab=posts');
    });

    it('guards a lazy route before loading it', async () => {
      await start('/', [
        { path: '', component: HomePage },
        { path: 'lazy/:topic', loadComponent: lazyLoader, canActivate: [() => false] },
      ]);
      expect(await router.navigate('/lazy/x')).toBe(false);
      expect(lazyLoader).not.toHaveBeenCalled();
    });

    it('drops a navigation superseded while its guard is pending', async () => {
      const pending = deferred<boolean>();
      await start('/', [
        { path: '', component: HomePage },
        { path: 'users/:id', component: UserPage, canActivate: [() => pending.promise] },
        { path: 'sections', component: SectionsPage },
      ]);

      const first = router.navigate('/users/1');
      await sleep();
      const second = router.navigate('/sections');
      pending.resolve(true);

      expect(await first).toBe(false);
      expect(await second).toBe(true);
      await settle();
      expect(page()!.tagName).toBe('SECTIONS-PAGE');
      expect(location.pathname).toBe('/sections');
    });

    it('cancels and reports a guard that throws (FLUX027)', async () => {
      await start('/', [
        { path: '', component: HomePage },
        { path: 'users/:id', component: UserPage, canActivate: [() => { throw new Error('no session'); }] },
      ]);
      expect(await router.navigate('/users/1')).toBe(false);
      expect(pageText()).toBe('home');
      expect(consoleError.mock.calls.map(([error]) => error?.code)).toContain('FLUX027');
    });

    it('gives up on guards that redirect in a loop (FLUX028)', async () => {
      await start('/', [
        { path: '', component: HomePage },
        { path: 'a', component: UserPage, canActivate: [() => '/b'] },
        { path: 'b', component: UserPage, canActivate: [() => '/a'] },
      ]);
      expect(await router.navigate('/a')).toBe(false);
      expect(pageText()).toBe('home');
      expect(consoleError.mock.calls.map(([error]) => error?.code)).toContain('FLUX028');
    });
  });
});
