import * as fs from 'fs';
import * as path from 'path';
import { createProject } from '../testing/project';
import type { TestProject } from '../testing/project';
import { displayPath, locateProject } from './project';

describe('locateProject', () => {
  let project: TestProject;

  beforeEach(() => {
    project = createProject({ 'src/a/b.ts': 'export {};\n', 'other/tsconfig.app.json': '{}' });
  });

  afterEach(() => project.remove());

  it.each([
    ['the project directory', '.'],
    ['the tsconfig itself', 'tsconfig.json'],
    ['a file inside the project', 'src/a/b.ts'],
    ['a directory inside the project', 'src/a'],
    ['a path that does not exist yet', 'src/new/thing.component.ts'],
  ])('finds tsconfig.json from %s', (_, input) => {
    expect(locateProject(input, project.directory)).toEqual({ tsconfig: project.tsconfig, directory: project.directory });
  });

  it('uses the root when no path is given', () => {
    expect(locateProject(undefined, project.directory).tsconfig).toBe(project.tsconfig);
  });

  it('accepts any .json file as the tsconfig', () => {
    const tsconfig = path.join(project.directory, 'other/tsconfig.app.json');
    expect(locateProject(tsconfig, '/')).toEqual({ tsconfig, directory: path.dirname(tsconfig) });
  });

  it('fails with FLUXMCP001 when no tsconfig.json is found', () => {
    fs.rmSync(project.tsconfig);
    expect(() => locateProject('src/a', project.directory)).toThrow(/^FLUXMCP001: No tsconfig.json found at or above ".*src\/a"/);
  });
});

describe('displayPath', () => {
  it('is relative inside the project and absolute outside', () => {
    expect(displayPath('/p/src/x.ts', '/p')).toBe('src/x.ts');
    expect(displayPath('/q/x.ts', '/p')).toBe('/q/x.ts');
  });
});
