/** OTLP/JSON encoding helpers: ids, times, attribute values, trace state. */

export type AttrValue = string | number | boolean | null | undefined | AttrValue[] | { [key: string]: AttrValue };
export type Attributes = Record<string, AttrValue>;

export interface OtlpAnyValue {
  stringValue?: string;
  boolValue?: boolean;
  intValue?: string;
  doubleValue?: number;
  arrayValue?: { values: OtlpAnyValue[] };
  kvlistValue?: { values: OtlpKeyValue[] };
}
export interface OtlpKeyValue {
  key: string;
  value: OtlpAnyValue;
}

/** A typed OTLP `AnyValue`; `undefined` and `null` have none. */
export function anyValue(v: AttrValue): OtlpAnyValue | undefined {
  if (v === undefined || v === null) return undefined;
  switch (typeof v) {
    case 'string':
      return { stringValue: v };
    case 'boolean':
      return { boolValue: v };
    case 'number':
      // Integers go as int64 (a JSON string); NaN and Infinity have no OTLP form.
      return Number.isSafeInteger(v) ? { intValue: String(v) } : Number.isFinite(v) ? { doubleValue: v } : { stringValue: String(v) };
    case 'object':
      return Array.isArray(v)
        ? { arrayValue: { values: v.map(anyValue).filter((x): x is OtlpAnyValue => !!x) } }
        : { kvlistValue: { values: keyValues(v) } };
    default:
      return { stringValue: String(v) };
  }
}

export function keyValues(attrs: Attributes | undefined): OtlpKeyValue[] {
  const out: OtlpKeyValue[] = [];
  for (const [key, v] of Object.entries(attrs ?? {})) {
    const value = anyValue(v);
    if (value) out.push({ key, value });
  }
  return out;
}

/** Unix nanoseconds, as OTLP/JSON writes an int64: a decimal string, from epoch milliseconds. */
export function nanos(ms: number): string {
  return String(Math.round(ms * 1000)) + '000';
}

/** Unix nanoseconds of an OTel `HrTime` `[seconds, nanoseconds]`. */
export function hrNanos(hr: readonly [number, number]): string {
  return (BigInt(hr[0]) * 1_000_000_000n + BigInt(hr[1])).toString();
}

function hex(bytes: number): string {
  for (;;) {
    const a = crypto.getRandomValues(new Uint8Array(bytes));
    const s = Array.from(a, (b) => b.toString(16).padStart(2, '0')).join('');
    if (/[1-9a-f]/.test(s)) return s;
  }
}
export const newTraceId = () => hex(16);
export const newSpanId = () => hex(8);

/**
 * `ot=th:<hex>`: the rejection threshold of a trace kept with probability
 * `p`, which the server reads to count each kept span as 1/p requests.
 */
export function traceStateFor(p: number): string | undefined {
  if (!(p > 0) || p >= 1) return undefined;
  const th = (BigInt(Math.round((1 - p) * 2 ** 32)) << 24n).toString(16).padStart(14, '0').replace(/0+$/, '');
  return `ot=th:${th || '0'}`;
}

export const SEVERITY = { trace: 1, debug: 5, info: 9, warn: 13, error: 17, fatal: 21 } as const;
export type Severity = keyof typeof SEVERITY;

export const KIND = { internal: 1, server: 2, client: 3, producer: 4, consumer: 5 } as const;
export type SpanKind = keyof typeof KIND;

export interface OtlpSpan {
  traceId: string;
  spanId: string;
  parentSpanId?: string;
  traceState?: string;
  name: string;
  kind: number;
  startTimeUnixNano: string;
  endTimeUnixNano: string;
  attributes: OtlpKeyValue[];
  events: Array<{ timeUnixNano: string; name: string; attributes: OtlpKeyValue[] }>;
  links: Array<{ traceId: string; spanId: string; traceState?: string; attributes: OtlpKeyValue[] }>;
  status: { code: number; message?: string };
}

export interface OtlpLog {
  timeUnixNano: string;
  observedTimeUnixNano: string;
  severityNumber: number;
  severityText: string;
  body: OtlpAnyValue;
  attributes: OtlpKeyValue[];
  eventName?: string;
  traceId?: string;
  spanId?: string;
  flags?: number;
}

export const SCOPE = { name: '@microphi/countly-web', version: '0.1.0' };

/** One `ExportTraceServiceRequest` with a single resource and scope. */
export function tracesRequest(resource: OtlpKeyValue[], spans: unknown[], scope: { name: string; version?: string } = SCOPE) {
  return { resourceSpans: [{ resource: { attributes: resource }, scopeSpans: [{ scope, spans }] }] };
}

/** One `ExportLogsServiceRequest` with a single resource and scope. */
export function logsRequest(resource: OtlpKeyValue[], logRecords: unknown[], scope: { name: string; version?: string } = SCOPE) {
  return { resourceLogs: [{ resource: { attributes: resource }, scopeLogs: [{ scope, logRecords }] }] };
}

/** Exception attributes (semantic conventions) of anything thrown. */
export function exceptionAttributes(err: unknown): Attributes {
  if (err instanceof Error || (err && typeof err === 'object' && 'message' in err && 'name' in err)) {
    const e = err as Error;
    return {
      'exception.type': e.name || e.constructor?.name || 'Error',
      'exception.message': String(e.message),
      'exception.stacktrace': e.stack,
    };
  }
  let message: string;
  try {
    message = typeof err === 'string' ? err : JSON.stringify(err) ?? String(err);
  } catch {
    message = String(err);
  }
  return { 'exception.type': typeof err === 'string' ? 'string' : 'Error', 'exception.message': message };
}
