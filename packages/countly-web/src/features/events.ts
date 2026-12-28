/**
 * Custom events (`@microphi/countly-web/events`). Gate: `events`.
 *
 * Validation and truncation follow the reference's `truncateObject`: keys 128
 * chars, string values 256, at most `maxSegments` (100) segments; values that
 * are not primitives (or arrays of them) are dropped.
 */

import { Feature } from '../index.js';
import type { CountlyEvent, SegmentValue } from '../types.js';

const MAX_KEY = 128;
const MAX_VALUE = 256;

export interface EventsOptions {
  /** Segments kept per event (default 100). */
  maxSegments?: number;
}

function primitive(v: unknown): string | number | boolean | undefined {
  if (typeof v === 'string') return v.slice(0, MAX_VALUE);
  if (typeof v === 'number') return Number.isFinite(v) ? v : undefined;
  if (typeof v === 'boolean') return v;
  return undefined;
}

const finite = (n: unknown) => (typeof n === 'number' && Number.isFinite(n) ? n : undefined);

export class Events extends Feature<EventsOptions> {
  static override readonly id = 'events';

  private readonly timed = new Map<string, number>();

  add(e: CountlyEvent): void {
    const key = typeof e?.key === 'string' ? e.key.trim().slice(0, MAX_KEY) : '';
    if (!key) {
      this.log.warn('events.add: key is required, event ignored');
      return;
    }
    // Copied now, so later mutation of the caller's object is not recorded.
    const out: CountlyEvent = { key, count: finite(e.count) ?? 1 };
    const sum = finite(e.sum);
    const dur = finite(e.dur);
    const seg = this.segmentation(e.segmentation);
    if (sum !== undefined) out.sum = sum;
    if (dur !== undefined) out.dur = dur;
    if (seg) out.segmentation = seg;
    this.addEvent(out, 'events');
  }

  /** Starts timing `key`; `timeEnd(key)` records it with `dur` in seconds. */
  time(key: string): void {
    if (this.timed.has(key)) this.log.warn(`events.time: "${key}" is already being timed`);
    else this.timed.set(key, this.now());
  }

  timeEnd(key: string, event?: Omit<CountlyEvent, 'key' | 'dur'>): void {
    const began = this.timed.get(key);
    if (began === undefined) {
      this.log.warn(`events.timeEnd: "${key}" was not started`);
      return;
    }
    this.timed.delete(key);
    this.add({ ...event, key, dur: Math.round((this.now() - began) / 1000) });
  }

  private segmentation(seg: unknown): Record<string, SegmentValue> | undefined {
    if (!seg || typeof seg !== 'object' || Array.isArray(seg)) return undefined;
    const max = this.options.maxSegments ?? 100;
    const out: Record<string, SegmentValue> = {};
    let n = 0;
    for (const [k, v] of Object.entries(seg)) {
      if (n >= max) break;
      const value = Array.isArray(v)
        ? (v.map(primitive).filter((x) => x !== undefined) as Array<string | number | boolean>)
        : primitive(v);
      if (value === undefined) continue;
      out[k.slice(0, MAX_KEY)] = value;
      n++;
    }
    return n ? out : undefined;
  }
}
