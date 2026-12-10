import type { BindingPlan } from './render/template-compiler';

/**
 * What the core tells the dev-mode introspection (`@microphi/flux/lib/devtools`)
 * once `enableDevtools()` has installed it. Until then `devtools` is undefined
 * and every call site is a single `devtools?.` check, so production bundles
 * that never import the devtools entry carry no recording code.
 */
export interface DevtoolsHook {
  /** an error reported (and still logged) during rendering, an event handler or routing */
  error(error: unknown, controller?: object, binding?: BindingPlan): void;
  /** a component's view is about to update; `changed` undefined means every binding */
  update(element: HTMLElement, changed: ReadonlySet<string> | undefined, reason: string): void;
  /** a binding wrote a new value to the DOM during the update just announced */
  applied(controller: object, binding: BindingPlan, value: unknown): void;
}

export let devtools: DevtoolsHook | undefined;

export function setDevtoolsHook(hook: DevtoolsHook | undefined): void {
  devtools = hook;
}

/** logs an error that must not stop rendering, and lets the devtools record it */
export function reportError(error: unknown, controller?: object, binding?: BindingPlan): void {
  console.error(error);
  devtools?.error(error, controller, binding);
}
