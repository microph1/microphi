/**
 * OpenTelemetry (`@microphi/countly-web/otel`). Gate: `apm` (option `consent`).
 *
 * Sends traces and logs as OTLP/HTTP JSON to the Countly APM ingest
 * (`<url>/v2/v1/traces` and `/logs`, header `X-Countly-App-Key`), through the
 * core's persisted multi-tab queue: what is batched survives a reload and is
 * sent by one tab. Device and session are resource attributes of every batch.
 *
 * Two layers, use either or both: a built-in tracer with browser
 * auto-instrumentation (`startSpan`, `span`, fetch, XHR, routes, page load,
 * uncaught errors), and exporters (`spanExporter`, `logRecordExporter`) for
 * apps that already run the OpenTelemetry SDK.
 */

import { Feature, type Countly } from '../index.js';
import type { DeviceIdChange } from '../types.js';
import {
  type Attributes,
  type OtlpLog,
  type Severity,
  SCOPE,
  SEVERITY,
  anyValue,
  exceptionAttributes,
  keyValues,
  logsRequest,
  newSpanId,
  newTraceId,
  nanos,
  traceStateFor,
  tracesRequest,
} from './otel/encode.js';
import {
  type ExportResult,
  type LogRecordExporterLike,
  type SpanExporterLike,
  group,
  logToOtlp,
  spanToOtlp,
} from './otel/exporter.js';
import { type Host, observeErrors, observePageLoad, patchFetch, patchHistory, patchXhr } from './otel/instrument.js';
import { Span, type SpanContext, type SpanOptions } from './otel/span.js';

export { Span, type SpanContext, type SpanOptions, type SpanStatus } from './otel/span.js';
export type { Attributes, AttrValue, Severity, SpanKind } from './otel/encode.js';
export type { LogRecordExporterLike, ReadableLogRecordLike, ReadableSpanLike, SpanExporterLike } from './otel/exporter.js';

export interface OtelOptions {
  /** `service.name`; default the page's host name. */
  serviceName?: string;
  /** Extra resource attributes, e.g. `{ 'deployment.environment': 'prod' }`. */
  resource?: Attributes;
  /** Consent name this feature is gated on (default `'apm'`); only matters when Consent is installed. */
  consent?: string;
  /** Share of traces kept, 0 to 1, decided at the root of each trace (default 1). */
  sampleRate?: number;
  /** Milliseconds a record waits to be batched (default 5000). */
  flushMs?: number;
  /** Spans or logs that make a batch go out at once (default 50). */
  maxBatch?: number;
  /** Page load as a trace: navigation and resource timing (default true). */
  pageLoad?: boolean;
  /** Client spans for `fetch` (default true). */
  fetch?: boolean;
  /** Client spans for `XMLHttpRequest` (default true). */
  xhr?: boolean;
  /** `route_change` spans for pushState, replaceState and popstate (default true). */
  routes?: boolean;
  /** Uncaught errors and unhandled rejections as exception logs (default true). */
  errors?: boolean;
  /** Origins (or URL prefixes, or patterns) that get a `traceparent` header; default the page's own origin. */
  propagateTo?: Array<string | RegExp>;
  /** Requests that are not traced at all. */
  ignoreUrls?: Array<string | RegExp>;
}

const TRACES = '/v2/v1/traces';
const LOGS = '/v2/v1/logs';
/** The SDK's own requests to the Countly server, relative to its URL. */
const OWN_PATHS = ['/i', '/o/sdk', '/v2/v1'];

const matches = (url: URL, list: ReadonlyArray<string | RegExp> | undefined): boolean =>
  !!list?.some((m) => (typeof m === 'string' ? url.origin === m || url.href.startsWith(m) : m.test(url.href)));

function isThenable(v: unknown): v is PromiseLike<unknown> {
  return !!v && typeof (v as PromiseLike<unknown>).then === 'function';
}

export class Otel extends Feature<OtelOptions> {
  static override readonly id = 'otel';
  /** `span` runs your function: its errors are yours, not the SDK's. */
  static override readonly unguarded = ['span'];

  private spans: unknown[] = [];
  private logs: OtlpLog[] = [];
  private timer: ReturnType<typeof setTimeout> | undefined;
  private current: Span | undefined;
  private undo: Array<() => void> = [];
  private browser: Attributes | undefined;
  private readonly host: Host;

  constructor(core: Countly, options?: OtelOptions) {
    super(core, options);
    this.host = {
      startSpan: (name, o) => this.startSpan(name, o),
      activate: (s) => this.activate(s),
      deactivate: (s) => this.deactivate(s),
      recordError: (e, a) => this.recordError(e, a),
      isOwn: (u) => this.isOwn(u),
      propagates: (u) => matches(u, this.options.propagateTo ?? [location.origin]),
      ignored: (u) => matches(u, this.options.ignoreUrls),
    };
  }

