import 'reflect-metadata';
import { firstValueFrom } from 'rxjs';
import { CounterStore } from './counter.store';

// Effects and reducers are plain methods: call them with any state, no
// dispatch, no timers. Loading, errors and scheduling are the store's job.
describe('CounterStore', () => {
  const store = new CounterStore();

  it('adds to the count', () => {
    expect(store.onIncrement({ count: 2 }, 3)).toEqual({ count: 5 });
  });

  it('resets the count', () => {
    expect(store.onReset({ count: 7 })).toEqual({ count: 0 });
  });

  it('increments by what it was asked', async () => {
    expect(await firstValueFrom(store.increment(4))).toBe(4);
  });
});
