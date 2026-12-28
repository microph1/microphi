# @microphi/countly-web

A class-based Countly Web SDK for modern browsers: a small `Countly` core plus
features you import from their own subpaths, so a build ships only what it uses.
No legacy support, no runtime dependencies, ES2022.

The package is **private** (not published): consume it through the workspace.

## Install

From this monorepo, add it to a workspace package's dependencies
(`"@microphi/countly-web": "*"`) and run `npm install` at the root, then
`npm run build -w @microphi/countly-web`.

## Quick start

```ts
import { Countly } from '@microphi/countly-web';
import { Consent } from '@microphi/countly-web/consent';
import { Events } from '@microphi/countly-web/events';
import { Sessions } from '@microphi/countly-web/sessions';
import { Users } from '@microphi/countly-web/users';
import { Views } from '@microphi/countly-web/views';

const countly = new Countly({
  appKey: 'YOUR_APP_KEY',
  url: 'https://your.countly.server',
  features: [Sessions, Events, [Views, { auto: true }], Users],
});

countly.get(Events).add({ key: 'purchase', sum: 9.9, segmentation: { plan: 'pro' } });
countly.get(Users).details({ name: 'Ada', custom: { plan: 'pro' } });
await countly.ready; // true once this tab is live, false if the environment is unsupported
```

A feature is a class. List it bare, or as `[Class, options]` (options are
type-checked against that class). `countly.get(Class)` returns the typed
instance and throws if the class was not listed; `countly.has(Class)` tests it.
Calls made before the tab is live are buffered and sent with the time they were made.

## Core

`new Countly(config)`:

| Option | Default | |
|---|---|---|
| `appKey`, `url` | required | |
| `deviceId` | generated UUID | your own id; one already stored wins |
| `appVersion` | | sent in session metrics |
| `salt` | | enables `checksum256` request signing |
| `queueSize` | 1000 | queued requests per tab before the oldest are dropped |
| `maxEvents` | 100 | events per request |
| `eventFlushMs` | 500 | how long events wait to be batched |
| `debug` | false | log at debug level |
| `features` | `[]` | the feature classes this build ships |

Methods: `ready`, `live`, `get`, `has`, `deviceId()`, `changeDeviceId(id, { merge })`,
`flush()`, `stop()`. `changeDeviceId` with `merge` queues `old_device_id` so the server
folds the old profile into the new one; without it the old user's pending data goes out
under the old id first, the session ends and consent is cleared.

## Features

Each feature checks a consent gate of the same name when `Consent` is installed.

### `Sessions` (`/sessions`)
Options: `auto` (start on load, default true), `sessionUpdate` (seconds between duration
reports, 60), `cookieTimeout` (minutes a session survives with no active tab, 30),
`inactivity` (minutes of no input before idle, 20), `metrics` (extra or overriding
`begin_session` metrics). API: `begin()`, `end()`. One session is shared by all tabs;
only active time (visible, focused, recent input) counts, once, across tabs.

### `Events` (`/events`)
Option: `maxSegments` (100). API: `add({ key, count?, sum?, dur?, segmentation? })`,
`time(key)`, `timeEnd(key, event?)` (records `dur` in seconds). Keys are cut to 128
characters, string values to 256; non-primitive segment values are dropped.

### `Views` (`/views`)
Options: `auto` (track at start and on `pushState`, `replaceState` to another path and
`popstate`; default false), `trackDomains` (add `domain`, true), `visitTimeout`
(minutes without a view after which the next one starts a visit, 30). API:
`track(name?, segments?)`; `name` defaults to the path. Each view is a `[CLY]_view`
event carrying the previous view's id (`pvid`); its visible time follows as further
`[CLY]_view` events with the same `id` and `dur` (when the page is hidden, the view
changes or the device id changes). `start: 1` marks the first view of a visit.
`stop()` restores the page's history methods.

### `Users` (`/users`)
API: `details({ name, username, email, organization, phone, picture, gender, byear, custom })`
sends at once (after pending events); `set`, `setOnce`, `unset`, `increment`,
`incrementBy`, `multiply`, `max`, `min`, `push`, `pushUnique`, `pull` accumulate per key
and go out as one `user_details` request on `save()`, when the page is hidden, or before
a device-id change.

### `Consent` (`/consent`)
Installing it means consent is required: every feature starts opted out and any event or
request whose gate is not opted in is dropped (nothing is queued for later). API:
`add(feature | feature[])`, `remove(...)`, `has(feature)`. Features: `apm`, `attribution`,
`clicks`, `content`, `crashes`, `events`, `feedback`, `forms`, `location`, `push`,
`remote-config`, `scrolls`, `sessions`, `star-rating`, `users`, `views`. A change sends
one `consent` request (debounced 1 s) with every feature's state. The choice is stored,
shared by tabs, and cleared when the device id changes without `merge`. Without
`Consent` nothing is gated.

## Delivery

- Requests are queued in `localStorage`, FIFO, and survive reloads and crashes.
- One tab at a time sends (a Web Lock); every tab's queue is delivered exactly once and a
  surviving tab takes over when the sender closes.
- 2xx with a `result` is delivered; 4xx except 429 is dropped and the queue moves on;
  everything else (5xx, 429, network, a 2xx without `result`) is retried with exponential
  backoff, capped at 5 minutes.
- Pending data is flushed on `pagehide` with `keepalive`.
- A feature that throws never reaches the page; it is logged.

## Browser support

Modern evergreen browsers with ES2022, Web Locks, Web Crypto (`crypto.subtle`,
`randomUUID`) and `localStorage`. Where one is missing the instance is inert: it logs one
warning, `ready` resolves false and every call is a no-op.

## Not supported (vs countly-sdk-web)

No legacy browsers, no `window.Countly` global, no `Countly.q` command queue, no cookies,
no script-tag build. Not ported yet: server config, remote config, A/B, crashes, scrolls,
clicks, forms, feedback widgets, star rating, content, push, location, attribution, APM.

## Development

`npm run build`, `npm run test:ci`, `npm run lint`, `npm run check:size` (per-entry brotli
budgets), `npm run check:treeshake` (a core-only app ships no feature code),
`npm run test:browser` (Playwright/Chromium against a fake `/i` server; needs a build
and an installed Chromium, not part of CI).
