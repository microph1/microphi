/** The built-in tracer's span. */

import { type Attributes, type OtlpSpan, type SpanKind, KIND, keyValues, nanos, exceptionAttributes } from './encode.js';

export interface SpanContext {
  traceId: string;
  spanId: string;
  /** Bit 0 is "sampled". */
  traceFlags: number;
  traceState?: string;
}

export interface SpanStatus {
  code: 'unset' | 'ok' | 'error';
  message?: string;
}

export interface SpanOptions {
  /** Default `'internal'`. */
  kind?: SpanKind;
  attributes?: Attributes;
  /** Epoch milliseconds (fractions allowed); default now. */
  startTime?: number;
  /** The parent span or remote context; `null` starts a new trace. Default: the active span. */
  parent?: Span | SpanContext | null;
  links?: SpanContext[];
}

/** @internal How a span reaches the exporter. */
export interface SpanHost {
  now(): number;
  ended(span: Span): void;
}

export class Span {
  /** @internal */
  prevActive: Span | undefined;
  ended = false;

  private readonly attrs: Attributes;
  private readonly evs: OtlpSpan['events'] = [];
  private st: SpanStatus = { code: 'unset' };
  private endMs = 0;

  constructor(
    private readonly host: SpanHost,
    public name: string,
    readonly traceId: string,
    readonly spanId: string,
    readonly parentSpanId: string | undefined,
    private readonly kind: SpanKind,
    private readonly startMs: number,
    attributes: Attributes | undefined,
    private readonly recording: boolean,
    private readonly traceState: string | undefined,
    /** False when consent forbids telemetry: such a span is not even propagated. */
    readonly propagates: boolean,
    private readonly links: SpanContext[] = [],
  ) {
    this.attrs = { ...attributes };
  }

  spanContext(): SpanContext {
    return { traceId: this.traceId, spanId: this.spanId, traceFlags: this.recording ? 1 : 0, traceState: this.traceState };
  }
  isRecording(): boolean {
    return this.recording && !this.ended;
  }
  /** The `traceparent` header value for this span. */
  traceparent(): string {
    return `00-${this.traceId}-${this.spanId}-${this.recording ? '01' : '00'}`;
  }

  setAttribute(key: string, value: Attributes[string]): this {
    if (this.isRecording()) this.attrs[key] = value;
    return this;
  }
  setAttributes(attributes: Attributes): this {
    for (const [k, v] of Object.entries(attributes)) this.setAttribute(k, v);
    return this;
  }
  addEvent(name: string, attributes?: Attributes, time?: number): this {
    if (this.isRecording()) this.evs.push({ timeUnixNano: nanos(time ?? this.host.now()), name, attributes: keyValues(attributes) });
    return this;
  }
  /** Adds an `exception` event with the exception semantic attributes; the status stays as it is. */
  recordException(error: unknown, attributes?: Attributes, time?: number): this {
    return this.addEvent('exception', { ...exceptionAttributes(error), ...attributes }, time);
  }
  setStatus(status: SpanStatus): this {
    if (!this.isRecording()) return this;
    // As in OpenTelemetry: ok is final, and an unset never overrides.
    if (this.st.code === 'ok' || status.code === 'unset') return this;
    this.st = { code: status.code, message: status.code === 'error' ? status.message : undefined };
    return this;
  }
  updateName(name: string): this {
    if (this.isRecording()) this.name = name;
    return this;
  }
  end(endTime?: number): void {
    if (this.ended) return;
    const recording = this.isRecording();
    this.endMs = endTime ?? this.host.now();
    this.ended = true;
    if (recording) this.host.ended(this);
  }

  /** @internal */
  toOtlp(): OtlpSpan {
    const out: OtlpSpan = {
      traceId: this.traceId,
      spanId: this.spanId,
      name: this.name,
      kind: KIND[this.kind],
      startTimeUnixNano: nanos(this.startMs),
      endTimeUnixNano: nanos(Math.max(this.endMs, this.startMs)),
      attributes: keyValues(this.attrs),
      events: this.evs,
      links: this.links.map((l) => ({ traceId: l.traceId, spanId: l.spanId, traceState: l.traceState, attributes: [] })),
      status: this.st.code === 'unset' ? { code: 0 } : this.st.code === 'ok' ? { code: 1 } : { code: 2, message: this.st.message },
    };
    if (this.parentSpanId) out.parentSpanId = this.parentSpanId;
    if (this.traceState) out.traceState = this.traceState;
    return out;
  }
}
