import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { create } from '../bin/create-flux.js';

const pkgDir = join(dirname(fileURLToPath(import.meta.url)), '..');
// inside the repository, so the generated app resolves @microphi/* (the workspace builds), vite and vitest from its node_modules
const tmp = join(pkgDir, '.tmp');
const app = join(tmp, 'My Flux App');
const require = createRequire(import.meta.url);

/** runs a tool's bin with node, in the generated app */
function run(pkg: string, bin: string, args: string[]): string {
  const pkgJson = require.resolve(`${pkg}/package.json`);
  const bins = JSON.parse(readFileSync(pkgJson, 'utf8')).bin;
  const script = join(dirname(pkgJson), typeof bins === 'string' ? bins : bins[bin]);
  return execFileSync(process.execPath, [script, ...args], { cwd: app, encoding: 'utf8', stdio: 'pipe', env: { ...process.env, CI: '1' } });
}

beforeAll(() => {
  rmSync(tmp, { recursive: true, force: true });
  mkdirSync(tmp, { recursive: true });
  create(app);
});

afterAll(() => rmSync(tmp, { recursive: true, force: true }));

describe('create-flux', () => {
  it('names the app after its directory and pins the @microphi versions it ships with', () => {
    const pkg = JSON.parse(readFileSync(join(app, 'package.json'), 'utf8'));
    const own = JSON.parse(readFileSync(join(pkgDir, 'package.json'), 'utf8'));

    expect(pkg.name).toBe('my-flux-app');
    for (const name of ['@microphi/flux', '@microphi/di', '@microphi/store']) {
      expect(pkg.dependencies[name]).toBe(own.devDependencies[name]);
    }
  });

  it('writes a .gitignore (npm does not publish one) and nothing from a local install', () => {
    expect(existsSync(join(app, '.gitignore'))).toBe(true);
    expect(existsSync(join(app, 'gitignore'))).toBe(false);
    expect(existsSync(join(app, 'node_modules'))).toBe(false);
  });

  it('refuses a directory that is not empty', () => {
    expect(() => create(app)).toThrow(/not empty/);
    const other = join(tmp, 'other');
    mkdirSync(other);
    writeFileSync(join(other, 'keep.txt'), '');
    expect(() => create(other)).toThrow(/not empty/);
  });

  it('type-checks', () => {
    run('typescript', 'tsc', ['--noEmit', '-p', 'tsconfig.json']);
  });

  it('passes its own tests', () => {
    const out = run('vitest', 'vitest', ['run', '--root', '.']);
    expect(out).toMatch(/Tests\s+5 passed/);
  });

  it('builds', () => {
    run('vite', 'vite', ['build', '--logLevel', 'warn']);
    const html = readFileSync(join(app, 'dist', 'index.html'), 'utf8');
    expect(html).toContain('<app-shell>');
    expect(html).toMatch(/<script type="module" crossorigin src="\/assets\/index-[\w-]+\.js">/);
  });
});
