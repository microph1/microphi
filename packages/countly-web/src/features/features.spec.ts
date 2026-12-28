import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Countly } from '../index.js';
import { Consent } from './consent.js';
import { Events } from './events.js';
import { Sessions } from './sessions.js';
import { installBrowser, MemStorage } from '../testing/fake-browser.js';

const cfg = { appKey: 'APP', url: 'https://countly.test', eventFlushMs: 100 };

beforeEach(() => {
  vi.useFakeTimers({ now: 1_796_949_000_000 });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const kinds = (sent: Array<{ params: Record<string, string> }>) =>
  sent.map((s) =>
    s.params.begin_session
      ? 'begin'
      : s.params.end_session
        ? `end:${s.params.session_duration}`
        : s.params.session_duration
          ? `duration:${s.params.session_duration}`
          : s.params.events
            ? 'events'
            : 'other',
  );

describe('sessions', () => {
  it('begins with metrics and reports duration every session_update while active', async () => {
    const b = installBrowser();
    const c = new Countly({ ...cfg, features: [[Sessions, { sessionUpdate: 10 }]] });
    await c.ready;
    await vi.advanceTimersByTimeAsync(25_500);
    expect(kinds(b.sent)).toEqual(['begin', 'duration:10', 'duration:10']);
    const metrics = JSON.parse(b.sent[0].params.metrics);
    expect(metrics).toMatchObject({ _browser: 'Chrome', _resolution: '1920x1080', _locale: 'en-US' });
  });

  it('does not count time while the page is hidden', async () => {
    const b = installBrowser();
    const c = new Countly({ ...cfg, features: [[Sessions, { sessionUpdate: 10 }]] });
    await c.ready;
    await vi.advanceTimersByTimeAsync(5_000);
    b.hide();
    await vi.advanceTimersByTimeAsync(60_000);
    b.show();
    await vi.advanceTimersByTimeAsync(10_500);
    // Hiding reports the 5 s so far (pageHidden); the 60 s hidden never count.
    expect(kinds(b.sent)).toEqual(['begin', 'duration:5', 'duration:10']);
  });

  it('a reload within cookie_timeout continues the session; after it, a new one begins', async () => {
    const storage = new MemStorage();
    let b = installBrowser({ storage });
    await new Countly({ ...cfg, features: [Sessions] }).ready;
    await vi.advanceTimersByTimeAsync(1_000);
    b.fire('pagehide');
    vi.unstubAllGlobals();

    b = installBrowser({ storage });
    await new Countly({ ...cfg, features: [Sessions] }).ready;
    await vi.advanceTimersByTimeAsync(1_000);
    expect(kinds(b.sent)).not.toContain('begin');
    vi.unstubAllGlobals();

    vi.setSystemTime(Date.now() + 31 * 60_000);
    b = installBrowser({ storage });
    await new Countly({ ...cfg, features: [Sessions] }).ready;
    await vi.advanceTimersByTimeAsync(1_000);
    expect(kinds(b.sent)).toContain('begin');
  });

  it('leaving the page reports the pending duration', async () => {
    const b = installBrowser();
    await new Countly({ ...cfg, features: [Sessions] }).ready;
    await vi.advanceTimersByTimeAsync(7_000);
    b.fire('pagehide');
    await vi.advanceTimersByTimeAsync(100);
    const d = b.sent.find((s) => s.params.session_duration && !s.params.end_session);
    expect(Number(d?.params.session_duration)).toBeGreaterThanOrEqual(6);
  });

  it('end() sends end_session with the remaining duration', async () => {
    const b = installBrowser();
    const c = new Countly({ ...cfg, features: [Sessions] });
    await c.ready;
    await vi.advanceTimersByTimeAsync(4_000);
    c.get(Sessions).end();
    await vi.advanceTimersByTimeAsync(100);
    const k = kinds(b.sent);
    expect(k[0]).toBe('begin');
    expect(k.at(-1)).toMatch(/^end:[34]$/);
  });

  it('auto: false waits for begin()', async () => {
    const b = installBrowser();
    const c = new Countly({ ...cfg, features: [[Sessions, { auto: false }]] });
    await c.ready;
    await vi.advanceTimersByTimeAsync(3_000);
    expect(b.sent).toEqual([]);
    c.get(Sessions).begin();
    await vi.advanceTimersByTimeAsync(100);
    expect(kinds(b.sent)).toEqual(['begin']);
  });

  it('under consent, begins only once sessions are consented', async () => {
    const b = installBrowser();
    const c = new Countly({ ...cfg, features: [Consent, Sessions] });
    await c.ready;
    await vi.advanceTimersByTimeAsync(3_000);
    expect(b.sent).toEqual([]);
    c.get(Consent).add('sessions');
    await vi.advanceTimersByTimeAsync(2_000);
    expect(kinds(b.sent)).toContain('begin');
  });
});

describe('events', () => {
  it('truncates keys, values and segment count, and drops non-primitives', async () => {
    const b = installBrowser();
    const c = new Countly({ ...cfg, features: [Events] });
    await c.ready;
    const seg: Record<string, unknown> = { obj: { a: 1 }, arr: [1, 'x', null, {}], long: 'v'.repeat(300) };
    for (let i = 0; i < 120; i++) seg[`k${i}`] = i;
    c.get(Events).add({ key: 'k'.repeat(200), count: Number.NaN, segmentation: seg as never });
    await vi.advanceTimersByTimeAsync(200);
    const [e] = b.events() as Array<{ key: string; count: number; segmentation: Record<string, unknown> }>;
    expect(e.key).toHaveLength(128);
    expect(e.count).toBe(1);
    expect(e.segmentation.obj).toBeUndefined();
    expect(e.segmentation.arr).toEqual([1, 'x']);
    expect(e.segmentation.long).toHaveLength(256);
    expect(Object.keys(e.segmentation)).toHaveLength(100);
  });

  it('ignores an event without a key', async () => {
    const b = installBrowser();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const c = new Countly({ ...cfg, features: [Events] });
    await c.ready;
    c.get(Events).add({ key: '  ' });
    await vi.advanceTimersByTimeAsync(200);
    expect(b.sent).toEqual([]);
  });

  it('start/end records a timed event with dur in seconds', async () => {
    const b = installBrowser();
    const c = new Countly({ ...cfg, features: [Events] });
    await c.ready;
    c.get(Events).time('video');
    await vi.advanceTimersByTimeAsync(3_000);
    c.get(Events).timeEnd('video', { segmentation: { id: 'v1' } });
    await vi.advanceTimersByTimeAsync(200);
    expect(b.events()).toMatchObject([{ key: 'video', dur: 3, segmentation: { id: 'v1' } }]);
  });
});
