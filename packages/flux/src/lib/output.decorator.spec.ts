import { bootstrap } from '@microphi/di';
import { App } from './app.decorator';
import { Component } from './component.decorator';
import { FluxError } from './errors';
import { EventEmitter, Output, getOutputMetadata } from './output.decorator';

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

@Component({
  selector: 'output-child',
  template: '<button (click)="picked.emit(id)">pick</button>',
})
class OutputChild {
  id = 7;
  @Output() picked = new EventEmitter<number>();
  @Output('value-changed') changed = new EventEmitter<string>({ bubbles: true, composed: true });
  @Output() closed = new EventEmitter();
}

@Component({
  selector: 'output-parent',
  template: '<output-child (picked)="got = $event.detail" (closed)="closedCount = closedCount + 1"></output-child>',
})
class OutputParent {
  got: number | null = null;
  closedCount = 0;
}

@App({ declarations: [OutputChild, OutputParent] })
class OutputApp {}

describe('@Output', () => {

  beforeAll(() => bootstrap(OutputApp));

  beforeEach(() => {
    document.body.innerHTML = '';
  });

  it('records the event name, defaulting to the property name', () => {
    expect(getOutputMetadata(OutputChild)).toEqual([
      { property: 'picked', event: 'picked' },
      { property: 'changed', event: 'value-changed' },
      { property: 'closed', event: 'closed' },
    ]);
  });

  it('dispatches a CustomEvent with the detail on the host, which a parent template listens to', async () => {
    const parent = document.createElement('output-parent') as HTMLElement & { controller: OutputParent };
    document.body.appendChild(parent);
    await settle();

    const child = parent.shadowRoot!.querySelector('output-child') as HTMLElement & { controller: OutputChild };
    (child.shadowRoot!.querySelector('button') as HTMLButtonElement).click();
    child.controller.closed.emit();
    await settle();

    expect(parent.controller.got).toBe(7);
    expect(parent.controller.closedCount).toBe(1);
  });

  it('uses the given name and event options', async () => {
    const child = document.createElement('output-child') as HTMLElement & { controller: OutputChild };
    document.body.appendChild(child);
    await settle();

    const listener = jest.fn();
    document.body.addEventListener('value-changed', listener);
    child.controller.changed.emit('x');
    document.body.removeEventListener('value-changed', listener);

    expect(listener).toHaveBeenCalledWith(expect.objectContaining({ detail: 'x', bubbles: true, composed: true }));
  });

  it('is not watched as state: emitting does not re-render', () => {
    const child = document.createElement('output-child') as HTMLElement & { controller: OutputChild };
    expect(Object.getOwnPropertyDescriptor(child.controller, 'picked')?.get).toBeUndefined();
  });

  it('throws FLUX014 when emitting before the component has an element', () => {
    const emitter = new EventEmitter<number>();
    expect(() => emitter.emit(1)).toThrow(FluxError);
    expect(() => emitter.emit(1)).toThrow(/FLUX014/);
  });

  it('throws FLUX015 when an @Output is not an EventEmitter', () => {
    @Component({ selector: 'output-broken', template: '' })
    class OutputBroken {
      @Output() done = 'not an emitter';
    }

    expect(OutputBroken).toBeDefined();

    // a custom element constructor's exception is reported, not rethrown by createElement
    const reported: unknown[] = [];
    const onError = (event: ErrorEvent) => {
      reported.push(event.error);
      event.preventDefault();
    };
    window.addEventListener('error', onError);
    document.createElement('output-broken');
    window.removeEventListener('error', onError);

    expect(reported).toEqual([expect.objectContaining({ code: 'FLUX015' })]);
  });
});
