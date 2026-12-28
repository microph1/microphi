// Test page script. Query params:
//   app       app key (default TESTAPP)
//   url       server URL (default this origin)
//   features  comma-separated features (default sessions,events)
//   early     an event key to record right after `new Countly`
//   update    Sessions' sessionUpdate, seconds
//   nolocks   1 = remove Web Locks first (below the browser floor)
//   deviceId  the device id to start with (a stored one wins)
//   opts      JSON of per-feature options keyed by feature id, e.g. {"views":{"auto":true}}
// Exposes `window.countly`, `window.classes` (id -> class), `window.ready`.
const params = new URLSearchParams(location.search);
if (params.get('nolocks') === '1') Object.defineProperty(navigator, 'locks', { value: undefined });

const { Countly } = await import('/lib/index.js');
const wanted = (params.get('features') ?? 'sessions,events').split(',').filter(Boolean);
const options = { sessions: { sessionUpdate: Number(params.get('update') ?? 60) }, ...JSON.parse(params.get('opts') ?? '{}') };
const classes = {};
const features = await Promise.all(
  wanted.map(async (id) => {
    const mod = await import(`/lib/features/${id}.js`);
    const cls = Object.values(mod).find((v) => typeof v === 'function' && v.id === id);
    classes[id] = cls;
    return options[id] ? [cls, options[id]] : cls;
  }),
);

window.classes = classes;
window.calledAt = Date.now();
const countly = new Countly({
  appKey: params.get('app') ?? 'TESTAPP',
  url: params.get('url') ?? location.origin,
  deviceId: params.get('deviceId') ?? undefined,
  eventFlushMs: 100,
  debug: true,
  features,
});
window.countly = countly;
const early = params.get('early');
if (early) countly.get(classes.events).add({ key: early, segmentation: { phase: 'load' } });
window.ready = countly.ready.then((ok) => {
  window.readyAt = Date.now();
  return ok;
});
