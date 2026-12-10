import { serializeChildrenWithShadowRoots, whenSettled } from '@microphi/flux/ssr';
import './main';

/**
 * Prerender entry, built with `vite build --ssr` and run by
 * scripts/prerender.mjs inside a server DOM: importing main defines the
 * components, which upgrade and render the markup already in `body`.
 * Returns the body's HTML with every shadow root as Declarative Shadow DOM.
 */
export async function render(body: HTMLElement): Promise<string> {
  await whenSettled(body);
  // fx-id is random per instance: the client assigns its own
  return serializeChildrenWithShadowRoots(body, { skipAttributes: ['fx-id'] });
}
