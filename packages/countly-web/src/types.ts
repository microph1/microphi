/** Shared types of the core and its features. */

export type SegmentValue = string | number | boolean | Array<string | number | boolean>;

/** An event as a feature hands it to the core; the core stamps the time. */
export interface CountlyEvent {
  key: string;
  count?: number;
  sum?: number;
  /** Duration in seconds. */
  dur?: number;
  segmentation?: Record<string, SegmentValue>;
  /** Event id; generated when absent. A view's duration reuses its view's id. */
  id?: string;
  /** Id of the previous view, on a view event. */
  pvid?: string;
}

export type Params = Record<string, string>;

/**
 * The consent gate a write belongs to (the reference's gate map). `''` means
 * the write is not gated (e.g. the `consent=` request itself).
 */
export type Gate = string;

/** A value passes (possibly modified); `null` drops it. */
export type Verdict<T> = T | null;

export interface Interceptor {
  event?(e: CountlyEvent, ctx: { gate: Gate }): Verdict<CountlyEvent>;
  request?(p: Params, ctx: { gate: Gate }): Verdict<Params>;
}

export interface FeatureStorage {
  get(key: string): string | null;
  set(key: string, value: string): void;
  remove(key: string): void;
}

export interface Logger {
  debug(...args: unknown[]): void;
  warn(...args: unknown[]): void;
  error(...args: unknown[]): void;
}

export interface DeviceIdChange {
  /** True when the old id's profile is merged into the new one. */
  merge: boolean;
}
