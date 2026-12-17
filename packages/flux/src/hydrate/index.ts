import { FluxError } from '../lib/errors';
import { Claim, Hydrator, ServerRows, hydration } from '../lib/render/hydration';
import { BindingPlan, Path, TemplatePlan } from '../lib/render/template-compiler';
import { BRANCH_MARKER, EMPTY_TEXT_MARKER, ROW_MARKER, rowKey } from './markers';

/**
 * Opt-in hydration: prerendered components adopt the server's DOM instead of
 * replacing it, so nodes keep their identity (running CSS animations, focus,
 * scroll, loaded images). Call `enableHydration()` once, before the app
 * starts; without it a prerendered component swaps its content in one step.
 *
 * Matching is structural: the server markup must have the plan's nodes in the
 * plan's order. A component whose markup does not match is rendered again
 * (FLUX017); an fx-for row or fx-if branch that does not match, or that the
 * client renders differently, is replaced on its own. Nothing is claimed
 * half-way: a view either adopts all of its nodes or none.
 */
export function enableHydration(): void {
  hydration.hydrator = hydrator;
}

const ELEMENT = 1;
const TEXT = 3;
const COMMENT = 8;

/** elements whose content a binding owns, or the compiler never looked into */
const OPAQUE_PROPERTIES = new Set(['innerhtml', 'textcontent', 'innertext']);
const OPAQUE_TAGS = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE']);

interface PlanIndex {
  /** each binding's plan node */
  readonly targets: Node[];
  /** fx-for / fx-if / fx-let anchors, to their binding index */
  readonly blocks: Map<Node, number>;
  /** text nodes a binding fills */
  readonly texts: Set<Node>;
  /** elements whose children are not matched */
  readonly opaque: Set<Node>;
}

const indexes = new WeakMap<TemplatePlan, PlanIndex>();

function resolvePath(root: Node, path: Path): Node {
  let node = root;
  for (const index of path) {
    node = node.childNodes[index];
  }
  return node;
}

function indexOf(plan: TemplatePlan): PlanIndex {
  let index = indexes.get(plan);
  if (!index) {
    const targets = plan.bindings.map((binding) => resolvePath(plan.fragment, binding.path));
    index = { targets, blocks: new Map(), texts: new Set(), opaque: new Set() };
    plan.bindings.forEach((binding, i) => {
      if (binding.kind === 'for' || binding.kind === 'if' || binding.kind === 'let') {
        index!.blocks.set(targets[i], i);
      } else if (binding.kind === 'text') {
        index!.texts.add(targets[i]);
      } else if (binding.kind === 'prop' && OPAQUE_PROPERTIES.has(binding.name.toLowerCase())) {
        index!.opaque.add(targets[i]);
      }
    });
    indexes.set(plan, index);
  }
  return index;
}

interface Matching {
  readonly index: PlanIndex;
  readonly nodes: Map<Node, Node>;
  readonly content: Map<number, Node[]>;
  /** `<!--fx-t-->` comments standing for an empty text binding, to turn back into text */
  readonly emptyTexts: [Node, Comment][];
}

/** matches plan siblings against server siblings, recursively; false on the first difference */
function match(plan: ArrayLike<Node>, server: ArrayLike<Node>, matching: Matching): boolean {
  const { index, nodes } = matching;
  let s = 0;

  for (let p = 0; p < plan.length; p++) {
    const planNode = plan[p];
    const block = index.blocks.get(planNode);

    if (block !== undefined) {
      // what the block rendered runs up to the server's copy of its anchor;
      // rows and branches hold only other kinds of comments at this level
      const start = s;
      const anchor = (planNode as Comment).data;
      while (s < server.length && !(server[s].nodeType === COMMENT && (server[s] as Comment).data === anchor)) {
        s++;
      }
      if (s === server.length) {
        return false;
      }
      matching.content.set(block, Array.from(server).slice(start, s));
      nodes.set(planNode, server[s++]);
      continue;
    }

    const node = server[s++];
    if (!node) {
      return false;
    }

    if (planNode.nodeType === TEXT && index.texts.has(planNode)) {
      // an empty text does not survive HTML: the server wrote a marker instead
      if (node.nodeType === COMMENT && (node as Comment).data === EMPTY_TEXT_MARKER) {
        matching.emptyTexts.push([planNode, node as Comment]);
        continue;
      }
      if (node.nodeType !== TEXT) {
        return false;
      }
    } else if (planNode.nodeType === TEXT) {
      if (node.nodeType !== TEXT || (node as Text).data !== (planNode as Text).data) {
        return false;
      }
    } else if (planNode.nodeType === ELEMENT) {
      const element = planNode as Element;
      if (node.nodeType !== ELEMENT || (node as Element).localName !== element.localName) {
        return false;
      }
      // a custom element left empty in the template owns the light DOM it has at
      // run time (a <router-outlet>'s page, a widget rendering into itself)
      const ownsChildren = element.localName.includes('-') && element.childNodes.length === 0;
      if (!index.opaque.has(planNode) && !OPAQUE_TAGS.has(element.tagName) && !ownsChildren && !match(element.childNodes, node.childNodes, matching)) {
        return false;
      }
    } else if (node.nodeType !== planNode.nodeType) {
      return false;
    }

    nodes.set(planNode, node);
  }

  return s === server.length;
}

