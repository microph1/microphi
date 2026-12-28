import { Delivery, type Env } from './delivery.js';
import type { CheckedEntries, Feature, FeatureClass, FeatureEntry } from './feature.js';
import type { CountlyEvent, DeviceIdChange, FeatureStorage, Gate, Interceptor, Logger, Params } from '../types.js';

const SDK_NAME = 'javascript_modular';
const SDK_VERSION = '0.1.0';
const REQUEST_TIMEOUT_MS = 30_000;
const ALIVE_POLL_MS = 5_000;

export interface CountlyConfig<T extends readonly FeatureEntry[] = readonly FeatureEntry[]> {
  /** App key from the Countly dashboard. */
  appKey: string;
  /** Server URL, e.g. `https://countly.example.com`. */
  url: string;
  /** Your own user id instead of a generated one. A stored id wins. */
  deviceId?: string;
  appVersion?: string;
  /** Enables `checksum256` request signing with the app's salt. */
  salt?: string;
  /** Max queued requests per tab before the oldest are dropped (default 1000). */
  queueSize?: number;
  /** Max events per request (default 100). */
  maxEvents?: number;
  /** How long events wait to be batched, in ms (default 500). */
  eventFlushMs?: number;
  debug?: boolean;
  /** The features this build ships: a class, or `[class, options]`. */
  features?: T & CheckedEntries<T>;
}

function makeLog(debug: boolean): Logger {
  return {
    debug: (...a) => debug && console.debug('[Countly]', ...a),
    warn: (...a) => console.warn('[Countly]', ...a),
    error: (...a) => console.error('[Countly]', ...a),
  };
}

/** Why this environment can't run the SDK, or null if it can. */
function unsupported(): string | null {
  if (typeof window === 'undefined' || typeof document === 'undefined') return 'not a browser';
  if (!navigator.locks) return 'Web Locks are unavailable';
  if (!globalThis.crypto?.subtle || !crypto.randomUUID) return 'Web Crypto is unavailable';
  try {
    localStorage.getItem('cly');
  } catch {
    return 'localStorage is unavailable';
  }
  return null;
}

/** Wraps every method of a feature so a feature bug never reaches the page (except those it lists as `unguarded`). */
function guard<F extends object>(feature: F, id: string, log: Logger, skip: readonly string[] = []): F {
  return new Proxy(feature, {
    get(target, key) {
      const value = Reflect.get(target, key, target);
      if (typeof value !== 'function' || key === 'constructor' || skip.includes(String(key))) return value;
      return (...args: unknown[]) => {
        try {
          return value.apply(target, args);
        } catch (err) {
          log.error(`${id}.${String(key)} failed`, err);
          return undefined;
        }
      };
    },
  });
}

/** Features whose `requires` are met, transitively; the rest are reported. */
function resolve(entries: readonly FeatureEntry[], log: Logger): Array<[FeatureClass, unknown]> {
  const list = entries.map((e): [FeatureClass, unknown] => (Array.isArray(e) ? [e[0], e[1]] : [e as FeatureClass, undefined]));
  let kept = list.filter(([cls], i) => {
    if (typeof cls !== 'function' || typeof cls.id !== 'string' || !cls.id) {
      log.error(`features[${i}] is not a Feature class with a static id; skipped`);
      return false;
    }
    const first = list.findIndex(([c]) => c === cls || c?.id === cls.id);
    if (first !== i) {
      log.error(`feature "${cls.id}" is listed twice; the first one is used`);
      return false;
    }
    return true;
  });
  for (let changed = true; changed; ) {
    changed = false;
    const installed = new Set(kept.map(([c]) => c));
    kept = kept.filter(([cls]) => {
      const missing = (cls.requires ?? []).filter((r) => !installed.has(r));
      if (!missing.length) return true;
      log.error(`feature "${cls.id}" requires ${missing.map((m) => `"${m.id}"`).join(', ')}, which is not installed; skipped`);
      changed = true;
      return false;
    });
  }
  return kept;
}

