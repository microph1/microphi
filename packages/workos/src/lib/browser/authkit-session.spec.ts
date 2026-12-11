// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { createClient, User } from '@workos-inc/authkit-js';

import { AuthKitSession, safeReturnTo, type AuthKitPublicConfig } from './authkit-session.js';

type Options = NonNullable<Parameters<typeof createClient>[1]>;

const alice = { id: 'user_1', email: 'alice@example.com', firstName: 'Alice' } as User;

/** A stand-in for the AuthKit client, recording what the app asked of it. */
function fakeClient(user: User | null) {
  const fake = {
    options: undefined as Options | undefined,
    token: 'token-1' as string | Error,
    signIn: vi.fn(async () => undefined),
    signOut: vi.fn(),
    getUser: () => user,
    getAccessToken: vi.fn(async () => {
      if (fake.token instanceof Error) throw fake.token;
      return fake.token;
    }),
  };
  const create = vi.fn(async (_clientId: string, options: Options) => {
    fake.options = options;
    return fake;
  }) as unknown as typeof createClient;
  return { fake, create };
}

async function started(user: User | null, config: AuthKitPublicConfig | null = { workosClientId: 'client_123' }) {
  const { fake, create } = fakeClient(user);
  const session = new AuthKitSession({ createClient: create, loadConfig: async () => config });
  await session.init();
  return { session, fake, create };
}

afterEach(() => vi.unstubAllGlobals());

describe('AuthKitSession', () => {
  it('stays signed out and unavailable without a WorkOS client id', async () => {
    const { session, create } = await started(alice, { workosClientId: null });

    expect(create).not.toHaveBeenCalled();
    expect(session.available).toBe(false);
    expect(session.signedIn).toBe(false);
    expect(await session.accessToken()).toBeUndefined();
  });

  it('stays signed out when the config cannot be read', async () => {
    const { create } = fakeClient(alice);
    const session = new AuthKitSession({ createClient: create, loadConfig: () => Promise.reject(new Error('down')) });
    await session.init();

    expect(create).not.toHaveBeenCalled();
    expect(session.available).toBe(false);
  });

  it('reads the config with fetch by default', async () => {
    const fetch = vi.fn(async () => new Response(JSON.stringify({ workosClientId: null })));
    vi.stubGlobal('fetch', fetch);
    await new AuthKitSession({ configUrl: '/auth/config' }).init();
    expect(fetch).toHaveBeenCalledWith('/auth/config');

    fetch.mockResolvedValueOnce(new Response('down', { status: 502 }));
    const session = new AuthKitSession();
    await session.init();
    expect(session.available).toBe(false);
  });

  it('continues signed out when AuthKit fails to start', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const create = vi.fn(async () => { throw new Error('boom'); }) as unknown as typeof createClient;
    const session = new AuthKitSession({ createClient: create, loadConfig: async () => ({ workosClientId: 'client_123' }) });
    await session.init();

    expect(session.available).toBe(false);
    expect(console.error).toHaveBeenCalled();
  });

  it('streams the user, signed-in state and availability', async () => {
    const { fake, create } = fakeClient(alice);
    const session = new AuthKitSession({ createClient: create, loadConfig: async () => ({ workosClientId: 'client_123' }) });
    const users: (User | null)[] = [];
    const signedIn: boolean[] = [];
    const available: boolean[] = [];
    session.user$.subscribe((user) => users.push(user));
    session.signedIn$.subscribe((value) => signedIn.push(value));
    session.available$.subscribe((value) => available.push(value));

    await session.init();
    expect(fake.options?.redirectUri).toBe(`${location.origin}/callback`);
    expect(session.user).toEqual(alice);

    fake.options?.onRefreshFailure?.({} as never);
    expect(users).toEqual([null, alice, null]);
    expect(signedIn).toEqual([false, true, false]);
    expect(available).toEqual([false, true]);
  });

  it('remembers where to return after the redirect, same-origin paths only', async () => {
    const { session, fake } = await started(alice);

    fake.options?.onRedirectCallback?.({ state: { returnTo: '/tests/42' } } as never);
    expect(session.returnTo).toBe('/tests/42');

    fake.options?.onRedirectCallback?.({ state: { returnTo: 'https://evil.example' } } as never);
    expect(session.returnTo).toBe('/');
  });

  it('signs in with the current page as return target, and out', async () => {
    const { session, fake } = await started(alice);

    await session.signIn();
    expect(fake.signIn).toHaveBeenCalledWith({ state: { returnTo: location.pathname + location.search } });

    session.signOut();
    expect(session.signedIn).toBe(false);
    expect(fake.signOut).toHaveBeenCalledWith({ returnTo: location.origin });
  });

  it('does nothing on sign-in when AuthKit never started', async () => {
    await expect(new AuthKitSession().signIn('/x')).resolves.toBeUndefined();
  });

  it('signs the user out locally when the session can no longer be refreshed', async () => {
    const { session, fake } = await started(alice);

    fake.token = new Error('invalid_grant');
    expect(await session.accessToken()).toBeUndefined();
    expect(session.signedIn).toBe(false);
  });

  describe('fetch', () => {
    it('adds the token to API calls only, keeping the caller\'s headers', async () => {
      const fetch = vi.fn(async () => new Response('[]'));
      vi.stubGlobal('fetch', fetch);
      const { session } = await started(alice);

      await session.fetch('/api/tests', { headers: { Accept: 'application/json' } });
      const headers = new Headers((fetch.mock.calls[0] as unknown as [string, RequestInit])[1].headers);
      expect(headers.get('Authorization')).toBe('Bearer token-1');
      expect(headers.get('Accept')).toBe('application/json');

      await session.fetch('https://example.com/api/x');
      await session.fetch('/api/config');
      expect(fetch.mock.calls.slice(1)).toEqual([['https://example.com/api/x', {}], ['/api/config', {}]]);
    });

    it('sends API calls without a token when signed out', async () => {
      const fetch = vi.fn(async () => new Response('[]'));
      vi.stubGlobal('fetch', fetch);
      const { session } = await started(null);

      await session.fetch('/api/tests');
      expect(fetch).toHaveBeenCalledWith('/api/tests', {});
    });
  });
});

describe('safeReturnTo', () => {
  it('accepts same-origin paths and rejects everything else', () => {
    expect(safeReturnTo('/tests?q=1')).toBe('/tests?q=1');
    for (const bad of ['https://evil.example', '//evil.example', 'javascript:alert(1)', '/callback?code=x', 42, undefined]) {
      expect(safeReturnTo(bad)).toBe('/');
    }
  });
});
