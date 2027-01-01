import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Countly } from '../index.js';
import { Consent } from './consent.js';
import { Events } from './events.js';
import { Sessions } from './sessions.js';
import { Users } from './users.js';
import { Views } from './views.js';
import { installBrowser } from '../testing/fake-browser.js';

const cfg = { appKey: 'APP', url: 'https://countly.test', eventFlushMs: 100, deviceId: 'old' };

beforeEach(() => {
  vi.useFakeTimers({ now: 1_796_949_000_000 });
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('views', () => {
  const viewEvents = (b: ReturnType<typeof installBrowser>) =>
    b.events().filter((e) => e.key === '[CLY]_view') as Array<{
      id: string;
      pvid?: string;
      dur?: number;
      segmentation: Record<string, unknown>;
    }>;

  it('sends a view, then its visible duration under the same id when the next view starts', async () => {
    const b = installBrowser({ path: '/home', referrer: 'https://search.test/q' });
    const c = new Countly({ ...cfg, features: [Views] });
    await c.ready;
    c.get(Views).track(undefined, { plan: 'pro', name: 'not-this' });
    await vi.advanceTimersByTimeAsync(5_000);
    b.hide();
    await vi.advanceTimersByTimeAsync(60_000);
    b.show();
    await vi.advanceTimersByTimeAsync(3_000);
    c.get(Views).track('/cart');
    await vi.advanceTimersByTimeAsync(500);

    const [first, part1, part2, second] = viewEvents(b);
    expect(first.segmentation).toEqual({
      plan: 'pro',
      name: '/home',
      visit: 1,
      view: '/home',
      domain: 'shop.test',
      start: 1,
      referrer: 'https://search.test/q',
    });
    expect(first.pvid).toBeUndefined();
    // Hiding reports the 5 s so far; the hidden minute never counts.
    expect([part1, part2].map((e) => [e.id, e.dur, e.segmentation])).toEqual([
      [first.id, 5, { name: '/home' }],
      [first.id, 3, { name: '/home' }],
    ]);
    expect(second.segmentation).toMatchObject({ name: '/cart', visit: 1 });
    expect(second.segmentation.start).toBeUndefined();
    expect(second.pvid).toBe(first.id);
    expect(second.id).not.toBe(first.id);
  });

  it('path scrubs the view segment, or leaves it out with false', async () => {
    const b = installBrowser({ path: '/projects/3f2a9c' });
    const scrubbed = new Countly({ ...cfg, features: [[Views, { path: (l: Location) => l.pathname.replace(/\/[0-9a-f]{6,}/g, '/:id') }]] });
    await scrubbed.ready;
    scrubbed.get(Views).track('/projects/:id');
    await vi.advanceTimersByTimeAsync(500);
    expect(viewEvents(b)[0].segmentation.view).toBe('/projects/:id');
    scrubbed.stop();

    const omitted = new Countly({ ...cfg, features: [[Views, { path: () => false as const }]] });
    await omitted.ready;
    omitted.get(Views).track('/projects/:id');
    await vi.advanceTimersByTimeAsync(500);
    expect(viewEvents(b).at(-1)!.segmentation).not.toHaveProperty('view');
  });

  it('starts a new visit after visitTimeout without views, or after a session begins', async () => {
    const b = installBrowser();
    const c = new Countly({ ...cfg, features: [[Sessions, { cookieTimeout: 1 }], [Views, { visitTimeout: 30 }]] });
    await c.ready;
    await vi.advanceTimersByTimeAsync(1_000);
    const views = c.get(Views);
    views.track('a'); // first ever: start
    views.track('b'); // same visit
    c.get(Sessions).end();
    await vi.advanceTimersByTimeAsync(1_000);
    c.get(Sessions).begin();
    await vi.advanceTimersByTimeAsync(1_000);
    views.track('c'); // after a new session: start
    vi.setSystemTime(Date.now() + 31 * 60_000);
    views.track('d'); // after 31 min without a view: start
    await vi.advanceTimersByTimeAsync(500);
    const starts = viewEvents(b)
      .filter((e) => e.dur === undefined)
      .map((e) => [e.segmentation.name, e.segmentation.start ?? 0]);
    expect(starts).toEqual([
      ['a', 1],
      ['b', 0],
      ['c', 1],
      ['d', 1],
    ]);
  });

  it('auto tracks the first page and history changes to another path', async () => {
    const b = installBrowser({ path: '/' });
    const c = new Countly({ ...cfg, features: [[Views, { auto: true }]] });
    await c.ready;
    history.pushState(null, '', '/products');
    history.replaceState(null, '', '/products');
    b.location.pathname = '/';
    b.fire('popstate');
    await vi.advanceTimersByTimeAsync(500);
    expect(viewEvents(b).filter((e) => e.dur === undefined).map((e) => e.segmentation.name)).toEqual([
      '/',
      '/products',
      '/',
    ]);
  });

  it('stop() puts the history methods back', async () => {
    const b = installBrowser({ path: '/' });
    const original = b.history.pushState;
    const c = new Countly({ ...cfg, features: [[Views, { auto: true }]] });
    await c.ready;
    expect(history.pushState).not.toBe(original);
    c.stop();
    expect(history.pushState).toBe(original);
  });

  it('is dropped without views consent', async () => {
    const b = installBrowser();
    const c = new Countly({ ...cfg, features: [Consent, Views] });
    await c.ready;
    c.get(Views).track('x');
    await vi.advanceTimersByTimeAsync(500);
    expect(b.events()).toEqual([]);
  });
});

describe('users', () => {
  const details = (b: ReturnType<typeof installBrowser>) =>
    b.sent.filter((s) => s.params.user_details).map((s) => JSON.parse(s.params.user_details));
  const trail = (sent: Array<{ params: Record<string, string> }>) =>
    sent.map((s) => {
      const p = s.params;
      const what = p.events
        ? `events:${JSON.parse(p.events).map((e: { key: string }) => e.key).join(',')}`
        : p.user_details
          ? 'user'
          : p.old_device_id
            ? `merge:${p.old_device_id}`
            : 'other';
      return `${what}@${p.device_id}`;
    });

  it('details sends the standard fields truncated, after the pending events', async () => {
    const b = installBrowser();
    const c = new Countly({ ...cfg, features: [Events, Users] });
    await c.ready;
    c.get(Events).add({ key: 'first' });
    c.get(Users).details({
      name: 'n'.repeat(300),
      email: 'a@b.test',
      picture: 'p'.repeat(5000),
      byear: 1990,
      custom: { plan: 'pro', tags: ['a', 'b'], bad: {} as never },
    });
    await vi.advanceTimersByTimeAsync(500);
    expect(trail(b.sent)).toEqual(['events:first@old', 'user@old']);
    const [u] = details(b);
    expect(u.name).toHaveLength(256);
    expect(u.picture).toHaveLength(4096);
    expect(u).toMatchObject({ email: 'a@b.test', byear: 1990, custom: { plan: 'pro', tags: ['a', 'b'] } });
    expect(u.custom.bad).toBeUndefined();
  });

  it('operators accumulate per key and go out on save, or when the page is hidden', async () => {
    const b = installBrowser();
    const c = new Countly({ ...cfg, features: [Users] });
    await c.ready;
    const users = c.get(Users);
    users.set('plan', 'pro');
    users.increment('visits');
    users.incrementBy('visits', 5);
    users.push('tags', 'a');
    users.push('tags', 'b');
    users.pushUnique('tags', 'c');
    users.max('score', 10);
    users.unset('old');
    users.save();
    users.setOnce('first_seen', 'today');
    b.fire('pagehide');
    users.save(); // nothing pending
    await vi.advanceTimersByTimeAsync(500);
    expect(details(b)).toEqual([
      {
        custom: {
          plan: 'pro',
          visits: { $inc: 5 },
          tags: { $push: ['a', 'b'], $addToSet: ['c'] },
          score: { $max: 10 },
          old: '',
        },
      },
      { custom: { first_seen: { $setOnce: 'today' } } },
    ]);
  });

  it('multiply, min and pull send their operators; pull is not truncated', async () => {
    const b = installBrowser();
    const c = new Countly({ ...cfg, features: [Users] });
    await c.ready;
    const long = 'x'.repeat(300);
    c.get(Users).multiply('n', 2);
    c.get(Users).min('m', 1);
    c.get(Users).pull('tags', long);
    c.get(Users).save();
    await vi.advanceTimersByTimeAsync(500);
    expect(details(b)).toEqual([{ custom: { n: { $mul: 2 }, m: { $min: 1 }, tags: { $pull: [long] } } }]);
  });

  it('pending operators are saved under the old id before a device-id change', async () => {
    const b = installBrowser();
    const c = new Countly({ ...cfg, features: [Users] });
    await c.ready;
    c.get(Users).set('plan', 'pro');
    await c.changeDeviceId('u42', { merge: true });
    await vi.advanceTimersByTimeAsync(500);
    expect(trail(b.sent)).toEqual(['user@old', 'merge:old@u42']);
  });

  it('is dropped without users consent', async () => {
    const b = installBrowser();
    const c = new Countly({ ...cfg, features: [Consent, Users] });
    await c.ready;
    c.get(Users).details({ name: 'n' });
    await vi.advanceTimersByTimeAsync(500);
    expect(details(b)).toEqual([]);
  });
});