/**
 * The SDK core: device id, storage, request queue with multi-tab delivery, the
 * event pipeline, the interceptor chain and the feature host. Everything an
 * integrator can turn off is a `Feature` imported from its own subpath; the
 * core imports none of them.
 *
 * The constructor is synchronous. Outside a browser, or below the support
 * floor, the instance is inert: features exist and do nothing, and nothing is
 * thrown into the page.
 */
export class Countly<const T extends readonly FeatureEntry[] = []> {
  /** Resolves true once this tab is live; false if the instance is inert. */
  readonly ready: Promise<boolean>;
  /** False when inert: no feature `start()` will run and nothing is sent. */
  readonly live: boolean;
  readonly log: Logger;

  private readonly config: CountlyConfig<T>;
  private readonly app: string;
  private readonly prefix: string;
  private readonly delivery: Delivery;
  private readonly memory = new Map<string, string>();
  private readonly chain: Array<{ i: Interceptor; order: number; seq: number }> = [];
  private readonly signals = new Map<string, Array<() => void>>();
  private readonly raw = new Map<FeatureClass, Feature<unknown>>();
  private readonly guarded = new Map<FeatureClass, Feature<unknown>>();
  private readonly abort = new AbortController();
  private readonly releases: Array<() => void> = [];
  private deviceIdValue = '';
  private deviceIdType = 1;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private poll: ReturnType<typeof setInterval> | undefined;
  private stopped = false;
  private changing: Promise<void> = Promise.resolve();

