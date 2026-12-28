/**
 * `@microphi/countly-web` core: the `Countly` class and the `Feature` base
 * class. Features live in their own subpaths (`@microphi/countly-web/sessions`
 * ...) and the core imports none of them.
 */

export { Countly, type CountlyConfig } from './core/countly.js';
export { Feature, type FeatureClass, type FeatureEntry, type OptionsOf } from './core/feature.js';
export type * from './types.js';
