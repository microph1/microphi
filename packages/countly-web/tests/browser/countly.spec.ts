import { expect, test, type APIRequestContext, type Page } from '@playwright/test';

type Recorded = { at: number; status: number; params: Record<string, string> };
type Ev = { key: string; id?: string; pvid?: string; dur?: number; timestamp: number; segmentation?: Record<string, unknown> };

const PAGE = '/tests/pages/index.html';

async function requests(request: APIRequestContext): Promise<Recorded[]> {
  return (await request.get('/__requests')).json();
}

/** Every event the server accepted, in arrival order. */
function events(reqs: Recorded[]): Ev[] {
  return reqs.filter((r) => r.status === 200 && r.params.events).flatMap((r) => JSON.parse(r.params.events));
}

async function untilRequests(request: APIRequestContext, done: (reqs: Recorded[]) => boolean) {
  let last: Recorded[] = [];
  await expect
    .poll(async () => {
      last = await requests(request);
      return done(last);
    })
    .toBe(true);
  return last;
}

async function open(page: Page, query: string) {
  await page.goto(`${PAGE}?${query}`);
  // app.js uses top-level await, which the load event does not wait for.
  await page.waitForFunction(() => 'ready' in window);
  return page.evaluate(() => (window as unknown as { ready: Promise<boolean> }).ready);
}

/** `countly.get(<class of id>)[method](...args)` inside the page. */
function call(page: Page, id: string, method: string, ...args: unknown[]) {
  return page.evaluate(
    ([id, method, args]) => {
      const w = window as any;
      return w.countly.get(w.classes[id])[method](...args);
    },
    [id, method, args] as const,
  );
}

const addEvent = (page: Page, key: string) => call(page, 'events', 'add', { key });

test.beforeEach(async ({ request }) => {
  await request.post('/__reset');
});

test('a call made before the tab is live is sent with the time it was made', async ({ page, request }) => {
  expect(await open(page, 'app=BUF&early=early_click')).toBe(true);
  const { calledAt, readyAt } = await page.evaluate(() => ({
    calledAt: (window as any).calledAt as number,
    readyAt: (window as any).readyAt as number,
  }));
  const reqs = await untilRequests(request, (r) => events(r).some((e) => e.key === 'early_click'));

  expect(reqs[0].params.begin_session).toBe('1');
  expect(reqs[0].params.app_key).toBe('BUF');
  expect(JSON.parse(reqs[0].params.metrics)._ua).toContain('Chrome');
  const early = events(reqs).find((e) => e.key === 'early_click')!;
  expect(early.segmentation).toEqual({ phase: 'load' });
  expect(early.timestamp).toBeGreaterThanOrEqual(calledAt);
  expect(early.timestamp).toBeLessThanOrEqual(readyAt);
});

test('only the listed features are installed', async ({ page }) => {
  expect(await open(page, 'app=ONLY&features=events')).toBe(true);
  const shape = await page.evaluate(() => {
    const w = window as any;
    return { events: w.countly.has(w.classes.events), threw: (() => { try { w.countly.get(class X { static id = 'sessions'; }); return false; } catch { return true; } })() };
  });
  expect(shape).toEqual({ events: true, threw: true });
});

test('sessions report duration while the page is active, and end on request', async ({ page, request }) => {
  expect(await open(page, 'app=SESS&update=1')).toBe(true);
  let reqs = await untilRequests(request, (r) => r.some((x) => x.params.session_duration));
  expect(reqs[0].params.begin_session).toBe('1');
  expect(Number(reqs.find((x) => x.params.session_duration)!.params.session_duration)).toBeGreaterThanOrEqual(1);

  await call(page, 'sessions', 'end');
  reqs = await untilRequests(request, (r) => r.some((x) => x.params.end_session));
  expect(reqs.filter((x) => x.params.end_session)).toHaveLength(1);
});

test('below the browser floor the instance is inert and never throws', async ({ page, request }) => {
  const errors: string[] = [];
  const warnings: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'warning' && warnings.push(m.text()));
  expect(await open(page, 'app=OLD&nolocks=1&early=never')).toBe(false);
  await page.evaluate(() => {
    const w = window as any;
    w.countly.get(w.classes.events).add({ key: 'after_failure' });
    w.countly.get(w.classes.sessions).end();
    w.countly.flush();
  });
  await page.waitForTimeout(300);
  expect(errors).toEqual([]);
  expect(warnings.filter((w) => w.includes('inactive'))).toHaveLength(1);
  expect(await requests(request)).toEqual([]);
});

