import { TestBed } from './test-bed';
import { Mocked } from './mocked';
import { Injectable } from '../lib/injctable/injectable.decorator';

describe('TestBed', () => {
  let instance: TestClassB;


  @Injectable()
  class TestClassB {
    say(name: string) {
      // console.log('hello')
      return name;
    }
  }

  beforeEach(() => {
    TestBed.configure({
      providers: [
        {
          provide: TestClassB,
          useClass: Mocked(TestClassB),
        }
      ]
    });

    instance = TestBed.inject(TestClassB);
  });

  it('should create', () => {
    expect(instance).toBeTruthy();
  });

  it('should provide mocked class', () => {
    instance.say('superman');
    expect(instance.say).toHaveBeenCalledWith('superman');
  });

  describe('value and factory providers', () => {

    @Injectable()
    abstract class Clock {
      abstract now(): number;
    }

    @Injectable()
    class Config {
      readonly url = 'real';
    }

    @Injectable()
    class Api {
      constructor(readonly config?: Config) {}
    }

    it('types inject() by the token', () => {
      TestBed.configure({ providers: [TestClassB] });
      const typed: TestClassB = TestBed.inject(TestClassB);
      expect(typed.say('a')).toBe('a');
    });

    it('provides a value as is, including falsy ones and abstract tokens', () => {
      const fake = { now: () => 42 };
      TestBed.configure({ providers: [{ provide: Clock, useValue: fake }] });
      expect(TestBed.inject(Clock)).toBe(fake);

      TestBed.configure({ providers: [{ provide: Config, useValue: undefined }] });
      expect(TestBed.inject(Config)).toBeUndefined();
    });

    it('calls a factory once, on first use, with its deps', () => {
      const factory = vi.fn((config: Config) => new Api(config));
      TestBed.configure({
        providers: [
          { provide: Config, useValue: { url: 'fake' } },
          { provide: Api, useFactory: factory, deps: [Config] },
        ],
      });
      expect(factory).not.toHaveBeenCalled();

      const api = TestBed.inject(Api);
      expect(api.config).toEqual({ url: 'fake' });
      expect(TestBed.inject(Api)).toBe(api);
      expect(factory).toHaveBeenCalledTimes(1);
    });

    it('lets a later provider replace an earlier one', () => {
      TestBed.configure({
        providers: [
          Config,
          { provide: Config, useValue: { url: 'override' } },
        ],
      });
      expect(TestBed.inject(Config).url).toBe('override');
    });

    it('detects a cycle through factory deps', () => {
      TestBed.configure({
        providers: [
          { provide: Config, useFactory: (api: Api) => api, deps: [Api] },
          { provide: Api, useFactory: (config: Config) => config, deps: [Config] },
        ],
      });
      expect(() => TestBed.inject(Api)).toThrow(/^DI003: Cyclic dependency: Api -> Config -> Api/);
    });
  });

});
