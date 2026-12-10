import { injector } from '@microphi/di';
import { Router } from '@microphi/flux';
import { type Logger, SeverityNumber } from '@opentelemetry/api-logs';
import { OTLPLogExporter } from '@opentelemetry/exporter-logs-otlp-http';
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-http';
import { registerInstrumentations } from '@opentelemetry/instrumentation';
import { DocumentLoadInstrumentation } from '@opentelemetry/instrumentation-document-load';
import { FetchInstrumentation } from '@opentelemetry/instrumentation-fetch';
import { resourceFromAttributes } from '@opentelemetry/resources';
import { BatchLogRecordProcessor, LoggerProvider } from '@opentelemetry/sdk-logs';
import { BatchSpanProcessor, WebTracerProvider } from '@opentelemetry/sdk-trace-web';
import { ATTR_SERVICE_NAME } from '@opentelemetry/semantic-conventions';
import { TELEMETRY } from './config';

/**
 * Plain OpenTelemetry for www.microphi.io, exported to sonde over OTLP/HTTP:
 * - traces: the document load (navigation and resource timing) and the
 *   page's own fetches;
 * - logs: one `page_view` per route the router shows, and uncaught errors and
 *   rejections with the exception semantic conventions.
 *
 * Anonymous by construction: no user id, no cookies; the only identifier is a
 * random id per tab (`microphi.session.id`, in sessionStorage) so one visit's
 * page views group together.
 */
export function startTelemetry(): void {
  const headers = { authorization: `Bearer ${TELEMETRY.key}` };
  const resource = resourceFromAttributes({
    [ATTR_SERVICE_NAME]: TELEMETRY.serviceName,
    'deployment.environment.name': 'production',
    'microphi.session.id': sessionId(),
  });

  const tracerProvider = new WebTracerProvider({
    resource,
    spanProcessors: [new BatchSpanProcessor(new OTLPTraceExporter({ url: `${TELEMETRY.endpoint}/v1/traces`, headers }))],
  });
  tracerProvider.register();

  const loggerProvider = new LoggerProvider({
    resource,
    processors: [new BatchLogRecordProcessor({ exporter: new OTLPLogExporter({ url: `${TELEMETRY.endpoint}/v1/logs`, headers }) })],
  });
  const logger = loggerProvider.getLogger('microphi-web');

  registerInstrumentations({
    tracerProvider,
    instrumentations: [
      new DocumentLoadInstrumentation(),
      // the exporter's own requests are not traced, or every batch would trace the one before it
      new FetchInstrumentation({ ignoreUrls: [TELEMETRY.endpoint] }),
    ],
  });

  logPageViews(logger);
  logErrors(logger);

  // the batches would be lost on the way out: send what is pending while the page can still make requests
  addEventListener('pagehide', () => {
    void tracerProvider.forceFlush();
    void loggerProvider.forceFlush();
  });
}

function logPageViews(logger: Logger): void {
  injector(Router).route$.subscribe(({ path, query }) => {
    logger.emit({
      severityNumber: SeverityNumber.INFO,
      severityText: 'INFO',
      body: 'page_view',
      attributes: {
        'event.name': 'page_view',
        'url.path': path,
        'url.query': new URLSearchParams(query).toString(),
        'url.full': location.href,
        'http.request.header.referer': document.referrer,
      },
    });
  });
}

function logErrors(logger: Logger): void {
  const report = (error: unknown, kind: string) => {
    const exception = error instanceof Error ? error : new Error(String(error));
    logger.emit({
      severityNumber: SeverityNumber.ERROR,
      severityText: 'ERROR',
      body: exception.message,
      attributes: {
        'event.name': kind,
        'exception.type': exception.name,
        'exception.message': exception.message,
        'exception.stacktrace': exception.stack ?? '',
        'url.full': location.href,
      },
    });
  };
  addEventListener('error', (event) => report(event.error ?? event.message, 'uncaught_error'));
  addEventListener('unhandledrejection', (event) => report(event.reason, 'unhandled_rejection'));
}

function sessionId(): string {
  const KEY = 'microphi.session.id';
  try {
    let id = sessionStorage.getItem(KEY);
    if (!id) {
      id = crypto.randomUUID();
      sessionStorage.setItem(KEY, id);
    }
    return id;
  } catch {
    // storage can throw in locked-down contexts: an id per page load still groups the requests
    return crypto.randomUUID();
  }
}
