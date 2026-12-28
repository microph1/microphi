/**
 * Consent (`@microphi/countly-web/consent`). Installing it means consent is
 * required: every feature starts opted out, and the gate at interceptor order
 * 0 drops any event or request whose gate is not opted in.
 *
 * A change queues a `consent=` request with the state of every reference
 * feature, debounced by 1 s. The choice is stored, so it holds across reloads
 * and tabs that load after it.
 */

import { Feature, type Countly } from '../index.js';
import type { DeviceIdChange } from '../types.js';

/** The reference's consent features, alphabetical. */
export const CONSENT_FEATURES = [
  'apm',
  'attribution',
  'clicks',
  'content',
  'crashes',
  'events',
  'feedback',
  'forms',
  'location',
  'push',
  'remote-config',
  'scrolls',
  'sessions',
  'star-rating',
  'users',
  'views',
] as const;

export type ConsentFeature = (typeof CONSENT_FEATURES)[number];

const DEBOUNCE_MS = 1000;

export class Consent extends Feature {
  static override readonly id = 'consent';

  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(core: Countly, options?: undefined) {
    super(core, options);
    const allowed = (gate: string) => gate === '' || this.read().has(gate);
    this.intercept(
      {
        event: (e, { gate }) => (allowed(gate) ? e : null),
        request: (p, { gate }) => (allowed(gate) ? p : null),
      },
      0,
    );
  }

  add(features: ConsentFeature | ConsentFeature[]): void {
    this.update(features, true);
  }

  remove(features: ConsentFeature | ConsentFeature[]): void {
    this.update(features, false);
  }

  has(feature: ConsentFeature): boolean {
    return this.read().has(feature);
  }

  override stop(): void {
    clearTimeout(this.timer);
  }

  // A new person on the device consents again. No request: the server has
  // nothing on the new id to withdraw.
  override deviceIdChanged({ merge }: DeviceIdChange): void {
    if (merge) return;
    clearTimeout(this.timer);
    this.storage.remove('given');
  }

  // Re-read on every check: another tab may have changed it.
  private read(): Set<string> {
    try {
      const v = JSON.parse(this.storage.get('given') ?? '[]');
      return new Set(Array.isArray(v) ? v.filter((f) => typeof f === 'string') : []);
    } catch {
      return new Set();
    }
  }

  private changed(): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      const given = this.read();
      const state = Object.fromEntries(CONSENT_FEATURES.map((f) => [f, given.has(f)]));
      this.enqueue({ consent: JSON.stringify(state) }, '');
    }, DEBOUNCE_MS);
  }

  private update(features: ConsentFeature | ConsentFeature[], on: boolean): void {
    const given = this.read();
    let diff = false;
    for (const f of Array.isArray(features) ? features : [features]) {
      if (!(CONSENT_FEATURES as readonly string[]).includes(f)) {
        this.log.warn(`consent: unknown feature "${f}"`);
        continue;
      }
      if (given.has(f) === on) continue;
      if (on) given.add(f);
      else given.delete(f);
      diff = true;
    }
    if (!diff) return;
    this.storage.set('given', JSON.stringify([...given].sort()));
    this.changed();
  }
}
