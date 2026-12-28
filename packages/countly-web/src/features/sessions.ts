/**
 * Sessions (`@microphi/countly-web/sessions`). Gate: `sessions`.
 *
 * One session is shared by every tab of the app, as with the reference's
 * session cookie: a reload or a new tab within `cookieTimeout` continues it.
 * Its state lives in this feature's storage:
 *
 *   d  active time not yet reported (ms)
 *   a  when some tab last accounted for active time
 *   e  expiry: with no active tab until then, the next one starts a new session
 *
 * Every tab whose page is active (visible, focused, input within
 * `inactivity`) accounts the time since `a` once per tick, under a cross-tab
 * lock, so two active windows never count the same second twice. Hidden,
 * blurred or idle time is not counted.
 */

import { Feature } from '../index.js';
import type { DeviceIdChange } from '../types.js';

export interface SessionsOptions {
  /** Start a session on load (default true). Otherwise call `begin()`. */
  auto?: boolean;
  /** Seconds between `session_duration` reports (default 60). */
  sessionUpdate?: number;
  /** Minutes a session survives with no active tab (default 30). */
  cookieTimeout?: number;
  /** Minutes without input before the page counts as idle (default 20). */
  inactivity?: number;
  /** Extra or overriding device metrics for `begin_session`. */
  metrics?: Record<string, string | number>;
}

interface State {
  d: number;
  a: number;
  e: number;
  /** Session id: other features (Otel) read it from this storage, never from the class. */
  i?: string;
}

const TICK_MS = 1000;

export class Sessions extends Feature<SessionsOptions> {
  static override readonly id = 'sessions';

  private started = false;
  private running = false;
  private lastInput = 0;
  private resume = false;
  private interval: ReturnType<typeof setInterval> | undefined;
  private abort: AbortController | undefined;

  private get updateMs() {
    return (this.options.sessionUpdate ?? 60) * 1000;
  }
  private get timeoutMs() {
    return (this.options.cookieTimeout ?? 30) * 60_000;
  }
  private get idleMs() {
    return (this.options.inactivity ?? 20) * 60_000;
  }

  begin(): void {
    this.started = true;
    this.tick();
  }

  end(): void {
    void this.finish();
  }

  override start(): void {
    this.running = true;
    this.lastInput = this.now();
    this.abort = new AbortController();
    const { signal } = this.abort;
    const input = () => {
      const wasIdle = this.now() - this.lastInput >= this.idleMs;
      this.lastInput = this.now();
      if (wasIdle) this.tick();
    };
    for (const type of ['mousemove', 'click', 'keydown', 'scroll'] as const) {
      addEventListener(type, input, { passive: true, capture: true, signal });
    }
    // Time up to a change to inactive is still counted.
    addEventListener('blur', () => this.settle(), { signal });
    document.addEventListener(
      'visibilitychange',
      () => {
        if (document.visibilityState === 'hidden') this.settle();
        else this.tick();
      },
      { signal },
    );
    this.interval = setInterval(() => this.tick(), TICK_MS);
    if (this.options.auto ?? true) {
      this.started = true;
      this.tick();
    }
  }

  override stop(): void {
    this.running = false;
    this.abort?.abort();
    clearInterval(this.interval);
  }

  // Leaving: report what is pending now; the session itself survives the
  // unload for `cookieTimeout`, so a reload continues it.
  override pageHidden(): void {
    const s = this.readState();
    if (!s || s.e <= this.now()) return;
    this.account(s, this.now(), true);
    this.writeState(s);
  }

  // A new person on the device: the old session ends under the old id, and a
  // running session begins again under the new one.
  override deviceIdChanging({ merge }: DeviceIdChange): Promise<void> | void {
    if (merge) return;
    this.resume = this.started;
    return this.finish();
  }

  override deviceIdChanged({ merge }: DeviceIdChange): void {
    if (merge || !this.resume) return;
    this.started = true;
    this.tick();
  }

