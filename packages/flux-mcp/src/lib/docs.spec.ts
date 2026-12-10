import * as fs from 'fs';
import * as path from 'path';
import { createProject, REPO } from '../testing/project';
import { fluxPackageDirectory, parseErrors, readDoc } from './docs';

describe('docs', () => {
  it('resolves @microphi/flux from the project, else from flux-mcp', () => {
    expect(fs.realpathSync(fluxPackageDirectory(REPO))).toBe(path.join(REPO, 'packages/flux'));
    // a directory with no node_modules falls back to the copy installed with flux-mcp
    expect(fs.realpathSync(fluxPackageDirectory('/'))).toBe(path.join(REPO, 'packages/flux'));
  });

  it('prefers the copy installed in the project', () => {
    const project = createProject({
      'node_modules/@microphi/flux/package.json': '{ "name": "@microphi/flux", "version": "9.9.9" }',
      'node_modules/@microphi/flux/AGENTS.md': '# local copy\n',
    });
    try {
      expect(readDoc(project.directory, 'AGENTS.md')).toBe('# local copy\n');
      expect(() => readDoc(project.directory, 'ERRORS.md')).toThrow(/^FLUXMCP008: .*ERRORS.md is missing/);
    } finally {
      project.remove();
    }
  });

  it('serves the README, AGENTS.md and ERRORS.md of the flux package', () => {
    expect(readDoc(REPO, 'README.md')).toMatch(/^# @microphi\/flux/);
    expect(readDoc(REPO, 'AGENTS.md')).toContain('notes for coding agents');
    expect(readDoc(REPO, 'ERRORS.md')).toContain('## FLUX001');
  });
});

describe('parseErrors', () => {
  it('reads title, status, cause and fix of each section', () => {
    const entries = parseErrors(`# errors

intro

## X001

**No longer thrown:** see X002.

**Something broke.**

First paragraph.

Second paragraph.

Fix: do this.

## X002

**Other.**

Fix: that.
`);

    expect([...entries.values()]).toEqual([
      { code: 'X001', title: 'Something broke.', status: 'No longer thrown: see X002.', cause: 'First paragraph.\n\nSecond paragraph.', fix: 'do this.' },
      { code: 'X002', title: 'Other.', cause: '', fix: 'that.' },
    ]);
  });

  it('parses every code of the real ERRORS.md', () => {
    const codes = [...parseErrors(readDoc(REPO, 'ERRORS.md')).keys()];
    expect(codes).toContain('FLUX001');
    expect(codes).toContain('FLUX025');
    expect(codes.every((code) => /^FLUX\d{3}$/.test(code))).toBe(true);
  });
});
