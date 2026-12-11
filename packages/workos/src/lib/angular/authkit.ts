import { HttpClient } from '@angular/common/http';
import { computed, DestroyRef, inject, InjectionToken, signal } from '@angular/core';
import { createClient, type User } from '@workos-inc/authkit-js';
import { catchError, firstValueFrom, of } from 'rxjs';
import { AUTHKIT_DEFAULTS, AuthKitSession, type AuthKitOptions, type AuthKitPublicConfig } from '../browser/authkit-session.js';

export const AUTHKIT_OPTIONS = new InjectionToken<AuthKitOptions>('AuthKitOptions', {
  providedIn: 'root',
  factory: () => ({ ...AUTHKIT_DEFAULTS }),
});

/** How the AuthKit client is made; tests provide a fake. */
export const CREATE_AUTHKIT_CLIENT = new InjectionToken<typeof createClient>('createAuthKitClient', {
  providedIn: 'root',
  factory: () => createClient,
});

/**
 * `AuthKitSession` for Angular: the same session, with its state as signals
 * and the config read through `HttpClient`.
 *
 * Provided by `provideAuthKit()`; `inject(AuthKit)` anywhere.
 */
export class AuthKit {
  /** The framework-free session underneath, for code shared with non-Angular UIs. */
  readonly session: AuthKitSession;

  private readonly _user = signal<User | null>(null);
  /** The signed-in user, or null. */
  readonly user = this._user.asReadonly();
  readonly signedIn = computed(() => this.user() !== null);
  private readonly _available = signal(false);
  /** Whether sign-in is possible here at all. */
  readonly available = this._available.asReadonly();

  constructor() {
    const http = inject(HttpClient);
    const options = inject(AUTHKIT_OPTIONS);
    this.session = new AuthKitSession({
      ...options,
      createClient: inject(CREATE_AUTHKIT_CLIENT),
      loadConfig: () => firstValueFrom(http.get<AuthKitPublicConfig>(options.configUrl).pipe(catchError(() => of(null)))),
    });
    const user = this.session.user$.subscribe((value) => this._user.set(value));
    const available = this.session.available$.subscribe((value) => this._available.set(value));
    inject(DestroyRef).onDestroy(() => {
      user.unsubscribe();
      available.unsubscribe();
    });
  }

  /** Where to go after the callback; set by AuthKit's redirect callback. */
  get returnTo(): string {
    return this.session.returnTo;
  }

  /** Runs once at startup (an app initializer). */
  init(): Promise<void> {
    return this.session.init();
  }

  /** Off to the WorkOS sign-in page; comes back to `returnTo` (default: the current page). */
  signIn(returnTo?: string): Promise<void> {
    return this.session.signIn(returnTo);
  }

  signOut(): void {
    this.session.signOut();
  }

  /** A fresh access token for the API, or undefined when signed out. */
  accessToken(): Promise<string | undefined> {
    return this.session.accessToken();
  }
}
