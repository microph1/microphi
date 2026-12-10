import { FluxError } from '../errors';
import { compilePath, matchPath } from './match';

const match = (path: string, url: string) => matchPath(compilePath(path), url);

const codeOf = (fn: () => unknown) => {
  try {
    fn();
  } catch (error) {
    return error instanceof FluxError ? error.code : error;
  }
  return null;
};

describe('route path matching', () => {

  it('matches the root path', () => {
    expect(match('', '/')).toEqual({});
    expect(match('', '')).toEqual({});
    expect(match('', '/a')).toBeNull();
  });

  it('matches literals exactly, ignoring leading, trailing and repeated slashes', () => {
    expect(match('users/list', '/users/list')).toEqual({});
    expect(match('/users/list/', '/users//list/')).toEqual({});
    expect(match('users/list', '/users/List')).toBeNull();
    expect(match('users/list', '/users')).toBeNull();
    expect(match('users', '/users/list')).toBeNull();
  });

  it('captures params, URI-decoded', () => {
    expect(match('users/:id/posts/:postId', '/users/42/posts/a%20b')).toEqual({ id: '42', postId: 'a b' });
    expect(match('users/:id', '/users/%E0%A4%A')).toEqual({ id: '%E0%A4%A' });
  });

  it('compares literals with the decoded URL', () => {
    expect(match('café', '/caf%C3%A9')).toEqual({});
  });

  it('matches whatever is left with a trailing **, nothing included', () => {
    expect(match('**', '/')).toEqual({});
    expect(match('**', '/any/thing')).toEqual({});
    expect(match('docs/**', '/docs')).toEqual({});
    expect(match('docs/:page/**', '/docs/intro/a/b')).toEqual({ page: 'intro' });
    expect(match('docs/**', '/blog')).toBeNull();
  });

  it('rejects invalid paths with FLUX020', () => {
    expect(codeOf(() => compilePath('a/**/b'))).toBe('FLUX020');
    expect(codeOf(() => compilePath('users/:'))).toBe('FLUX020');
    expect(codeOf(() => compilePath('users/:1d'))).toBe('FLUX020');
    expect(codeOf(() => compilePath('a/:id/b/:id'))).toBe('FLUX020');
  });
});