  // ---- tracer -----------------------------------------------------------------

  /**
   * Starts a span; end it with `end()`. Its parent is the active span unless
   * `parent` says otherwise (`null` starts a new trace). Nothing is recorded,
   * and no error thrown, when consent is missing or the trace is sampled out.
   */
  startSpan(name: string, options: SpanOptions = {}): Span {
    const allowed = this.core.allowed(this.gate);
    const parent = options.parent === undefined ? this.current : options.parent;
    const pc: SpanContext | undefined = parent ? (parent instanceof Span ? parent.spanContext() : parent) : undefined;
    const rate = Math.min(1, Math.max(0, this.options.sampleRate ?? 1));
    const sampled = pc ? (pc.traceFlags & 1) === 1 : rate >= 1 || Math.random() < rate;
    return new Span(
      { now: () => this.now(), ended: (s) => this.push(this.spans, s.toOtlp(), TRACES) },
      name,
      pc?.traceId ?? newTraceId(),
      newSpanId(),
      pc?.spanId,
      options.kind ?? 'internal',
      options.startTime ?? this.now(),
      options.attributes,
      allowed && sampled,
      pc ? pc.traceState : traceStateFor(rate),
      allowed,
      options.links,
    );
  }

  /**
   * Runs `fn` inside a new span that is active meanwhile (until the returned
   * promise settles, if it returns one), and ends it with the result: a throw
   * or rejection is recorded on the span, which gets the error status, and
   * rethrown. Spans and `fetch` calls started inside become its children.
   */
  span<T>(name: string, fn: (span: Span) => T, options?: SpanOptions): T {
    const s = this.startSpan(name, options);
    this.activate(s);
    const fail = (e: unknown) => {
      s.recordException(e).setStatus({ code: 'error', message: String((e as Error)?.message ?? e) });
      this.deactivate(s);
      s.end();
    };
    let out: T;
    try {
      out = fn(s);
    } catch (e) {
      fail(e);
      throw e;
    }
    if (!isThenable(out)) {
      this.deactivate(s);
      s.end();
      return out;
    }
    return out.then(
      (v) => (this.deactivate(s), s.end(), v),
      (e: unknown) => {
        fail(e);
        throw e;
      },
    ) as T;
  }

  /** The active span, if any. */
  active(): Span | undefined {
    return this.current;
  }

  // ---- logs -------------------------------------------------------------------

  /** An OTLP log record, linked to the active span's trace. */
  logRecord(severity: Severity, body: string, attributes?: Attributes): void {
    this.record(severity, body, attributes);
  }

  /** An error as a log record with `exception.type`, `.message` and `.stacktrace`. */
  recordError(error: unknown, attributes?: Attributes): void {
    const ex = exceptionAttributes(error);
    this.record('error', String(ex['exception.message']), { ...ex, 'countly.error.handled': true, ...attributes }, 'exception');
  }

  // ---- OpenTelemetry SDK exporters --------------------------------------------

  /** An OpenTelemetry `SpanExporter`: hand it to a `BatchSpanProcessor`. */
  spanExporter(): SpanExporterLike {
    return {
      export: (spans, done) =>
        this.exportAll(done, () =>
          group(spans, spanToOtlp).every((g) =>
            g.scopes.every((s) => this.enqueueJson(TRACES, tracesRequest(this.resource(g.resource?.attributes), s.items, s.scope ?? SCOPE), this.gate)),
          ),
        ),
      shutdown: async () => this.flushBatch(),
      forceFlush: async () => this.flushBatch(),
    };
  }

  /** An OpenTelemetry `LogRecordExporter`. */
  logRecordExporter(): LogRecordExporterLike {
    return {
      export: (logs, done) =>
        this.exportAll(done, () =>
          group(logs, logToOtlp).every((g) =>
            g.scopes.every((s) => this.enqueueJson(LOGS, logsRequest(this.resource(g.resource?.attributes), s.items, s.scope ?? SCOPE), this.gate)),
          ),
        ),
      shutdown: async () => this.flushBatch(),
      forceFlush: async () => this.flushBatch(),
    };
  }

  /** Queues what is batched now. Call it before `countly.stop()`, which drops it. */
  flushBatch(): void {
    clearTimeout(this.timer);
    this.timer = undefined;
    const [spans, logs] = [this.spans, this.logs];
    this.spans = [];
    this.logs = [];
    if (spans.length) this.enqueueJson(TRACES, tracesRequest(this.resource(), spans), this.gate);
    if (logs.length) this.enqueueJson(LOGS, logsRequest(this.resource(), logs), this.gate);
  }

  // ---- lifecycle ----------------------------------------------------------------

  override start(): void {
    const o = this.options;
    if (o.errors ?? true) this.undo.push(observeErrors(this.host));
    if (o.fetch ?? true) this.undo.push(patchFetch(this.host));
    if (o.xhr ?? true) this.undo.push(patchXhr(this.host));
    if (o.routes ?? true) this.undo.push(patchHistory(this.host));
    if (o.pageLoad ?? true) this.undo.push(observePageLoad(this.host));
  }

