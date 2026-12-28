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

/**
 * Countly (https://staging.count.ly), web app "microphi". The app key is a
 * *public* web app key: it ships in the page by design, and Countly accepts
 * it from any origin, so the site only starts the SDK on `TELEMETRY.origins`.
 */
export const COUNTLY = {
  url: 'https://staging.count.ly',
  appKey: '22381062bab584a2ba3f68e7cb7deff72628d4a3',
} as const;
