import { Markers } from '../lib/render/hydration';

/**
 * The comments a prerendering server writes (see enableHydrationMarkers in
 * ../ssr) and the hydrator reads: an fx-for row starts with `<!--fx-r:<key>-->`,
 * an fx-if branch with `<!--fx-b:then-->` or `<!--fx-b:else-->`, and an empty
 * text binding, which HTML cannot carry, is `<!--fx-t-->`.
 */
export const ROW_MARKER = 'fx-r:';
export const BRANCH_MARKER = 'fx-b:';
export const EMPTY_TEXT_MARKER = 'fx-t';

/** a row key as comment-safe text: primitives by value, anything else by position */
export function rowKey(key: unknown, index: number): string {
  const type = typeof key;
  if (key === null || type === 'string' || type === 'number' || type === 'boolean') {
    // `--` and `>` would end the comment
    return `${type[0]}:${encodeURIComponent(String(key)).replace(/-/g, '%2D')}`;
  }
  return `#${index}`;
}

export const markers: Markers = {
  row: (key, index) => ROW_MARKER + rowKey(key, index),
  branch: (branch) => BRANCH_MARKER + branch,
};
