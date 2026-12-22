// declared here rather than imported from utility-types: no dependency for one type
export type Class<T> = new (...args: any[]) => T;
