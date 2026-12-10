import { FluxError } from '../lib/errors';
import { serializeWithShadowRoots } from './serialize';

export interface SettleOptions {
  /** consecutive unchanged checks required, default 3 */
  stableChecks?: number;
  /** give up after this long, default 5000 ms */
  timeout?: number;
}

/**
 * Resolves once the markup under `root`, shadow roots included, stops
 * changing between macrotasks: flux mounts after the template promise and
 * `start$`, and children render after their parents set their inputs.
 * A MutationObserver would not do: it does not see into shadow roots.
 */
export async function whenSettled(root: Node, options: SettleOptions = {}): Promise<void> {
  const { stableChecks = 3, timeout = 5000 } = options;
  const deadline = Date.now() + timeout;

  let previous = '';
  let stable = 0;
  while (stable < stableChecks) {
    if (Date.now() > deadline) {
      throw new FluxError('FLUX016', `the markup was still changing after ${timeout} ms; a component probably updates itself on a timer: start it in fxOnViewInit, or raise whenSettled's timeout.`);
    }
    await new Promise((resolve) => setTimeout(resolve, 0));
    const current = serializeWithShadowRoots(root);
    stable = current === previous ? stable + 1 : 0;
    previous = current;
  }
}
