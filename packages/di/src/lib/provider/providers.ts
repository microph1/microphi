import { getProviderToken } from '../injctable/provider-token';
import { className, DiError } from '../errors';
import { FactoryProvider, isFactoryProvider, isSingletonDefinition, isValueProvider, Klass, Provider, Token } from '../types';


/**
 * Every map is keyed by provider token: the class @Injectable() decorated, which
 * the decorated subclass and the original class both resolve to.
 */
export class Providers {
  // a token provided without `useClass` is instantiated itself
  private providers: Map<Token, Token> = new Map();
  private useClass: Map<Token, Klass> = new Map();
  private factories: Map<Token, FactoryProvider> = new Map();
  private instances: Map<Token, any> = new Map();
  /** the tokens being instantiated, outermost first */
  private resolving: Token[] = [];


  addInjectable(provider: Provider): void {

    if (isSingletonDefinition(provider)) {
      const token = getProviderToken(provider.provide);
      if (!token) {
        throw new DiError('DI001', `${className(provider.provide)} is not decorated with @Injectable(); decorate it before providing it.`);
      }

      // a later provider for the same token replaces an earlier one, whatever its kind
      this.providers.set(token, provider.provide);
      this.useClass.delete(token);
      this.factories.delete(token);
      this.instances.delete(token);

      if (isValueProvider(provider)) {
        this.instances.set(token, provider.useValue);
      } else if (isFactoryProvider(provider)) {
        this.factories.set(token, provider);
      } else {
        this.useClass.set(token, provider.useClass);
      }

    } else {
      const token = getProviderToken(provider);
      if (!token) {
        throw new DiError('DI001', `${className(provider)} is not decorated with @Injectable(); decorate it before providing it.`);
      }

      this.providers.set(token, provider);
    }
  }

  hasInjectable(klass: Token) {
    const token = getProviderToken(klass);

    return !!token && this.providers.has(token);
  }

  hasInstance(klass: Token) {
    const token = getProviderToken(klass);

    return !!token && this.instances.has(token);
  }

  getInstance<T = any>(klass: Token<T>): T {
    const token = getProviderToken(klass);
    if (token && this.instances.has(token)) {
      return this.instances.get(token);
    }

    const factory = token && this.factories.get(token);
    const k = token && (this.useClass.get(token) ?? this.providers.get(token)) as Klass | undefined;
    if (!token || (!factory && !k)) {
      throw new DiError('DI004', `Unable to instantiate ${className(klass)}: its provider resolved to no class.`);
    }

    // a cycle cannot be caught when the classes are declared: writing one makes
    // `@Inject(B)` read B before it is defined (a TDZ ReferenceError, or
    // `undefined` across an import cycle); it only closes through providers,
    // e.g. `{ provide: A, useClass: AImpl }` where AImpl injects B and B injects A
    const start = this.resolving.indexOf(token);
    if (start !== -1) {
      const path = [...this.resolving.slice(start), token].map((t) => className(t)).join(' -> ');
      throw new DiError('DI003', `Cyclic dependency: ${path}. Break the cycle, e.g. by moving the shared logic into a third service.`);
    }

    this.resolving.push(token);
    try {
      const instance = factory
        ? factory.useFactory(...(factory.deps ?? []).map((dep) => this.getInstance(dep)))
        : new k!();
      this.instances.set(token, instance);
      return instance;
    } finally {
      this.resolving.pop();
    }
  }

  hasUseClass(klass: Token) {
    const token = getProviderToken(klass);

    return !!token && this.useClass.has(token);
  }

  getUseClass(klass: Token) {
    const token = getProviderToken(klass);

    return token && this.useClass.get(token);
  }

  reset() {
    this.providers.clear();
    this.useClass.clear();
    this.factories.clear();
    this.instances.clear();
    this.resolving = [];
  }
}
