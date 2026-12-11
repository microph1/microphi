/**
 * Where the site reports to: sonde (https://sonde.microphi.io), app "microphi"
 * (09e37b59-8a31-4861-891f-f871aae560e1).
 *
 * The key is a *public* sonde key: it ships in the page by design, and the
 * receiver accepts it only on requests whose Origin is https://www.microphi.io
 * or https://microphi.io. Revoke and reissue it in the sonde console.
 */
export const TELEMETRY = {
  endpoint: 'https://otel.microphi.io',
  key: 'wpk__ZnfsCi361sr-WMeb1KxooND1Xxuq3l0',
  serviceName: 'microphi-web',
  /** the only origins the key works on: anywhere else (local builds, the e2e suites) the site sends nothing */
  origins: ['https://www.microphi.io', 'https://microphi.io'],
} as const;