function claim(plan: TemplatePlan, server: Node[], selector?: string): Claim | null {
  const index = indexOf(plan);
  const matching: Matching = { index, nodes: new Map(), content: new Map(), emptyTexts: [] };

  if (!match(plan.fragment.childNodes, server, matching)) {
    if (selector) {
      console.warn(new FluxError('FLUX017', `<${selector}>'s prerendered markup does not match its template, so it was rendered again instead of hydrated; prerender with the same build of the component as the client runs.`));
    }
    return null;
  }

  // the match is complete: only now touch the DOM
  for (const [planNode, marker] of matching.emptyTexts) {
    const text = document.createTextNode('');
    marker.replaceWith(text);
    matching.nodes.set(planNode, text);
  }

  return {
    targets: index.targets.map((target) => matching.nodes.get(target)!),
    topLevel: Array.from(plan.fragment.childNodes, (node) => matching.nodes.get(node)!),
    content: matching.content,
  };
}

const normalizer = () => document.createElement('template');

function shows(binding: BindingPlan, node: Node, value: unknown): boolean {
  const element = node as HTMLElement;

  switch (binding.kind) {
    case 'text':
      return (node as Text).data === (value == null ? '' : String(value));

    case 'attr': {
      const single = binding.parts.length === 1 && typeof binding.parts[0] !== 'string';
      if (single && (value == null || value === false)) {
        return !element.hasAttribute(binding.name);
      }
      return element.getAttribute(binding.name) === (value === true ? '' : String(value));
    }

    case 'class':
      return element.classList.contains(binding.name) === !!value;

    case 'style':
      return element.style.getPropertyValue(binding.name) === (value == null || value === false ? '' : String(value));

    case 'prop': {
      // re-setting the same markup would replace every node inside (and restart their animations)
      if (binding.name.toLowerCase() === 'innerhtml') {
        const template = normalizer();
        template.innerHTML = value == null ? '' : String(value);
        return template.innerHTML === element.innerHTML;
      }
      // every other property (a child's @Input, an input's value) is applied: HTML does not carry it
      return false;
    }

    default:
      return false;
  }
}

function rows(content: Node[]): ServerRows {
  const result: ServerRows = new Map();
  // nodes before the first marker (a server without markers) belong to no key: never claimed
  let current: Node[] = [];
  result.set('', current);

  for (const node of content) {
    const data = node.nodeType === COMMENT ? (node as Comment).data : '';
    if (data.startsWith(ROW_MARKER)) {
      current = [];
      result.set(data.slice(ROW_MARKER.length), current);
      node.parentNode?.removeChild(node);
    } else {
      current.push(node);
    }
  }

  return result;
}

function row(server: ServerRows, plan: TemplatePlan, key: unknown, index: number): Claim | null {
  const id = rowKey(key, index);
  const nodes = server.get(id);
  const claimed = nodes ? claim(plan, nodes) : null;
  if (claimed) {
    server.delete(id);
  }
  return claimed;
}

function branch(content: Node[]): { branch: string | null; nodes: Node[] } {
  const [first, ...rest] = content;
  const data = first?.nodeType === COMMENT ? (first as Comment).data : '';
  if (data.startsWith(BRANCH_MARKER)) {
    first.parentNode?.removeChild(first);
    return { branch: data.slice(BRANCH_MARKER.length), nodes: rest };
  }
  return { branch: null, nodes: content };
}

const hydrator: Hydrator = { claim, shows, rows, row, branch };
