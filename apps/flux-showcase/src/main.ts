import 'reflect-metadata';
import { App, bootstrap, provideRouter } from '@microphi/flux';
import './styles.css';
import './pipes';
import { DependencyDemo } from './components/dependency-demo.component';
import { FluxSite } from './components/flux-site.component';
import { FluxTasks } from './components/flux-tasks.component';
import { SiteHero } from './components/site-hero.component';
import { SiteHome } from './components/site-home.component';
import { SiteElements } from './components/site-elements.component';
import { SiteFeatures } from './components/site-features.component';
import { SiteNotFound } from './components/site-not-found.component';
import { SizeChart } from './components/size-chart.component';
import { FocusTimer } from './components/focus-timer.component';
import { TaskComposer } from './components/task-composer.component';
import { TaskItem } from './components/task-item.component';

// the router page is its own chunk, loaded on first visit
const routerPage = () => import('./components/site-router.component').then((m) => m.SiteRouter);
// the playground (and TypeScript, which it loads on first use) never weighs on the other pages
const playgroundPage = () => import('./playground/site-playground.component').then((m) => m.SitePlayground);
// the agents page, with its errors.json readout
const agentsPage = () => import('./components/site-agents.component').then((m) => m.SiteAgents);

@App({
  declarations: [FluxSite, SiteHome, SiteNotFound, SiteHero, SiteElements, SiteFeatures, SizeChart, FluxTasks, TaskComposer, TaskItem, FocusTimer, DependencyDemo],
  providers: [provideRouter([
    { path: '', component: SiteHome },
    { path: 'router', loadComponent: routerPage },
    { path: 'router/:name', loadComponent: routerPage },
    { path: 'playground', loadComponent: playgroundPage },
    { path: 'agents', loadComponent: agentsPage },
    { path: '**', component: SiteNotFound },
  ])],
})
class Showcase {}

bootstrap(Showcase);
