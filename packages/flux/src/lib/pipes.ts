/* eslint-disable @typescript-eslint/no-explicit-any */

/**
 * `{{ value | name:arg1:arg2 }}` calls `pipe(value, arg1, arg2)`, with `this`
 * set to the component.
 */
export type Pipe = (this: any, value: any, ...args: any[]) => any;

/**
 * Declares the type of each registered pipe, for template type-checking
 * (`flux-check`) and for registerPipe itself:
 *
 * ```ts
 * declare module '@microphi/flux' {
 *   interface FluxPipes {
 *     plural: (count: number, one: string, many: string) => string;
 *   }
 * }
 * ```
 *
 * A pipe used in a template but not declared here is typed as
 * `(...args: any[]) => any`.
 */
export interface FluxPipes {
  /**
   * Built in: the latest value of an Observable the component holds in a
   * property (`undefined` until it emits); any other value as is. Event
   * handlers see Observables as streams, so `browse((details$ | async).images)`.
   */
  async: <T>(value: T) => T extends { subscribe(...args: any[]): unknown; forEach(next: (value: infer U) => void, ...rest: any[]): unknown } ? U : T;
}

export const pipes: { [name: string]: Pipe } = {};

export function registerPipe<K extends keyof FluxPipes>(name: K, fn: FluxPipes[K]): void;
export function registerPipe(name: string, fn: Pipe): void;
export function registerPipe(name: string, fn: Pipe): void {
  pipes[name] = fn;
}
