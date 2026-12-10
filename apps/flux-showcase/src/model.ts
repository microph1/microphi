export interface Task {
  id: number;
  title: string;
  done: boolean;
  created: number;
}

export type Filter = 'all' | 'active' | 'done';

export type Counts = Record<Filter, number>;

const minutesAgo = (minutes: number) => Date.now() - minutes * 60_000;

export const SAMPLE_TASKS: Task[] = [
  { id: 1, title: 'Double-click a task to rename it', done: false, created: minutesAgo(42) },
  { id: 2, title: 'Move a task with ↑ ↓: only new rows fade in, moved ones are reused', done: false, created: minutesAgo(17) },
  { id: 3, title: 'Pick a task with ◎ and start the focus timer', done: false, created: minutesAgo(5) },
  { id: 4, title: 'Reload the page: tasks, filter and sessions persist', done: true, created: minutesAgo(90) },
];
