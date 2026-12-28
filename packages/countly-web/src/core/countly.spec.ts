import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Countly, Feature } from '../index.js';
import { Consent } from '../features/consent.js';
import { Events } from '../features/events.js';
import { Sessions } from '../features/sessions.js';
import { installBrowser } from '../testing/fake-browser.js';

const cfg = { appKey: 'APP', url: 'https://countly.test/', eventFlushMs: 100 };

beforeEach(() => {
  vi.useFakeTimers({ now: 1_796_949_000_000 });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** A feature that records through the core, for testing the chain. */
class Probe extends Feature {
  static override readonly id = 'probe';
  send(gate: string): boolean {
    return this.addEvent({ key: `probe_${gate}` }, gate);
  }
}

class Needy extends Feature {
  static override readonly id = 'needy';
  static override readonly requires = [Sessions];
}

class Broken extends Feature {
  static override readonly id = 'broken';
  constructor(...args: ConstructorParameters<typeof Feature<undefined>>) {
    super(...args);
    throw new Error('boom');
  }
}

class Throwing extends Feature {
  static override readonly id = 'throwing';
  go(): void {
    throw new Error('bang');
  }
}

class Tagger extends Feature {
  static override readonly id = 'tagger';
  constructor(...args: ConstructorParameters<typeof Feature<undefined>>) {
    super(...args);
    this.intercept({ event: (e) => (e.key === 'secret' ? null : e) }, 20);
    this.intercept({ event: (e) => ({ ...e, segmentation: { tagged: 'yes' } }) }, 5);
  }
}

describe('Countly', () => {
  it('get() returns the typed instance; writes go through the queue', async () => {
    const b = installBrowser();
    const c = new Countly({ ...cfg, features: [Events] });
    expect(await c.ready).toBe(true);
    expect(c.get(Events)).toBeInstanceOf(Events);
    c.get(Events).add({ key: 'buy', count: 2, sum: 9.5, segmentation: { plan: 'pro' } });
    await vi.advanceTimersByTimeAsync(200);
    expect(b.events()).toMatchObject([{ key: 'buy', count: 2, sum: 9.5, segmentation: { plan: 'pro' } }]);
    expect(b.sent[0].params).toMatchObject({ app_key: 'APP', sdk_name: 'javascript_modular' });
    expect(c.deviceId()).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('passes [Class, options] to the feature and rejects options of another class in types', () => {
    installBrowser();
    const c = new Countly({ ...cfg, features: [[Events, { maxSegments: 1 }], Consent] });
    expect(c.has(Events)).toBe(true);
    expect(c.has(Sessions)).toBe(false);
    // @ts-expect-error Events does not take sessionUpdate
    new Countly({ ...cfg, features: [[Events, { sessionUpdate: 1 }]] });
    // @ts-expect-error not a feature class
    new Countly({ ...cfg, features: [class {}] });
  });

  it('get() of a feature that is not installed throws a message naming it', () => {
    installBrowser();
    const c = new Countly(cfg);
    expect(() => c.get(Events)).toThrow(/Feature "events" is not installed/);
  });

  it('skips a feature whose requirement is missing and logs one error', () => {
    installBrowser();
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const c = new Countly({ ...cfg, features: [Needy, Events] });
    expect(c.has(Needy)).toBe(false);
    expect(c.has(Events)).toBe(true);
    expect(error).toHaveBeenCalledTimes(1);
    expect(String(error.mock.calls[0][1])).toContain('"needy" requires "sessions"');
  });

  it('starts a feature whose requirement is installed', () => {
    installBrowser();
    const c = new Countly({ ...cfg, features: [Needy, Sessions] });
    expect(c.has(Needy)).toBe(true);
  });

  it('skips transitively and listing a feature twice keeps the first', () => {
    installBrowser();
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    class A extends Feature {
      static override readonly id = 'a';
      static override readonly requires = [Sessions];
    }
    class B extends Feature {
      static override readonly id = 'b';
      static override readonly requires = [A];
    }
    const c = new Countly({ ...cfg, features: [A, B, Events, [Events, { maxSegments: 1 }]] });
    expect(c.has(A) || c.has(B)).toBe(false);
    expect(error.mock.calls.map((x) => String(x[1])).some((m) => m.includes('listed twice'))).toBe(true);
  });

  it('a feature that throws in its constructor or its API never reaches the page', async () => {
    installBrowser();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const c = new Countly({ ...cfg, features: [Broken, Throwing, Events] });
    expect(await c.ready).toBe(true);
    expect(c.has(Broken)).toBe(false);
    expect(() => c.get(Throwing).go()).not.toThrow();
    expect(c.has(Events)).toBe(true);
  });

  it('runs interceptors by order: modify, then drop', async () => {
    const b = installBrowser();
    const c = new Countly({ ...cfg, features: [Tagger, Probe] });
    await c.ready;
    expect(c.get(Probe).send('x')).toBe(true);
    const dropped = new Countly({ ...cfg, features: [Tagger, Events] });
    dropped.get(Events).add({ key: 'secret' });
    await vi.advanceTimersByTimeAsync(200);
    expect(b.events().map((e) => [e.key, e.segmentation])).toEqual([['probe_x', { tagged: 'yes' }]]);
  });

  it('is inert without Web Locks: features exist, nothing is sent, nothing throws', async () => {
    const b = installBrowser();
    vi.stubGlobal('navigator', { userAgent: 'old', language: 'en' });
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const c = new Countly({ ...cfg, features: [Events] });
    expect(await c.ready).toBe(false);
    c.get(Events).add({ key: 'x' });
    c.flush();
    await vi.advanceTimersByTimeAsync(1000);
    expect(b.sent).toEqual([]);
    expect(c.deviceId()).toBeUndefined();
    expect(warn.mock.calls.filter((call) => String(call[1]).startsWith('inactive'))).toHaveLength(1);
  });

  it('is inert and silent outside a browser', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const c = new Countly({ ...cfg, features: [Events] });
    expect(await c.ready).toBe(false);
    c.get(Events).add({ key: 'x' });
    expect(warn).not.toHaveBeenCalled();
  });

  it('stop() flushes, stops features and releases the locks', async () => {
    const b = installBrowser();
    const c = new Countly({ ...cfg, features: [Sessions, Events] });
    await c.ready;
    await vi.advanceTimersByTimeAsync(1500);
    c.get(Events).add({ key: 'last' });
    c.stop();
    await vi.advanceTimersByTimeAsync(200);
    expect(b.events().map((e) => e.key)).toEqual(['last']);
    expect(b.locks.held.size).toBe(0);
    const before = b.sent.length;
    c.get(Events).add({ key: 'after_stop' });
    await vi.advanceTimersByTimeAsync(70_000);
    expect(b.sent).toHaveLength(before);
  });
});

describe('changeDeviceId', () => {
  const dcfg = { ...cfg, deviceId: 'old' };
  type Sent = { params: Record<string, string> };
  const kind = (p: Record<string, string>) =>
    p.begin_session
      ? 'begin'
      : p.end_session
        ? 'end'
        : p.events
          ? `events:${JSON.parse(p.events)
            .map((e: { key: string }) => e.key)
            .join(',')}`
          : p.old_device_id
            ? `merge:${p.old_device_id}`
            : p.consent
              ? 'consent'
              : 'other';
  const trail = (sent: Sent[]) => sent.map((s) => `${kind(s.params)}@${s.params.device_id}`);

  it('with merge: earlier data keeps the old id, then one old_device_id request under the new id, even without consent', async () => {
    const b = installBrowser();
    const c = new Countly({ ...dcfg, features: [Consent, Events] });
    await c.ready;
    c.get(Consent).add('events');
    await vi.advanceTimersByTimeAsync(1_100);
    c.get(Events).add({ key: 'before' });
    c.get(Consent).remove('events');
    await c.changeDeviceId('u42', { merge: true });
    await vi.advanceTimersByTimeAsync(1_500);
    expect(trail(b.sent)).toEqual(['consent@old', 'events:before@old', 'merge:old@u42', 'consent@u42']);
    expect(b.sent[2].params.t).toBe('0');
    expect(c.deviceId()).toBe('u42');
    expect(b.localStorage.getItem('cly/APP/id')).toBe('0 u42');
  });

  it('without merge: the old user is wrapped up under the old id, consent is cleared, the session begins again once allowed', async () => {
    const b = installBrowser();
    const c = new Countly({ ...dcfg, features: [Consent, Sessions, Events] });
    await c.ready;
    c.get(Consent).add(['sessions', 'events']);
    await vi.advanceTimersByTimeAsync(2_000);
    c.get(Events).add({ key: 'pending' });
    await c.changeDeviceId('u42');
    await vi.advanceTimersByTimeAsync(3_000);
    expect(trail(b.sent)).toEqual(['begin@old', 'consent@old', 'events:pending@old', 'end@old']);
    expect(c.get(Consent).has('sessions')).toBe(false);

    c.get(Consent).add('sessions');
    await vi.advanceTimersByTimeAsync(2_000);
    expect(trail(b.sent).slice(4)).toEqual(['begin@u42', 'consent@u42']);
  });

  it('a change made in another tab is adopted after this tab sends its batched events under the old id', async () => {
    const b = installBrowser();
    const c = new Countly({ ...dcfg, features: [Events] });
    await c.ready;
    c.get(Events).add({ key: 'mine' });
    b.otherTabWrites('cly/APP/id', '0 elsewhere');
    c.get(Events).add({ key: 'after' });
    await vi.advanceTimersByTimeAsync(500);
    expect(trail(b.sent)).toEqual(['events:mine@old', 'events:after@elsewhere']);
    expect(c.deviceId()).toBe('elsewhere');
  });

  it('ignores an empty or unchanged id', async () => {
    const b = installBrowser();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const c = new Countly({ ...dcfg, features: [Events] });
    await c.ready;
    await c.changeDeviceId('  ');
    await c.changeDeviceId('old', { merge: true });
    await vi.advanceTimersByTimeAsync(500);
    expect(b.sent).toEqual([]);
    expect(c.deviceId()).toBe('old');
  });
});
