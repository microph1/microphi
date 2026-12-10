import { enableHydrationMarkers, serializeChildrenWithShadowRoots, whenSettled } from '@microphi/flux/ssr';
import './main';

/**
 * Prerender entry, built with `vite build --ssr` and run by
 * scripts/prerender.mjs inside a server DOM: importing main defines the
 * components, which upgrade and render the markup already in `body`; they
 * mount asynchronously, so the markers are on before they render.
 * Returns the body's HTML with every shadow root as Declarative Shadow DOM,
 * marked for the client to adopt (main.ts calls enableHydration).
 */
enableHydrationMarkers();

export async function render(body: HTMLElement): Promise<string> {
  await whenSettled(body);
  return serializeChildrenWithShadowRoots(body);
}
