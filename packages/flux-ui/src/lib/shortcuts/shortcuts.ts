import { BehaviorSubject } from 'rxjs';

/**
 * A keyboard shortcut, the same shape as @microphi/ngx-shortcuts' (the Angular
 * one): `keys` is a chord (`mod+k`, `shift+n`, `?`, `space`) or a
 * two-key sequence (`g a`); `mod` is ⌘ on a Mac and Ctrl elsewhere.
 */
export interface Shortcut {
  keys: string;
  description: string;
  group: string;
  /** False lets the key through untouched: `space` still scrolls when nothing plays. */
  when?: () => boolean;
  /** Fire from inside a text field too; for chords and Escape, never bare keys. */
  allowInInputs?: boolean;
  action: (event: KeyboardEvent) => void;
}

interface Chord {
  key: string;
  mod: boolean;
  shift: boolean;
  alt: boolean;
}

interface Entry {
  shortcut: Shortcut;
  sequence: Chord[];
}

const SEQUENCE_TIMEOUT_MS = 1000;
// read lazily: the module must import without a browser (prerendering, tests)
const isMac = () => typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);

/** Everything registered, newest last; the `?` overlay lists it. */
export const shortcuts$ = new BehaviorSubject<Shortcut[]>([]);
/** the `?` overlay, drawn by `<fx-shortcuts-help>`: `helpOpen$.next(true)` shows it */
export const helpOpen$ = new BehaviorSubject(false);

let entries: Entry[] = [];
let pending: { chord: Chord; at: number } | undefined;
let listening = false;

/**
 * Registers shortcuts until the returned function is called. Later
 * registrations win over earlier ones for the same keys, so a page's own
 * bindings take over while it is open and the app's come back when it closes.
 */
export function registerShortcuts(list: Shortcut[]): () => void {
  const added = list.map((shortcut) => ({ shortcut, sequence: parse(shortcut.keys) }));
  entries = [...entries, ...added];
  publish();
  listen();
  return () => {
    entries = entries.filter((entry) => !added.includes(entry));
    publish();
  };
}

/** A binding as key caps for the overlay: `['G', 'then', 'A']`, `['⌘', 'K']`. */
export function keyParts(keys: string): string[] {
  return keys.split(' ').flatMap((step, i) => [...(i ? ['then'] : []), ...step.split('+').map((part) => NAMES[part] ?? part.toUpperCase())]);
}

const NAMES: Record<string, string> = {
  get mod() { return isMac() ? '⌘' : 'Ctrl'; },
  shift: 'Shift',
  get alt() { return isMac() ? '⌥' : 'Alt'; },
  space: 'Space',
  escape: 'Esc',
  arrowright: '→',
  arrowleft: '←',
  arrowup: '↑',
  arrowdown: '↓',
};

function publish() {
  shortcuts$.next(entries.map(({ shortcut }) => shortcut));
}

function parse(keys: string): Chord[] {
  return keys.toLowerCase().split(' ').filter(Boolean).map((step) => {
    const parts = step === '+' ? ['+'] : step.split('+');
    const key = parts.pop()!;
    return { key, mod: parts.includes('mod'), shift: parts.includes('shift'), alt: parts.includes('alt') };
  });
}

function chordOf(event: KeyboardEvent): Chord {
  const key = event.key === ' ' ? 'space' : event.key.toLowerCase();
  return { key, mod: isMac() ? event.metaKey : event.ctrlKey, shift: event.shiftKey, alt: event.altKey };
}

/** Shift is part of a symbol (`?`, `/` on some layouts), so it only counts for letters and named keys. */
function matches(want: Chord, got: Chord): boolean {
  if (want.key !== got.key || want.mod !== got.mod || want.alt !== got.alt) return false;
  const symbol = want.key.length === 1 && !/[a-z0-9]/.test(want.key);
  return symbol || want.shift === got.shift;
}

/** The real target, through shadow roots: a field inside a component retargets to its host. */
function typing(event: KeyboardEvent): boolean {
  const target = event.composedPath()[0];
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName);
}

function listen() {
  if (listening) return;
  listening = true;
  document.addEventListener('keydown', onKeydown);
}

function onKeydown(event: KeyboardEvent) {
  if (event.defaultPrevented || event.isComposing || event.repeat && !/^arrow/.test(event.key.toLowerCase())) return;
  const chord = chordOf(event);
  if (['shift', 'control', 'meta', 'alt'].includes(chord.key)) return;
  const inField = typing(event);
  const now = performance.now();

  // The second key of a sequence started within the timeout.
  if (pending && now - pending.at < SEQUENCE_TIMEOUT_MS) {
    const first = pending.chord;
    pending = undefined;
    const hit = find((seq) => seq.length === 2 && matches(seq[0], first) && matches(seq[1], chord), inField);
    if (hit) return fire(hit, event);
  }
  pending = undefined;

  const hit = find((seq) => seq.length === 1 && matches(seq[0], chord), inField);
  if (hit) return fire(hit, event);

  // Could start a sequence: remember it, but let the key through.
  if (!inField && find((seq) => seq.length === 2 && matches(seq[0], chord), false)) {
    pending = { chord, at: now };
  }
}

function find(test: (sequence: Chord[]) => boolean, inField: boolean): Shortcut | undefined {
  for (let i = entries.length - 1; i >= 0; i--) {
    const { shortcut, sequence } = entries[i];
    if (inField && !shortcut.allowInInputs) continue;
    if (!test(sequence)) continue;
    if (shortcut.when && !shortcut.when()) continue;
    return shortcut;
  }
  return undefined;
}

function fire(shortcut: Shortcut, event: KeyboardEvent) {
  event.preventDefault();
  shortcut.action(event);
}
