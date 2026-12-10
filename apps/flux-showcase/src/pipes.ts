import { registerPipe } from '@microphi/flux';

// typed pipes: flux-check checks every `| pipe` in the templates against these
declare module '@microphi/flux' {
  interface FluxPipes {
    plural: (count: number, one: string, many: string) => string;
    clock: (time: number) => string;
    mmss: (seconds: number) => string;
    ago: (time: number, now: number) => string;
  }
}

/** `{{ count | plural:'task':'tasks' }}` */
registerPipe('plural', (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`);

/** `{{ now | clock }}` */
registerPipe('clock', (time: number) => new Date(time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }));

/** `{{ seconds | mmss }}` */
registerPipe('mmss', (seconds: number) => {
  const minutes = Math.floor(seconds / 60);
  return `${String(minutes).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
});

/** `{{ task.created | ago:now }}`: recomputed whenever `now` changes */
registerPipe('ago', (time: number, now: number) => {
  const seconds = Math.max(0, Math.round((now - time) / 1000));
  if (seconds < 10) {
    return 'just now';
  }
  if (seconds < 60) {
    return `${seconds}s ago`;
  }
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) {
    return `${minutes} min ago`;
  }
  const hours = Math.floor(minutes / 60);
  return hours < 24 ? `${hours} h ago` : `${Math.floor(hours / 24)} d ago`;
});
