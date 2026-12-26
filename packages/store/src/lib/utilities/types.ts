// declared here rather than imported from utility-types: no dependency for a few types
export type Class<T> = new (...args: any[]) => T;
export type Primitive = string | number | bigint | boolean | symbol | null | undefined;
export type Brand<T, U> = T & { __brand: U };
export type $Keys<T extends object> = keyof T;
export type Falsey = false | '' | 0 | null | undefined;
