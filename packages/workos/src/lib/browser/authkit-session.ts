import { createClient, type User } from '@workos-inc/authkit-js';
import { BehaviorSubject, distinctUntilChanged, map, type Observable } from 'rxjs';
import type { FakeUser } from '../testing/fake-authkit.js';

/** What the API serves at `configUrl`: public values only. */
export interface AuthKitPublicConfig {
  workosClientId: string | null;
  /**
   * Local dev only: sign in as made-up users, with tokens from a `TestIssuer`
   * at `tokenUrl`, instead of WorkOS. The real client is never loaded then.
   */
  fake?: { tokenUrl: string; users?: FakeUser[] } | null;
}

export interface AuthKitOptions {
  /** Default `/api/config`. */
  configUrl: string;
  /** Where AuthKit sends the browser back. Default `/callback`. */
  callbackPath: string;
  /** Requests under it get the access token; nothing else does. Default `/api/`. */
  apiPrefix: string;
  /**
   * Keep the refresh token in localStorage. Needed without a WorkOS custom
   * auth domain, the only way to get the HttpOnly-cookie session. Default true.
   */
  devMode: boolean;
}

export const AUTHKIT_DEFAULTS: AuthKitOptions = { configUrl: '/api/config', callbackPath: '/callback', apiPrefix: '/api/', devMode: true };

export interface AuthKitSessionOptions extends AuthKitOptions {
  /** How the public config is read; null when there is none. Default: `fetch(configUrl)`. */
  loadConfig: () => Promise<AuthKitPublicConfig | null>;
  /** How the AuthKit client is made; tests pass a fake. Default: the real `createClient`. */
  createClient: typeof createClient;
}

type AuthKitClient = Awaited<ReturnType<typeof createClient>>;

/**
 * Sign-in through WorkOS AuthKit, entirely in the browser (PKCE): no server
 * session, the API only verifies the access tokens this hands out.
 *
 * Framework-free: state is RxJS (`user$`, `signedIn$`, `available$`) with
 * synchronous snapshots, and `fetch` adds the token to the app's API calls.
 * Inert when the API has no WorkOS client id: the app runs signed out.
 * Create one per app and call `init()` before the first navigation, so the
 * callback URL completes the sign-in.
 */
export class AuthKitSession {
  readonly options: AuthKitSessionOptions;
  private client?: AuthKitClient;
  private readonly _user = new BehaviorSubject<User | null>(null);
  private readonly _available = new BehaviorSubject(false);

  /** The signed-in user, or null. */
  readonly user$: Observable<User | null> = this._user.asObservable();
  readonly signedIn$: Observable<boolean> = this._user.pipe(map((user) => user !== null), distinctUntilChanged());
  /** Whether sign-in is possible here at all. */
  readonly available$: Observable<boolean> = this._available.asObservable();

  /** Where to go after the callback; set by AuthKit's redirect callback. */
  returnTo = '/';

  constructor(options: Partial<AuthKitSessionOptions> = {}) {
    const base = { ...AUTHKIT_DEFAULTS, ...options };
    this.options = {
      ...base,
      loadConfig: options.loadConfig ?? (() => loadConfig(base.configUrl)),
      createClient: options.createClient ?? createClient,
    };
  }

  get user(): User | null {
    return this._user.value;
  }

  get signedIn(): boolean {
    return this._user.value !== null;
  }

  get available(): boolean {
    return this._available.value;
  }

  /** Reads the config and starts AuthKit; on the callback URL this exchanges the code for tokens. */
  async init(): Promise<void> {
    const config = await this.options.loadConfig().catch(() => null);
    if (!config?.workosClientId) {
      return;
    }

    const create = config.fake
      ? (await import('../testing/fake-authkit.js')).fakeAuthKit(config.fake) as unknown as typeof createClient
      : this.options.createClient;

    try {
      this.client = await create(config.workosClientId, {
        redirectUri: `${location.origin}${this.options.callbackPath}`,
        devMode: this.options.devMode,
        onRedirectCallback: ({ state }) => {
          this.returnTo = safeReturnTo(state?.['returnTo'], this.options.callbackPath);
        },
        onRefreshFailure: () => this._user.next(null),
      });
    } catch (e) {
      console.error('WorkOS AuthKit failed to start; continuing signed out', e);
      return;
    }

    this._available.next(true);
    this._user.next(this.client.getUser());
  }

  /** Off to the WorkOS sign-in page; comes back to `returnTo` (default: the current page). */
  signIn(returnTo = location.pathname + location.search): Promise<void> {
    return this.client?.signIn({ state: { returnTo } }) ?? Promise.resolve();
  }

  signOut(): void {
    this._user.next(null);
    this.client?.signOut({ returnTo: location.origin });
  }

  /** A fresh access token for the API, or undefined when signed out. */
  async accessToken(): Promise<string | undefined> {
    if (!this.client || !this._user.value) {
      return undefined;
    }
    try {
      return await this.client.getAccessToken();
    } catch {
      // The session is gone (refresh token revoked or expired).
      this._user.next(null);
      return undefined;
    }
  }

  /** Whether a request URL gets the token: relative `apiPrefix` URLs, the config aside. */
  authorizes(url: string): boolean {
    return url.startsWith(this.options.apiPrefix) && url !== this.options.configUrl;
  }

  /** `fetch`, with the access token on the app's own API calls (see `authorizes`). */
  readonly fetch = async (input: string, init: RequestInit = {}): Promise<Response> => {
    const token = this.authorizes(input) ? await this.accessToken() : undefined;
    if (!token) {
      return fetch(input, init);
    }
    const headers = new Headers(init.headers);
    headers.set('Authorization', `Bearer ${token}`);
    return fetch(input, { ...init, headers });
  };
}

async function loadConfig(url: string): Promise<AuthKitPublicConfig | null> {
  const response = await fetch(url);
  return response.ok ? (await response.json()) as AuthKitPublicConfig : null;
}

/**
 * `state` comes back through the URL unprotected: only accept a same-origin
 * path, so a crafted link can't redirect off-site after sign-in.
 */
export function safeReturnTo(value: unknown, callbackPath = '/callback'): string {
  if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//') || value.startsWith(callbackPath)) {
    return '/';
  }
  return value;
}
