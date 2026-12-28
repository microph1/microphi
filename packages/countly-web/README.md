# @microphi/countly-web

Class-based Countly Web SDK for modern browsers: a minimal `Countly` core plus
features you import from their own subpaths (`/sessions`, `/events`, `/consent`).
Private for now; not published. `new Countly({ appKey, url, features: [Sessions, [Events, opts]] })`,
then `countly.get(Events).add({ key: 'purchase' })`.
Docs and AGENTS.md follow.
