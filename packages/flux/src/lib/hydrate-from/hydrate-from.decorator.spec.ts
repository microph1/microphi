import { bootstrap } from '@microphi/di';
import { App } from '../app.decorator';
import { Component } from '../component.decorator';
import { HydrateFrom } from './hydrate-from.decorator';

describe('@HydrateFrom', () => {

  class TestClass {

    @HydrateFrom(localStorage)
    public name!: string;
  }

  it('should create', () => {
    expect(new TestClass()).toBeTruthy();
  });

  describe('localStorage is empy', () => {
    it('should default to undefined', () => {

      const ins = new TestClass();
      expect(ins.name).toBeUndefined();
    });

  });

  describe('localStorage is set', () => {

    beforeEach(() => {
      const inst1 = new TestClass();
      inst1.name = 'Batman';
    });

    it('should get initial value from localStorage', () => {
      const inst2 = new TestClass();
      expect(inst2.name).toEqual('Batman');
    });

  });

  describe('custom parser and serializer', () => {

    class MapHolder {
      @HydrateFrom(localStorage, {
        serializer: (v: Map<string, number>) => JSON.stringify([...v.entries()]),
        parser: (v: string) => new Map<string, number>(JSON.parse(v) || []),
      })
      public scores!: Map<string, number>;
    }

    it('should store the serialized value and read it back through the parser', () => {
      new MapHolder().scores = new Map([['alice', 3], ['bob', 5]]);

      expect(localStorage.getItem('MapHolder_###_scores')).toEqual('[["alice",3],["bob",5]]');

      const scores = new MapHolder().scores;
      expect(scores).toBeInstanceOf(Map);
      expect(scores.get('bob')).toEqual(5);
    });

  });

});

describe('@HydrateFrom on a plain class', () => {

  class Flags {
    @HydrateFrom(localStorage)
    public enabled!: boolean;
  }

  beforeEach(() => localStorage.clear());

  it('reads back falsy values as themselves', () => {
    new Flags().enabled = false;
    expect(new Flags().enabled).toBe(false);
  });

  it('removes the entry when set to undefined', () => {
    const flags = new Flags();
    flags.enabled = true;
    flags.enabled = undefined as unknown as boolean;
    expect(localStorage.getItem('Flags_###_enabled')).toBeNull();
  });

  it('ignores a stored value that does not parse, and reports it', () => {
    const errors = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    localStorage.setItem('Flags_###_enabled', '{not json');

    expect(new Flags().enabled).toBeUndefined();
    expect(errors).toHaveBeenCalled();
    errors.mockRestore();
  });

  it('keeps working when storage throws', () => {
    const errors = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    const broken = {
      getItem: () => { throw new Error('denied'); },
      setItem: () => { throw new Error('quota'); },
      removeItem: () => undefined,
    } as unknown as Storage;

    class Settings {
      @HydrateFrom(broken)
      public theme!: string;
    }

    const settings = new Settings();
    expect(() => { settings.theme = 'dark'; }).not.toThrow();
    expect(settings.theme).toBeUndefined();
    expect(errors).toHaveBeenCalledTimes(2);
    errors.mockRestore();
  });
});

describe('@HydrateFrom on a component', () => {

  @Component({
    selector: 'hydrated-player',
    template: '<p>{{ volume }}|{{ muted }}</p>',
  })
  class HydratedPlayer {
    @HydrateFrom(localStorage) volume = 1;
    @HydrateFrom(localStorage) muted = true;
  }

  @App({ declarations: [HydratedPlayer] })
  class HydrateApp {}

  const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

  async function mount() {
    const element = document.createElement('hydrated-player') as HTMLElement & { controller: HydratedPlayer };
    document.body.appendChild(element);
    await settle();
    return element;
  }

  beforeAll(() => bootstrap(HydrateApp));

  beforeEach(() => {
    localStorage.clear();
    document.body.innerHTML = '';
  });

  it('uses the initializer as default without writing it', async () => {
    const element = await mount();

    expect(element.controller.volume).toEqual(1);
    expect(localStorage.getItem('HydratedPlayer_###_volume')).toBeNull();
  });

  it('prefers the stored value over the initializer, falsy included', async () => {
    localStorage.setItem('HydratedPlayer_###_volume', '0');
    localStorage.setItem('HydratedPlayer_###_muted', 'false');

    const element = await mount();

    expect(element.controller.volume).toBe(0);
    expect(element.controller.muted).toBe(false);
    expect(element.shadowRoot!.textContent).toEqual('0|false');
  });

  it('writes changes back and re-renders them', async () => {
    const element = await mount();

    element.controller.volume = 0.5;
    await settle();

    expect(localStorage.getItem('HydratedPlayer_###_volume')).toEqual('0.5');
    expect(element.shadowRoot!.textContent).toEqual('0.5|true');

    const next = await mount();
    expect(next.controller.volume).toEqual(0.5);
  });
});
