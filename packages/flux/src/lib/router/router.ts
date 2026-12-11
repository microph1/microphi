/* eslint-disable @typescript-eslint/no-explicit-any */
import { Injectable, ProviderDefinition, injector } from '@microphi/di';
import { BehaviorSubject, Observable, firstValueFrom, isObservable } from 'rxjs';
import { start$ } from '../app.decorator';
import { getComponentMetadata } from '../component.decorator';
import { reportError } from '../devtools-hook';
import { FluxError } from '../errors';
import { findById, fragmentOf, scrollToElement } from './fragment';
import { CompiledPath, compilePath, matchPath } from './match';

/** a `@Component` class */
export type ComponentType = new (...args: any[]) => object;

export interface Route {
  /** `''` (the root), `users/:id`, `docs/**`, `**`; the first route that matches wins */
  path: string;
  /** the component shown for this path */
  component?: ComponentType;
  /** or a component defined on first visit: `() => import('./docs.page').then((m) => m.DocsPage)` */
  loadComponent?: () => Promise<ComponentType>;
  /**
   * Guards checked in order before the route is shown (and before
   * `loadComponent`): the first that does not answer `true` decides. `false`
   * cancels the navigation, a path redirects to it.
   */
  canActivate?: CanActivate[];
}

/** `true` lets the navigation through, `false` cancels it, a path (`'/login'`) redirects to it */
export type GuardResult = boolean | string;

/**
 * A route guard: gets the route about to be shown (params, query) and may use
 * `injector(Service)`. An Observable answers with its first value.
 */
export type CanActivate = (route: ActivatedRoute) => GuardResult | Promise<GuardResult> | Observable<GuardResult>;

export type Routes = Route[];

export interface RouterOptions {
  /**
   * The path the app is served under, e.g. `/app`. Defaults to the path of
   * `<base href>` if the page has one, else `/`. Links outside it are left to
   * the browser.
   */
  base?: string;
  /**
   * How long (ms) to keep looking for the element a `#fragment` names while
   * the page renders: routed components and their children render
   * asynchronously. Default 1000.
   */
  fragmentTimeout?: number;
}

/** what the router is showing */
export interface ActivatedRoute {
  /** the matched route, `null` when none matched */
  readonly route: Route | null;
  /** the path relative to the base, e.g. `/users/42` */
  readonly path: string;
  /** the `:params` of the route path, URI-decoded */
  readonly params: Readonly<Record<string, string>>;
  /** the query string; for a repeated key, the first value */
  readonly query: Readonly<Record<string, string>>;
  /** the fragment without `#`, `''` when none */
  readonly fragment: string;
}

export interface NavigateOptions {
  /** replace the current history entry instead of pushing one */
  replace?: boolean;
}

type Mode = 'initial' | 'push' | 'replace' | 'pop';

interface Entry {
  route: Route;
  compiled: CompiledPath;
  loading?: Promise<ComponentType | null>;
}

interface Resolved {
  entry: Entry;
  component: ComponentType;
  activated: ActivatedRoute;
}

const OUTLET = 'router-outlet';
const SCHEME = /^[a-z][a-z\d+.-]*:/i;
/** guard redirects followed in a row before the router gives up (FLUX028) */
const MAX_REDIRECTS = 10;

function normaliseBase(base: string): string {
  const trimmed = base.replace(/\/+$/, '');
  return trimmed === '' ? '' : trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
}

function defaultBase(): string {
  return document.querySelector('base[href]') ? new URL(document.baseURI).pathname : '/';
}

function assertComponent(route: Route, component: unknown): asserts component is ComponentType {
  if (typeof component !== 'function' || !getComponentMetadata(component)) {
    throw new FluxError('FLUX021', `route "${route.path}": ${(component as { name?: string })?.name || String(component)} is not a flux component; route to a class decorated with @Component (for loadComponent, resolve to the class: \`.then((m) => m.MyPage)\`).`);
  }
}

