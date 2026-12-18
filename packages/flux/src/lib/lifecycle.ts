import { MonoTypeOperatorFunction, Observable, Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';

import { FluxError } from './errors';

/** set on every component class's prototype, so it is visible from the component's own constructor */
export const LifecycleSymbol = Symbol('lifecycle');

/** the notifier of each component's current life, created on first use */
const lives = new WeakMap<object, Subject<void>>();

/**
 * Emits once and completes when the component's current life ends.
 *
 * A life starts when the element is connected and ends when it is removed and
 * not put back in the same task: moving it (a reordered `fx-for` row, an
 * `insertBefore` of a connected node) keeps it alive, removing it ends it and
 * runs `fxOnDestroy`. Connecting it again later starts a new life (`fxOnInit`
 * runs again), and `destroyed(this)` then returns the new life's notifier, so
 * call it where the subscription is made.
 */
export function destroyed(component: object): Observable<void> {
  if (!component || !(component as { [LifecycleSymbol]?: true })[LifecycleSymbol]) {
    throw new FluxError('FLUX032', `destroyed() was given ${component?.constructor?.name ?? String(component)}, which is not a flux component instance; pass the component itself (usually \`takeUntilDestroyed(this)\` inside a @Component class).`);
  }

  let life = lives.get(component);
  if (!life) {
    life = new Subject<void>();
    lives.set(component, life);
  }
  return life.asObservable();
}

/**
 * Completes the source when the component's current life ends:
 * `store.select(...).pipe(takeUntilDestroyed(this)).subscribe(...)` in
 * `fxOnInit` needs no Subscription field and no `fxOnDestroy`.
 */
export function takeUntilDestroyed<T>(component: object): MonoTypeOperatorFunction<T> {
  return takeUntil(destroyed(component));
}

/** ends the component's current life: called by the element after `fxOnDestroy` */
export function endLife(component: object): void {
  const life = lives.get(component);
  if (!life) {
    return;
  }
  lives.delete(component);
  life.next();
  life.complete();
}
