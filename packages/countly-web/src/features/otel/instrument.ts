/** Browser auto-instrumentation: fetch, XHR, route changes, page load, uncaught errors. Each returns its undo. */

import type { Attributes } from './encode.js';
import type { Span, SpanOptions } from './span.js';

export interface Host {
  startSpan(name: string, options?: SpanOptions): Span;
  /** Makes `span` the active one until `deactivate`. */
  activate(span: Span): void;
  deactivate(span: Span): void;
  recordError(error: unknown, attributes?: Attributes): void;
  /** A request of the SDK itself to the Countly server. */
  isOwn(url: URL): boolean;
  propagates(url: URL): boolean;
  /** Anything that asked to be left out (`ignoreUrls`). */
  ignored(url: URL): boolean;
}

function parse(input: string | URL | { url: string }): URL | undefined {
  try {
    const raw = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const u = new URL(raw, location.href);
    u.username = u.password = '';
    return u;
  } catch {
    return undefined;
  }
}

function httpAttributes(method: string, url: URL): Attributes {
  return {
    'http.request.method': method,
    'url.full': url.href,
    'url.scheme': url.protocol.slice(0, -1),
    'server.address': url.hostname,
    'server.port': url.port ? Number(url.port) : url.protocol === 'https:' ? 443 : 80,
  };
}

function finish(span: Span, status: number | undefined, error?: unknown): void {
  if (status) {
    span.setAttribute('http.response.status_code', status);
    if (status >= 400) span.setAttribute('error.type', String(status)).setStatus({ code: 'error' });
  }
  if (error !== undefined) {
    const name = (error as Error)?.name;
    span.recordException(error).setAttribute('error.type', name || 'Error').setStatus({ code: 'error', message: String((error as Error)?.message ?? error) });
  }
  span.end();
}

export function patchFetch(host: Host): () => void {
  const original = globalThis.fetch;
  if (typeof original !== 'function') return () => {};
  let on = true;
  const patched = function (this: unknown, input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
    const url = on ? parse(input as string | URL | Request) : undefined;
    if (!url || host.isOwn(url) || host.ignored(url)) return original.call(this, input, init);
    const method = (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase();
    const span = host.startSpan(`${method} ${url.host}`, { kind: 'client', attributes: httpAttributes(method, url) });
    if (span.propagates && host.propagates(url)) {
      const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
      headers.set('traceparent', span.traceparent());
      init = { ...init, headers };
    }
    return original.call(this, input, init).then(
      (res) => (finish(span, res.status), res),
      (err: unknown) => {
        finish(span, undefined, err);
        throw err;
      },
    );
  };
  globalThis.fetch = patched as typeof fetch;
  return () => {
    on = false;
    if (globalThis.fetch === patched) globalThis.fetch = original;
  };
}

export function patchXhr(host: Host): () => void {
  const proto = globalThis.XMLHttpRequest?.prototype;
  if (!proto) return () => {};
  const { open, send } = proto;
  let on = true;
  const calls = new WeakMap<XMLHttpRequest, { method: string; url: URL | undefined }>();
  const patchedOpen = function (this: XMLHttpRequest, method: string, url: string | URL, ...rest: unknown[]) {
    calls.set(this, { method: String(method).toUpperCase(), url: parse(url) });
    return (open as (...a: unknown[]) => void).call(this, method, url, ...rest);
  } as typeof proto.open;
  const patchedSend = function (this: XMLHttpRequest, body?: Document | XMLHttpRequestBodyInit | null) {
    const call = calls.get(this);
    const url = call?.url;
    if (on && call && url && !host.isOwn(url) && !host.ignored(url)) {
      const span = host.startSpan(`${call.method} ${url.host}`, { kind: 'client', attributes: httpAttributes(call.method, url) });
      if (span.propagates && host.propagates(url)) this.setRequestHeader('traceparent', span.traceparent());
      this.addEventListener('loadend', () => {
        if (this.status) finish(span, this.status);
        else finish(span, undefined, new Error('network error, abort or timeout'));
      });
    }
    return send.call(this, body);
  };
  proto.open = patchedOpen;
  proto.send = patchedSend;
  return () => {
    on = false;
    if (proto.open === patchedOpen) proto.open = open;
    if (proto.send === patchedSend) proto.send = send;
  };
}

export function patchHistory(host: Host): () => void {
  let on = true;
  let current = location.href;
  const route = (type: 'push' | 'replace' | 'pop', previous: string) => {
    if (!on || location.href === previous) return;
    const url = parse(location.href);
    if (!url) return;
    const span = host.startSpan('route_change', {
      parent: null,
      attributes: {
        'url.full': url.href,
        'url.path': url.pathname,
        'countly.route.type': type,
        'countly.route.previous': new URL(previous, location.href).pathname,
      },
    });
    // Active until the next paint, so what the route starts is in its trace.
    host.activate(span);
    const end = () => {
      host.deactivate(span);
      span.end();
    };
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => setTimeout(end, 0));
    else setTimeout(end, 0);
  };
  const wrap = (name: 'pushState' | 'replaceState', type: 'push' | 'replace') => {
    const original = history[name];
    const patched = function (this: History, ...args: Parameters<History['pushState']>) {
      const previous = current;
      const result = original.apply(this, args);
      current = location.href;
      route(type, previous);
      return result;
    };
    history[name] = patched;
    return () => {
      if (history[name] === patched) history[name] = original;
    };
  };
  const undo = [wrap('pushState', 'push'), wrap('replaceState', 'replace')];
  const abort = new AbortController();
  const popstate = () => {
    const previous = current;
    current = location.href;
    route('pop', previous);
  };
  addEventListener('popstate', popstate, { signal: abort.signal });
  return () => {
    on = false;
    undo.forEach((u) => u());
    abort.abort();
  };
}

