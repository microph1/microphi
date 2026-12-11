import 'reflect-metadata';
import { TestBed } from '@microphi/di';
import { App } from '@microphi/flux';
import { CounterStore } from './counter.store';
import { HomePage } from './home-page.component';

// components render once every component of an @App is defined: the test declares its own
@App({ declarations: [HomePage] })
class TestApp {}

/** updates (and store dispatches) are asynchronous: let them run */
const settle = () => new Promise((resolve) => setTimeout(resolve));

describe('home-page', () => {
  let element: HTMLElement;
  const count = () => element.shadowRoot!.querySelector('output')!.textContent;
  const button = (label: string) => Array.from(element.shadowRoot!.querySelectorAll('button')).find((b) => b.textContent === label)!;

  beforeEach(async () => {
    expect(TestApp).toBeDefined();
    TestBed.configure({ providers: [CounterStore] });
    element = document.createElement('home-page');
    document.body.appendChild(element);
    await settle();
  });

  afterEach(() => element.remove());

  it('shows the count from the store', () => {
    expect(count()).toBe('0');
  });

  it('increments and resets through the store', async () => {
    button('+1').click();
    button('+1').click();
    await settle();
    expect(count()).toBe('2');

    button('reset').click();
    await settle();
    expect(count()).toBe('0');
  });
});
