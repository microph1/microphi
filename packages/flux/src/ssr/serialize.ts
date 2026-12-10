/**
 * Serializes a rendered DOM to HTML with Declarative Shadow DOM: every open
 * shadow root becomes a `<template shadowrootmode="open">` as its host's first
 * child, recursively, so the browser paints the components before any script
 * runs. Works on any DOM implementation (the browser, happy-dom, jsdom): it
 * only reads standard node properties, never a global.
 *
 * Not part of the client entry point: import it from `@microphi/flux/lib/ssr`.
 */

import { EMPTY_TEXT_MARKER } from '../hydrate/markers';

const ELEMENT = 1;
const TEXT = 3;
const COMMENT = 8;
const FRAGMENT = 11;

const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
/** text inside these is emitted as is, like the HTML serializer does */
const RAW_TEXT = new Set(['style', 'script', 'xmp', 'iframe', 'noembed', 'noframes', 'plaintext']);
const NEWLINE_EATERS = new Set(['pre', 'textarea', 'listing']);

function escapeText(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/\u00a0/g, '&nbsp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function escapeAttribute(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/\u00a0/g, '&nbsp;').replace(/"/g, '&quot;');
}

export interface SerializeOptions {
  /** attributes to leave out, e.g. per-instance ids that the client regenerates */
  skipAttributes?: readonly string[];
}

/** the node itself, with its shadow-including subtree */
export function serializeWithShadowRoots(node: Node, options: SerializeOptions = {}): string {
  return write(node, '', new Set(options.skipAttributes ?? []));
}

/** only the children of `node` (its innerHTML, shadow roots included) */
export function serializeChildrenWithShadowRoots(node: Node, options: SerializeOptions = {}): string {
  return children(node, (node as Element).localName ?? '', new Set(options.skipAttributes ?? []));
}

function children(node: Node, parentTag: string, skip: ReadonlySet<string>): string {
  let html = '';
  for (let child = node.firstChild; child; child = child.nextSibling) {
    html += write(child, parentTag, skip);
  }
  return html;
}

function write(node: Node, parentTag: string, skip: ReadonlySet<string>): string {
  switch (node.nodeType) {
    case TEXT: {
      const data = (node as Text).data;
      if (data === '') {
        // only a text binding leaves an empty text node; HTML would lose it,
        // and hydration needs it in place (see @microphi/flux/lib/hydrate)
        return `<!--${EMPTY_TEXT_MARKER}-->`;
      }
      return RAW_TEXT.has(parentTag) ? data : escapeText(data);
    }

    case COMMENT:
      return `<!--${(node as Comment).data}-->`;

    case FRAGMENT:
      return children(node, '', skip);

    case ELEMENT: {
      const element = node as Element;
      const tag = element.localName;

      let attributes = '';
      for (const { name, value, namespaceURI } of Array.from(element.attributes)) {
        // fx-component / fx-id belong to the running element, which sets them again
        if (!skip.has(name) && namespaceURI !== 'fx') {
          attributes += value === '' ? ` ${name}` : ` ${name}="${escapeAttribute(value)}"`;
        }
      }

      if (VOID.has(tag)) {
        return `<${tag}${attributes}>`;
      }

      const shadowRoot = element.shadowRoot;
      const shadow = shadowRoot ? `<template shadowrootmode="${shadowRoot.mode}">${children(shadowRoot, '', skip)}</template>` : '';
      let content = tag === 'template' ? children((element as HTMLTemplateElement).content, '', skip) : children(element, tag, skip);
      // the parser drops a newline right after these opening tags
      if (NEWLINE_EATERS.has(tag) && content.startsWith('\n')) {
        content = `\n${content}`;
      }

      return `<${tag}${attributes}>${shadow}${content}</${tag}>`;
    }

    default:
      return '';
  }
}