function queryOf(search: URLSearchParams): Record<string, string> {
  const query: Record<string, string> = {};
  search.forEach((value, key) => {
    if (!Object.prototype.hasOwnProperty.call(query, key)) {
      query[key] = value;
    }
  });
  return query;
}

/**
 * Client-side routing on the History API. Provide it with
 * `provideRouter(routes)` in `@App({ providers })`, put a `<router-outlet>`
 * in a template, and read it anywhere with `injector(Router)`.
 *
 * The routed component receives the route's `:params` and query parameters
 * as its `@Input()`s of the same name (params win over query); anything else
 * is on `route` / `route$`.
 */
export class Router {
  private readonly entries: Entry[];
  private readonly base: string;
  private readonly fragmentTimeout: number;

  private readonly current$: BehaviorSubject<ActivatedRoute>;
  /** the route shown, on every navigation (fragment-only ones included) */
  readonly route$: Observable<ActivatedRoute>;

  private outlet: HTMLElement | null = null;
  private mounted: { entry: Entry; component: ComponentType; element: HTMLElement; bound: Set<string> } | null = null;
  private resolved: Resolved | null = null;
  /** pathname + search of the last navigation that rendered (or is rendering) */
  private page = '';
  private navigationId = 0;
  private fragmentTimer: ReturnType<typeof setTimeout> | undefined;

  constructor(routes: Routes, options: RouterOptions = {}) {
    this.entries = routes.map((route) => {
      if (typeof route.path !== 'string' || !route.component === !route.loadComponent) {
        throw new FluxError('FLUX020', `route ${JSON.stringify(route.path)} must have a string path and exactly one of component and loadComponent.`);
      }
      if (route.component) {
        assertComponent(route, route.component);
      }
      if (route.canActivate !== undefined && (!Array.isArray(route.canActivate) || route.canActivate.some((guard) => typeof guard !== 'function'))) {
        throw new FluxError('FLUX026', `route "${route.path}": canActivate must be an array of guard functions, e.g. \`canActivate: [authGuard]\`.`);
      }
      return { route, compiled: compilePath(route.path) };
    });

    this.base = normaliseBase(options.base ?? defaultBase());
    this.fragmentTimeout = options.fragmentTimeout ?? 1000;

    const url = new URL(location.href);
    this.current$ = new BehaviorSubject(this.activate(url, this.find(url)));
    this.route$ = this.current$.asObservable();

    document.addEventListener('click', this.onClick);
    window.addEventListener('popstate', this.onPopState);

    void this.go(url, 'initial');
  }

  get route(): ActivatedRoute {
    return this.current$.value;
  }

  /**
   * Navigates to an app path (`/users/42?tab=posts#bio`, relative to the
   * base), a fragment or query of the current page (`#bio`, `?tab=posts`), or
   * an absolute URL inside the app. Resolves to `true` once the component is
   * shown (after a guard redirect: once the redirect target is), `false` if the
   * navigation was superseded, a guard refused it or nothing could be shown.
   */
  navigate(url: string, options: NavigateOptions = {}): Promise<boolean> {
    return this.go(this.resolveUrl(url), options.replace ? 'replace' : 'push');
  }

  /** the href of an app path, base included: `link('/users/42')` → `/app/users/42` */
  link(path: string): string {
    return `${this.base}${path.startsWith('/') ? path : `/${path}`}`;
  }

  /** stops listening to clicks and history; the outlet keeps what it shows */
  destroy(): void {
    document.removeEventListener('click', this.onClick);
    window.removeEventListener('popstate', this.onPopState);
    clearTimeout(this.fragmentTimer);
    this.navigationId++;
    this.outlet = null;
    this.mounted = null;
    this.current$.complete();
  }

  /** @internal called by `<router-outlet>` when connected */
  attach(outlet: HTMLElement): void {
    if (this.outlet && this.outlet !== outlet && this.outlet.isConnected) {
      throw new FluxError('FLUX025', 'a second <router-outlet> was connected while one is already showing routes; nested outlets are not supported yet, keep a single <router-outlet>.');
    }
    this.outlet = outlet;
    this.mounted = null;
    if (this.resolved) {
      this.mount(this.resolved);
      this.scrollToFragment(this.resolved.activated.fragment, false);
    }
  }

