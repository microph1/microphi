/* eslint-disable @typescript-eslint/no-explicit-any */
import { Observable, Subject, Subscription, isObservable } from 'rxjs';
import { getComponentMetadataFromInstance } from './component.decorator';
import { EventEmitter } from './output.decorator';
import { Pipe, registerPipe } from './pipes';
import { recordRead } from './render/tracking';

export interface FxComponent {
  propertyChange: Subject<any>;
  nativeElement: HTMLElement;
}

/** the Observables a component's properties hold, subscribed while its element is connected */
interface Streams {
  connected: boolean;
  bound: Map<string, { source: Observable<unknown>; subscription?: Subscription }>;
}

const StreamsSymbol = Symbol('flux streams');

function streamsOf(instance: FxComponent): Streams {
  return (instance as any)[StreamsSymbol];
}

function notifyChange(instance: FxComponent, property: string, value: unknown): void {
  instance.propertyChange.next({
    event: 'attributeChanged',
    payload: { name: property, newValue: value },
  });
}

function subscribe(instance: FxComponent, property: string, source: Observable<unknown>): Subscription {
  return source.subscribe((value) => {
    (instance as any)[`${property}$$`] = value;
    notifyChange(instance, property, value);
  });
}

/**
 * Points `property` at the Observable it now holds, or at none: the previous
 * one is unsubscribed, and the new one subscribed if the element is connected.
 */
function bindStream(instance: FxComponent, property: string, value: unknown): void {
  const streams = streamsOf(instance);
  streams.bound.get(property)?.subscription?.unsubscribe();
  streams.bound.delete(property);

  if (!isObservable(value)) {
    return;
  }

  if (!Object.prototype.hasOwnProperty.call(instance, `${property}$$`)) {
    Object.defineProperty(instance, `${property}$$`, { writable: true, value: undefined });
  }
  (instance as any)[`${property}$$`] = undefined;

  streams.bound.set(property, {
    source: value,
    subscription: streams.connected ? subscribe(instance, property, value) : undefined,
  });
}

/**
 * Turns the component's own properties and inputs into accessors that emit
 * on `propertyChange` when assigned. A property holding an Observable (a
 * Subject, a store's `select(...)`, any stream), from its initializer or
 * assigned later, is subscribed while the element is connected: its latest
 * value is kept in `<property>$$` and each emission counts as a change of
 * `<property>`. Assigning another Observable swaps the subscription.
 */
export function addWatchers(instance: FxComponent): void {

  const metadata = getComponentMetadataFromInstance(instance);
  const properties = Object.getOwnPropertyNames(instance);

  const allProperties = new Set([...(metadata.inputs || []), ...properties]);
  Object.defineProperty(instance, StreamsSymbol, { value: { connected: false, bound: new Map() } satisfies Streams });

  for (const property of allProperties) {
    watch(instance, property);
  }
}

/**
 * Watches the properties a template reads that addWatchers did not see. With
 * `useDefineForClassFields: false` a field declared without an initializer
 * (`project?: Project;`) is not on the instance when the constructor runs,
 * and one first assigned before the view is built (in fxOnInit) is a plain
 * property: either way, assigning it later would not re-render. Called once
 * the template is known; methods and getters (on the prototype) are left
 * alone, and so are properties already watched.
 */
export function watchReads(instance: FxComponent, names: Iterable<string>): void {
  for (const name of names) {
    const own = Object.getOwnPropertyDescriptor(instance, name);
    if (own ? 'value' in own : !(name in instance)) {
      watch(instance, name);
    }
  }
}

function watch(instance: FxComponent, property: string): void {
  // methods and @Output emitters are not state
  if (property === 'propertyChange' || typeof instance[property] === 'function' || instance[property] instanceof EventEmitter) {
    return;
  }

  const shadowProp = `__${property}__`;

  Object.defineProperty(instance, shadowProp, {
    enumerable: false,
    writable: true,
    value: instance[property],
  });
  bindStream(instance, property, instance[property]);

  Object.defineProperty(instance, property, {
    enumerable: true,
    get: function() {
      recordRead(this, property);
      return this[shadowProp];
    },
    set: function(value) {
      const previous = this[shadowProp];
      this[shadowProp] = value;
      if (value !== previous && (isObservable(value) || isObservable(previous))) {
        bindStream(instance, property, value);
      }
      notifyChange(instance, property, value);
    },
  });
}

/**
 * The built-in `async` pipe: the latest value of an Observable the component
 * holds in a property, as bindings read it, so an event handler can pass the
 * value (`(click)="open(user$ | async)"`). `undefined` before it emits, and
 * for a stream no property holds; anything that is not an Observable as is.
 */
function latest(this: unknown, value: unknown): unknown {
  if (!isObservable(value)) {
    return value;
  }
  const instance = this as FxComponent;
  for (const [property, stream] of streamsOf(instance)?.bound ?? []) {
    if (stream.source === value) {
      return (instance as any)[`${property}$$`];
    }
  }
  return undefined;
}

registerPipe('async', latest as Pipe);

/** Subscribes the component's Observables: called when its element is connected. */
export function connectStreams(instance: FxComponent): void {
  const streams = streamsOf(instance);
  if (!streams || streams.connected) {
    return;
  }
  streams.connected = true;
  for (const [property, stream] of streams.bound) {
    stream.subscription = subscribe(instance, property, stream.source);
  }
}

/**
 * Unsubscribes them when the element is disconnected; connecting it again (a
 * moved row) subscribes again. `<property>$$` keeps the last value meanwhile.
 */
export function disconnectStreams(instance: FxComponent): void {
  const streams = streamsOf(instance);
  if (!streams) {
    return;
  }
  streams.connected = false;
  for (const stream of streams.bound.values()) {
    stream.subscription?.unsubscribe();
    stream.subscription = undefined;
  }
}
