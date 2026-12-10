/**
 * Dev-mode introspection for @microphi/flux, a separate entry so production
 * bundles that never import it carry none of it:
 *
 * ```ts
 * import { enableDevtools } from '@microphi/flux/lib/devtools';
 * if (import.meta.env.DEV) enableDevtools();
 * ```
 *
 * Then `window.__flux.help()` in the page; `FluxDevtools` types it.
 */
export { disableDevtools, enableDevtools, describeBinding } from './devtools';
export type {
  BindingInfo,
  ComponentInfo,
  ComponentRef,
  DevtoolsOptions,
  ErrorRecord,
  EventInfo,
  FluxDevtools,
  Json,
  RecordFilter,
  RouteInfo,
  Target,
  TreeNode,
  UpdateRecord,
} from './devtools';
export { summarise } from './summarise';
export type { Limits } from './summarise';
