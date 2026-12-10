/**
 * The element with `id`, looked up in the document and then in every open
 * shadow root below it, outermost first. The browser resolves `#id` against
 * the document only, so a section inside a component is never found by it.
 */
export function findById(id: string, root: Document | ShadowRoot = document): HTMLElement | null {
  const queue: (Document | ShadowRoot)[] = [root];

  for (let scope = queue.shift(); scope; scope = queue.shift()) {
    const found = scope.getElementById(id);
    if (found) {
      return found;
    }

    scope.querySelectorAll('*').forEach((element) => {
      if (element.shadowRoot) {
        queue.push(element.shadowRoot);
      }
    });
  }

  return null;
}

/** `#a%20b` → `a b`; `''` for no fragment */
export function fragmentOf(hash: string): string {
  const raw = hash.startsWith('#') ? hash.slice(1) : hash;
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

export function scrollToElement(element: Element, smooth: boolean): void {
  const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  element.scrollIntoView?.({ behavior: smooth && !reduced ? 'smooth' : 'auto' });
}
