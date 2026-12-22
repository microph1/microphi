/**
 * Records which watched properties of a component a binding reads while it
 * evaluates, including reads made inside getters and methods: addWatchers
 * turns every component property into an accessor that reports here.
 *
 * Only reads on the component being rendered count; a read on another object
 * (a child component, a service) is not a dependency of this binding.
 */

interface Collector {
  owner: object;
  /** made on the first read: most row bindings read only locals */
  reads: Set<string> | null;
}

let active: Collector | null = null;

const NONE: ReadonlySet<string> = new Set();

/** runs `fn`, collecting the names of `owner`'s properties it reads */
export function collectReads<T>(owner: object, fn: () => T): { value: T; reads: ReadonlySet<string> } {
  const previous = active;
  const collector: Collector = { owner, reads: null };
  active = collector;
  try {
    const value = fn();
    return { value, reads: collector.reads ?? NONE };
  } finally {
    active = previous;
  }
}

/** called by a watched property's getter */
export function recordRead(owner: object, property: string): void {
  if (active && active.owner === owner) {
    (active.reads ??= new Set()).add(property);
  }
}