  private readState(): State | null {
    try {
      const s = JSON.parse(this.storage.get('state') ?? 'null');
      return s && typeof s.d === 'number' && typeof s.a === 'number' && typeof s.e === 'number' ? s : null;
    } catch {
      return null;
    }
  }

  private writeState(s: State): void {
    this.storage.set('state', JSON.stringify(s));
  }

  private active(): boolean {
    return (
      this.running &&
      document.visibilityState === 'visible' &&
      document.hasFocus() &&
      this.now() - this.lastInput < this.idleMs
    );
  }

  private settle(): void {
    const s = this.readState();
    if (s && s.e > this.now()) {
      this.account(s, this.now(), false);
      this.writeState(s);
    }
  }

  /** Adds this tab's active time and reports it once a full period is due. */
  private account(s: State, now: number, reportAll: boolean): void {
    // A gap with no active tab (all hidden, machine asleep) is not counted.
    s.d += Math.max(0, Math.min(now - s.a, 2 * TICK_MS));
    s.a = now;
    s.e = now + this.timeoutMs;
    if (s.d >= (reportAll ? 1000 : this.updateMs)) {
      const secs = Math.floor(s.d / 1000);
      if (this.enqueue({ session_duration: String(secs) }, 'sessions')) s.d -= secs * 1000;
    }
  }

  private step(wasActive: boolean): void {
    const now = this.now();
    const s = this.readState();
    if (!s || s.e <= now) {
      if (!this.started) return;
      const begun = this.enqueue({ begin_session: '1', metrics: JSON.stringify(this.metrics()) }, 'sessions');
      if (begun) {
        this.writeState({ d: 0, a: now, e: now + this.timeoutMs, i: crypto.randomUUID() });
        this.emit('sessionBegan');
      }
      return;
    }
    if (!wasActive) return;
    this.account(s, now, false);
    this.writeState(s);
  }

  private tick(): void {
    const wasActive = this.active();
    void this.exclusive('session', () => this.step(wasActive));
  }

  private finish(): Promise<void> {
    this.started = false;
    return this.exclusive('session', () => {
      const now = this.now();
      const s = this.readState();
      if (!s || s.e <= now) {
        this.log.debug('sessions.end: no session in progress');
        return;
      }
      if (this.active()) this.account(s, now, false);
      // Events recorded in the session go out before its end.
      this.flush();
      const ended = this.enqueue({ end_session: '1', session_duration: String(Math.floor(s.d / 1000)) }, 'sessions');
      if (ended) this.storage.remove('state');
    });
  }

  /** Device metrics for `begin_session` (reference `_getMetrics`). */
  private metrics(): Record<string, string | number> {
    const ua = navigator.userAgent;
    const m: Record<string, string | number> = {
      _app_version: this.core.settings.appVersion ?? '0.0',
      _ua: ua,
      _resolution: `${screen.width}x${screen.height}`,
      _density: devicePixelRatio,
      _locale: navigator.language,
      _device_type: /iPad|Tablet/i.test(ua) ? 'tablet' : /Mobi|Android/i.test(ua) ? 'mobile' : 'desktop',
    };
    const safari = /Version\/([\d.]+).*Safari/.exec(ua);
    const browser =
      /(Edg)\/([\d.]+)/.exec(ua) ??
      /(OPR)\/([\d.]+)/.exec(ua) ??
      /(Chrome)\/([\d.]+)/.exec(ua) ??
      /(Firefox)\/([\d.]+)/.exec(ua) ??
      (safari && [safari[0], 'Safari', safari[1]]);
    if (browser) {
      m._browser = ({ Edg: 'Edge', OPR: 'Opera' } as Record<string, string>)[browser[1]] ?? browser[1];
      m._browser_version = browser[2];
    }
    const os = (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData?.platform;
    if (os) m._os = os;
    return { ...m, ...this.options.metrics };
  }
}
