import { markers } from '../hydrate/markers';
import { hydration } from '../lib/render/hydration';

export { serializeWithShadowRoots, serializeChildrenWithShadowRoots } from './serialize';
export type { SerializeOptions } from './serialize';
export { whenSettled } from './settle';
export type { SettleOptions } from './settle';

/**
 * Makes fx-for rows and fx-if branches write the comments a hydrating client
 * finds them by (`<!--fx-r:key-->`, `<!--fx-b:then-->`). Call it before the
 * components render, on the server only.
 */
export function enableHydrationMarkers(): void {
  hydration.markers = markers;
}
