/* eslint-disable @typescript-eslint/no-explicit-any */
import { EventEmitter } from '../lib/output.decorator';
import { MarkForCheckSymbol } from '../lib/mark-for-check';

/** a value that survives `JSON.stringify` and `page.evaluate` unchanged */
export type Json = null | boolean | number | string | Json[] | { [key: string]: Json };

export interface Limits {
  /** nesting levels shown before an object becomes `{ $type: 'object', keys }` */
  depth: number;
  /** own keys shown per object */
  keys: number;
  /** items shown per array, Map or Set */
  items: number;
  /** characters shown per string */
  string: number;
}

export const STATE_LIMITS: Limits = { depth: 4, keys: 30, items: 30, string: 300 };
export const SHALLOW_LIMITS: Limits = { depth: 2, keys: 10, items: 10, string: 80 };

/** values visited per call: a guard against huge graphs, past it values become `{ $type: 'truncated' }` */
const BUDGET = 2000;

/**
 * Turns any value into JSON an agent can read: strings are cut, arrays and
 * objects limited in length and depth, and what JSON cannot carry (undefined,
 * NaN, functions, DOM nodes, cycles, Maps, observables, components) becomes a
 * small `{ $type: ... }` description instead. Never throws: a getter that
 * throws shows as `{ $type: 'throws', message }`.
 */
export function summarise(value: unknown, limits: Limits = STATE_LIMITS): Json {
  const ancestors: object[] = [];
  let budget = BUDGET;

  const walk = (value: unknown, depth: number): Json => {
    if (budget-- <= 0) {
      return { $type: 'truncated' };
    }

    switch (typeof value) {
      case 'string':
        return value.length > limits.string ? `${value.slice(0, limits.string)}… (${value.length} chars)` : value;
      case 'number':
        return Number.isFinite(value) ? value : { $type: 'number', value: String(value) };
      case 'boolean':
        return value;
      case 'undefined':
        return { $type: 'undefined' };
      case 'bigint':
        return { $type: 'bigint', value: String(value) };
      case 'symbol':
        return { $type: 'symbol', value: value.toString() };
      case 'function':
        return { $type: 'function', name: value.name || '(anonymous)' };
    }

    if (value === null) {
      return null;
    }

    const object = value as any;
    const special = describeSpecial(object);
    if (special) {
      return special;
    }

    if (ancestors.includes(object)) {
      return { $type: 'cycle', class: className(object) };
    }

    if (typeof object.subscribe === 'function') {
      // an Observable: only a BehaviorSubject has a value to show without subscribing
      const observable: { [key: string]: Json } = { $type: className(object) };
      if (typeof object.getValue === 'function') {
        try {
          observable['value'] = walk(object.getValue(), depth + 1);
        } catch (error) {
          observable['value'] = thrown(error);
        }
      }
      return observable;
    }

    const isMap = object instanceof Map;
    const isSet = object instanceof Set;
    const isArray = Array.isArray(object) || (ArrayBuffer.isView(object) && !(object instanceof DataView));
    const length: number = isArray ? (object as ArrayLike<unknown>).length : 0;

    if (depth >= limits.depth) {
      if (isArray) {
        return { $type: 'array', length };
      }
      if (isMap || isSet) {
        return { $type: className(object), size: object.size };
      }
      return { $type: 'object', class: className(object), keys: Object.keys(object).length };
    }

    ancestors.push(object);
    try {
      if (isArray) {
        const items: Json[] = Array.from(object as ArrayLike<unknown>).slice(0, limits.items).map((item) => walk(item, depth + 1));
        if (length > limits.items) {
          items.push({ $type: 'more', count: length - limits.items });
        }
        return items;
      }

      if (isMap) {
        const entries: Json[] = [];
        for (const [key, item] of object as Map<unknown, unknown>) {
          if (entries.length >= limits.items) {
            break;
          }
          entries.push([walk(key, depth + 1), walk(item, depth + 1)]);
        }
        return { $type: 'Map', size: object.size, entries };
      }

      if (isSet) {
        const values: Json[] = [];
        for (const item of object as Set<unknown>) {
          if (values.length >= limits.items) {
            break;
          }
          values.push(walk(item, depth + 1));
        }
        return { $type: 'Set', size: object.size, values };
      }

      const result: { [key: string]: Json } = {};
      const name = className(object);
      if (name !== 'Object') {
        result['$class'] = name;
      }
      const keys = Object.keys(object);
      for (const key of keys.slice(0, limits.keys)) {
        result[key] = read(object, key, (item) => walk(item, depth + 1));
      }
      if (keys.length > limits.keys) {
        result['$more'] = keys.length - limits.keys;
      }
      return result;
    } finally {
      ancestors.pop();
    }
  };

  return walk(value, 0);
}

/** reads `object[key]` through `fn`, reporting a throwing getter instead of throwing */
export function read(object: any, key: string, fn: (value: unknown) => Json): Json {
  let value: unknown;
  try {
    value = object[key];
  } catch (error) {
    return thrown(error);
  }
  return fn(value);
}

export function thrown(error: unknown): Json {
  return { $type: 'throws', message: error instanceof Error ? error.message : String(error) };
}

export function className(object: object): string {
  const name = Object.getPrototypeOf(object)?.constructor?.name;
  return typeof name === 'string' && name ? name : 'Object';
}

/** values that are never walked into */
function describeSpecial(object: any): Json | undefined {
  if (typeof Node !== 'undefined' && object instanceof Node) {
    return describeNode(object);
  }
  if (typeof Window !== 'undefined' && object instanceof Window) {
    return { $type: 'Window' };
  }
  if (object instanceof Date) {
    return { $type: 'Date', value: Number.isNaN(object.getTime()) ? 'Invalid Date' : object.toISOString() };
  }
  if (object instanceof RegExp) {
    return { $type: 'RegExp', value: String(object) };
  }
  if (object instanceof Error) {
    const error: { [key: string]: Json } = { $type: 'Error', name: object.name, message: object.message };
    const code = (object as { code?: unknown }).code;
    if (typeof code === 'string') {
      error['code'] = code;
    }
    return error;
  }
  if (object instanceof Promise) {
    return { $type: 'Promise' };
  }
  if (object instanceof EventEmitter) {
    return { $type: 'EventEmitter' };
  }
  if (typeof object[MarkForCheckSymbol] === 'function' && object.nativeElement) {
    // another component's instance: point at it rather than dumping it
    return { $type: 'component', ...componentRef(object.nativeElement) };
  }
  return undefined;
}

export function describeNode(node: Node): Json {
  if (node.nodeType === Node.ELEMENT_NODE) {
    const element = node as Element & { fxId?: string; controller?: unknown };
    const result: { [key: string]: Json } = { $type: 'element', tag: element.localName };
    if (element.id) {
      result['id'] = element.id;
    }
    if (element.controller && typeof element.fxId === 'string') {
      result['fxId'] = element.fxId;
    }
    return result;
  }
  if (node.nodeType === Node.TEXT_NODE) {
    return { $type: 'text', value: summarise((node as Text).data, SHALLOW_LIMITS) };
  }
  return { $type: node.nodeName };
}

export function componentRef(element: HTMLElement & { fxId?: string }): { id: string; selector: string } {
  return { id: element.fxId ?? '', selector: element.localName };
}
