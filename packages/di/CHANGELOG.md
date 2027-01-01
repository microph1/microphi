# Change Log

All notable changes to this project will be documented in this file.
See [Conventional Commits](https://conventionalcommits.org) for commit guidelines.

# [2.17.0](https://github.com/microph1/microphi/compare/%40microphi%2Fdi%402.16.1...%40microphi%2Fdi%402.17.0) (2027-01-01)

### Features

* **di:** typed TestBed.inject, useValue and useFactory providers ([b471d51](https://github.com/microph1/microphi/commit/b471d51f48d8c590b69ffda86f847664d445dc49))

## [2.16.1](https://github.com/microph1/microphi/compare/%40microphi%2Fdi%402.16.0...%40microphi%2Fdi%402.16.1) (2026-12-26)

**Note:** Version bump only for package @microphi/di

# [2.16.0](https://github.com/microph1/microphi/compare/%40microphi%2Fdi%402.15.0...%40microphi%2Fdi%402.16.0) (2026-11-23)

### Features

* **di:** add cacheErrors option to @Cache ([92d65ca](https://github.com/microph1/microphi/commit/92d65ca99a10987d54cb8ed9ee31b174ab346950))

# [2.15.0](https://github.com/microph1/microphi/compare/%40microphi%2Fdi%402.14.0...%40microphi%2Fdi%402.15.0) (2026-11-20)

### Features

* **di:** let @Cache measure its ttl on an instance clock ([76faa52](https://github.com/microph1/microphi/commit/76faa52469e75ee986a69d49c0bc8a40fdf0c00c))

# [2.14.0](https://github.com/microph1/microphi/compare/%40microphi%2Fdi%402.13.1...%40microphi%2Fdi%402.14.0) (2026-11-20)

### Features

* **di:** accept abstract classes as provider tokens ([34dfa55](https://github.com/microph1/microphi/commit/34dfa552aaf58594824c81a73d46ec67fa23a8fa))

## [2.13.1](https://github.com/microph1/microphi/compare/%40microphi%2Fdi%402.13.0...%40microphi%2Fdi%402.13.1) (2026-11-20)

### Bug Fixes

* **di:** stop referencing utility-types from the published typings ([50706e3](https://github.com/microph1/microphi/commit/50706e3d0bfb203f8cead96fb18d5a6d74ab72bb))

# [2.13.0](https://github.com/microph1/microphi/compare/%40microphi%2Fdi%402.12.3...%40microphi%2Fdi%402.13.0) (2026-11-14)

### Bug Fixes

* **di:** detect dependency cycles when instantiating ([88479e7](https://github.com/microph1/microphi/commit/88479e7be624a453e38e71567107343f6699dc68))
* **di:** key providers by class identity ([6380567](https://github.com/microph1/microphi/commit/6380567efb7d5787883a452a6622d1893fac3131))

### Features

* **di:** throw coded DiError with a link to ERRORS.md ([651afeb](https://github.com/microph1/microphi/commit/651afeb5f8418cdf31e28642a749b25649311105))

## [2.12.3](https://github.com/microph1/microphi/compare/%40microphi%2Fdi%402.12.2...%40microphi%2Fdi%402.12.3) (2026-10-29)

**Note:** Version bump only for package @microphi/di

## [2.12.2](https://github.com/microph1/microphi/compare/%40microphi%2Fdi%402.12.1...%40microphi%2Fdi%402.12.2) (2026-10-27)

### Bug Fixes

* **di:** resolve an undecorated class to its provider ([4a3ad56](https://github.com/microph1/microphi/commit/4a3ad562fd58c7d5bd7631ac56537b87158d755d))

## [2.12.1](https://github.com/microph1/microphi/compare/%40microphi%2Fdi%402.12.0...%40microphi%2Fdi%402.12.1) (2026-10-21)

### Bug Fixes

* **microphi:** correct package metadata ([eb6e965](https://github.com/microph1/microphi/commit/eb6e965dfe6609f8ae6c9e122aad3ade468c89f2))
* **microphi:** declare repository for di and store ([301b770](https://github.com/microph1/microphi/commit/301b7701d7b9e18fae978be7186a3f1f01040c64))
* **microphi:** point author url at github.com/microph1 ([93d926a](https://github.com/microph1/microphi/commit/93d926ac8e5c56b30f02ba7619e128f0b4d507db))

# [2.12.0](https://github.com/microph1/microphi/compare/@microphi/di@2.11.0...@microphi/di@2.12.0) (2026-10-21)

### Features

* **di:** add @Cache method decorator ([e171b71](https://github.com/microph1/microphi/commit/e171b71df2f7fdcf7312e9fe16a59fcd93a23750))

# [2.11.0](https://github.com/microph1/microphi/compare/@microphi/di@2.10.3...@microphi/di@2.11.0) (2026-07-22)

### Bug Fixes

* **ci:** make PR pipeline green — lint, coverage, flaky test, dead deploys 🟢 ([3d983b5](https://github.com/microph1/microphi/commit/3d983b52eba09e474c26abd8f37cecc0ef16a280))

### Features

* **di:** make DI testing framework-agnostic to support both vitest and jest ✨ ([c3d953d](https://github.com/microph1/microphi/commit/c3d953dee9cbf18edfb83098e29ab6b5ce4b5690))

## [2.10.3](https://github.com/microph1/microphi/compare/@microphi/di@2.10.2...@microphi/di@2.10.3) (2025-06-18)

**Note:** Version bump only for package @microphi/di

## [2.10.2](https://github.com/microph1/microphi/compare/@microphi/di@2.10.1...@microphi/di@2.10.2) (2025-06-18)

### Bug Fixes

* **@microphi/di:** export testing utilities ([28d398b](https://github.com/microph1/microphi/commit/28d398baa8700fbb2863517a1d113be7a03daa1e))
* **di:** expose using main index.ts file ([a1b7699](https://github.com/microph1/microphi/commit/a1b76997ef774529c4a8e6fcafaa9e254dda5316))
* **di:** restoring original package.json ([ea9de31](https://github.com/microph1/microphi/commit/ea9de31c6a4a288bba237c4b6c8d75050f2ed5d2))
* **di:** wrong imports ([c189fca](https://github.com/microph1/microphi/commit/c189fca30398b95a710e977bec34fa14db8fe802))

## [2.10.1](https://github.com/microph1/microphi/compare/@microphi/di@2.10.0...@microphi/di@2.10.1) (2024-12-13)

**Note:** Version bump only for package @microphi/di

# 2.10.0 (2024-11-13)

# 2.9.0 (2024-11-04)

## 2.7.3 (2024-09-11)

## 2.7.2 (2024-05-14)

### Bug Fixes

* **di:** in cjs exporting testing modules causes troubles ([fda9722](https://github.com/microph1/microphi/commit/fda972251d32dcf055837afb04d318dc76a72610))
* **di:** remove exports field ([257eea7](https://github.com/microph1/microphi/commit/257eea7b80190babccf4c46dde844c120735e425))

## 2.7.1 (2024-05-14)

### Bug Fixes

* publish step was failing after switch to hybrid packages ([dd621e3](https://github.com/microph1/microphi/commit/dd621e356954de1a0f58cd6043c7e29a9a7c9743))

# 2.7.0 (2024-05-14)

### Features

* allow other packages to publish cjs ([692700c](https://github.com/microph1/microphi/commit/692700c703db8105e51455b578adbcc2f8c0075f))

# 2.6.0 (2024-05-13)

### Features

* **debug:** Publish commonjs version ([e3a800f](https://github.com/microph1/microphi/commit/e3a800f2aa73c4f30aacc282c00376f262624400))

## 2.5.1 (2024-04-26)

### Bug Fixes

* revert changes in building extra commonjs and default to build commonjs for some packages ([5ebd9f7](https://github.com/microph1/microphi/commit/5ebd9f72ec43171495d709f09deaf507c08bfdc7))

# 2.5.0 (2024-04-26)

### Features

* enable publishing of commonjs builds ([db32abe](https://github.com/microph1/microphi/commit/db32abe5c1680b83ecd886b382011d834ed2006f))

## 2.3.1 (2024-03-29)

# 2.3.0 (2024-03-29)

## 2.2.3 (2024-03-27)

## 2.2.2 (2024-03-27)

## 2.2.1 (2024-03-27)

### Bug Fixes

* **di:** it should build typings ([1c203c1](https://github.com/microph1/microphi/commit/1c203c1dec314642cc2d86f1876ee3038cc216e6))

# 2.2.0 (2024-03-18)

### Features

* migrate @microgamma/digator to @microphi/di ([e2e71e1](https://github.com/microph1/microphi/commit/e2e71e117411efdb6f2372fee086caaa31f0d234))

# [2.9.0](https://github.com/microph1/microphi/compare/v2.8.2...v2.9.0) (2024-11-04)

**Note:** Version bump only for package @microphi/di

## [2.7.3](https://github.com/microph1/microphi/compare/v2.7.2...v2.7.3) (2024-09-11)

**Note:** Version bump only for package @microphi/di

## [2.7.2](https://github.com/microph1/microphi/compare/v2.7.1...v2.7.2) (2024-05-14)

### Bug Fixes

* **di:** in cjs exporting testing modules causes troubles ([fda9722](https://github.com/microph1/microphi/commit/fda972251d32dcf055837afb04d318dc76a72610))
* **di:** remove exports field ([257eea7](https://github.com/microph1/microphi/commit/257eea7b80190babccf4c46dde844c120735e425))

## [2.7.1](https://github.com/microph1/microphi/compare/v2.7.0...v2.7.1) (2024-05-14)

### Bug Fixes

* publish step was failing after switch to hybrid packages ([dd621e3](https://github.com/microph1/microphi/commit/dd621e356954de1a0f58cd6043c7e29a9a7c9743))

# [2.7.0](https://github.com/microph1/microphi/compare/v2.6.0...v2.7.0) (2024-05-14)

### Features

* allow other packages to publish cjs ([692700c](https://github.com/microph1/microphi/commit/692700c703db8105e51455b578adbcc2f8c0075f))

# [2.6.0](https://github.com/microph1/microphi/compare/v2.5.1...v2.6.0) (2024-05-13)

### Features

* **debug:** Publish commonjs version ([e3a800f](https://github.com/microph1/microphi/commit/e3a800f2aa73c4f30aacc282c00376f262624400))

## [2.5.1](https://github.com/microph1/microphi/compare/v2.5.0...v2.5.1) (2024-04-26)

### Bug Fixes

* revert changes in building extra commonjs and default to build commonjs for some packages ([5ebd9f7](https://github.com/microph1/microphi/commit/5ebd9f72ec43171495d709f09deaf507c08bfdc7))

# [2.5.0](https://github.com/microph1/microphi/compare/v2.4.0...v2.5.0) (2024-04-26)

### Features

* enable publishing of commonjs builds ([db32abe](https://github.com/microph1/microphi/commit/db32abe5c1680b83ecd886b382011d834ed2006f))

## [2.3.1](https://github.com/microph1/microphi/compare/v2.3.0...v2.3.1) (2024-03-29)

**Note:** Version bump only for package @microphi/di

# [2.3.0](https://github.com/microph1/microphi/compare/v2.2.3...v2.3.0) (2024-03-29)

**Note:** Version bump only for package @microphi/di

## [2.2.3](https://github.com/microph1/microphi/compare/v2.2.2...v2.2.3) (2024-03-27)

**Note:** Version bump only for package @microphi/di

## [2.2.2](https://github.com/microph1/microphi/compare/v2.2.1...v2.2.2) (2024-03-27)

**Note:** Version bump only for package @microphi/di

## [2.2.1](https://github.com/microph1/microphi/compare/v2.2.0...v2.2.1) (2024-03-27)

### Bug Fixes

* **di:** it should build typings ([1c203c1](https://github.com/microph1/microphi/commit/1c203c1dec314642cc2d86f1876ee3038cc216e6))

# [2.2.0](https://github.com/microph1/microphi/compare/v1.2.0...v2.2.0) (2024-03-18)

### Features

* migrate @microgamma/digator to @microphi/di ([e2e71e1](https://github.com/microph1/microphi/commit/e2e71e117411efdb6f2372fee086caaa31f0d234))

# [2.1.0](https://github.com/microgamma/microgamma/compare/v2.0.0...v2.1.0) (2022-06-17)

### Features

* **digator:** container app should be in the same injection system ([11fc940](https://github.com/microgamma/microgamma/commit/11fc9401bd3f7ed2c01fd027a36b528bad423b1d))

# [1.16.0](https://github.com/microgamma/microgamma/compare/v1.15.3...v1.16.0) (2020-04-18)

### Features

* **digator:** adding before and after aspects ([7b375ec](https://github.com/microgamma/microgamma/commit/7b375ecab6ab5413d2f7bc998c4d536d547decee))

## [1.15.3](https://github.com/davidecavaliere/-microgamma/compare/v1.15.2...v1.15.3) (2020-01-23)

**Note:** Version bump only for package @microgamma/digator

## [1.15.2](https://github.com/davidecavaliere/-microgamma/compare/v1.15.1...v1.15.2) (2020-01-23)

**Note:** Version bump only for package @microgamma/digator

# [1.15.0](https://github.com/davidecavaliere/-microgamma/compare/v1.14.6-beta.3...v1.15.0) (2020-01-22)

**Note:** Version bump only for package @microgamma/digator

## [1.14.6-beta.2](https://github.com/davidecavaliere/-microgamma/compare/v1.14.6-beta.1...v1.14.6-beta.2) (2020-01-20)

### Bug Fixes

* fixing dependency injection and @Lambda getting wrong handler ([75aab03](https://github.com/davidecavaliere/-microgamma/commit/75aab03be4acdf6ca91bd62d7b5b9a2a96a5795b))

## [1.14.6-beta.0](https://github.com/davidecavaliere/-microgamma/compare/v1.14.5...v1.14.6-beta.0) (2020-01-20)

### Features

* **digator:** adding function to set singleton implementation ([e8944d4](https://github.com/davidecavaliere/-microgamma/commit/e8944d4edfeeab7aa9967a3d9d6f817fb52cd4e3))
* **digator:** TestBed should use setImplementation ([2ca9231](https://github.com/davidecavaliere/-microgamma/commit/2ca92318f44ad7ca46478102fa445746ef820e05))

# Change Log

All notable changes to this project will be documented in this file. See [standard-version](https://github.com/conventional-changelog/standard-version) for commit guidelines.

<a name="1.9.23"></a>
## [1.9.23](https://github.com/davidecavaliere/apigator/compare/v0.0.3...v1.9.23) (2019-01-14)