test('with consent, nothing is tracked until the user agrees', async ({ page, request }) => {
  expect(await open(page, 'app=CONSENT&features=consent,sessions,events,views,users&early=before_consent')).toBe(true);
  await call(page, 'views', 'track', 'before');
  await call(page, 'users', 'details', { name: 'before' });
  await page.waitForTimeout(1500);
  expect(await requests(request)).toEqual([]);

  await call(page, 'consent', 'add', ['sessions', 'events']);
  await addEvent(page, 'after_consent');
  await call(page, 'views', 'track', 'still_denied');
  const reqs = await untilRequests(
    request,
    (r) => r.some((x) => x.params.consent) && events(r).some((e) => e.key === 'after_consent'),
  );
  expect(events(reqs).map((e) => e.key)).toEqual(['after_consent']);
  expect(reqs.filter((r) => r.params.begin_session)).toHaveLength(1);
  expect(reqs.some((r) => r.params.user_details)).toBe(false);
  expect(JSON.parse(reqs.find((r) => r.params.consent)!.params.consent)).toMatchObject({
    sessions: true,
    events: true,
    views: false,
    users: false,
  });

  await call(page, 'consent', 'add', ['views', 'users']);
  await call(page, 'views', 'track', 'granted');
  await call(page, 'users', 'details', { name: 'granted' });
  const after = await untilRequests(request, (r) => r.some((x) => x.params.user_details));
  expect(events(after).some((e) => e.key === '[CLY]_view' && e.segmentation?.name === 'granted')).toBe(true);
  expect(JSON.parse(after.find((x) => x.params.user_details)!.params.user_details)).toEqual({ name: 'granted' });
});

test('two tabs: one sender, every request once, and the other tab takes over', async ({ context, request }) => {
  const a = await context.newPage();
  const b = await context.newPage();
  const posts = new Map<Page, number>([
    [a, 0],
    [b, 0],
  ]);
  for (const p of [a, b]) p.on('request', (r) => r.url().endsWith('/i') && posts.set(p, posts.get(p)! + 1));
  expect(await open(a, 'app=TABS&early=from_a')).toBe(true);
  expect(await open(b, 'app=TABS&early=from_b')).toBe(true);
  for (let i = 0; i < 5; i++) {
    await addEvent(a, `a${i}`);
    await addEvent(b, `b${i}`);
  }
  const keys = ['from_a', 'from_b', ...[0, 1, 2, 3, 4].flatMap((i) => [`a${i}`, `b${i}`])];
  let reqs = await untilRequests(request, (r) => keys.every((k) => events(r).some((e) => e.key === k)));

  expect(reqs.filter((r) => r.params.begin_session)).toHaveLength(1);
  for (const k of keys) expect(events(reqs).filter((e) => e.key === k), k).toHaveLength(1);
  expect(new Set(reqs.map((r) => r.params.device_id)).size).toBe(1);

  // Exactly one tab sent everything.
  const [sender, other] = posts.get(a)! > 0 ? [a, b] : [b, a];
  expect(posts.get(sender)).toBe(reqs.length);
  expect(posts.get(other)).toBe(0);

  // Close the sender; the survivor must take over.
  await sender.close();
  await addEvent(other, 'after_close');
  reqs = await untilRequests(request, (r) => events(r).some((e) => e.key === 'after_close'));
  expect(posts.get(other)).toBeGreaterThan(0);
  for (const k of [...keys, 'after_close']) expect(events(reqs).filter((e) => e.key === k), k).toHaveLength(1);
});

test('requests made while the server is down survive a reload', async ({ page, request }) => {
  const down = Array.from({ length: 20 }, () => ({ status: 503, body: 'down' }));
  await request.post('/__script', { data: down });
  expect(await open(page, 'app=OFFLINE&early=while_down')).toBe(true);
  await untilRequests(request, (r) => r.length >= 1);
  await page.evaluate(() => (window as any).countly.flush());
  // The queue must be on disk before the page goes away.
  await expect.poll(() => page.evaluate(() => Object.keys(localStorage).some((k) => k.startsWith('cly/OFFLINE/q/')))).toBe(true);

  // Same tab, fresh page (no `early`, so nothing new is recorded).
  await request.post('/__script', { data: [] });
  expect(await open(page, 'app=OFFLINE')).toBe(true);
  const reqs = await untilRequests(request, (r) => events(r).some((e) => e.key === 'while_down'));
  const ok = reqs.filter((r) => r.status === 200);
  expect(ok.filter((r) => r.params.begin_session)).toHaveLength(1);
  expect(events(reqs).filter((e) => e.key === 'while_down')).toHaveLength(1);
});

