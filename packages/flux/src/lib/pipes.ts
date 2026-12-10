/* eslint-disable @typescript-eslint/no-explicit-any */

/** `{{ value | name:arg1:arg2 }}` calls `pipe(value, arg1, arg2)`. */
export type Pipe = (value: any, ...args: any[]) => any;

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
// eslint-disable-next-line @typescript-eslint/no-empty-object-type
export interface FluxPipes {}

export const pipes: { [name: string]: Pipe } = {};

export function registerPipe<K extends keyof FluxPipes>(name: K, fn: FluxPipes[K]): void;
export function registerPipe(name: string, fn: Pipe): void;
export function registerPipe(name: string, fn: Pipe): void {
  pipes[name] = fn;
}
