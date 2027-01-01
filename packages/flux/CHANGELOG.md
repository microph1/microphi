# Change Log

All notable changes to this project will be documented in this file.
See [Conventional Commits](https://conventionalcommits.org) for commit guidelines.

# [3.7.0](https://github.com/microph1/microphi/compare/%40microphi%2Fflux%403.6.4...%40microphi%2Fflux%403.7.0) (2027-01-01)

### Bug Fixes

* **flux:** run fxOnInit once the app has started ([06dcb52](https://github.com/microph1/microphi/commit/06dcb52b5c4719e890d02475723b4038beff70ee))
* **flux:** short-circuit calls in optional chains ([35809c2](https://github.com/microph1/microphi/commit/35809c22db9fea9dc246882386c60716196d6693))

### Features

* **di:** typed TestBed.inject, useValue and useFactory providers ([b471d51](https://github.com/microph1/microphi/commit/b471d51f48d8c590b69ffda86f847664d445dc49))

## [3.6.4](https://github.com/microph1/microphi/compare/%40microphi%2Fflux%403.6.3...%40microphi%2Fflux%403.6.4) (2026-12-26)

**Note:** Version bump only for package @microphi/flux

## [3.6.3](https://github.com/microph1/microphi/compare/%40microphi%2Fflux%403.6.2...%40microphi%2Fflux%403.6.3) (2026-12-22)

### Bug Fixes

* **flux:** watch every property the template reads ([7a9b421](https://github.com/microph1/microphi/commit/7a9b4211bf673f2897d9829ccd7d25845482a146))

### Performance Improvements

* **flux:** update fx-for rows in place when the keys are unchanged ([33cf2c7](https://github.com/microph1/microphi/commit/33cf2c72b697a630ad9c83ca45f0439fae346ab9))

## [3.6.2](https://github.com/microph1/microphi/compare/%40microphi%2Fflux%403.6.1...%40microphi%2Fflux%403.6.2) (2026-12-22)

### Bug Fixes

* **flux:** write ARIA states bound to booleans as "true"/"false" ([428f548](https://github.com/microph1/microphi/commit/428f548c23cffbd18a754caa645d9b07d37b3733))

## [3.6.1](https://github.com/microph1/microphi/compare/%40microphi%2Fflux%403.6.0...%40microphi%2Fflux%403.6.1) (2026-12-18)

### Bug Fixes

* **flux:** run fxOnViewInit again when a removed element comes back ([91731b3](https://github.com/microph1/microphi/commit/91731b3fe95ccd0272909dc4c6c5a0cb40e00bd7))

# [3.6.0](https://github.com/microph1/microphi/compare/%40microphi%2Fflux%403.5.0...%40microphi%2Fflux%403.6.0) (2026-12-18)

### Features

* **flux:** end subscriptions with the component's life ([0b7dd03](https://github.com/microph1/microphi/commit/0b7dd03c244599c49c3bc4ccf2a5f9befde2c967))

# [3.5.0](https://github.com/microph1/microphi/compare/%40microphi%2Fflux%403.4.0...%40microphi%2Fflux%403.5.0) (2026-12-17)

### Features

* **flux:** fx-let and a built-in async pipe for Observable values in handlers ([1ac66e7](https://github.com/microph1/microphi/commit/1ac66e7bb61c78e7856d217ec6e5e4486923fc4a))

# [3.4.0](https://github.com/microph1/microphi/compare/%40microphi%2Fflux%403.3.0...%40microphi%2Fflux%403.4.0) (2026-12-11)

### Features

* **flux-showcase:** put RxJS front and centre on the home page ([cb201e1](https://github.com/microph1/microphi/commit/cb201e17248667eb8bc45087e975f6ef0224080b))

# [3.3.0](https://github.com/microph1/microphi/compare/%40microphi%2Fflux%403.2.0...%40microphi%2Fflux%403.3.0) (2026-12-11)

### Features

* **flux:** route guards with canActivate ([82e6acc](https://github.com/microph1/microphi/commit/82e6acc207a7b422cca0e4882e58a157774e5d72))

# [3.2.0](https://github.com/microph1/microphi/compare/%40microphi%2Fflux%403.1.0...%40microphi%2Fflux%403.2.0) (2026-12-11)

### Features

* **flux:** read any Observable property as its latest value ([d815227](https://github.com/microph1/microphi/commit/d815227a6f915116ec3c0f257ed71db6ae1daf4e))

# [3.1.0](https://github.com/microph1/microphi/compare/%40microphi%2Fflux%403.0.0...%40microphi%2Fflux%403.1.0) (2026-12-10)

### Bug Fixes

* **flux:** let empty custom elements own their light DOM when hydrating ([328dd50](https://github.com/microph1/microphi/commit/328dd5077bc4023ebcbe406f1055998f7b00cf6b))
* **flux:** let the router outlet adopt prerendered markup ([26c5f62](https://github.com/microph1/microphi/commit/26c5f62729d31d6ad423b7182f319111a91f68d3))

### Features

* **flux:** add a Claude Code plugin for flux ([9d90e98](https://github.com/microph1/microphi/commit/9d90e98d1ae660854c7f560113d1f91b8d2efc5e))
* **flux:** add dev-mode introspection on window.__flux ([7c57a4f](https://github.com/microph1/microphi/commit/7c57a4f8d03d6550e7f48aa3015d9e0d71b4435e))
* **flux:** adopt prerendered markup with opt-in hydration ([1d44f0d](https://github.com/microph1/microphi/commit/1d44f0d4c9f62d4e73626999c5742986c4241b61))
* **flux:** prerender components to Declarative Shadow DOM ([f333c54](https://github.com/microph1/microphi/commit/f333c54ef8f1419ce152f36fb0e853ee24ac6f0c))
* **flux:** report renders and errors to an optional devtools hook ([492fbc8](https://github.com/microph1/microphi/commit/492fbc8993b3de115eb0dc8d1ebbe346534f9663))

# [3.0.0](https://github.com/microph1/microphi/compare/%40microphi%2Fflux%402.14.4...%40microphi%2Fflux%403.0.0) (2026-12-10)

* feat(flux)!: compile templates once and update only affected bindings ([d6f88df](https://github.com/microph1/microphi/commit/d6f88df54dbf8422860a196f29b6ab5162de5e55))

### Bug Fixes

* **flux:** make @HydrateFrom reactive on components and keep falsy values ([879c695](https://github.com/microph1/microphi/commit/879c695b4203320e7ed0eb0af6ad5dde01e448e0))
* **flux:** pass $event to event handlers without evaluating it ([5d7b3b1](https://github.com/microph1/microphi/commit/5d7b3b1b631dae29d6435a6b0905ef57d8c7fad0))

### Features

* **flux:** add @Output() and EventEmitter for component events ([830da0d](https://github.com/microph1/microphi/commit/830da0d3cdc0b22fa3c8da9a4c0511406aab8fe2))
* **flux:** add a CSP-safe template expression compiler ([6103184](https://github.com/microph1/microphi/commit/6103184fdf740a80f91cc489b7ddbe945ea102ef))
* **flux:** add a History API router with lazy routes and shadow-root fragments ([ee36495](https://github.com/microph1/microphi/commit/ee36495995fd73f606175094c37683af943ca9e3))
* **flux:** add markForCheck() for in-place mutations outside handlers ([0ea731e](https://github.com/microph1/microphi/commit/0ea731e6ca48d6c9ece3bf4b33595aeb25c0b4c5))
* **flux:** add the FluxPipes interface for typed pipes ([cd2c14c](https://github.com/microph1/microphi/commit/cd2c14c88dd9c8c7d45c46da163c65ec262639d8))
* **flux:** move fx-for rows with moveBefore where available ([1d88bcc](https://github.com/microph1/microphi/commit/1d88bcc16a4572fbbc9e397462dd09bb65cac73c))
* **flux:** track binding dependencies through getters and methods ([42812d5](https://github.com/microph1/microphi/commit/42812d5ff5156d81a198b5426160d00ecc3afbb7))

### BREAKING CHANGES

* the fx-for, fx-if and fx-item components are removed in
  favour of fx-for / fx-if / fx-else attributes; [[input]] is removed (use
  [input], FLUX011); fxOnChanges receives a map keyed by input name instead of
  a single { name, oldValue, newValue }; getParentController and the
  parse-template helpers are gone.

## [2.14.4](https://github.com/microph1/microphi/compare/%40microphi%2Fflux%402.14.3...%40microphi%2Fflux%402.14.4) (2026-11-23)

**Note:** Version bump only for package @microphi/flux

## [2.14.3](https://github.com/microph1/microphi/compare/%40microphi%2Fflux%402.14.2...%40microphi%2Fflux%402.14.3) (2026-11-20)

**Note:** Version bump only for package @microphi/flux

## [2.14.2](https://github.com/microph1/microphi/compare/%40microphi%2Fflux%402.14.1...%40microphi%2Fflux%402.14.2) (2026-11-20)

**Note:** Version bump only for package @microphi/flux

## [2.14.1](https://github.com/microph1/microphi/compare/%40microphi%2Fflux%402.14.0...%40microphi%2Fflux%402.14.1) (2026-11-20)

### Bug Fixes

* **store,list,flux:** declare utility-types as a dependency ([e00c8ce](https://github.com/microph1/microphi/commit/e00c8ce6f202e86f16aa78df813fda4f75fc3e63))

# [2.14.0](https://github.com/microph1/microphi/compare/%40microphi%2Fflux%402.13.2...%40microphi%2Fflux%402.14.0) (2026-11-14)

### Features

* **flux:** throw coded FluxError with a link to ERRORS.md ([aba9587](https://github.com/microph1/microphi/commit/aba95879a6e278928a5bf7a0751c04b3275ecbda))

## [2.13.2](https://github.com/microph1/microphi/compare/%40microphi%2Fflux%402.13.1...%40microphi%2Fflux%402.13.2) (2026-10-29)

**Note:** Version bump only for package @microphi/flux

## [2.13.1](https://github.com/microph1/microphi/compare/%40microphi%2Fflux%402.13.0...%40microphi%2Fflux%402.13.1) (2026-10-27)

**Note:** Version bump only for package @microphi/flux

# [2.13.0](https://github.com/microph1/microphi/compare/%40microphi%2Fflux%402.12.4...%40microphi%2Fflux%402.13.0) (2026-10-21)

### Bug Fixes

* **microphi:** correct package metadata ([eb6e965](https://github.com/microph1/microphi/commit/eb6e965dfe6609f8ae6c9e122aad3ade468c89f2))
* **microphi:** point author url at github.com/microph1 ([93d926a](https://github.com/microph1/microphi/commit/93d926ac8e5c56b30f02ba7619e128f0b4d507db))

### Features

* **flux:** parser and serializer options for @HydrateFrom ([9a2f6dc](https://github.com/microph1/microphi/commit/9a2f6dc0fb958cda77d92a48f72078e3cd936811))

## [2.12.4](https://github.com/microph1/microphi/compare/@microphi/flux@2.12.3...@microphi/flux@2.12.4) (2026-10-21)

**Note:** Version bump only for package @microphi/flux

## [2.12.3](https://github.com/microph1/microphi/compare/@microphi/flux@2.12.2...@microphi/flux@2.12.3) (2026-07-22)

**Note:** Version bump only for package @microphi/flux

## [2.12.2](https://github.com/microph1/microphi/compare/@microphi/flux@2.12.1...@microphi/flux@2.12.2) (2025-06-18)

**Note:** Version bump only for package @microphi/flux

## [2.12.1](https://github.com/microph1/microphi/compare/@microphi/flux@2.12.0...@microphi/flux@2.12.1) (2025-06-18)

**Note:** Version bump only for package @microphi/flux

# [2.12.0](https://github.com/microph1/microphi/compare/@microphi/flux@2.11.0...@microphi/flux@2.12.0) (2024-12-13)

### Features

* **flux:** allow @HostListener decorator for methods ([1d79ed2](https://github.com/microph1/microphi/commit/1d79ed2c8bb4dcc3332076d532f3da3d0229235e))
* **flux:** allow generate handlers in html using # ([d9a26a8](https://github.com/microph1/microphi/commit/d9a26a84b4def1b5c8bfe2536611bfa0281a42f3))
* **flux:** enable arguments injection in (eventHandlers) and use dataset property to store scoped variables for template resolution ([7c9478d](https://github.com/microph1/microphi/commit/7c9478de76c6e2a12cd145ea20e060060c45dd96))

# [2.11.0](https://github.com/microph1/microphi/compare/@microphi/flux@2.10.0...@microphi/flux@2.11.0) (2024-11-29)

### Bug Fixes

* **flux:** {{attributes}} should also look for upper scope variables when rendered ([41cc16b](https://github.com/microph1/microphi/commit/41cc16ba47e2933a5701ae0f652d499753a61b7f))
* **flux:** fx-if component should check type for now. TBD handle type cohercion internally ([02400b8](https://github.com/microph1/microphi/commit/02400b82e0e5cd5f99be7cd7bf2ba4651958d2e9))

### Features

* **flux:** add no-script tag to ignored list ([e6e817c](https://github.com/microph1/microphi/commit/e6e817c2efc6128a41e2cbe856dea95288cbe7e4))

# [2.10.0](https://github.com/microph1/microphi/compare/@microphi/flux@2.9.0...@microphi/flux@2.10.0) (2024-11-15)

### Features

* **flux:** add basic components ([95708db](https://github.com/microph1/microphi/commit/95708db6577c023a26814fb27d2a7c4be2d88417))

# [2.9.0](https://github.com/microph1/microphi/compare/@microphi/flux@2.8.0...@microphi/flux@2.9.0) (2024-11-15)

### Bug Fixes

* **flux:** double update on [boxedAttributes] ([e8ada49](https://github.com/microph1/microphi/commit/e8ada49bbd94187125f592ffaaf77c814d2a9f61))

### Features

* **flux:** enable use of `style` option in decorator ([5e31792](https://github.com/microph1/microphi/commit/5e31792ac0f9b79b128c75c1605779716a892060))

# 2.8.0 (2024-11-13)

### Features

* **flux:** enable use of templateUrl and remove shadowRoot option ([60d7ba1](https://github.com/microph1/microphi/commit/60d7ba1a276b20a9d54d7e1faea8463392319e16))
* **flux:** MVP version of flux ([6d0b9f9](https://github.com/microph1/microphi/commit/6d0b9f91d1b9e43b8429bc3f5d60ff0d0a82630d))

## 2.7.3 (2024-09-11)

## 2.3.1 (2024-03-29)

# 2.3.0 (2024-03-29)

## 2.2.3 (2024-03-27)

## 2.2.1 (2024-03-27)

# 2.2.0 (2024-03-18)

### Features

* migrate @microgamma/digator to @microphi/di ([e2e71e1](https://github.com/microph1/microphi/commit/e2e71e117411efdb6f2372fee086caaa31f0d234))
* start migration of flux ([9f6c6d5](https://github.com/microph1/microphi/commit/9f6c6d5c1259b24519e17461b301e2a87901e1db))

## [2.7.3](https://github.com/microph1/microphi/compare/v2.7.2...v2.7.3) (2024-09-11)

**Note:** Version bump only for package @microphi/flux

## [2.3.1](https://github.com/microph1/microphi/compare/v2.3.0...v2.3.1) (2024-03-29)

**Note:** Version bump only for package @microphi/flux

# [2.3.0](https://github.com/microph1/microphi/compare/v2.2.3...v2.3.0) (2024-03-29)

**Note:** Version bump only for package @microphi/flux

## [2.2.3](https://github.com/microph1/microphi/compare/v2.2.2...v2.2.3) (2024-03-27)

**Note:** Version bump only for package @microphi/flux

## [2.2.1](https://github.com/microph1/microphi/compare/v2.2.0...v2.2.1) (2024-03-27)

**Note:** Version bump only for package @microphi/flux

# [2.2.0](https://github.com/microph1/microphi/compare/v1.2.0...v2.2.0) (2024-03-18)

### Features

* migrate @microgamma/digator to @microphi/di ([e2e71e1](https://github.com/microph1/microphi/commit/e2e71e117411efdb6f2372fee086caaa31f0d234))
* start migration of flux ([9f6c6d5](https://github.com/microph1/microphi/commit/9f6c6d5c1259b24519e17461b301e2a87901e1db))
