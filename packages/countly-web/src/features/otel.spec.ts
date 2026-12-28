import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Countly } from '../index.js';
import { Consent } from './consent.js';
import { Otel, type OtelOptions } from './otel.js';
import { Sessions } from './sessions.js';
import { installBrowser, MemStorage } from '../testing/fake-browser.js';

const T0 = 1_796_949_000_000;
const cfg = { appKey: 'APP', url: 'https://countly.test', appVersion: '2.3.4', eventFlushMs: 100 };

beforeEach(() => {
  vi.useFakeTimers({ now: T0 });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

type Browser = ReturnType<typeof installBrowser>;
/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any;

async function setup(options: OtelOptions = {}, extra: Parameters<typeof installBrowser>[0] = {}) {
  const b = installBrowser(extra);
  const c = new Countly({ ...cfg, features: [[Otel, { pageLoad: false, flushMs: 1000, ...options }]] });
  await c.ready;
  return { b, c, o: c.get(Otel) };
}
const settle = (ms = 1500) => vi.advanceTimersByTimeAsync(ms);

const spans = (b: Browser): Any[] =>
  b.otlp('traces').flatMap((r) => r.body.resourceSpans.flatMap((rs: Any) => rs.scopeSpans.flatMap((s: Any) => s.spans)));
const logs = (b: Browser): Any[] =>
  b.otlp('logs').flatMap((r) => r.body.resourceLogs.flatMap((rs: Any) => rs.scopeLogs.flatMap((s: Any) => s.logRecords)));
const val = (kvs: Any[], key: string) => {
  const v = kvs.find((k) => k.key === key)?.value;
  return v && Object.values(v)[0];
};
const named = (b: Browser, name: string) => spans(b).find((s) => s.name === name);

describe('otel spans', () => {
  it('encodes a span as OTLP JSON and posts it with the app key', async () => {
    const { b, o } = await setup();
    const s = o.startSpan('checkout', {
      kind: 'server',
      attributes: { plan: 'pro', n: 3, ratio: 0.5, ok: true, tags: ['a', 'b'], skipped: undefined },
    });
    s.addEvent('cart.loaded', { items: 2 });
    await vi.advanceTimersByTimeAsync(20);
    s.setStatus({ code: 'error', message: 'declined' });
    s.end();
    await settle();

    const [req] = b.otlp('traces');
    expect(req.url).toBe('https://countly.test/v2/v1/traces');
    expect(req.headers).toMatchObject({ 'Content-Type': 'application/json', 'X-Countly-App-Key': 'APP' });
    const [span] = spans(b);
    expect(span.traceId).toMatch(/^[0-9a-f]{32}$/);
    expect(span.spanId).toMatch(/^[0-9a-f]{16}$/);
    expect(span.parentSpanId).toBeUndefined();
    expect(span).toMatchObject({
      name: 'checkout',
      kind: 2,
      startTimeUnixNano: `${T0}000000`,
      endTimeUnixNano: `${T0 + 20}000000`,
      status: { code: 2, message: 'declined' },
    });
    expect(span.attributes).toEqual([
      { key: 'plan', value: { stringValue: 'pro' } },
      { key: 'n', value: { intValue: '3' } },
      { key: 'ratio', value: { doubleValue: 0.5 } },
      { key: 'ok', value: { boolValue: true } },
      { key: 'tags', value: { arrayValue: { values: [{ stringValue: 'a' }, { stringValue: 'b' }] } } },
    ]);
    expect(span.events).toEqual([{ timeUnixNano: `${T0}000000`, name: 'cart.loaded', attributes: [{ key: 'items', value: { intValue: '2' } }] }]);
    const scope = req.body.resourceSpans[0].scopeSpans[0].scope;
    expect(scope.name).toBe('@microphi/countly-web');
  });

  it('ignores changes to an ended span, and ends only once', async () => {
    const { b, o } = await setup();
    const s = o.startSpan('x');
    s.end();
    s.setAttribute('late', 1).setStatus({ code: 'error' });
    s.end();
    await settle();
    expect(spans(b)).toHaveLength(1);
    expect(spans(b)[0].attributes).toEqual([]);
    expect(spans(b)[0].status).toEqual({ code: 0 });
  });

  it('records exceptions as span events without changing the status', async () => {
    const { b, o } = await setup();
    const s = o.startSpan('x');
    s.recordException(new RangeError('too far'));
    s.end();
    await settle();
    const ev = spans(b)[0].events[0];
    expect(ev.name).toBe('exception');
    expect(val(ev.attributes, 'exception.type')).toBe('RangeError');
    expect(val(ev.attributes, 'exception.message')).toBe('too far');
    expect(val(ev.attributes, 'exception.stacktrace')).toContain('RangeError');
    expect(spans(b)[0].status).toEqual({ code: 0 });
  });

  it('nests children under an explicit parent or the active span', async () => {
    const { b, o } = await setup();
    const root = o.startSpan('root');
    const explicit = o.startSpan('explicit', { parent: root });
    explicit.end();
    o.span('active', (a) => {
      o.startSpan('inner').end();
      expect(o.active()).toBe(a);
    });
    expect(o.active()).toBeUndefined();
    o.startSpan('detached', { parent: null }).end();
    root.end();
    await settle();

    const by = (n: string) => named(b, n);
    expect(by('explicit').traceId).toBe(by('root').traceId);
    expect(by('explicit').parentSpanId).toBe(by('root').spanId);
    expect(by('inner').parentSpanId).toBe(by('active').spanId);
    expect(by('active').parentSpanId).toBeUndefined();
    expect(by('detached').traceId).not.toBe(by('root').traceId);
  });

  it('span() keeps the span active across awaits and records a rejection', async () => {
    const { b, c, o } = await setup();
    const result = await o.span('load', async () => {
      await Promise.resolve();
      o.startSpan('after-await').end();
      return 42;
    });
    expect(result).toBe(42);
    await expect(
      o.span('boom', async () => {
        throw new Error('nope');
      }),
    ).rejects.toThrow('nope');
    // Through the feature guard, a sync throw still reaches the caller.
    expect(() => c.get(Otel).span('sync', () => { throw new Error('sync nope'); })).toThrow('sync nope');
    await settle();

    expect(named(b, 'after-await').parentSpanId).toBe(named(b, 'load').spanId);
    const boom = named(b, 'boom');
    expect(boom.status).toEqual({ code: 2, message: 'nope' });
    expect(boom.events[0].name).toBe('exception');
    expect(named(b, 'sync').status.code).toBe(2);
  });
});

describe('otel resource', () => {
  it('describes service, sdk, browser, page, device and session', async () => {
    vi.stubGlobal('navigator', { locks: undefined });
    vi.unstubAllGlobals();
    const b = installBrowser();
    const c = new Countly({ ...cfg, features: [Sessions, [Otel, { flushMs: 1000, pageLoad: false, serviceName: 'shop-web', resource: { 'deployment.environment': 'prod' } }]] });
    await c.ready;
    await settle(10);
    c.get(Otel).startSpan('x').end();
    await settle();

    const res = b.otlp('traces')[0].body.resourceSpans[0].resource.attributes;
    expect(val(res, 'service.name')).toBe('shop-web');
    expect(val(res, 'service.version')).toBe('2.3.4');
    expect(val(res, 'deployment.environment')).toBe('prod');
    expect(val(res, 'telemetry.sdk.name')).toBe('@microphi/countly-web');
    expect(val(res, 'telemetry.sdk.language')).toBe('webjs');
    expect(val(res, 'browser.name')).toBe('Chrome');
    expect(val(res, 'browser.version')).toBe('140.0.0.0');
    expect(val(res, 'user_agent.original')).toContain('Chrome/140');
    expect(val(res, 'url.full')).toBe('https://shop.test/');
    expect(val(res, 'device.id')).toBe(c.deviceId());
    expect(val(res, 'countly.device_id')).toBe(c.deviceId());
    expect(val(res, 'session.id')).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('defaults service.name to the host and omits session.id without Sessions', async () => {
    const { b, o } = await setup();
    o.startSpan('x').end();
    await settle();
    const res = b.otlp('traces')[0].body.resourceSpans[0].resource.attributes;
    expect(val(res, 'service.name')).toBe('shop.test');
    expect(res.find((k: Any) => k.key === 'session.id')).toBeUndefined();
  });

  it('sends what was recorded before a device id change under the old id', async () => {
    const { b, c, o } = await setup();
    const old = c.deviceId();
    o.startSpan('before').end();
    await c.changeDeviceId('user-7', { merge: true });
    o.startSpan('after').end();
    await settle();

    const [first, second] = b.otlp('traces');
    expect(val(first.body.resourceSpans[0].resource.attributes, 'device.id')).toBe(old);
    expect(first.body.resourceSpans[0].scopeSpans[0].spans[0].name).toBe('before');
    expect(val(second.body.resourceSpans[0].resource.attributes, 'device.id')).toBe('user-7');
  });
});

describe('otel fetch and xhr', () => {
  it('traces fetch as a client span and propagates traceparent to the same origin only', async () => {
    const { b, o } = await setup();
    await o.span('page', async () => {
      await fetch('https://shop.test/api/cart?app_key=secret');
      await fetch('https://other.test/api');
    });
    await settle();

    const calls = b.sent.filter((s) => !s.url?.includes('/v2/v1/'));
    const own = calls[0].headers as unknown as Headers;
    const cross = calls[1].headers as unknown as Headers | undefined;
    const page = named(b, 'page');
    const first = named(b, 'GET shop.test');
    expect(first).toMatchObject({ kind: 3, parentSpanId: page.spanId, traceId: page.traceId });
    expect(own.get('traceparent')).toBe(`00-${first.traceId}-${first.spanId}-01`);
    expect(cross?.get?.('traceparent') ?? null).toBeNull();
    expect(val(first.attributes, 'http.request.method')).toBe('GET');
    expect(val(first.attributes, 'url.full')).toBe('https://shop.test/api/cart?app_key=secret');
    expect(val(first.attributes, 'server.address')).toBe('shop.test');
    expect(val(first.attributes, 'url.scheme')).toBe('https');
    expect(val(first.attributes, 'http.response.status_code')).toBe('200');
  });

  it('propagateTo opens other origins, ignoreUrls skips requests', async () => {
    const { b, o } = await setup({ propagateTo: ['https://api.shop.test', /^https:\/\/other\.test\//], ignoreUrls: ['https://shop.test/health'] });
    void o;
    await fetch('https://api.shop.test/v1');
    await fetch('https://other.test/x');
    await fetch('https://shop.test/page');
    await fetch('https://shop.test/health');
    await settle();
    const calls = b.sent.filter((s) => !s.url?.includes('/v2/v1/'));
    const tp = (i: number) => (calls[i].headers as unknown as Headers | undefined)?.get?.('traceparent') ?? null;
    expect([tp(0) !== null, tp(1) !== null, tp(2) !== null]).toEqual([true, true, false]);
    expect(spans(b).map((s) => s.name)).toEqual(['GET api.shop.test', 'GET other.test', 'GET shop.test']);
  });

  it('marks 4xx/5xx and network failures as errors, and rethrows', async () => {
    const b = installBrowser({ answers: [{ status: 500, body: 'x' }] });
    const real = vi.mocked(fetch);
    const c = new Countly({ ...cfg, features: [[Otel, { pageLoad: false, flushMs: 1000 }]] });
    await c.ready;
    void c;
    await fetch('https://shop.test/a');
    real.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    await expect(fetch('https://shop.test/b')).rejects.toThrow('Failed to fetch');
    await settle();
    const [a, bad] = spans(b);
    expect(a.status.code).toBe(2);
    expect(val(a.attributes, 'http.response.status_code')).toBe('500');
    expect(bad.status).toEqual({ code: 2, message: 'Failed to fetch' });
    expect(bad.events[0].name).toBe('exception');
    expect(val(bad.attributes, 'error.type')).toBe('TypeError');
  });

  it('never traces the SDK\'s own requests', async () => {
    const { b, o } = await setup();
    o.startSpan('x').end();
    await settle();
    await fetch('https://countly.test/i');
    await fetch('https://countly.test/o/sdk?method=sc');
    await fetch('https://countly.test/v2/v1/logs');
    await settle();
    expect(spans(b).map((s) => s.name)).toEqual(['x']);
  });

  it('traces XMLHttpRequest', async () => {
    const headers: Record<string, string> = {};
    class FakeXhr {
      status = 0;
      listeners: Array<() => void> = [];
      open(_m: string, _u: string) {}
      setRequestHeader(k: string, v: string) {
        headers[k] = v;
      }
      addEventListener(_t: string, fn: () => void) {
        this.listeners.push(fn);
      }
      send() {}
      finish(status: number) {
        this.status = status;
        this.listeners.forEach((f) => f());
      }
    }
    vi.stubGlobal('XMLHttpRequest', FakeXhr);
    const { b } = await setup();
    const x = new XMLHttpRequest() as unknown as FakeXhr;
    x.open('post', 'https://shop.test/save');
    x.send();
    x.finish(204);
    const y = new XMLHttpRequest() as unknown as FakeXhr;
    y.open('GET', 'https://other.test/y');
    y.send();
    y.finish(0);
    await settle();

    const [save, fail] = spans(b);
    expect(save.name).toBe('POST shop.test');
    expect(val(save.attributes, 'http.response.status_code')).toBe('204');
    expect(headers.traceparent).toBe(`00-${save.traceId}-${save.spanId}-01`);
    expect(fail.status.code).toBe(2);
  });
});

describe('otel routes and page load', () => {
  it('records pushState, replaceState and popstate as route_change spans', async () => {
    const { b } = await setup();
    history.pushState({}, '', '/cart');
    await vi.advanceTimersByTimeAsync(5);
    history.replaceState({}, '', '/cart?step=2');
    await vi.advanceTimersByTimeAsync(5);
    b.location.pathname = '/';
    b.location.href = 'https://shop.test/';
    b.fire('popstate');
    await settle();
    const routes = spans(b).filter((s) => s.name === 'route_change');
    expect(routes.map((s) => val(s.attributes, 'countly.route.type'))).toEqual(['push', 'replace', 'pop']);
    expect(val(routes[0].attributes, 'url.path')).toBe('/cart');
    expect(val(routes[0].attributes, 'countly.route.previous')).toBe('/');
    expect(val(routes[1].attributes, 'url.full')).toBe('https://shop.test/cart?step=2');
    expect(new Set(routes.map((s) => s.traceId)).size).toBe(3);
  });

  it('puts a fetch started by a route change in the route trace', async () => {
    const { b } = await setup();
    history.pushState({}, '', '/orders');
    await fetch('https://shop.test/api/orders');
    await settle();
    expect(named(b, 'GET shop.test').parentSpanId).toBe(named(b, 'route_change').spanId);
  });

  it('turns navigation and resource timing into one page-load trace', async () => {
    vi.stubGlobal('performance', {
      timeOrigin: T0 - 3000,
      now: () => 3000,
      getEntriesByType: (t: string) =>
        t === 'navigation'
          ? [{ startTime: 0, fetchStart: 5, responseStart: 120, responseEnd: 180, domInteractive: 400, domContentLoadedEventEnd: 450, domComplete: 900, loadEventEnd: 950, nextHopProtocol: 'h2', encodedBodySize: 1234, type: 'navigate' }]
          : [
            { name: 'https://shop.test/app.js', initiatorType: 'script', startTime: 190, responseEnd: 300, encodedBodySize: 999, responseStatus: 200 },
            { name: 'https://shop.test/api/x', initiatorType: 'fetch', startTime: 500, responseEnd: 600, encodedBodySize: 1 },
            { name: 'https://countly.test/o/sdk?method=sc', initiatorType: 'other', startTime: 10, responseEnd: 20, encodedBodySize: 1 },
          ],
    });
    const b = installBrowser();
    const c = new Countly({ ...cfg, features: [[Otel, { flushMs: 1000 }]] });
    await c.ready;
    await settle();

    const all = spans(b);
    expect(all.map((s) => s.name).sort()).toEqual(['documentFetch', 'documentLoad', 'resourceFetch']);
    const root = named(b, 'documentLoad');
    expect(root.parentSpanId).toBeUndefined();
    expect(root.startTimeUnixNano).toBe(`${T0 - 3000}000000`);
    expect(root.endTimeUnixNano).toBe(`${T0 - 3000 + 950}000000`);
    expect(root.events.map((e: Any) => e.name)).toContain('domInteractive');
    expect(val(root.attributes, 'url.full')).toBe('https://shop.test/');
    for (const s of all.filter((x) => x.name !== 'documentLoad')) expect([s.traceId, s.parentSpanId]).toEqual([root.traceId, root.spanId]);
    expect(val(named(b, 'resourceFetch').attributes, 'url.full')).toBe('https://shop.test/app.js');
  });
});

describe('otel errors as logs', () => {
  it('records uncaught errors and unhandled rejections with exception attributes', async () => {
    const { b } = await setup();
    b.dispatch('error', { error: new TypeError('boom'), message: 'Uncaught TypeError: boom', filename: 'app.js', lineno: 3, colno: 9 });
    b.dispatch('unhandledrejection', { reason: new Error('late') });
    b.dispatch('unhandledrejection', { reason: 'just a string' });
    b.dispatch('error', {}); // a failed resource load: nothing to report
    await settle();

    const [uncaught, rejected, str] = logs(b);
    expect(logs(b)).toHaveLength(3);
    expect(uncaught).toMatchObject({ severityNumber: 17, severityText: 'ERROR', eventName: 'exception', body: { stringValue: 'boom' } });
    expect(uncaught.timeUnixNano).toBe(`${T0}000000`);
    expect(val(uncaught.attributes, 'exception.type')).toBe('TypeError');
    expect(val(uncaught.attributes, 'exception.message')).toBe('boom');
    expect(val(uncaught.attributes, 'exception.stacktrace')).toContain('TypeError: boom');
    expect(val(uncaught.attributes, 'countly.error.handled')).toBe(false);
    expect(val(uncaught.attributes, 'code.filepath')).toBe('app.js');
    expect(val(rejected.attributes, 'exception.message')).toBe('late');
    expect(val(str.attributes, 'exception.message')).toBe('just a string');
    expect(uncaught.traceId).toBeUndefined();
  });

  it('links a log to the active span, and exposes log() and recordError()', async () => {
    const { b, o } = await setup();
    o.span('work', () => {
      o.recordError(new Error('handled'), { where: 'cart' });
      o.logRecord('warn', 'low stock', { sku: 'a1' });
      b.dispatch('error', { error: new Error('uncaught inside') });
    });
    o.logRecord('info', 'outside');
    await settle();

    const work = named(b, 'work');
    const [handled, warn, uncaught, outside] = logs(b);
    for (const l of [handled, warn, uncaught]) expect([l.traceId, l.spanId]).toEqual([work.traceId, work.spanId]);
    expect(outside.traceId).toBeUndefined();
    expect(val(handled.attributes, 'countly.error.handled')).toBe(true);
    expect(val(handled.attributes, 'where')).toBe('cart');
    expect(warn).toMatchObject({ severityNumber: 13, severityText: 'WARN', body: { stringValue: 'low stock' } });
    expect(outside.severityNumber).toBe(9);
  });

  it('errors: false leaves the page listeners alone', async () => {
    const { b } = await setup({ errors: false });
    b.dispatch('error', { error: new Error('x') });
    await settle();
    expect(logs(b)).toHaveLength(0);
  });
});

describe('otel exporters', () => {
  const hr = (ms: number): [number, number] => [Math.floor(ms / 1000), (ms % 1000) * 1e6];
  const resource = { attributes: { 'service.name': 'checkout-ui', 'service.namespace': 'shop', 'device.id': 'spoof' } };
  const fakeSpan = (over: Record<string, unknown> = {}) => ({
    name: 'GET /users',
    kind: 2,
    spanContext: () => ({ traceId: 'a'.repeat(32), spanId: 'b'.repeat(16), traceState: { serialize: () => 'ot=th:8' } }),
    parentSpanContext: { spanId: 'c'.repeat(16) },
    startTime: hr(T0 + 5),
    endTime: hr(T0 + 25),
    status: { code: 2, message: 'bad' },
    attributes: { 'http.route': '/users', count: 2, nested: { a: [1, 'x'] } },
    events: [{ name: 'exception', time: hr(T0 + 10), attributes: { 'exception.type': 'E' } }],
    links: [{ context: { traceId: 'd'.repeat(32), spanId: 'e'.repeat(16) }, attributes: { k: 'v' } }],
    resource,
    instrumentationScope: { name: 'my-lib', version: '1.2.3' },
    ...over,
  });

  it('converts an SDK ReadableSpan into the same OTLP JSON', async () => {
    const { b, o } = await setup();
    const result = await new Promise((done) => o.spanExporter().export([fakeSpan(), fakeSpan({ parentSpanContext: undefined, parentSpanId: 'f'.repeat(16), name: 'two' })] as Any, done));
    expect(result).toEqual({ code: 0 });
    await settle();

    const [req] = b.otlp('traces');
    const rs = req.body.resourceSpans[0];
    expect(val(rs.resource.attributes, 'service.name')).toBe('checkout-ui');
    expect(val(rs.resource.attributes, 'service.namespace')).toBe('shop');
    expect(val(rs.resource.attributes, 'device.id')).not.toBe('spoof');
    expect(rs.scopeSpans[0].scope).toEqual({ name: 'my-lib', version: '1.2.3' });
    const [s, two] = rs.scopeSpans[0].spans;
    expect(s).toEqual({
      traceId: 'a'.repeat(32),
      spanId: 'b'.repeat(16),
      parentSpanId: 'c'.repeat(16),
      traceState: 'ot=th:8',
      name: 'GET /users',
      kind: 3,
      startTimeUnixNano: `${T0 + 5}000000`,
      endTimeUnixNano: `${T0 + 25}000000`,
      attributes: [
        { key: 'http.route', value: { stringValue: '/users' } },
        { key: 'count', value: { intValue: '2' } },
        { key: 'nested', value: { kvlistValue: { values: [{ key: 'a', value: { arrayValue: { values: [{ intValue: '1' }, { stringValue: 'x' }] } } }] } } },
      ],
      events: [{ timeUnixNano: `${T0 + 10}000000`, name: 'exception', attributes: [{ key: 'exception.type', value: { stringValue: 'E' } }] }],
      links: [{ traceId: 'd'.repeat(32), spanId: 'e'.repeat(16), attributes: [{ key: 'k', value: { stringValue: 'v' } }] }],
      status: { code: 2, message: 'bad' },
    });
    expect(two.parentSpanId).toBe('f'.repeat(16));
  });

  it('converts log records', async () => {
    const { b, o } = await setup();
    const rec = {
      hrTime: hr(T0 + 1),
      severityNumber: 17,
      severityText: 'ERROR',
      body: 'it broke',
      attributes: { 'exception.type': 'E' },
      eventName: 'exception',
      spanContext: { traceId: 'a'.repeat(32), spanId: 'b'.repeat(16), traceFlags: 1 },
      resource: { attributes: { 'service.name': 'checkout-ui' } },
      instrumentationScope: { name: 'lib' },
    };
    const result = await new Promise((done) => o.logRecordExporter().export([rec] as Any, done));
    expect(result).toEqual({ code: 0 });
    await settle();
    const [l] = logs(b);
    expect(l).toMatchObject({ timeUnixNano: `${T0 + 1}000000`, severityNumber: 17, body: { stringValue: 'it broke' }, eventName: 'exception', traceId: 'a'.repeat(32), flags: 1 });
    expect(val(b.otlp('logs')[0].body.resourceLogs[0].resource.attributes, 'service.name')).toBe('checkout-ui');
  });

  it('forceFlush and shutdown send what is batched', async () => {
    const { b, o } = await setup();
    o.startSpan('x').end();
    await o.spanExporter().forceFlush();
    await vi.advanceTimersByTimeAsync(10);
    expect(spans(b)).toHaveLength(1);
  });
});

describe('otel consent and sampling', () => {
  it('records nothing and propagates nothing until the apm consent is given', async () => {
    const b = installBrowser();
    const c = new Countly({ ...cfg, features: [Consent, [Otel, { pageLoad: false, flushMs: 1000 }]] });
    await c.ready;
    const o = c.get(Otel);
    const s = o.startSpan('denied');
    expect(s.isRecording()).toBe(false);
    s.end();
    o.recordError(new Error('denied'));
    await fetch('https://shop.test/api');
    b.dispatch('error', { error: new Error('x') });
    await settle();
    expect(b.otlp('traces')).toHaveLength(0);
    expect(b.otlp('logs')).toHaveLength(0);
    expect(((b.sent.find((x) => x.url === 'https://shop.test/api')?.headers) as unknown as Headers | undefined)?.get?.('traceparent') ?? null).toBeNull();

    c.get(Consent).add('apm');
    o.startSpan('granted').end();
    await settle();
    expect(spans(b).map((x) => x.name)).toEqual(['granted']);

    c.get(Consent).remove('apm');
    o.startSpan('withdrawn').end();
    await settle();
    expect(spans(b)).toHaveLength(1);
  });

  it('drops a batch whose consent was withdrawn before it was queued, and honours a custom name', async () => {
    const b = installBrowser();
    const c = new Countly({ ...cfg, features: [Consent, [Otel, { pageLoad: false, flushMs: 1000, consent: 'events' }]] });
    await c.ready;
    c.get(Consent).add('events');
    const o = c.get(Otel);
    o.startSpan('kept-then-dropped').end();
    c.get(Consent).remove('events');
    await settle();
    expect(b.otlp('traces')).toHaveLength(0);
    c.get(Consent).add('events');
    o.startSpan('ok').end();
    await settle();
    expect(spans(b).map((x) => x.name)).toEqual(['ok']);
  });

  it('samples per trace at the root and marks the sampling probability in the trace state', async () => {
    const { b, o } = await setup({ sampleRate: 0.5 });
    const random = vi.spyOn(Math, 'random');
    random.mockReturnValueOnce(0.4);
    const kept = o.startSpan('kept');
    const child = o.startSpan('child', { parent: kept });
    child.end();
    kept.end();
    random.mockReturnValueOnce(0.6);
    const dropped = o.startSpan('dropped');
    const droppedChild = o.startSpan('dropped-child', { parent: dropped });
    expect(dropped.traceparent()).toMatch(/-00$/);
    expect(droppedChild.traceparent()).toMatch(/-00$/);
    droppedChild.end();
    dropped.end();
    await settle();
    expect(spans(b).map((s) => s.name)).toEqual(['child', 'kept']);
    expect(spans(b).map((s) => s.traceState)).toEqual(['ot=th:8', 'ot=th:8']);
    expect(spans(b).every((s) => s.traceId === kept.traceId)).toBe(true);
  });

  it('sampleRate 0 sends nothing; a rate of 0.1 states its threshold', async () => {
    const zero = await setup({ sampleRate: 0 });
    zero.o.startSpan('x').end();
    await settle();
    expect(spans(zero.b)).toHaveLength(0);
    vi.unstubAllGlobals();
    const tenth = await setup({ sampleRate: 0.1 });
    vi.spyOn(Math, 'random').mockReturnValue(0.01);
    tenth.o.startSpan('x').end();
    await settle();
    expect(spans(tenth.b)[0].traceState).toBe('ot=th:e6666666');
  });
});

describe('otel delivery', () => {
  it('batches by size and by time, and sends at once when the page is hidden', async () => {
    const { b, o } = await setup({ maxBatch: 3, flushMs: 10_000 });
    for (let i = 0; i < 3; i++) o.startSpan(`s${i}`).end();
    await vi.advanceTimersByTimeAsync(10);
    expect(b.otlp('traces')).toHaveLength(1);
    expect(spans(b)).toHaveLength(3);
    o.startSpan('late').end();
    await vi.advanceTimersByTimeAsync(5000);
    expect(spans(b)).toHaveLength(3);
    b.fire('pagehide');
    await vi.advanceTimersByTimeAsync(10);
    expect(spans(b)).toHaveLength(4);
    o.startSpan('timed').end();
    await vi.advanceTimersByTimeAsync(10_100);
    expect(spans(b)).toHaveLength(5);
  });

  it('keeps a request in the persisted queue and retries it until the server takes it', async () => {
    const { b, c, o } = await setup({}, { answers: [{ status: 503, body: '' }, { status: 200, body: '{}' }] });
    o.startSpan('x').end();
    await settle(1100);
    expect(b.otlp('traces')).toHaveLength(1);
    const queued = [...b.localStorage.map].find(([k]) => k.startsWith('cly/APP/q/'));
    expect(JSON.parse(queued![1])[0]).toMatchObject({ r: { p: '/v2/v1/traces' } });
    await settle(5000);
    // The retry carried the same body; a 200 without "result" is delivered for OTLP.
    const [first, second] = b.otlp('traces');
    expect(second.body).toEqual(first.body);
    await settle(60_000);
    expect(b.otlp('traces')).toHaveLength(2);
    expect(b.localStorage.map.has([...b.localStorage.map.keys()].find((k) => k.startsWith('cly/APP/q/'))!)).toBe(false);
    c.stop();
  });

  it('drops a request the server rejects with a 4xx', async () => {
    const { b, o } = await setup({}, { answers: [{ status: 400, body: '{}' }] });
    o.startSpan('x').end();
    await settle(1100);
    await settle(120_000);
    expect(b.otlp('traces')).toHaveLength(1);
  });

  it('survives a reload: a request left in the queue goes out from the next page', async () => {
    const storage = new MemStorage();
    const first = installBrowser({ storage, answers: Array.from({ length: 50 }, () => ({ status: 503, body: '' })) });
    const c1 = new Countly({ ...cfg, features: [[Otel, { pageLoad: false, flushMs: 1000 }]] });
    await c1.ready;
    c1.get(Otel).startSpan('survivor').end();
    await settle(1100);
    expect(first.otlp('traces').length).toBeGreaterThan(0);
    c1.stop();
    vi.unstubAllGlobals();
    const second = installBrowser({ storage });
    const c2 = new Countly({ ...cfg, features: [[Otel, { pageLoad: false, flushMs: 1000 }]] });
    await c2.ready;
    await settle(60_000);
    expect(spans(second).map((s) => s.name)).toEqual(['survivor']);
  });
});

describe('otel stop', () => {
  it('restores fetch, XHR, history and the listeners, and stops tracing', async () => {
    class FakeXhr {
      open() {}
      send() {}
      setRequestHeader() {}
      addEventListener() {}
    }
    vi.stubGlobal('XMLHttpRequest', FakeXhr);
    const b = installBrowser();
    const [fetch0, open0, send0, push0, replace0] = [globalThis.fetch, FakeXhr.prototype.open, FakeXhr.prototype.send, history.pushState, history.replaceState];
    const c = new Countly({ ...cfg, features: [[Otel, { flushMs: 1000, pageLoad: false }]] });
    await c.ready;
    expect(globalThis.fetch).not.toBe(fetch0);
    expect(FakeXhr.prototype.open).not.toBe(open0);
    expect(history.pushState).not.toBe(push0);
    c.get(Otel).flushBatch();
    c.stop();
    expect(globalThis.fetch).toBe(fetch0);
    expect(FakeXhr.prototype.open).toBe(open0);
    expect(FakeXhr.prototype.send).toBe(send0);
    expect(history.pushState).toBe(push0);
    expect(history.replaceState).toBe(replace0);
    b.dispatch('error', { error: new Error('after stop') });
    history.pushState({}, '', '/gone');
    await fetch('https://shop.test/x');
    await settle();
    expect(spans(b)).toHaveLength(0);
    expect(logs(b)).toHaveLength(0);
  });

  it('leaves a patch that someone wrapped on top in place, but turns it into a pass-through', async () => {
    const b = installBrowser();
    const c = new Countly({ ...cfg, features: [[Otel, { flushMs: 1000, pageLoad: false }]] });
    await c.ready;
    const ours = globalThis.fetch;
    const theirs = vi.fn((...a: Parameters<typeof fetch>) => ours(...a));
    vi.stubGlobal('fetch', theirs);
    c.stop();
    expect(globalThis.fetch).toBe(theirs);
    await fetch('https://shop.test/x');
    await settle();
    expect(spans(b)).toHaveLength(0);
  });

  it('options switch instrumentation off one by one', async () => {
    const b = installBrowser();
    const f0 = globalThis.fetch;
    const p0 = history.pushState;
    const c = new Countly({ ...cfg, features: [[Otel, { flushMs: 1000, pageLoad: false, fetch: false, routes: false }]] });
    await c.ready;
    expect(globalThis.fetch).toBe(f0);
    expect(history.pushState).toBe(p0);
    void b;
  });
});