test('a request the server rejects with 4xx is dropped and the queue moves on', async ({ page, request }) => {
  await request.post('/__script', { data: [{ status: 400, body: '{"result":"Missing parameter"}' }] });
  const warnings: string[] = [];
  page.on('console', (m) => m.type() === 'warning' && warnings.push(m.text()));
  expect(await open(page, 'app=REJECT&early=after_reject')).toBe(true);
  const reqs = await untilRequests(request, (r) => events(r).some((e) => e.key === 'after_reject'));
  expect(reqs.filter((r) => r.params.begin_session)).toHaveLength(1);
  expect(reqs[0].status).toBe(400);
  expect(warnings.some((w) => w.includes('request dropped, server answered 400'))).toBe(true);
});

test('a device-id change in one tab is adopted by the other, after its pending events go out under the old id', async ({
  context,
  request,
}) => {
  const a = await context.newPage();
  const b = await context.newPage();
  expect(await open(a, 'app=CHID&features=events')).toBe(true);
  expect(await open(b, 'app=CHID&features=events')).toBe(true);
  const deviceId = (p: Page) => p.evaluate(() => (window as any).countly.deviceId());
  const old = await deviceId(a);
  // Batched in b, not yet flushed (eventFlushMs is 100) when a changes the id.
  await addEvent(b, 'b_before');
  await a.evaluate(() => (window as any).countly.changeDeviceId('user-42', { merge: true }));
  await expect.poll(() => deviceId(b)).toBe('user-42');
  await addEvent(b, 'b_after');
  const reqs = await untilRequests(request, (r) => events(r).some((e) => e.key === 'b_after'));

  const idOf = (key: string) => reqs.find((r) => r.params.events?.includes(`"${key}"`))!.params.device_id;
  expect(idOf('b_before')).toBe(old);
  expect(idOf('b_after')).toBe('user-42');
  const merges = reqs.filter((r) => r.params.old_device_id);
  expect(merges.map((r) => [r.params.old_device_id, r.params.device_id])).toEqual([[old, 'user-42']]);
});

const hide = (page: Page) =>
  page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });

test('a view reports its visible duration when the page is hidden', async ({ page, request }) => {
  expect(await open(page, 'app=VIEWS&features=views')).toBe(true);
  await call(page, 'views', 'track', 'home');
  await page.waitForTimeout(1_200);
  // What a tab switch does: the page becomes hidden.
  await hide(page);
  const reqs = await untilRequests(request, (r) => events(r).some((e) => e.key === '[CLY]_view' && 'dur' in e));
  const [view, dur] = events(reqs);
  expect(view.segmentation).toMatchObject({ name: 'home', visit: 1, start: 1 });
  expect(dur.id).toBe(view.id);
  expect(dur.dur).toBeGreaterThanOrEqual(1);
});

test('auto views follow history navigation and link to the previous view', async ({ page, request }) => {
  expect(await open(page, 'app=AUTO&features=views&opts={"views":{"auto":true}}')).toBe(true);
  await page.evaluate(() => history.pushState(null, '', '/spa/next'));
  await page.evaluate(() => history.replaceState(null, '', '/spa/next'));
  const reqs = await untilRequests(request, (r) => events(r).filter((e) => e.key === '[CLY]_view' && !('dur' in e)).length >= 2);
  const [first, second] = events(reqs).filter((e) => !('dur' in e));
  expect(first.segmentation).toMatchObject({ name: PAGE, start: 1 });
  expect(second.segmentation).toMatchObject({ name: '/spa/next' });
  expect(second.segmentation?.start).toBeUndefined();
  expect(second.pvid).toBe(first.id);
});

