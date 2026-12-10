import { BindingPlan, TemplatePlan } from './template-compiler';

/**
 * The seam between the renderer and the opt-in halves of hydration: the
 * server's markers (`enableHydrationMarkers` in `@microphi/flux/lib/ssr`) and
 * the client's hydrator (`enableHydration` in `@microphi/flux/lib/hydrate`).
 * Both live outside the main entry, so an app that does not hydrate ships
 * only these hooks; without a hydrator a prerendered component replaces its
 * shadow root's content in one swap.
 */

/** where a view's plan nodes are in the server markup */
export interface Claim {
  /** the server node of each binding, parallel to the plan's bindings */
  readonly targets: Node[];
  /** the server nodes standing for the plan's top-level nodes */
  readonly topLevel: Node[];
  /** the server nodes rendered before each fx-for / fx-if anchor, by binding index */
  readonly content: ReadonlyMap<number, Node[]>;
}

/** an fx-for's server rows, by row key */
export type ServerRows = Map<string, Node[]>;

export interface Hydrator {
  /**
   * Matches `nodes` against the plan; null on a mismatch, with the DOM
   * untouched. `selector` is given for a component's root view, whose
   * mismatch is worth a warning (rows and branches differ with the data).
   */
  claim(plan: TemplatePlan, nodes: Node[], selector?: string): Claim | null;
  /** whether the server already shows `value` for a binding, so it need not be applied */
  shows(binding: BindingPlan, node: Node, value: unknown): boolean;
  /** an fx-for's server rows; the markers are removed */
  rows(content: Node[]): ServerRows;
  /** claims, and takes out of `rows`, the server's row for a key if its markup matches */
  row(rows: ServerRows, plan: TemplatePlan, key: unknown, index: number): Claim | null;
  /** an fx-if's server branch; the marker is removed */
  branch(content: Node[]): { branch: string | null; nodes: Node[] };
}

/** server side: the comments fx-for rows and fx-if branches are marked with */
export interface Markers {
  row(key: unknown, index: number): string;
  branch(branch: string): string;
}

export const hydration: { hydrator: Hydrator | null; markers: Markers | null } = {
  hydrator: null,
  markers: null,
};
