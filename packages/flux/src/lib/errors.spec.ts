import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { FluxError, FluxErrorCode } from './errors';

/**
 * errors.json (shipped in the package, served on the site) is generated from
 * ERRORS.md: it must be fresh, and the codes it lists must be exactly the
 * codes FluxError knows, every one of them used in src/ unless retired.
 */

const root = join(__dirname, '../..');

interface CatalogEntry {
  code: FluxErrorCode;
  title: string;
  status: 'thrown' | 'logged' | 'retired';
  cause: string;
  fix: string;
  docs: string;
}

const catalog: { errors: CatalogEntry[] } = JSON.parse(readFileSync(join(root, 'errors.json'), 'utf8'));
const catalogCodes = catalog.errors.map((entry) => entry.code).sort();

const sources = (dir: string): string[] => readdirSync(dir).flatMap((name) => {
  const path = join(dir, name);
  if (statSync(path).isDirectory()) {
    return sources(path);
  }
  return /\.ts$/.test(name) && !/\.spec\.ts$|\.fixture\.ts$/.test(name) ? [path] : [];
});

const codesIn = (text: string) => [...text.matchAll(/'(FLUX\d{3})'/g)].map((match) => match[1]);

describe('errors.json', () => {
  it('is up to date with ERRORS.md', () => {
    // exits 1 with a message when stale
    expect(() => execFileSync('node', [join(root, 'scripts/build-errors.mjs'), '--check'], { stdio: 'pipe' })).not.toThrow();
  });

  it('lists exactly the codes of FluxErrorCode', () => {
    const union = codesIn(readFileSync(join(root, 'src/lib/errors.ts'), 'utf8').match(/type FluxErrorCode =[^;]+;/)![0]);
    expect(catalogCodes).toEqual([...new Set(union)].sort());
  });

  it('lists every code used in src/, and every code it lists as not retired is used', () => {
    const used = new Set(sources(join(root, 'src'))
      .filter((path) => !path.endsWith(join('lib', 'errors.ts')))
      .flatMap((path) => codesIn(readFileSync(path, 'utf8'))));

    for (const code of used) {
      expect(catalogCodes).toContain(code);
    }
    const live = catalog.errors.filter((entry) => entry.status !== 'retired').map((entry) => entry.code);
    expect(live.filter((code) => !used.has(code))).toEqual([]);
    const retired = catalog.errors.filter((entry) => entry.status === 'retired').map((entry) => entry.code);
    expect(retired.filter((code) => used.has(code))).toEqual([]);
  });

  it('gives every entry a title, a cause, a fix and the docs link FluxError prints', () => {
    for (const entry of catalog.errors) {
      expect(entry.title).toBeTruthy();
      expect(entry.cause).toBeTruthy();
      expect(entry.fix).toBeTruthy();
      expect(new FluxError(entry.code, 'x').message.endsWith(`See ${entry.docs}`)).toBe(true);
    }
  });
});
