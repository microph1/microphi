import { bootstrap } from '@microphi/di';
import { Observable, Subject } from 'rxjs';
import { App } from './app.decorator';
import { Component, OnDestroy, OnInit, OnViewInit } from './component.decorator';
import { FluxError } from './errors';
import { destroyed, takeUntilDestroyed } from './lifecycle';

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

const source = new Subject<number>();

@Component({
  selector: 'life-cycle',
  template: '<span>{{ last }}</span>',
})
class LifeCycle implements OnInit, OnViewInit, OnDestroy {
  /** made in a field initializer: the first life's notifier */
  readonly firstLife$: Observable<void> = destroyed(this);
  received: number[] = [];
  inits = 0;
  viewInits = 0;
  viewReceived: number[] = [];
  destroys = 0;
  last = 0;

  fxOnInit() {
    this.inits++;
    source.pipe(takeUntilDestroyed(this)).subscribe((value) => this.received.push(value));
  }

  fxOnViewInit() {
    this.viewInits++;
    source.pipe(takeUntilDestroyed(this)).subscribe((value) => this.viewReceived.push(value));
  }

  fxOnDestroy() {
    this.destroys++;
  }
}

@App({ declarations: [LifeCycle] })
class LifecycleApp {}

type Element = HTMLElement & { controller: LifeCycle };

describe('lifecycle', () => {

  beforeAll(() => {
    bootstrap(LifecycleApp);
  });

  beforeEach(() => {
    document.body.innerHTML = '';
  });

  async function mount(): Promise<Element> {
    const element = document.createElement('life-cycle') as Element;
    document.body.appendChild(element);
    await settle();
    return element;
  }

  it('takeUntilDestroyed completes the subscription when the element is removed', async () => {
    const element = await mount();
    const { controller } = element;
    let ended = false;
    controller.firstLife$.subscribe({ complete: () => ended = true });

    source.next(1);
    element.remove();
    await settle();
    source.next(2);

    expect(controller.received).toEqual([1]);
    expect(controller.inits).toBe(1);
    expect(controller.destroys).toBe(1);
    expect(ended).toBe(true);
  });

  it('a move (removed and put back in the same task) keeps the life', async () => {
    const element = await mount();
    const { controller } = element;
    const other = document.createElement('div');
    document.body.appendChild(other);

    other.appendChild(element);
    await settle();
    source.next(1);

    expect(controller.inits).toBe(1);
    expect(controller.viewInits).toBe(1);
    expect(controller.destroys).toBe(0);
    expect(controller.received).toEqual([1]);
    expect(controller.viewReceived).toEqual([1]);
  });

  it('putting a removed element back starts a new life', async () => {
    const element = await mount();
    const { controller } = element;

    element.remove();
    await settle();
    source.next(1);
    document.body.appendChild(element);
    await settle();
    source.next(2);

    expect(controller.inits).toBe(2);
    expect(controller.viewInits).toBe(2);
    expect(controller.viewReceived).toEqual([2]);
    expect(controller.received).toEqual([2]);

    element.remove();
    await settle();
    source.next(3);

    expect(controller.destroys).toBe(2);
    expect(controller.received).toEqual([2]);
  });

  it('fxOnDestroy runs after the task that removed the element', async () => {
    const element = await mount();
    element.remove();

    expect(element.controller.destroys).toBe(0);
    await Promise.resolve();
    expect(element.controller.destroys).toBe(1);
  });

  it('destroyed() rejects anything but a component (FLUX032)', () => {
    let code: string | undefined;
    try {
      destroyed({});
    } catch (error) {
      code = error instanceof FluxError ? error.code : undefined;
    }
    expect(code).toBe('FLUX032');
  });
});
