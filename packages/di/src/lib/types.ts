
// declared here rather than imported from utility-types: published typings must not
// reference a package consumers don't install
export type Klass<T = any> = new (...args: any[]) => T;

/**
 * What a dependency is provided and injected as: any class, abstract ones
 * included, so an abstract base can stand for the implementation provided
 * with `useClass`.
 */
export type Token<T = any> = abstract new (...args: any[]) => T;

export type Instance<T extends Klass<any> = any> = InstanceType<T>;

/** `provide` resolves to a new instance of `useClass` (a singleton, built on first use) */
export interface ClassProvider<T = any> {
  provide: Token<T>,
  useClass: Klass<T>
}

/** `provide` resolves to `useValue` as is: a config object, a fake, a primitive */
export interface ValueProvider<T = any> {
  provide: Token<T>,
  useValue: T
}

/**
 * `provide` resolves to what `useFactory` returns, called once on first use with
 * the instances of `deps` (tokens provided in the same container), in order.
 */
export interface FactoryProvider<T = any> {
  provide: Token<T>,
  useFactory: (...deps: any[]) => T,
  deps?: Token[]
}

export type ProviderDefinition<T = any> = ClassProvider<T> | ValueProvider<T> | FactoryProvider<T>;

export function isSingletonDefinition(c: ProviderDefinition | Klass): c is ProviderDefinition {
  return 'provide' in c;
}

export function isClassProvider(c: ProviderDefinition): c is ClassProvider {
  return 'useClass' in c;
}

export function isValueProvider(c: ProviderDefinition): c is ValueProvider {
  return 'useValue' in c;
}

export function isFactoryProvider(c: ProviderDefinition): c is FactoryProvider {
  return 'useFactory' in c;
}

export type Provider = ProviderDefinition | Klass;
