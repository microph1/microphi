// declared here rather than imported from utility-types: no dependency for two types
export type $Keys<T extends object> = keyof T;
/** the keys of T whose values are functions */
export type FunctionKeys<T extends object> = {
  [K in keyof T]-?: NonNullable<T[K]> extends (...args: any[]) => any ? K : never;
}[keyof T];
