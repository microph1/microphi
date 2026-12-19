/* eslint-disable @typescript-eslint/no-explicit-any */
import { BehaviorSubject, defer, EMPTY, Observable, of, SchedulerLike, Subject } from 'rxjs';
import { catchError, concatMap, distinctUntilChanged, exhaustMap, filter, map, mergeMap, switchMap, tap, withLatestFrom } from 'rxjs/operators';
import { Effect, EffectStrategy, getEffects } from '../effect/effect';
import { CacheClockSymbol, CacheMap, CacheSymbol } from '../operators/cache';
import { debounceOrNothing, getDebounce } from '../operators/debounce';
import { delayOrNothing, getDelay } from '../operators/delay';
import { getReducers, Reducer } from '../reduce/reduce';
import { StoreError } from '../errors';
import { Fn, getPayloadFromActionType, LoadingState } from './types';
import { storeScheduler } from './store-scheduler';


export abstract class Store<State, A> {

  protected [CacheSymbol]: CacheMap = new Map();

  private readonly actions: Map<string, Subject<{ name: string, payload?: any }>> = new Map();

  readonly effects: Effect[];

  readonly reducers: Reducer[];


  private _loading$ = new Subject<LoadingState<A>>();

  public get loading$(): Observable<LoadingState<A>> {
    return this._loading$.asObservable();
  }

  protected readonly _store$: BehaviorSubject<State> = new BehaviorSubject<State>(
    // we need this in order to decouple initial state between instances
    JSON.parse(JSON.stringify(this.initialState))
  );

  public get state$(): Observable<State> {
    return this._store$.asObservable();
  }

  /**
   * the clock of `@DebounceTime`, `@DelayTime` and `@Cache`: the one passed here,
   * else the provided `StoreScheduler`, else rxjs's `asyncScheduler`
   */
  protected readonly scheduler: SchedulerLike;

  constructor(private initialState: State, scheduler?: SchedulerLike) {

    this.scheduler = scheduler ?? storeScheduler();
    (this as { [CacheClockSymbol]?: SchedulerLike })[CacheClockSymbol] = this.scheduler;

    this.effects = getEffects(this);
    this.reducers = getReducers(this);

    const actions = [...this.effects, ...this.reducers];

    const actionsSet = new Set<string>();

    actions.forEach(({action}) => actionsSet.add(action));


    actionsSet.forEach((key) => {

      this.actions.set(key, new Subject());

      const effect = this.effects.find((e) => e.action === key);
      if (!effect) {
        throw new StoreError('STORE002', `Cannot find effect for action "${key}". Did you decorate a "${key}" method with @Effect()?`);
      }

      const reducerName = this.ensureReducerForAction(key);

      const operator = Store.getOperator(effect.strategy);

      const action = this.actions.get(key);



      if (action) {
        const debounced = getDebounce(this, key) || 0;
        const delayTime = getDelay(this, key) || 0;

        // a dispatch exhaustMap drops must not report loading: it starts only
        // when its effect actually runs. The other strategies run (or queue)
        // every dispatch, so it starts on dispatch.
        const startsWhenRun = effect.strategy === 'exhaustMap';
        const start = (payload: unknown) => this._loading$.next({
          payload,
          status: true,
          code: key as keyof A,
        } as LoadingState<A>);

        action.pipe(
          withLatestFrom(this._store$),
          debounceOrNothing(debounced, this.scheduler),

          tap(([{payload}]) => {
            if (!startsWhenRun) {
              start(payload);
            }
          }),

          operator(([{name, payload}]) => {
            const method = name as keyof this;

            return defer(() => {
              if (startsWhenRun) {
                start(payload);
              }
              return (this[method] as Fn)(...payload) as Observable<unknown>;
            }).pipe(
              delayOrNothing(delayTime, this.scheduler),
              tap((response) => {
                this._loading$.next({
                  payload,
                  response,
                  status: false,
                  // here the action is done. The action is the only async call
                  // we can assume the loading is done as the effect is not async
                  code: key as keyof A,
                });
              }),
              // the above is
              map((response) => {
                // if an inner observable emits again the reducer will be triggered again
                // allowing for state changes from the outside.
                // Which sounds terrible said like that but if can actually be handy.
                // For example when a connection state changes:
                //
                // store.dispatch('connect') ->
                // connection happens successfully ->
                // onConnect is called -> state updated
                //
                // ... some time later
                //
                // network connection is lost connection is lost

                return (this[reducerName as keyof this] as Fn)(this._store$.getValue(), response);
              }),
              // error need to be swallowed here too otherwise the observable chain will be broken
              // meaning that once an action goes into an error it cannot be dispatched again
              catchError((error) => this.swallowError(key, error, payload)),
            );
          }),
        ).subscribe((state) => this._store$.next(state as State));

      }

    });
  }

  select<R>(projection: (s: State) => R) {
    return this.state$.pipe(
      map(projection),
      distinctUntilChanged(),
    );
  }

  getLoadingFor<C extends keyof A>(action: C): Observable<boolean> {
    return this.loading$.pipe(
      filter(({code}) => code === action),
      map(({status}) => status),
    );
  }

  dispatch<C extends keyof A>(
    action: C,
    ...payload: getPayloadFromActionType<A, C>
  ) {

    if (!this.actions.has(action as string)) {
      throw new StoreError('STORE001', `Cannot find action ${String(action)}. Dispatchable actions are the ones with an @Effect() or an @Reduce() method.`);
    }

    const name: string = (typeof (this as unknown as A)[action] === 'function' ? action : 'noopEffect') as string;


    this.actions.get(action as string)?.next({name, payload});
  }

  protected static noopEffect(payload: any) {
    return of(payload);
  }

  private static getOperator(strategyFn: EffectStrategy) {
    if (strategyFn === 'mergeMap') {
      return mergeMap;
    } else if (strategyFn === 'concatMap') {
      return concatMap;
    } else if (strategyFn === 'exhaustMap') {
      return exhaustMap;
    } else {
      return switchMap;
    }
  }

  private static getReducerName(action: string) {
    const firstChar = action.charAt(0);
    if (!firstChar) {
      throw new StoreError('STORE003', 'Cannot derive reducer name from an empty action');
    }

    return `on${firstChar.toUpperCase()}${action.slice(1)}`;
  }

  private ensureReducerForAction(action: string): string {
    const reducerName = Store.getReducerName(action);
    const reducer = (this as Record<string, unknown>)[reducerName];

    if (typeof reducer !== 'function') {
      throw new StoreError('STORE004', `Cannot find reducer "${reducerName}" for action "${action}". Ensure the reducer follows the "on<Action>" naming convention and is decorated with @Reduce().`);
    }

    return reducerName;
  }

  private swallowError(key: string, error: Error, payload: any) {
    console.log(`Error handling action "${key}"`, error);

    this._loading$.next({
      payload,
      error: error,
      status: false,
      code: key as keyof A,
    });

    return EMPTY;
  }

}
