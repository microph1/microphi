import 'reflect-metadata';
import { App, bootstrap } from '@microphi/flux';
import './pipes';
import { FluxTasks } from './components/flux-tasks.component';
import { FocusTimer } from './components/focus-timer.component';
import { TaskComposer } from './components/task-composer.component';
import { TaskItem } from './components/task-item.component';

@App({
  declarations: [FluxTasks, TaskComposer, TaskItem, FocusTimer],
})
class Showcase {}

bootstrap(Showcase);
