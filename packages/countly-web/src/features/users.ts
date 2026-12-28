/**
 * User details and custom properties (`@microphi/countly-web/users`). Gate:
 * `users`.
 *
 * `details` sends the standard fields at once as `user_details`. The
 * custom-property operators accumulate per key and `save()` sends them in one
 * `user_details` request. Pending operators are also saved when the page is
 * hidden and before the device id changes, so they are recorded on the right
 * user.
 */

import { Feature } from '../index.js';

const MAX_KEY = 128;
const MAX_VALUE = 256;
const MAX_PICTURE = 4096;
const MAX_SEGMENTS = 100;

type Value = string | number | boolean;

export interface UserDetails {
  name?: string;
  username?: string;
  email?: string;
  organization?: string;
  phone?: string;
  /** URL of the profile picture. */
  picture?: string;
  gender?: string;
  /** Birth year. */
  byear?: number;
  custom?: Record<string, Value | Value[]>;
}

const STRINGS = ['name', 'username', 'email', 'organization', 'phone', 'gender'] as const;

const cut = (v: unknown, max = MAX_VALUE): Value | undefined =>
  typeof v === 'string'
    ? v.slice(0, max)
    : typeof v === 'number' && Number.isFinite(v)
      ? v
      : typeof v === 'boolean'
        ? v
        : undefined;

type Op = '$setOnce' | '$inc' | '$mul' | '$max' | '$min' | '$push' | '$addToSet' | '$pull';
type Pending = Value | Partial<Record<Op, Value | Value[]>>;

export class Users extends Feature {
  static override readonly id = 'users';

  private pending: Record<string, Pending> = {};

  /** Sends the standard fields and any `custom` properties now. */
  details(user: UserDetails): void {
    if (!user || typeof user !== 'object') {
      this.log.warn('users.details: expected an object');
      return;
    }
    const out: Record<string, unknown> = {};
    for (const f of STRINGS) {
      const v = cut(user[f]);
      if (v !== undefined) out[f] = v;
    }
    const picture = cut(user.picture, MAX_PICTURE);
    if (picture !== undefined) out.picture = picture;
    const byear = cut(user.byear);
    if (byear !== undefined) out.byear = byear;
    if (user.custom && typeof user.custom === 'object') {
      const custom: Record<string, Value | Value[]> = {};
      let n = 0;
      for (const [k, v] of Object.entries(user.custom)) {
        if (n >= MAX_SEGMENTS) break;
        const value = Array.isArray(v) ? (v.map((x) => cut(x)).filter((x) => x !== undefined) as Value[]) : cut(v);
        if (value === undefined) continue;
        custom[this.key(k)] = value;
        n++;
      }
      if (n) out.custom = custom;
    }
    this.send(out);
  }

  set(key: string, value: Value): void {
    const name = this.key(key);
    const v = cut(value);
    if (!name || v === undefined) {
      this.log.warn(`users.set: ignored "${String(key)}"`);
      return;
    }
    this.pending[name] = v;
  }

  /** Sets the property only if it has no value yet. */
  setOnce(key: string, value: Value): void {
    this.op(key, '$setOnce', value);
  }

  /** Clears the property (an empty string, not `$unset`). */
  unset(key: string): void {
    const name = this.key(key);
    if (name) this.pending[name] = '';
  }

  increment(key: string): void {
    this.op(key, '$inc', 1);
  }

  incrementBy(key: string, by: number): void {
    this.op(key, '$inc', by);
  }

  multiply(key: string, by: number): void {
    this.op(key, '$mul', by);
  }

  /** Keeps the larger of the stored value and `value`. */
  max(key: string, value: number): void {
    this.op(key, '$max', value);
  }

  min(key: string, value: number): void {
    this.op(key, '$min', value);
  }

  /** Appends to an array property. */
  push(key: string, value: Value): void {
    this.op(key, '$push', value);
  }

  /** Appends unless already present. */
  pushUnique(key: string, value: Value): void {
    this.op(key, '$addToSet', value);
  }

  /** Removes a value from an array property; not truncated, it must match what is stored. */
  pull(key: string, value: Value): void {
    this.op(key, '$pull', value, false);
  }

  /** Sends the pending operators. */
  save(): void {
    if (!Object.keys(this.pending).length) return;
    const custom = this.pending;
    this.pending = {};
    this.send({ custom });
  }

  override pageHidden(): void {
    this.save();
  }

  override deviceIdChanging(): void {
    this.save();
  }

  private key(k: unknown): string {
    return typeof k === 'string' ? k.slice(0, MAX_KEY) : '';
  }

  /** A scalar operator replaces the same one on the key; array operators accumulate. */
  private op(k: string, mod: Op, raw: unknown, truncate = true): void {
    const name = this.key(k);
    const v = truncate ? cut(raw) : cut(raw, Infinity);
    if (!name || v === undefined) {
      this.log.warn(`users: ignored ${mod} on "${String(k)}"`);
      return;
    }
    const current = this.pending[name];
    const ops = (current && typeof current === 'object' ? current : {}) as Partial<Record<Op, Value | Value[]>>;
    if (mod === '$push' || mod === '$addToSet' || mod === '$pull') {
      const list = ops[mod];
      ops[mod] = [...(Array.isArray(list) ? list : []), v];
    } else ops[mod] = v;
    this.pending[name] = ops;
  }

  private send(user: Record<string, unknown>): void {
    // Events recorded before the change go out first.
    this.flush();
    this.enqueue({ user_details: JSON.stringify(user) }, 'users');
  }
}
