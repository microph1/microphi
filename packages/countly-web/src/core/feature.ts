import type { Countly } from './countly.js';
import type { CountlyEvent, DeviceIdChange, FeatureStorage, Gate, Interceptor, Logger, Params } from '../types.js';

/**
 * A unit of behaviour the integrator opts into. Subclass it, give it a static
 * `id` (and `requires` if it needs other features), and list the class in
 * `new Countly({ features: [...] })`; the core instantiates it.
 *
 * The constructor runs before the SDK is live: register interceptors and
 * signal handlers there, but touch the DOM only in `start()`.
 */
export abstract class Feature<Options = undefined> {
  /** Unique name; also the storage namespace `cly/<appKey>/<id>/`. */
  static readonly id: string = '';
  /** Features that must be installed too; otherwise this one is skipped. */
  static readonly requires?: readonly FeatureClass[];
  /**
   * Methods that run the caller's code and must let its errors through, so
   * the guard that keeps a feature bug from the page leaves them alone.
   */
  static readonly unguarded?: readonly string[];

  protected readonly options: Options;
  /** This feature's own storage, under `cly/<appKey>/<id>/`. */
  protected readonly storage: FeatureStorage;

  constructor(
    protected readonly core: Countly,
    options?: Options,
  ) {
    this.options = (options ?? {}) as Options;
    this.storage = core.storage((this.constructor as FeatureClass).id);
  }

  /** Runs once the SDK is live in a browser. DOM work goes here. */
  start(): void {}
  /** Undo what `start()` did; runs on `countly.stop()`. */
  stop(): void {}
  /** The page is going away or hidden; runs before the core flushes. */
  pageHidden(): void {}
  /**
   * Runs in the tab changing the device id, before the switch: what it queues
   * (or the promise it returns settles on) goes out under the old id.
   */
  deviceIdChanging(_change: DeviceIdChange): void | Promise<unknown> {}
  /** Runs in that tab after the switch. */
  deviceIdChanged(_change: DeviceIdChange): void {}

  protected get log(): Logger {
    return this.core.log;
  }
  protected now(): number {
    return this.core.now();
  }
  /** Queues a request through the interceptor chain; false if it was dropped. */
  protected enqueue(params: Params, gate: Gate): boolean {
    return this.core.enqueue(params, gate);
  }
  /** Queues a JSON request to a path of the server; false if it was dropped. */
  protected enqueueJson(path: string, json: unknown, gate: Gate): boolean {
    return this.core.enqueueJson(path, json, gate);
  }
  /** Records an event through the interceptor chain; false if it was dropped. */
  protected addEvent(e: CountlyEvent, gate: Gate): boolean {
    return this.core.addEvent(e, gate);
  }
  /** Batches pending events into the queue now. */
  protected flush(): void {
    this.core.flush();
  }
  /** Lower `order` runs first. Consent is 0, server config 10. */
  protected intercept(i: Interceptor, order: number): void {
    this.core.intercept(i, order);
  }
  /** Runs `fn` while holding a cross-tab lock named for this app. */
  protected exclusive(name: string, fn: () => void | Promise<void>): Promise<void> {
    return this.core.exclusive(name, fn);
  }
  /** Listens to a signal another feature `emit`s. */
  protected on(signal: string, fn: () => void): void {
    this.core.on(signal, fn);
  }
  protected emit(signal: string): void {
    this.core.emit(signal);
  }
}

/** A concrete feature class: what `features` lists and `get`/`has` take. */
export interface FeatureClass<F extends Feature<unknown> = Feature<unknown>> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  new (core: Countly, options?: any): F;
  readonly id: string;
  readonly requires?: readonly FeatureClass[];
  readonly unguarded?: readonly string[];
}

export type OptionsOf<C extends FeatureClass> = ConstructorParameters<C>[1];

/** `Class`, or `[Class, options]` with options matching that class. */
export type FeatureEntry = FeatureClass | readonly [FeatureClass, unknown];

/** Rejects options that do not match their class. */
export type CheckedEntries<T extends readonly FeatureEntry[]> = {
  [K in keyof T]: T[K] extends readonly [infer C extends FeatureClass, unknown] ? readonly [C, OptionsOf<C>] : T[K];
};
