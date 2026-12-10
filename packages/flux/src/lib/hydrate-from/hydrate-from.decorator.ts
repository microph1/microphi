/* eslint-disable @typescript-eslint/no-explicit-any */
import 'reflect-metadata';

export interface HydrateFromOptions<T = any> {
  /**
   * turns the stored string back into the property value, default `JSON.parse`
   */
  parser?: (v: string) => T;
  /**
   * turns the property value into the string to store, default `JSON.stringify`
   */
  serializer?: (v: T) => string;
}

export interface HydrateFromMetadata {
  property: string;
  storage: Storage;
  key: string;
  options?: HydrateFromOptions;
}

const HydrateFromSymbol = Symbol('@HydrateFrom');

/**
 * `undefined` when nothing is stored or the stored text does not parse, so
 * stored `false`, `0` and `''` come back as themselves.
 */
export function readFromStorage<T = unknown>(storage: Storage, key: string, parser?: (v: string) => T): T | undefined {
  let raw: string | null;
  try {
    raw = storage.getItem(key);
  } catch (error) {
    // storage can be unavailable (sandboxed iframe, blocked cookies)
    console.error(`@HydrateFrom: cannot read "${key}"`, error);
    return undefined;
  }

  if (raw === null) {
    return undefined;
  }

  try {
    return parser ? parser(raw) : JSON.parse(raw);
  } catch (error) {
    console.error(`@HydrateFrom: the stored value of "${key}" does not parse; ignoring it`, error);
    return undefined;
  }
}

export function writeToStorage<T = unknown>(storage: Storage, key: string, value: T, serializer?: (v: T) => string): void {
  try {
    if (value === undefined) {
      storage.removeItem(key);
    } else {
      storage.setItem(key, serializer ? serializer(value) : JSON.stringify(value));
    }
  } catch (error) {
    // quota exceeded or storage unavailable: the in-memory value still works
    console.error(`@HydrateFrom: cannot write "${key}"`, error);
  }
}

/**
 * Persists a property in `storage` under `<ClassName>_###_<property>`.
 *
 * On a flux component the property is an ordinary watched property: its
 * initializer is the default when nothing is stored, a stored value replaces
 * it after construction, and changes re-render and are written back. On any
 * other class the property reads from and writes to storage directly.
 */
export function HydrateFrom(storage: Storage, options?: HydrateFromOptions) {

  return (target: object, property: string | symbol) => {

    const name = String(property);
    const key = `${target.constructor.name}_###_${name}`;

    const hydrated: HydrateFromMetadata[] = [...getHydrateFromMetadata(target.constructor)];
    hydrated.push({ property: name, storage, key, options });
    Reflect.defineMetadata(HydrateFromSymbol, hydrated, target.constructor);

    // @Component removes this accessor and wires the property itself
    Object.defineProperty(target, name, {
      configurable: true,
      get(): any {
        return readFromStorage(storage, key, options?.parser);
      },
      set(value: any): void {
        writeToStorage(storage, key, value, options?.serializer);
      },
    });
  };
}

export function getHydrateFromMetadata(constructor: object): readonly HydrateFromMetadata[] {
  return Reflect.getMetadata(HydrateFromSymbol, constructor) ?? [];
}
