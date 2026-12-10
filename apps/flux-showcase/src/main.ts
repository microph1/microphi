import 'reflect-metadata';
import { App, bootstrap } from '@microphi/flux';
import { enableHydration } from '@microphi/flux/hydrate';
import './styles.css';
import './pipes';
import { DependencyDemo } from './components/dependency-demo.component';
import { FluxSite } from './components/flux-site.component';
import { FluxTasks } from './components/flux-tasks.component';
import { SiteHero } from './components/site-hero.component';
import { SiteElements } from './components/site-elements.component';
import { SiteFeatures } from './components/site-features.component';
import { SizeChart } from './components/size-chart.component';
import { FocusTimer } from './components/focus-timer.component';
import { TaskComposer } from './components/task-composer.component';
import { TaskItem } from './components/task-item.component';

@App({
  declarations: [FluxSite, SiteHero, SiteElements, SiteFeatures, SizeChart, FluxTasks, TaskComposer, TaskItem, FocusTimer, DependencyDemo],
})
class Showcase {}

// the built page is prerendered (npm run build:ssg): adopt its markup instead of replacing it
enableHydration();
bootstrap(Showcase);
