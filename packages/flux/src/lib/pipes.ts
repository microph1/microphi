/* eslint-disable @typescript-eslint/no-explicit-any */

/** `{{ value | name:arg1:arg2 }}` calls `pipe(value, arg1, arg2)`. */
export type Pipe = (value: any, ...args: any[]) => any;

export const pipes: { [name: string]: Pipe } = {};

export function registerPipe(name: string, fn: Pipe) {
  pipes[name] = fn;
}
