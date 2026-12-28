import 'reflect-metadata';
import { App, bootstrap, provideRouter, type ActivatedRoute, type Route } from '@microphi/flux';
import { enableDevtools } from '@microphi/flux/lib/devtools';
import { enableHydration } from '@microphi/flux/hydrate';
import './styles.css';
import './pipes';
import { TELEMETRY } from './telemetry/config';
import { DependencyDemo } from './components/dependency-demo.component';
import { FluxSite } from './components/flux-site.component';
import { FluxTasks } from './components/flux-tasks.component';
import { SiteHero } from './components/site-hero.component';
import { SiteHome } from './components/site-home.component';
import { SiteElements } from './components/site-elements.component';
import { SiteFeatures } from './components/site-features.component';
import { SiteStreams, StreamProbe } from './components/site-streams.component';
import { SiteNotFound } from './components/site-not-found.component';
import { SizeChart } from './components/size-chart.component';
import { BenchPanel } from './components/bench-panel.component';
import { FocusTimer } from './components/focus-timer.component';
import { TaskComposer } from './components/task-composer.component';
import { TaskItem } from './components/task-item.component';

// window.__flux for agents and the console, under `vite` only: the production build drops it
if (import.meta.env.DEV) {
  enableDevtools();
}

// the router page is its own chunk, loaded on first visit
const routerPage = () => import('./components/site-router.component').then((m) => m.SiteRouter);
// the playground (and TypeScript, which it loads on first use) never weighs on the other pages
const playgroundPage = () => import('./playground/site-playground.component').then((m) => m.SitePlayground);
// the agents page, with its errors.json readout
const agentsPage = () => import('./components/site-agents.component').then((m) => m.SiteAgents);
// the rest of microphi, package by package
const ecosystemPage = () => import('./components/site-ecosystem.component').then((m) => m.SiteEcosystem);
// a doc or a package of the ecosystem, by name: one component, the pages are data
const docPage = () => import('./components/site-doc.component').then((m) => m.SiteDoc);

/**
 * A page that moved: the guard sends the old address to the new one, `#section`
 * included. The prerender also writes a page at the old path that points there
 * (MOVED in scripts/pages.mjs), for visitors from outside the app.
 */
const moved = (to: (route: ActivatedRoute) => string): Route['canActivate'] => [
  (route) => `${to(route)}${route.fragment ? `#${route.fragment}` : ''}`,
];

@App({
  declarations: [FluxSite, SiteHome, SiteNotFound, SiteHero, SiteElements, SiteStreams, StreamProbe, SiteFeatures, SizeChart, BenchPanel, FluxTasks, TaskComposer, TaskItem, FocusTimer, DependencyDemo],
  providers: [provideRouter([
    { path: '', component: SiteHome },
    { path: 'docs', loadComponent: docPage },
    { path: 'docs/:doc', loadComponent: docPage },
    { path: 'router', loadComponent: routerPage },
    { path: 'router/:name', loadComponent: routerPage },
    { path: 'ecosystem', loadComponent: ecosystemPage },
    { path: 'ecosystem/:doc', loadComponent: docPage },
    { path: 'playground', loadComponent: playgroundPage },
    { path: 'agents', loadComponent: agentsPage },
    // moved: the stack is the ecosystem, the guides are docs
    { path: 'stack', component: SiteNotFound, canActivate: moved(() => '/ecosystem') },
    { path: 'stack/:doc', component: SiteNotFound, canActivate: moved((route) => `/ecosystem/${route.params['doc']}`) },
    { path: 'guides/:doc', component: SiteNotFound, canActivate: moved((route) => `/docs/${route.params['doc']}`) },
    { path: '**', component: SiteNotFound },
  ])],
})
class Showcase {}

// the built page is prerendered (npm run build:ssg): adopt its markup instead of replacing it
enableHydration();
bootstrap(Showcase);

// telemetry (OpenTelemetry to sonde, analytics to Countly): the live site only, unless the visitor sends Global Privacy Control;
// in its own chunk, once the page is idle, so it never weighs on the first paint
const optedOut = (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl === true;
if (import.meta.env.PROD && !import.meta.env.SSR && !optedOut && (TELEMETRY.origins as readonly string[]).includes(location.origin)) {
  const start = () => {
    void import('./telemetry').then((module) => module.startTelemetry());
    void import('./telemetry/countly').then((module) => module.startCountly());
  };
  if ('requestIdleCallback' in window) {
    requestIdleCallback(start);
  } else {
    setTimeout(start, 2000);
  }
}
