import 'reflect-metadata';
import { FluxError } from './errors';

const OutputSymbol = Symbol('@Output');

export interface OutputMetadata {
  property: string;
  /** the DOM event name: the property name unless @Output('name') says otherwise */
  event: string;
}

/**
 * An event the component emits on its host element. Declare it with
 * `@Output()`; a parent listens with `(name)="handler($event.detail)"`, and
 * flux-check types `$event` as `CustomEvent<T>`.
 *
 * ```ts
 * @Output() taskRename = new EventEmitter<string>();
 *
 * this.taskRename.emit(title);
 * ```
 *
 * Events do not bubble by default; pass `{ bubbles: true, composed: true }`
 * to let one cross shadow roots.
 */
export class EventEmitter<T = void> {
  private host?: HTMLElement;
  private event?: string;

  constructor(private readonly init: Omit<CustomEventInit<T>, 'detail'> = {}) {}

  /** called by @Component when the component gets its element */
  connect(host: HTMLElement, event: string): void {
    this.host = host;
    this.event = event;
  }

  /** dispatches the event; returns false when a listener called preventDefault() on a cancelable event */
  emit(detail: T): boolean {
    if (!this.host || !this.event) {
      throw new FluxError('FLUX014', 'An @Output() EventEmitter emitted before its component was attached to an element; emit from event handlers, lifecycle hooks or later, not from the constructor.');
    }
    return this.host.dispatchEvent(new CustomEvent<T>(this.event, { ...this.init, detail }));
  }
}

/** marks an EventEmitter property as an event of the component, named after the property unless `event` is given */
export function Output(event?: string): PropertyDecorator {
  return (target, property) => {
    const outputs = [...getOutputMetadata(target.constructor), { property: String(property), event: event ?? String(property) }];
    Reflect.defineMetadata(OutputSymbol, outputs, target.constructor);
  };
}

export function getOutputMetadata(constructor: object): readonly OutputMetadata[] {
  return Reflect.getMetadata(OutputSymbol, constructor) ?? [];
}