export function observeErrors(host: Host): () => void {
  const abort = new AbortController();
  addEventListener(
    'error',
    (e) => {
      const ev = e as ErrorEvent;
      // A failed <img> or <script> has no error object and no message.
      const err = ev.error ?? (ev.message ? new Error(ev.message) : undefined);
      if (err === undefined) return;
      host.recordError(err, {
        'countly.error.handled': false,
        ...(ev.filename ? { 'code.filepath': ev.filename, 'code.lineno': ev.lineno, 'code.column': ev.colno } : {}),
      });
    },
    { signal: abort.signal },
  );
  addEventListener(
    'unhandledrejection',
    (e) => {
      const reason = (e as PromiseRejectionEvent).reason;
      host.recordError(reason, { 'countly.error.handled': false, 'countly.error.source': 'unhandledrejection' });
    },
    { signal: abort.signal },
  );
  return () => abort.abort();
}

interface Timing {
  startTime: number;
  fetchStart: number;
  responseStart: number;
  responseEnd: number;
  domInteractive: number;
  domContentLoadedEventEnd: number;
  domComplete: number;
  loadEventEnd: number;
  nextHopProtocol: string;
  encodedBodySize: number;
  type: string;
}

const MAX_RESOURCES = 100;

/** The page load as one trace: `documentLoad`, with `documentFetch` and a `resourceFetch` per subresource. */
export function observePageLoad(host: Host): () => void {
  if (typeof performance?.getEntriesByType !== 'function') return () => {};
  let timer: ReturnType<typeof setTimeout> | undefined;
  const abort = new AbortController();
  const origin = () => performance.timeOrigin;
  const report = () => {
    const nav = performance.getEntriesByType('navigation')[0] as unknown as Timing | undefined;
    if (!nav) return;
    const url = parse(location.href);
    const root = host.startSpan('documentLoad', {
      parent: null,
      startTime: origin() + nav.startTime,
      attributes: {
        'url.full': url?.href ?? location.href,
        'url.path': url?.pathname,
        'http.response.body.size': nav.encodedBodySize,
        'network.protocol.name': nav.nextHopProtocol,
        'browser.navigation.type': nav.type,
      },
    });
    for (const name of ['fetchStart', 'responseStart', 'domInteractive', 'domContentLoadedEventEnd', 'domComplete', 'loadEventEnd'] as const) {
      if (nav[name] > 0) root.addEvent(name, undefined, origin() + nav[name]);
    }
    host
      .startSpan('documentFetch', { parent: root, startTime: origin() + nav.fetchStart, attributes: { 'url.full': url?.href } })
      .end(origin() + nav.responseEnd);
    const resources = performance.getEntriesByType('resource') as unknown as Array<
      Timing & { name: string; initiatorType: string; responseStatus?: number }
    >;
    for (const r of resources.slice(0, MAX_RESOURCES)) {
      const u = parse(r.name);
      // fetch and XHR calls have spans of their own.
      if (!u || r.initiatorType === 'fetch' || r.initiatorType === 'xmlhttprequest' || host.isOwn(u) || host.ignored(u)) continue;
      host
        .startSpan('resourceFetch', {
          parent: root,
          kind: 'client',
          startTime: origin() + r.startTime,
          attributes: {
            'url.full': u.href,
            'http.response.body.size': r.encodedBodySize,
            'http.response.status_code': r.responseStatus || undefined,
            'browser.resource.initiator': r.initiatorType,
          },
        })
        .end(origin() + r.responseEnd);
    }
    root.end(origin() + nav.loadEventEnd);
  };
  const schedule = () => {
    // loadEventEnd is set once the load handlers have returned.
    timer = setTimeout(report, 0);
  };
  if (document.readyState === 'complete') schedule();
  else addEventListener('load', schedule, { once: true, signal: abort.signal });
  return () => {
    clearTimeout(timer);
    abort.abort();
  };
}
