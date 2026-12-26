# Change Log

All notable changes to this project will be documented in this file.
See [Conventional Commits](https://conventionalcommits.org) for commit guidelines.

## [2.12.4](https://github.com/microph1/microphi/compare/%40microphi%2Fjson-db%402.12.3...%40microphi%2Fjson-db%402.12.4) (2026-12-26)

**Note:** Version bump only for package @microphi/json-db

## [2.12.3](https://github.com/microph1/microphi/compare/%40microphi%2Fjson-db%402.12.2...%40microphi%2Fjson-db%402.12.3) (2026-11-20)

**Note:** Version bump only for package @microphi/json-db

## [2.12.2](https://github.com/microph1/microphi/compare/%40microphi%2Fjson-db%402.12.1...%40microphi%2Fjson-db%402.12.2) (2026-11-14)

**Note:** Version bump only for package @microphi/json-db

## [2.12.1](https://github.com/microph1/microphi/compare/%40microphi%2Fjson-db%402.12.0...%40microphi%2Fjson-db%402.12.1) (2026-10-21)

### Bug Fixes

* **microphi:** correct package metadata ([eb6e965](https://github.com/microph1/microphi/commit/eb6e965dfe6609f8ae6c9e122aad3ade468c89f2))
* **microphi:** declare repository for debug, json-db and list ([73c96db](https://github.com/microph1/microphi/commit/73c96db56f64af1bf6fe4b67e695962ee0594820))
* **microphi:** point author url at github.com/microph1 ([93d926a](https://github.com/microph1/microphi/commit/93d926ac8e5c56b30f02ba7619e128f0b4d507db))

# [2.12.0](https://github.com/microph1/microphi/compare/@microphi/json-db@2.11.1...@microphi/json-db@2.12.0) (2026-07-22)

### Bug Fixes

* **ci:** make PR pipeline green — lint, coverage, flaky test, dead deploys 🟢 ([3d983b5](https://github.com/microph1/microphi/commit/3d983b52eba09e474c26abd8f37cecc0ef16a280))

### Features

* **microphi:** update styles, debug, and json-db packages ([38118b2](https://github.com/microph1/microphi/commit/38118b233d2e52a701065b34a889c153107edee5))

## [2.11.1](https://github.com/microph1/microphi/compare/@microphi/json-db@2.11.0...@microphi/json-db@2.11.1) (2025-07-06)

### Bug Fixes

* **json-db:** still makes sense to expose the whole minisearch object ([7ee8ab2](https://github.com/microph1/microphi/commit/7ee8ab2657202401c4adf1b9f2b31aaedba97b89))

# [2.11.0](https://github.com/microph1/microphi/compare/@microphi/json-db@2.10.3...@microphi/json-db@2.11.0) (2025-07-06)

### Features

* **json-storage:** add ready handler so that we know when data has been loaded ([949d070](https://github.com/microph1/microphi/commit/949d070066ba07a1d0abd44eeb6cc5fba706ecda))

## [2.10.3](https://github.com/microph1/microphi/compare/@microphi/json-db@2.10.2...@microphi/json-db@2.10.3) (2025-06-18)

**Note:** Version bump only for package @microphi/json-db

## [2.10.2](https://github.com/microph1/microphi/compare/@microphi/json-db@2.10.1...@microphi/json-db@2.10.2) (2024-12-13)

**Note:** Version bump only for package @microphi/json-db

## [2.10.1](https://github.com/microph1/microphi/compare/@microphi/json-db@2.10.0...@microphi/json-db@2.10.1) (2024-11-29)

**Note:** Version bump only for package @microphi/json-db

# 2.10.0 (2024-11-13)

# 2.9.0 (2024-11-04)

# 2.8.0 (2024-11-03)

## 2.7.4 (2024-09-11)

## 2.7.3 (2024-09-11)

### Bug Fixes

* **json-db:** when updating a document its created field was getting lost ([3808128](https://github.com/microph1/microphi/commit/3808128151828fee578fb7a3d83fc5fa6ecddee2))

## 2.7.2 (2024-05-14)

### Bug Fixes

* remove exports field in package json ([3044b3e](https://github.com/microph1/microphi/commit/3044b3e6d20e026240f63cc2272823105950af22))

## 2.7.1 (2024-05-14)

### Bug Fixes

* publish step was failing after switch to hybrid packages ([dd621e3](https://github.com/microph1/microphi/commit/dd621e356954de1a0f58cd6043c7e29a9a7c9743))

# 2.7.0 (2024-05-14)

### Features

* allow other packages to publish cjs ([692700c](https://github.com/microph1/microphi/commit/692700c703db8105e51455b578adbcc2f8c0075f))

# 2.6.0 (2024-05-13)

### Bug Fixes

* **json-db:** get and getAll should not possibily return undefined ([a8ee1f2](https://github.com/microph1/microphi/commit/a8ee1f29e38f676ce813426f95e406c5244e97e5))
* **json-db:** should not compile to commonjs as this generates errors on minisearch ([858bc36](https://github.com/microph1/microphi/commit/858bc364f5b2363d806b38e68571f9e3dc70ac1c))

### Reverts

* Revert "fix(json-db): get and getAll should not possibily return undefined" ([def9136](https://github.com/microph1/microphi/commit/def9136b066ebcf34f03582b974237e5ead69354))

## 2.5.1 (2024-04-26)

### Bug Fixes

* revert changes in building extra commonjs and default to build commonjs for some packages ([5ebd9f7](https://github.com/microph1/microphi/commit/5ebd9f72ec43171495d709f09deaf507c08bfdc7))

# 2.5.0 (2024-04-26)

### Features

* enable publishing of commonjs builds ([db32abe](https://github.com/microph1/microphi/commit/db32abe5c1680b83ecd886b382011d834ed2006f))

# 2.4.0 (2024-04-05)

# 2.3.0 (2024-03-29)

### Features

* **json-db:** add json-storage class with test ([f5d4faf](https://github.com/microph1/microphi/commit/f5d4faf5cb43b28e286be40950e1b455ead1567b))
* **json-db:** move list from store to json-db ([14b0587](https://github.com/microph1/microphi/commit/14b0587d01750005c0a763a0bcc66e2056010fc2))

# [2.9.0](https://github.com/microph1/microphi/compare/v2.8.2...v2.9.0) (2024-11-04)

**Note:** Version bump only for package @microphi/json-db

# [2.8.0](https://github.com/microph1/microphi/compare/v2.7.4...v2.8.0) (2024-11-03)

**Note:** Version bump only for package @microphi/json-db

## [2.7.4](https://github.com/microph1/microphi/compare/v2.7.3...v2.7.4) (2024-09-11)

**Note:** Version bump only for package @microphi/json-db

## [2.7.3](https://github.com/microph1/microphi/compare/v2.7.2...v2.7.3) (2024-09-11)

### Bug Fixes

* **json-db:** when updating a document its created field was getting lost ([3808128](https://github.com/microph1/microphi/commit/3808128151828fee578fb7a3d83fc5fa6ecddee2))

## [2.7.2](https://github.com/microph1/microphi/compare/v2.7.1...v2.7.2) (2024-05-14)

### Bug Fixes

* remove exports field in package json ([3044b3e](https://github.com/microph1/microphi/commit/3044b3e6d20e026240f63cc2272823105950af22))

## [2.7.1](https://github.com/microph1/microphi/compare/v2.7.0...v2.7.1) (2024-05-14)

### Bug Fixes

* publish step was failing after switch to hybrid packages ([dd621e3](https://github.com/microph1/microphi/commit/dd621e356954de1a0f58cd6043c7e29a9a7c9743))

# [2.7.0](https://github.com/microph1/microphi/compare/v2.6.0...v2.7.0) (2024-05-14)

### Features

* allow other packages to publish cjs ([692700c](https://github.com/microph1/microphi/commit/692700c703db8105e51455b578adbcc2f8c0075f))

# [2.6.0](https://github.com/microph1/microphi/compare/v2.5.1...v2.6.0) (2024-05-13)

### Bug Fixes

* **json-db:** get and getAll should not possibily return undefined ([a8ee1f2](https://github.com/microph1/microphi/commit/a8ee1f29e38f676ce813426f95e406c5244e97e5))
* **json-db:** should not compile to commonjs as this generates errors on minisearch ([858bc36](https://github.com/microph1/microphi/commit/858bc364f5b2363d806b38e68571f9e3dc70ac1c))

### Reverts

* Revert "fix(json-db): get and getAll should not possibily return undefined" ([def9136](https://github.com/microph1/microphi/commit/def9136b066ebcf34f03582b974237e5ead69354))

## [2.5.1](https://github.com/microph1/microphi/compare/v2.5.0...v2.5.1) (2024-04-26)

### Bug Fixes

* revert changes in building extra commonjs and default to build commonjs for some packages ([5ebd9f7](https://github.com/microph1/microphi/commit/5ebd9f72ec43171495d709f09deaf507c08bfdc7))

# [2.5.0](https://github.com/microph1/microphi/compare/v2.4.0...v2.5.0) (2024-04-26)

### Features

* enable publishing of commonjs builds ([db32abe](https://github.com/microph1/microphi/commit/db32abe5c1680b83ecd886b382011d834ed2006f))

# [2.4.0](https://github.com/microph1/microphi/compare/v2.3.1...v2.4.0) (2024-04-05)

**Note:** Version bump only for package @microphi/json-db

# [2.3.0](https://github.com/microph1/microphi/compare/v2.2.3...v2.3.0) (2024-03-29)

### Features

* **json-db:** add json-storage class with test ([f5d4faf](https://github.com/microph1/microphi/commit/f5d4faf5cb43b28e286be40950e1b455ead1567b))
* **json-db:** move list from store to json-db ([14b0587](https://github.com/microph1/microphi/commit/14b0587d01750005c0a763a0bcc66e2056010fc2))