  override stop(): void {
    for (const undo of this.undo.splice(0).reverse()) undo();
    clearTimeout(this.timer);
    this.timer = undefined;
    this.current = undefined;
  }

  override pageHidden(): void {
    this.flushBatch();
  }

  // What was recorded so far belongs to the old device id.
  override deviceIdChanging(_change: DeviceIdChange): void {
    this.flushBatch();
  }

  // ---- internals ----------------------------------------------------------------

  private get gate(): string {
    return this.options.consent ?? 'apm';
  }

  private activate(span: Span): void {
    span.prevActive = this.current;
    this.current = span;
  }

  /** Back to the span that was active before, skipping any that ended meanwhile. */
  private deactivate(span: Span): void {
    if (this.current !== span) return;
    let prev = span.prevActive;
    while (prev?.ended) prev = prev.prevActive;
    this.current = prev;
  }

  private isOwn(url: URL): boolean {
    const base = new URL(this.core.settings.url.trim());
    const root = base.pathname.replace(/\/+$/, '');
    return url.origin === base.origin && OWN_PATHS.some((p) => url.pathname === root + p || url.pathname.startsWith(`${root}${p}/`));
  }

  private record(severity: Severity, body: string, attributes?: Attributes, eventName?: string): void {
    if (!this.core.allowed(this.gate)) return;
    const link = this.current?.spanContext();
    const time = nanos(this.now());
    const rec: OtlpLog = {
      timeUnixNano: time,
      observedTimeUnixNano: time,
      severityNumber: SEVERITY[severity],
      severityText: severity.toUpperCase(),
      body: anyValue(String(body)) ?? {},
      attributes: keyValues(attributes),
    };
    if (eventName) rec.eventName = eventName;
    if (link && link.traceFlags & 1) Object.assign(rec, { traceId: link.traceId, spanId: link.spanId, flags: 1 });
    this.push(this.logs, rec, LOGS);
  }

  private push(buffer: unknown[], record: unknown, _kind: string): void {
    buffer.push(record);
    if (buffer.length >= Math.max(1, this.options.maxBatch ?? 50)) this.flushBatch();
    else this.timer ??= setTimeout(() => this.flushBatch(), this.options.flushMs ?? 5000);
  }

  private exportAll(done: (r: ExportResult) => void, run: () => boolean): void {
    try {
      if (!this.core.allowed(this.gate)) return done({ code: 0 });
      done(run() ? { code: 0 } : { code: 1, error: new Error('countly-web is not accepting telemetry') });
    } catch (error) {
      done({ code: 1, error: error as Error });
    }
  }

  /** Resource attributes of a batch: the SDK's, with the exporting app's own `service.*` and the like winning. */
  private resource(own?: Attributes): ReturnType<typeof keyValues> {
    const id = this.core.deviceId();
    const base: Attributes = {
      'service.name': this.options.serviceName ?? (location.hostname || 'browser'),
      'service.version': this.core.settings.appVersion,
      'telemetry.sdk.name': SCOPE.name,
      'telemetry.sdk.language': 'webjs',
      'telemetry.sdk.version': SCOPE.version,
      ...(this.browser ??= browserAttributes()),
      'url.full': location.href,
      ...this.options.resource,
    };
    const identity: Attributes = { 'device.id': id, 'countly.device_id': id, 'session.id': this.sessionId() };
    return keyValues({ ...base, ...own, ...identity });
  }

  /** The id Sessions keeps in its storage, while that session is alive. */
  private sessionId(): string | undefined {
    try {
      const s = JSON.parse(this.core.storage('sessions').get('state') ?? 'null');
      return s && s.e > this.now() && typeof s.i === 'string' ? s.i : undefined;
    } catch {
      return undefined;
    }
  }
}

function browserAttributes(): Attributes {
  const ua = navigator.userAgent;
  const safari = /Version\/([\d.]+).*Safari/.exec(ua);
  const m =
    /(Edg)\/([\d.]+)/.exec(ua) ??
    /(OPR)\/([\d.]+)/.exec(ua) ??
    /(Chrome)\/([\d.]+)/.exec(ua) ??
    /(Firefox)\/([\d.]+)/.exec(ua) ??
    (safari && [safari[0], 'Safari', safari[1]]);
  const data = (navigator as Navigator & { userAgentData?: { platform?: string; mobile?: boolean } }).userAgentData;
  return {
    'user_agent.original': ua,
    'browser.name': m ? ({ Edg: 'Edge', OPR: 'Opera' } as Record<string, string>)[m[1]] ?? m[1] : undefined,
    'browser.version': m?.[2],
    'browser.language': navigator.language,
    'browser.platform': data?.platform,
    'browser.mobile': data?.mobile,
  };
}