  /** @internal called by `<router-outlet>` when disconnected */
  detach(outlet: HTMLElement): void {
    if (this.outlet === outlet) {
      this.outlet = null;
      this.mounted = null;
    }
  }

  private readonly onPopState = () => {
    void this.go(new URL(location.href), 'pop');
  };

  /** same-origin links inside the app, wherever they are: `composedPath` sees into open shadow roots */
  private readonly onClick = (event: MouseEvent) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
      return;
    }

    const anchor = event.composedPath().find((node): node is HTMLAnchorElement => node instanceof HTMLAnchorElement);
    if (!anchor || !anchor.hasAttribute('href') || anchor.hasAttribute('download')
      || (anchor.target && anchor.target !== '_self') || /\bexternal\b/.test(anchor.rel)) {
      return;
    }

    const url = new URL(anchor.href);
    if (url.origin !== location.origin) {
      return;
    }

    // a route of the app, or a section of this page (even one no route renders)
    const samePage = `${url.pathname}${url.search}` === this.page;
    const handled = this.find(url) !== null || (samePage && url.hash !== '' && findById(fragmentOf(url.hash)) !== null);
    if (!handled) {
      return;
    }

    event.preventDefault();
    void this.go(url, 'push');
  };

  private resolveUrl(url: string): URL {
    if (url.startsWith('#') || url.startsWith('?')) {
      return new URL(url, location.href);
    }

    if (!SCHEME.test(url) && !url.startsWith('//')) {
      return new URL(this.link(url), location.origin);
    }

    const resolved = new URL(url, location.href);
    if (resolved.origin !== location.origin || this.appPath(resolved) === null) {
      throw new FluxError('FLUX024', `navigate("${url}") leaves the app (origin ${location.origin}, base "${this.base || '/'}"); use location.assign() for other pages.`);
    }
    return resolved;
  }

  /** the pathname relative to the base, or `null` outside it */
  private appPath(url: URL): string | null {
    const { pathname } = url;
    if (this.base === '') {
      return pathname;
    }
    if (pathname === this.base || pathname.startsWith(`${this.base}/`)) {
      return pathname.slice(this.base.length) || '/';
    }
    return null;
  }

  private find(url: URL): { entry: Entry; params: Record<string, string> } | null {
    const path = this.appPath(url);
    if (path === null) {
      return null;
    }
    for (const entry of this.entries) {
      const params = matchPath(entry.compiled, path);
      if (params) {
        return { entry, params };
      }
    }
    return null;
  }

  private activate(url: URL, match: { entry: Entry; params: Record<string, string> } | null): ActivatedRoute {
    return {
      route: match?.entry.route ?? null,
      path: this.appPath(url) ?? url.pathname,
      params: match?.params ?? {},
      query: queryOf(url.searchParams),
      fragment: fragmentOf(url.hash),
    };
  }

  private async go(url: URL, mode: Mode, redirects = 0): Promise<boolean> {
    const page = `${url.pathname}${url.search}`;
    if (mode !== 'initial' && page === this.page) {
      this.record(url, mode);
      // only the fragment changed: nothing to render
      clearTimeout(this.fragmentTimer);
      const previous = this.current$.value;
      const fragment = fragmentOf(url.hash);
      this.current$.next({ ...previous, fragment });
      if (fragment) {
        this.scrollToFragment(fragment, mode !== 'pop');
      } else if (mode === 'push') {
        // a link to the page already shown: back to its top, as a reload would
        window.scrollTo?.(0, 0);
      }
      return this.resolved !== null;
    }

    return this.render(url, mode, redirects);
  }

  /** writes a push or replace navigation into the history; the browser already moved for pop */
  private record(url: URL, mode: Mode): void {
    if ((mode === 'push' || mode === 'replace') && url.href !== location.href) {
      history[mode === 'push' ? 'pushState' : 'replaceState'](null, '', url.href);
    }
  }

  private async render(url: URL, mode: Mode, redirects: number): Promise<boolean> {
    const id = ++this.navigationId;
    clearTimeout(this.fragmentTimer);

    const match = this.find(url);
    const activated = this.activate(url, match);

    if (match?.entry.route.canActivate?.length) {
      const verdict = await this.check(match.entry.route, activated, id);
      if (id !== this.navigationId) {
        return false;
      }
      if (verdict !== true) {
        return this.refuse(verdict, mode, activated, redirects);
      }
    }

    this.record(url, mode);
    this.page = `${url.pathname}${url.search}`;

    if (!match) {
      if (this.appPath(url) !== null) {
        reportError(new FluxError('FLUX022', `no route matches "${activated.path}"; add a route for it or a \`{ path: '**', component: NotFoundPage }\` route last.`));
      }
      this.resolved = null;
      this.clear();
      this.current$.next(activated);
      return false;
    }

    const component = match.entry.route.component ?? await this.load(match.entry);
    if (id !== this.navigationId) {
      return false;
    }
    if (!component) {
      // let the same link try again
      this.page = '';
      this.resolved = null;
      this.clear();
      this.current$.next(activated);
      return false;
    }

    this.resolved = { entry: match.entry, component, activated };
    this.mount(this.resolved);
    this.current$.next(activated);

    if (activated.fragment) {
      this.scrollToFragment(activated.fragment, mode === 'push' || mode === 'replace');
    } else if (mode === 'push' || mode === 'replace') {
      window.scrollTo?.(0, 0);
    }

    return true;
  }

  /** runs the route's guards in order: `true` when all pass, else the first other answer */
  private async check(route: Route, activated: ActivatedRoute, id: number): Promise<GuardResult> {
    // the initial navigation starts while the Router itself is being constructed:
    // run guards after that, so their injector(...) calls see a finished container
    await Promise.resolve();

    for (const guard of route.canActivate!) {
      if (id !== this.navigationId) {
        return false;
      }
      let verdict: GuardResult;
      try {
        const answer = guard(activated);
        verdict = isObservable(answer) ? await firstValueFrom(answer, { defaultValue: false }) : await answer;
      } catch (error: any) {
        reportError(new FluxError('FLUX027', `route "${route.path}": a canActivate guard threw (${error?.message ?? error}), so the navigation was cancelled; return false or a redirect path instead.`));
        return false;
      }
      if (verdict !== true) {
        return typeof verdict === 'string' ? verdict : false;
      }
    }
    return true;
  }

  /** a guard said no: redirect, or stay on the page shown */
  private async refuse(verdict: GuardResult, mode: Mode, activated: ActivatedRoute, redirects: number): Promise<boolean> {
    if (typeof verdict === 'string') {
      if (redirects >= MAX_REDIRECTS) {
        reportError(new FluxError('FLUX028', `guards redirected ${MAX_REDIRECTS} times in a row, last to "${verdict}"; a guard probably redirects to a route that redirects back. Let the redirect target through.`));
        return false;
      }
      let target: URL;
      try {
        target = this.resolveUrl(verdict);
      } catch (error) {
        reportError(error);
        return false;
      }
      // the refused URL never enters the history: a link's redirect is pushed in
      // its place, any other navigation's redirect replaces the current entry
      return this.go(target, mode === 'push' ? 'push' : 'replace', redirects + 1);
    }

    if (mode === 'pop' && this.page) {
      // the browser already moved to the refused entry: show the page's URL again
      const fragment = this.current$.value.fragment;
      history.replaceState(null, '', `${this.page}${fragment ? `#${fragment}` : ''}`);
    } else if (!this.resolved) {
      // nothing is shown (the first navigation was refused): no route is active
      this.current$.next({ ...activated, route: null, params: {} });
    }
    return false;
  }

  private load(entry: Entry): Promise<ComponentType | null> {
    entry.loading ??= entry.route.loadComponent!()
      .then((component) => {
        assertComponent(entry.route, component);
        return component;
      })
      .catch((error) => {
        // a later visit tries again (the chunk may have failed to download)
        entry.loading = undefined;
        reportError(error instanceof FluxError ? error : new FluxError('FLUX023', `route "${entry.route.path}": loadComponent() failed (${error?.message ?? error}); check the import path and that the chunk is served.`));
        return null;
      });
    return entry.loading;
  }

  private mount({ entry, component, activated }: Resolved): void {
    const outlet = this.outlet;
    if (!outlet) {
      return;
    }

    const metadata = getComponentMetadata(component);
    let mounted = this.mounted;

    // the same route again (`/users/1` → `/users/2`): keep the instance, update its inputs
    if (!mounted || mounted.entry !== entry || mounted.component !== component) {
      // first mount over prerendered markup: adopt the element the server rendered
      // for this route, so hydration keeps its DOM instead of replacing it
      const existing = mounted ? undefined : Array.from(outlet.children).find((child) => child.localName === metadata.selector);
      const element = (existing as HTMLElement | undefined) ?? document.createElement(metadata.selector);
      mounted = { entry, component, element, bound: new Set() };
      this.bindInputs(mounted, metadata.inputs ?? [], activated);
      if (existing) {
        // not replaceChildren(existing): re-inserting it would disconnect and reconnect it
        for (const child of Array.from(outlet.childNodes)) {
          if (child !== existing) {
            child.remove();
          }
        }
      } else {
        outlet.replaceChildren(element);
      }
      this.mounted = mounted;
      return;
    }

    this.bindInputs(mounted, metadata.inputs ?? [], activated);
  }

  private bindInputs(mounted: { element: HTMLElement; bound: Set<string> }, inputs: string[], activated: ActivatedRoute): void {
    const values: Record<string, string> = { ...activated.query, ...activated.params };
    const bound = new Set<string>();
    const element = mounted.element as unknown as Record<string, unknown>;

    for (const input of inputs) {
      if (Object.prototype.hasOwnProperty.call(values, input)) {
        element[input] = values[input];
        bound.add(input);
      } else if (mounted.bound.has(input)) {
        // the parameter is gone from the URL: so is its value
        element[input] = undefined;
      }
    }

    mounted.bound = bound;
  }

  private clear(): void {
    this.mounted = null;
    this.outlet?.replaceChildren();
  }

  /** looks for the element until it renders or `fragmentTimeout` passes */
  private scrollToFragment(fragment: string, smooth: boolean): void {
    clearTimeout(this.fragmentTimer);
    if (!fragment) {
      return;
    }

    const deadline = Date.now() + this.fragmentTimeout;
    const attempt = () => {
      const target = findById(fragment);
      if (target) {
        scrollToElement(target, smooth);
      } else if (Date.now() < deadline) {
        this.fragmentTimer = setTimeout(attempt, 50);
      }
    };

    // the routed component renders after a microtask at least
    this.fragmentTimer = setTimeout(attempt, 0);
  }
}

/**
 * The router's provider for `@App({ providers: [provideRouter(routes)] })`.
 * Defines `<router-outlet>`; nothing of the router runs or ships unless this
 * is called.
 */
export function provideRouter(routes: Routes, options: RouterOptions = {}): ProviderDefinition {
  // registering here rather than decorating the class keeps the module free of
  // side effects, so bundles that never route drop it
  Injectable()(Router);

  if (!customElements.get(OUTLET)) {
    customElements.define(OUTLET, class RouterOutlet extends HTMLElement {
      private router?: Router;

      connectedCallback() {
        // an outlet already in the page (prerendered markup) upgrades as soon as this
        // is defined, inside @App(...), before bootstrap() has provided the Router:
        // attach once the app has started (at once if it already has)
        start$.subscribe({
          complete: () => {
            if (this.isConnected && !this.router) {
              this.router = injector(Router);
              this.router.attach(this);
            }
          },
        });
      }

      disconnectedCallback() {
        this.router?.detach(this);
        this.router = undefined;
      }
    });
  }

  return {
    provide: Router,
    useClass: class ConfiguredRouter extends Router {
      constructor() {
        super(routes, options);
      }
    },
  };
}