  constructor(config: CountlyConfig<T>) {
    this.config = config;
    this.log = makeLog(!!config?.debug);
    const reason = unsupported();
    const invalid =
      !config || typeof config.appKey !== 'string' || !config.appKey.trim() || typeof config.url !== 'string' || !config.url.trim();
    this.live = !reason && !invalid;
    if (reason && reason !== 'not a browser') this.log.warn(`inactive: ${reason}`);
    else if (!reason && invalid) this.log.warn('inactive: appKey and url are required');

    this.app = this.live ? config.appKey : '';
    this.prefix = `cly/${this.app}/`;
    const base = this.live ? config.url.trim().replace(/\/+$/, '') : '';
    const app = this.app;

    // Device id: stored, then config, then generated.
    if (this.live) {
      const stored = this.read('id');
      const space = stored?.indexOf(' ') ?? -1;
      if (stored && space > 0 && space < stored.length - 1) {
        this.deviceIdType = Number(stored.slice(0, space));
        this.deviceIdValue = stored.slice(space + 1);
      } else {
        const own = typeof config.deviceId === 'string' ? config.deviceId.trim() : '';
        [this.deviceIdValue, this.deviceIdType] = own ? [own, 0] : [crypto.randomUUID(), 1];
        this.write('id', `${this.deviceIdType} ${this.deviceIdValue}`);
      }
    }

    const uaMetrics = this.live ? JSON.stringify({ _ua: navigator.userAgent }) : '';
    const env: Env = {
      now: () => Date.now(),
      get: (k) => this.read(k),
      set: (k, v) => this.write(k, v),
      remove: (k) => this.drop(k),
      send(body, target) {
        const abort = new AbortController();
        const timeout = setTimeout(() => abort.abort(), REQUEST_TIMEOUT_MS);
        // A queued path comes from storage: only plain paths go out.
        if (target && !/^\/[\w/.-]+$/.test(target.p)) return Promise.resolve({ status: 400, hasResult: false });
        return fetch(target ? base + target.p : base + '/i', {
          method: 'POST',
          // /i: CORS-safelisted, no preflight to the ingestor. Other endpoints take JSON.
          headers: target
            ? { ...target.h, 'Content-Type': 'application/json', 'X-Countly-App-Key': app }
            : { 'Content-Type': 'application/x-www-form-urlencoded' },
          body,
          signal: abort.signal,
          credentials: 'omit',
          // Lets a request started during pagehide complete (64 KB budget).
          keepalive: body.length < 60_000,
        })
          .then(async (res) => {
            if (target) return { status: res.status, hasResult: res.status >= 200 && res.status < 300 };
            let hasResult = false;
            try {
              const json = JSON.parse(await res.text());
              hasResult = !!json && typeof json === 'object' && !!json.result;
            } catch {
              /* not JSON */
            }
            return { status: res.status, hasResult };
          })
          .finally(() => clearTimeout(timeout));
      },
      wake: (at) => {
        clearTimeout(this.timer);
        this.timer = setTimeout(() => this.delivery.tick(), Math.max(0, at - Date.now()));
      },
      random: Math.random,
      log: this.log,
    };
    this.delivery = new Delivery(
      env,
      {
        salt: typeof config?.salt === 'string' ? config.salt : undefined,
        queueSize: Math.max(1, config?.queueSize ?? 1000),
        maxEvents: Math.max(1, config?.maxEvents ?? 100),
        eventFlushMs: config?.eventFlushMs ?? 500,
      },
      () => ({
        app_key: this.app,
        device_id: this.deviceIdValue,
        t: String(this.deviceIdType),
        sdk_name: SDK_NAME,
        sdk_version: SDK_VERSION,
        av: config.appVersion ?? '0.0',
        metrics: uaMetrics,
      }),
    );

    for (const [cls, options] of resolve(config?.features ?? [], this.log)) {
      try {
        const feature = new cls(this as unknown as Countly, options);
        this.raw.set(cls, feature);
        this.guarded.set(cls, guard(feature, cls.id, this.log, cls.unguarded));
      } catch (err) {
        this.log.error(`feature "${cls.id}" failed to construct; skipped`, err);
      }
    }

    let resolveReady!: (ok: boolean) => void;
    this.ready = new Promise<boolean>((r) => (resolveReady = r));
    if (!this.live) resolveReady(false);
    else {
      void this.fire('start');
      this.claimTabId()
        .then((tab) => {
          if (this.stopped) return resolveReady(false);
          this.delivery.setTab(tab);
          const { signal } = this.abort;
          addEventListener(
            'storage',
            (e) => {
              if (e.storageArea !== localStorage || !e.key?.startsWith(this.prefix)) return;
              const key = e.key.slice(this.prefix.length);
              if (key === 'id') this.adoptId(e.newValue);
              else this.delivery.storageChanged(key, e.newValue);
            },
            { signal },
          );
          const hidden = () => {
            void this.fire('pageHidden');
            this.delivery.flush();
          };
          addEventListener('pagehide', hidden, { signal });
          document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && hidden(), { signal });

          // The one sender for this app across tabs, held until the tab dies.
          void navigator.locks.request(`countly-sender:${this.app}`, () => {
            if (this.stopped) return;
            this.delivery.setLeader(true, this.snapshot());
            const check = () =>
              navigator.locks.query().then((state) => {
                const lockPrefix = `countly-tab:${this.app}:`;
                const alive = (state.held ?? [])
                  .map((l) => l.name ?? '')
                  .filter((n) => n.startsWith(lockPrefix))
                  .map((n) => n.slice(lockPrefix.length));
                this.delivery.tabsAlive(alive);
              });
            void check();
            this.poll = setInterval(check, ALIVE_POLL_MS);
            return new Promise<void>((release) => this.releases.push(release));
          });
          resolveReady(true);
        })
        .catch((err) => {
          this.log.error('could not start', err);
          resolveReady(false);
        });
    }
  }

  /** The installed feature, typed. Throws if its class was not in `features`. */
  get<F extends FeatureClass>(feature: F): InstanceType<F> {
    const found = this.guarded.get(feature);
    if (!found) {
      throw new Error(
        `Feature "${feature?.id ?? String(feature)}" is not installed; add it to the features of new Countly({ ... })`,
      );
    }
    return found as InstanceType<F>;
  }

  has(feature: FeatureClass): boolean {
    return this.guarded.has(feature);
  }

  /** The device id, or undefined while inert. */
  deviceId(): string | undefined {
    return this.live ? this.deviceIdValue : undefined;
  }

  /**
   * Switches to your own device id. Requests already queued keep the old id.
   * With `merge`, the server folds the old profile into the new one. Without
   * it, the old user's pending data goes out under the old id first, and
   * features reset (the session ends, consent is cleared). Resolves once the
   * switch is done.
   */
  changeDeviceId(id: string, options?: { merge?: boolean }): Promise<void> {
    return (this.changing = this.changing
      .then(async () => {
        const next = typeof id === 'string' ? id.trim() : '';
        if (!this.live) return;
        if (!next) return this.log.warn('changeDeviceId: an id is required');
        if (next === this.deviceIdValue) return;
        const change: DeviceIdChange = { merge: !!options?.merge };
        // Wrap-up under the old id: hooks first (a session's end), then the events.
        await this.fire('deviceIdChanging', change);
        this.delivery.flush();
        const old = this.deviceIdValue;
        [this.deviceIdValue, this.deviceIdType] = [next, 0];
        this.write('id', `0 ${next}`);
        // Not gated: consent never blocks it. Stamped with the new id.
        if (change.merge) this.enqueue({ old_device_id: old }, '');
        await this.fire('deviceIdChanged', change);
      })
      .catch((err) => this.log.error('changeDeviceId failed', err)));
  }

  /** Batches pending events into the queue now. */
  flush(): void {
    if (this.live && !this.stopped) this.delivery.flush();
  }

  /** Flushes, stops every feature (reverse order) and releases listeners and locks. */
  stop(): void {
    if (this.stopped) return;
    this.flush();
    this.stopped = true;
    for (const feature of [...this.raw.values()].reverse()) {
      try {
        feature.stop();
      } catch (err) {
        this.log.error('feature stop failed', err);
      }
    }
    this.abort.abort();
    clearInterval(this.poll);
    clearTimeout(this.timer);
    for (const release of this.releases) release();
  }

  // ---- for features (through the Feature base class) ----------------------------

  /** @internal */
  storage(id: string): FeatureStorage {
    return {
      get: (k) => this.read(`${id}/${k}`),
      set: (k, v) => this.write(`${id}/${k}`, v),
      remove: (k) => this.drop(`${id}/${k}`),
    };
  }

  /** @internal The config the instance was built with. */
  get settings(): Readonly<CountlyConfig<T>> {
    return this.config;
  }

  /** @internal Queues a request through the interceptor chain; false if dropped. */
  enqueue(params: Params, gate: Gate): boolean {
    if (!this.live || this.stopped) return false;
    const out = this.run<Params>('request', { ...params }, gate);
    if (out) this.delivery.enqueue(out);
    return !!out;
  }

  /** @internal Queues a JSON request to a path of the server; false if dropped (consent, stopped, inert). */
  enqueueJson(path: string, json: unknown, gate: Gate, headers?: Record<string, string>): boolean {
    if (!this.live || this.stopped || !this.allowed(gate)) return false;
    this.delivery.enqueueJson(path, JSON.stringify(json), headers);
    return true;
  }

  /** @internal Records an event through the interceptor chain; false if dropped. */
  addEvent(e: CountlyEvent, gate: Gate): boolean {
    if (!this.live || this.stopped) return false;
    const out = this.run<CountlyEvent>('event', { ...e }, gate);
    if (out) this.delivery.addEvent({ ...out, count: out.count ?? 1 });
    return !!out;
  }

  /** @internal Lower `order` runs first. */
  intercept(i: Interceptor, order: number): void {
    this.chain.push({ i, order, seq: this.chain.length });
    this.chain.sort((a, b) => a.order - b.order || a.seq - b.seq);
  }

  /** @internal */
  on(signal: string, fn: () => void): void {
    this.signals.set(signal, [...(this.signals.get(signal) ?? []), fn]);
  }

  /** @internal */
  emit(signal: string): void {
    for (const fn of this.signals.get(signal) ?? []) {
      try {
        fn();
      } catch (err) {
        this.log.error(`${signal} handler failed`, err);
      }
    }
  }

  /** @internal */
  async exclusive(name: string, fn: () => void | Promise<void>): Promise<void> {
    if (!this.live) return;
    await navigator.locks.request(`countly-${name}:${this.app}`, () => fn());
  }

  /** @internal Whether a write of `gate` would pass the chain now. */
  allowed(gate: Gate): boolean {
    return this.live && this.run<Params>('request', {}, gate) !== null;
  }

  /** @internal */
  now(): number {
    return Date.now();
  }

  // ---- internals ---------------------------------------------------------------

  private read(key: string): string | null {
    if (!this.live) return this.memory.get(key) ?? null;
    try {
      return localStorage.getItem(this.prefix + key);
    } catch {
      return null;
    }
  }

  private write(key: string, value: string): void {
    if (!this.live) return void this.memory.set(key, value);
    try {
      localStorage.setItem(this.prefix + key, value);
    } catch (err) {
      this.log.warn('could not persist', key, err);
    }
  }

  private drop(key: string): void {
    if (!this.live) return void this.memory.delete(key);
    try {
      localStorage.removeItem(this.prefix + key);
    } catch {
      /* nothing to undo */
    }
  }

  private snapshot(): Array<[string, string]> {
    const out: Array<[string, string]> = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      const value = key?.startsWith(this.prefix) ? localStorage.getItem(key) : null;
      if (key && value !== null) out.push([key.slice(this.prefix.length), value]);
    }
    return out;
  }

  private run<V extends Params | CountlyEvent>(kind: 'event' | 'request', value: V, gate: Gate): V | null {
    let v: V | null = value;
    for (const { i } of this.chain) {
      const fn = i[kind] as ((x: V, ctx: { gate: Gate }) => V | null) | undefined;
      if (!fn) continue;
      try {
        v = fn(v, { gate });
      } catch (err) {
        // Fail closed: an interceptor that breaks may be the consent gate.
        this.log.error('interceptor failed; dropped', err);
        return null;
      }
      if (v === null) return null;
    }
    return v;
  }

  /** Calls a lifecycle method on every feature; resolves when the promises they returned settle. */
  private fire(method: 'start' | 'pageHidden' | 'deviceIdChanging' | 'deviceIdChanged', ...args: [] | [DeviceIdChange]): Promise<unknown> {
    const pending: unknown[] = [];
    for (const feature of this.raw.values()) {
      try {
        const call = feature[method] as (...a: unknown[]) => unknown;
        pending.push(Promise.resolve(call.apply(feature, args)).catch((err: unknown) => this.log.error(`${method} failed`, err)));
      } catch (err) {
        this.log.error(`${method} failed`, err);
      }
    }
    return Promise.all(pending);
  }

  /** Another tab changed the id: this tab's batched events go out under the old one first. */
  private adoptId(stored: string | null): void {
    const space = stored?.indexOf(' ') ?? -1;
    if (!stored || space < 1) return;
    const id = stored.slice(space + 1);
    if (!id || id === this.deviceIdValue) return;
    this.delivery.flush();
    this.deviceIdType = Number(stored.slice(0, space));
    this.deviceIdValue = id;
    this.log.debug('device id changed in another tab');
  }

  /**
   * A per-tab id that survives reloads (sessionStorage) but not tab
   * duplication: a duplicated tab copies sessionStorage, so the id is kept only
   * if this tab can take its lock. The lock, held for the tab's lifetime, tells
   * the sender which tabs are alive.
   */
  private async claimTabId(): Promise<string> {
    const storeKey = `cly/${this.app}/tab`;
    let id: string | null = null;
    try {
      id = sessionStorage.getItem(storeKey);
    } catch {
      /* no sessionStorage: a fresh id per load */
    }
    for (;;) {
      const candidate = id || crypto.randomUUID().slice(0, 8);
      const mine = await new Promise<boolean>((resolve) => {
        void navigator.locks.request(`countly-tab:${this.app}:${candidate}`, { ifAvailable: true }, (lock) => {
          resolve(!!lock);
          return lock ? new Promise<void>((release) => this.releases.push(release)) : undefined;
        });
      });
      if (mine) {
        try {
          sessionStorage.setItem(storeKey, candidate);
        } catch {
          /* see above */
        }
        return candidate;
      }
      id = null;
    }
  }
}
