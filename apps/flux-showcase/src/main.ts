import 'reflect-metadata';
import { App, bootstrap } from '@microphi/flux';
import './pipes';
import { DependencyDemo } from './components/dependency-demo.component';
import { FluxTasks } from './components/flux-tasks.component';
import { FocusTimer } from './components/focus-timer.component';
import { TaskComposer } from './components/task-composer.component';
import { TaskItem } from './components/task-item.component';

@App({
  declarations: [FluxTasks, TaskComposer, TaskItem, FocusTimer, DependencyDemo],
})
class Showcase {}

bootstrap(Showcase);
