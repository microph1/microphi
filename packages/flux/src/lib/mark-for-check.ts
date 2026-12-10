import { FluxError } from './errors';

/** where a component's element stores its "re-evaluate everything" callback */
export const MarkForCheckSymbol = Symbol('markForCheck');

/**
 * Schedules a full update of a component: every binding is re-evaluated in the
 * next microtask (batched with any other change).
 *
 * Assigning a property re-renders on its own, and so does anything done in a
 * template event handler. Call this after mutating state in place anywhere
 * else, e.g. `this.items.push(x)` in a timer, a subscription or a service
 * callback.
 */
export function markForCheck(component: object): void {
  const request = (component as { [MarkForCheckSymbol]?: () => void })[MarkForCheckSymbol];

  if (typeof request !== 'function') {
    throw new FluxError('FLUX013', `markForCheck() was given ${component?.constructor?.name ?? String(component)}, which is not a flux component instance; pass the component itself (usually \`markForCheck(this)\` inside a @Component class).`);
  }

  request();
}
