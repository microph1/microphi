/**
 * Page views (`@microphi/countly-web/views`). Gate: `views`.
 *
 * A view is a `[CLY]_view` event; its duration is a second `[CLY]_view` event
 * with the same `id` and `dur`. Only time the page is visible counts. Leaving
 * the page reports what is pending, and the clock restarts when the page is
 * visible again, so one view can report its duration in several parts; the
 * server adds them up.
 *
 * `start: 1` marks the first view of a visit: no view in any tab for
 * `visitTimeout` minutes, or the first view after sessions emitted
 * `sessionBegan`. Emits `viewChanged` when a view replaces another, before the
 * new view's event.
 */

import { Feature, type Countly } from '../index.js';
import type { SegmentValue } from '../types.js';

const MAX_KEY = 128;
const MAX_VALUE = 256;
const MAX_SEGMENTS = 100;
const VIEW = '[CLY]_view';

export interface ViewsOptions {
  /** Track the page at start and on every history change to another path. Default false. */
  auto?: boolean;
  /** Add `domain` to view segments (default true). */
  trackDomains?: boolean;
  /** Minutes without a view after which the next one starts a visit (default 30). */
  visitTimeout?: number;
  /**
   * The `view` segment (the page path) sent with each view: default
   * `location.pathname`. Return a scrubbed path (ids replaced by a pattern),
   * or `false` to leave the segment out.
   */
  path?: (location: Location) => string | false;
}

interface Current {
  name: string;
  /** The page path when it was tracked: auto tracking compares against it. */
  path: string;
  id: string;
  /** Visible time not yet reported (ms). */
  pending: number;
  /** Since when the page has been visible, or null while hidden. */
  since: number | null;
}

export class Views extends Feature<ViewsOptions> {
  static override readonly id = 'views';

  private current: Current | null = null;
  private sessionBegan = false;
  private abort: AbortController | undefined;
  private restore: Array<() => void> = [];

  constructor(core: Countly, options?: ViewsOptions) {
    super(core, options);
    this.on('sessionBegan', () => {
      this.sessionBegan = true;
    });
  }

  /** Records a view; `name` defaults to the page path. Ends the previous view. */
  track(name?: string, segments?: Record<string, SegmentValue>): void {
    const page = (typeof name === 'string' ? name : location.pathname).slice(0, MAX_KEY);
    if (!page) {
      this.log.warn('views.track: a view needs a name');
      return;
    }
    this.report(0);
    // Lets per-view features wrap up the view that is ending.
    if (this.current) this.emit('viewChanged');
    const now = this.now();
    const last = Number(this.storage.get('last') ?? 0);
    const seg: Record<string, SegmentValue> = {};
    let n = 0;
    if (segments && typeof segments === 'object') {
      for (const [k, v] of Object.entries(segments)) {
        if (n >= MAX_SEGMENTS) break;
        if (typeof v !== 'string' && typeof v !== 'number' && typeof v !== 'boolean') continue;
        seg[k.slice(0, MAX_KEY)] = typeof v === 'string' ? v.slice(0, MAX_VALUE) : v;
        n++;
      }
    }
    // Built-ins win over the caller's segments.
    Object.assign(seg, { name: page, visit: 1 });
    const path = this.options.path ? this.options.path(location) : location.pathname;
    if (path === false) delete seg.view;
    else seg.view = path.slice(0, MAX_VALUE);
    if (this.options.trackDomains ?? true) seg.domain = location.hostname;
    if (this.sessionBegan || now - last > (this.options.visitTimeout ?? 30) * 60_000) seg.start = 1;
    const referrer = document.referrer;
    try {
      if (referrer && new URL(referrer).hostname !== location.hostname) seg.referrer = referrer.slice(0, MAX_VALUE);
    } catch {
      /* not a URL */
    }
    const id = this.newId();
    const sent = this.addEvent(
      { key: VIEW, segmentation: seg, id, ...(this.current && { pvid: this.current.id }) },
      'views',
    );
    if (sent) {
      this.sessionBegan = false;
      this.storage.set('last', String(now));
    }
    // Tracked even when dropped, so the next view still ends this one.
    this.current = { name: page, path: location.pathname, id, pending: 0, since: this.visible() ? now : null };
  }

  override start(): void {
    this.abort = new AbortController();
    const { signal } = this.abort;
    document.addEventListener(
      'visibilitychange',
      () => {
        if (this.visible() && this.current && this.current.since === null) this.current.since = this.now();
      },
      { signal },
    );
    if (!this.options.auto) return;
    // Runs inside the page's own history calls: it must never throw there.
    const changed = () => {
      try {
        if (location.pathname !== this.current?.path) this.track();
      } catch (err) {
        this.log.error('views: tracking a history change failed', err);
      }
    };
    for (const method of ['pushState', 'replaceState'] as const) {
      const original = history[method];
      history[method] = function (this: History, ...args: Parameters<History['pushState']>) {
        const out = original.apply(this, args);
        changed();
        return out;
      };
      this.restore.push(() => {
        history[method] = original;
      });
    }
    addEventListener('popstate', changed, { signal });
    this.track();
  }

  override stop(): void {
    this.abort?.abort();
    for (const undo of this.restore.splice(0)) undo();
  }

  override pageHidden(): void {
    this.report(0);
    // A view counts as seen while it is on screen, in any tab.
    if (this.current) this.storage.set('last', String(this.now()));
  }

  override deviceIdChanging(): void {
    this.report(0);
  }

  private visible(): boolean {
    return document.visibilityState === 'visible';
  }

  private newId(): string {
    return (
      Math.floor(Math.random() * 0x1_0000_0000)
        .toString(16)
        .padStart(8, '0') + this.now()
    );
  }

  /** Sends the current view's visible time not yet reported. */
  private report(minMs: number): void {
    const cur = this.current;
    if (!cur) return;
    const now = this.now();
    if (cur.since !== null) {
      cur.pending += now - cur.since;
      cur.since = this.visible() ? now : null;
    }
    const secs = Math.floor(cur.pending / 1000);
    if (cur.pending < minMs || secs < 1) return;
    cur.pending -= secs * 1000;
    this.addEvent({ key: VIEW, dur: secs, segmentation: { name: cur.name }, id: cur.id }, 'views');
  }
}
