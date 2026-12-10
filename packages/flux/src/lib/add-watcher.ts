/* eslint-disable @typescript-eslint/no-explicit-any */
import { Subject } from 'rxjs';
import { getComponentMetadataFromInstance } from './component.decorator';
import { EventEmitter } from './output.decorator';
import { recordRead } from './render/tracking';

export interface FxComponent {
  propertyChange: Subject<any>;
  nativeElement: HTMLElement;
}

/**
 * Turns the component's own properties and inputs into accessors that emit
 * on `propertyChange` when assigned. A Subject property is subscribed instead:
 * its latest value is kept in `<property>$$` and each emission counts as a
 * change of `<property>`.
 */
export function addWatchers(instance: FxComponent): void {

  const metadata = getComponentMetadataFromInstance(instance);
  const properties = Object.getOwnPropertyNames(instance);

  const allProperties = new Set([...(metadata.inputs || []), ...properties]);

  for (const property of allProperties) {

    // methods and @Output emitters are not state
    if (property === 'propertyChange' || typeof instance[property] === 'function' || instance[property] instanceof EventEmitter) {
      continue;
    }

    const notify = (value: unknown) => instance.propertyChange.next({
      event: 'attributeChanged',
      payload: { name: property, newValue: value },
    });

    if (instance[property] instanceof Subject) {
      Object.defineProperty(instance, `${property}$$`, { writable: true });

      (instance[property] as Subject<any>).subscribe((value) => {
        instance[`${property}$$`] = value;
        notify(value);
      });

      continue;
    }

    const shadowProp = `__${property}__`;

    Object.defineProperty(instance, shadowProp, {
      enumerable: false,
      writable: true,
      value: instance[property],
    });

    Object.defineProperty(instance, property, {
      enumerable: true,
      get: function() {
        recordRead(this, property);
        return this[shadowProp];
      },
      set: function(value) {
        this[shadowProp] = value;
        notify(value);
      },
    });
  }
}
