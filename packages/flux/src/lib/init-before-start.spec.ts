import { bootstrap, injector, Injectable } from '@microphi/di';
import { App } from './app.decorator';
import { Component, OnDestroy, OnInit } from './component.decorator';

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

@Injectable()
class Greeter {
  greeting = 'hello';
}

const log: string[] = [];

class EarlyBird implements OnInit, OnDestroy {
  greeting = '';

  fxOnInit() {
    log.push('init');
    this.greeting = injector(Greeter).greeting;
  }

  fxOnDestroy() {
    log.push('destroy');
  }
}

class LateBird implements OnInit, OnDestroy {
  fxOnInit() {
    log.push('late init');
  }

  fxOnDestroy() {
    log.push('late destroy');
  }
}

// this file owns its module registry, so the app starts only when the test says so
describe('an element already in the page when its class is defined', () => {

  it('runs fxOnInit once @App has its providers, and renders after it', async () => {
    document.body.innerHTML = '<early-bird></early-bird><late-bird></late-bird>';
    const early = document.querySelector('early-bird') as HTMLElement & { controller: EarlyBird };
    const late = document.querySelector('late-bird') as HTMLElement;

    // the upgrade happens here, before any @App exists
    const Early = Component({ selector: 'early-bird', template: '<span>{{ greeting }}</span>' })(EarlyBird) as typeof EarlyBird;
    const Late = Component({ selector: 'late-bird', template: '' })(LateBird) as typeof LateBird;
    expect(log).toEqual([]);

    // removed before the app starts: its life never began
    late.remove();
    await settle();
    expect(log).toEqual([]);

    @App({ declarations: [Early, Late], providers: [Greeter] })
    class Root {}
    bootstrap(Root);
    await settle();

    expect(log).toEqual(['init']);
    expect(early.controller.greeting).toBe('hello');
    expect(early.shadowRoot!.querySelector('span')!.textContent).toBe('hello');
  });
});