test('user details and custom property operators are sent', async ({ page, request }) => {
  expect(await open(page, 'app=USERS&features=events,users')).toBe(true);
  await addEvent(page, 'before_details');
  await call(page, 'users', 'details', { name: 'Ada', email: 'ada@x.test', byear: 1815, custom: { plan: 'pro' } });
  await call(page, 'users', 'set', 'tier', 'gold');
  await call(page, 'users', 'increment', 'visits');
  await call(page, 'users', 'push', 'tags', 'a');
  await call(page, 'users', 'save');
  const reqs = await untilRequests(request, (r) => r.filter((x) => x.params.user_details).length >= 2);
  const order = reqs.filter((x) => x.params.events || x.params.user_details).map((x) => (x.params.events ? 'events' : 'user'));
  expect(order).toEqual(['events', 'user', 'user']);
  const [details, custom] = reqs.filter((x) => x.params.user_details).map((x) => JSON.parse(x.params.user_details));
  expect(details).toEqual({ name: 'Ada', email: 'ada@x.test', byear: 1815, custom: { plan: 'pro' } });
  expect(custom).toEqual({ custom: { tier: 'gold', visits: { $inc: 1 }, tags: { $push: ['a'] } } });
});

type Otlp = { path: string; headers: Record<string, string>; json: any };

async function untilOtlp(request: APIRequestContext, done: (all: Otlp[]) => boolean): Promise<Otlp[]> {
  let last: Otlp[] = [];
  await expect
    .poll(async () => {
      last = await (await request.get('/__otlp')).json();
      return done(last);
    })
    .toBe(true);
  return last;
}

const otlpSpans = (all: Otlp[]) =>
  all.filter((r) => r.path.endsWith('/traces')).flatMap((r) => r.json.resourceSpans.flatMap((rs: any) => rs.scopeSpans.flatMap((s: any) => s.spans)));
const otlpLogs = (all: Otlp[]) =>
  all.filter((r) => r.path.endsWith('/logs')).flatMap((r) => r.json.resourceLogs.flatMap((rs: any) => rs.scopeLogs.flatMap((s: any) => s.logRecords)));
const str = (kvs: any[], key: string) => kvs.find((k) => k.key === key)?.value?.stringValue;

test('otel sends the page load, a traced fetch and an uncaught error with matching trace ids', async ({ page, request }) => {
  expect(await open(page, 'app=OTEL&features=otel&opts={"otel":{"flushMs":200}}')).toBe(true);
  await page.evaluate(() => {
    const w = window as any;
    const otel = w.countly.get(w.classes.otel);
    return otel.span('checkout', async () => {
      await fetch('/api/ping');
      setTimeout(() => {
        throw new Error('page boom');
      }, 0);
      await new Promise((r) => setTimeout(r, 50));
    });
  });
  const all = await untilOtlp(request, (r) => otlpSpans(r).some((s) => s.name === 'checkout') && otlpSpans(r).some((s) => s.name === 'documentLoad') && otlpLogs(r).length > 0);

  expect(all.every((r) => r.headers['x-countly-app-key'] === 'OTEL' && r.headers['content-type'] === 'application/json')).toBe(true);
  const spans = otlpSpans(all);
  const checkout = spans.find((s) => s.name === 'checkout');
  const get = spans.find((s) => s.name.startsWith('GET ') && s.parentSpanId === checkout.spanId);
  expect(get.traceId).toBe(checkout.traceId);
  expect(get.kind).toBe(3);
  const [log] = otlpLogs(all);
  expect(log.traceId).toBe(checkout.traceId);
  expect(log.spanId).toBe(checkout.spanId);
  expect(str(log.attributes, 'exception.message')).toBe('page boom');
  expect(str(log.attributes, 'exception.type')).toBe('Error');

  const load = spans.find((s) => s.name === 'documentLoad');
  expect(load.traceId).not.toBe(checkout.traceId);
  expect(spans.some((s) => s.name === 'documentFetch' && s.parentSpanId === load.spanId)).toBe(true);
  // SDK traffic is not traced.
  expect(spans.some((s) => /:\d+\/(i|o\/sdk|v2\/v1\/\w+)(\?|\/|$)/.test(str(s.attributes, 'url.full') ?? ''))).toBe(false);

  const resource = all[0].json.resourceSpans?.[0]?.resource.attributes ?? all[0].json.resourceLogs[0].resource.attributes;
  expect(str(resource, 'device.id')).toBe(await page.evaluate(() => (window as any).countly.deviceId()));
  expect(str(resource, 'service.name')).toBe('127.0.0.1');

  const pings: Array<Record<string, string>> = await (await request.get('/__pings')).json();
  expect(pings[0].traceparent).toBe(`00-${get.traceId}-${get.spanId}-01`);
});
