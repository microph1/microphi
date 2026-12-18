export * from './lib/component.decorator';
export * from './lib/directive.decorator';
export * from './lib/input.decorator';
export * from './lib/output.decorator';
export * from './lib/app.decorator';
export * from './lib/decorators/host-listener.decorator';
export * from './lib/decorators/view-child.decorator';


export * from './lib/bootstrap';
export * from './lib/hydrate-from/hydrate-from.decorator';

export * from './lib/utils';

export * from './lib/errors';
export * from './lib/pipes';
export { compileExpression } from './lib/expression/expression';
export type { CompiledExpression, Locals } from './lib/expression/expression';
export { compileTemplate } from './lib/render/template-compiler';
export { markForCheck } from './lib/mark-for-check';
export { destroyed, takeUntilDestroyed } from './lib/lifecycle';
export { Router, provideRouter } from './lib/router/router';
export type { ActivatedRoute, CanActivate, ComponentType, GuardResult, NavigateOptions, Route, Routes, RouterOptions } from './lib/router/router';
export { findById } from './lib/router/fragment';
