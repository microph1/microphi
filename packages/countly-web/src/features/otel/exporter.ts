/**
 * Conversion of OpenTelemetry SDK data to OTLP/JSON, by duck typing: this file
 * imports nothing from `@opentelemetry/*`, so the numeric enums are inlined
 * (SDK `SpanKind` is 0-based, OTLP 1-based; status codes and severity numbers
 * are the same in both).
 */

import { type Attributes, hrNanos, keyValues } from './encode.js';

type Hr = readonly [number, number];

interface Scope {
  name: string;
  version?: string;
}
interface ResourceLike {
  attributes?: Attributes;
}
interface SpanContextLike {
  traceId: string;
  spanId: string;
  traceState?: { serialize?(): string };
}

/** The part of the SDK's `ReadableSpan` that is read. */
export interface ReadableSpanLike {
  name: string;
  kind: number;
  spanContext(): SpanContextLike;
  parentSpanId?: string;
  parentSpanContext?: { spanId: string };
  startTime: Hr;
  endTime: Hr;
  status: { code: number; message?: string };
  attributes: Attributes;
  events: ReadonlyArray<{ name: string; time: Hr; attributes?: Attributes }>;
  links: ReadonlyArray<{ context: SpanContextLike; attributes?: Attributes }>;
  resource?: ResourceLike;
  instrumentationScope?: Scope;
  instrumentationLibrary?: Scope;
}

/** The part of the SDK's `ReadableLogRecord` that is read. */
export interface ReadableLogRecordLike {
  hrTime: Hr;
  hrTimeObserved?: Hr;
  severityNumber?: number;
  severityText?: string;
  body?: unknown;
  attributes: Attributes;
  eventName?: string;
  spanContext?: { traceId: string; spanId: string; traceFlags?: number };
  resource?: ResourceLike;
  instrumentationScope?: Scope;
}

/** `ExportResultCode`: 0 success, 1 failed. */
export interface ExportResult {
  code: 0 | 1;
  error?: Error;
}

/** What `spanExporter()` returns: an OTel `SpanExporter`. */
export interface SpanExporterLike {
  export(spans: ReadableSpanLike[], resultCallback: (result: ExportResult) => void): void;
  shutdown(): Promise<void>;
  forceFlush(): Promise<void>;
}
/** What `logRecordExporter()` returns: an OTel `LogRecordExporter`. */
export interface LogRecordExporterLike {
  export(logs: ReadableLogRecordLike[], resultCallback: (result: ExportResult) => void): void;
  shutdown(): Promise<void>;
  forceFlush?(): Promise<void>;
}

export function spanToOtlp(s: ReadableSpanLike) {
  const ctx = s.spanContext();
  const parent = s.parentSpanContext?.spanId ?? s.parentSpanId;
  const state = ctx.traceState?.serialize?.();
  return {
    traceId: ctx.traceId,
    spanId: ctx.spanId,
    ...(parent ? { parentSpanId: parent } : {}),
    ...(state ? { traceState: state } : {}),
    name: s.name,
    kind: (s.kind ?? 0) + 1,
    startTimeUnixNano: hrNanos(s.startTime),
    endTimeUnixNano: hrNanos(s.endTime),
    attributes: keyValues(s.attributes),
    events: (s.events ?? []).map((e) => ({ timeUnixNano: hrNanos(e.time), name: e.name, attributes: keyValues(e.attributes) })),
    links: (s.links ?? []).map((l) => {
      const ls = l.context.traceState?.serialize?.();
      return { traceId: l.context.traceId, spanId: l.context.spanId, ...(ls ? { traceState: ls } : {}), attributes: keyValues(l.attributes) };
    }),
    status: { code: s.status?.code ?? 0, ...(s.status?.code === 2 && s.status.message ? { message: s.status.message } : {}) },
  };
}

export function logToOtlp(r: ReadableLogRecordLike) {
  const body = typeof r.body === 'string' ? { stringValue: r.body } : r.body === undefined ? undefined : { stringValue: JSON.stringify(r.body) };
  const sc = r.spanContext;
  return {
    timeUnixNano: hrNanos(r.hrTime),
    observedTimeUnixNano: hrNanos(r.hrTimeObserved ?? r.hrTime),
    severityNumber: r.severityNumber ?? 0,
    severityText: r.severityText ?? '',
    ...(body ? { body } : {}),
    attributes: keyValues(r.attributes),
    ...(r.eventName ? { eventName: r.eventName } : {}),
    ...(sc ? { traceId: sc.traceId, spanId: sc.spanId, flags: sc.traceFlags ?? 0 } : {}),
  };
}

/** Groups records by resource, then scope, in first-seen order. */
export function group<T extends { resource?: ResourceLike; instrumentationScope?: Scope; instrumentationLibrary?: Scope }, O>(
  items: readonly T[],
  convert: (item: T) => O,
): Array<{ resource: ResourceLike | undefined; scopes: Array<{ scope: Scope | undefined; items: O[] }> }> {
  const byResource = new Map<ResourceLike | undefined, Map<string, { scope: Scope | undefined; items: O[] }>>();
  for (const item of items) {
    const scope = item.instrumentationScope ?? item.instrumentationLibrary;
    const scopes = byResource.get(item.resource) ?? new Map();
    byResource.set(item.resource, scopes);
    const key = `${scope?.name}@${scope?.version}`;
    const entry = scopes.get(key) ?? { scope, items: [] };
    scopes.set(key, entry);
    entry.items.push(convert(item));
  }
  return [...byResource].map(([resource, scopes]) => ({ resource, scopes: [...scopes.values()] }));
}
