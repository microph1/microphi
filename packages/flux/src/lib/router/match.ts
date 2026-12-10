import { FluxError } from '../errors';

/** one segment of a route path: a literal, a `:param`, or the trailing `**` */
type Segment = { kind: 'literal'; value: string } | { kind: 'param'; name: string } | { kind: 'wildcard' };

export interface CompiledPath {
  readonly segments: readonly Segment[];
}

/** `/a//b/` and `a/b` are the same path: empty segments carry no meaning */
export function splitPath(path: string): string[] {
  return path.split('/').filter((segment) => segment !== '');
}

/**
 * Parses a route path once: `users/:id`, `docs/**`, `**`. A leading or
 * trailing slash is ignored.
 */
export function compilePath(path: string): CompiledPath {
  const parts = splitPath(path);
  const names = new Set<string>();

  const segments = parts.map((part, index): Segment => {
    if (part === '**') {
      if (index !== parts.length - 1) {
        throw new FluxError('FLUX020', `route path "${path}": \`**\` must be the last segment; write e.g. "docs/**".`);
      }
      return { kind: 'wildcard' };
    }

    if (part.startsWith(':')) {
      const name = part.slice(1);
      if (!/^[A-Za-z_$][\w$]*$/.test(name)) {
        throw new FluxError('FLUX020', `route path "${path}": "${part}" is not a valid parameter; name it like a property, e.g. ":id".`);
      }
      if (names.has(name)) {
        throw new FluxError('FLUX020', `route path "${path}": parameter ":${name}" appears twice; give each parameter its own name.`);
      }
      names.add(name);
      return { kind: 'param', name };
    }

    return { kind: 'literal', value: part };
  });

  return { segments };
}

/**
 * The params of `pathname` (already relative to the base) if it matches, or
 * `null`. Literals compare exactly; params are URI-decoded; `**` matches
 * whatever is left, nothing included.
 */
export function matchPath(compiled: CompiledPath, pathname: string): Record<string, string> | null {
  const parts = splitPath(pathname);
  const params: Record<string, string> = {};
  const { segments } = compiled;

  for (let i = 0; i < segments.length; i++) {
    const segment = segments[i];

    if (segment.kind === 'wildcard') {
      return params;
    }

    const part = parts[i];
    if (part === undefined) {
      return null;
    }

    // the URL carries `caf%C3%A9`, the route says `café`
    const decoded = safeDecode(part);
    if (segment.kind === 'literal') {
      if (segment.value !== decoded) {
        return null;
      }
    } else {
      params[segment.name] = decoded;
    }
  }

  return parts.length === segments.length ? params : null;
}

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    // a malformed escape (`%E0%A4%A`) is kept as written rather than failing the match
    return value;
  }
}
