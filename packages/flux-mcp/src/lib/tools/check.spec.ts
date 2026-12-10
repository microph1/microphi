import * as fs from 'fs';
import { ToolContext } from '../context';
import { FluxMcpError } from '../errors';
import { ProjectSession } from '../session';
import { createProject, GREETING, MAIN, SHOWCASE } from '../../testing/project';
import type { TestProject } from '../../testing/project';
import { check } from './check';

describe('check', () => {
  let project: TestProject;
  let context: ToolContext;

  beforeEach(() => {
    project = createProject({ 'src/hello-card.component.ts': GREETING, 'src/main.ts': MAIN });
    context = new ToolContext(project.directory);
  });

  afterEach(() => project.remove());

  it('reports a clean project as ok', () => {
    const result = check(context, {});

    expect(result).toMatchObject({
      tsconfig: project.tsconfig,
      ok: true,
      counts: { errors: 0, warnings: 0, projectErrors: 0, templatesChecked: 1 },
      diagnostics: [],
      truncated: false,
    });
    expect(result.durationMs).toBeGreaterThan(0);
  });

  it('maps a template error onto the template with line, column, source line and component', () => {
    project.write('src/hello-card.component.ts', GREETING.replace('Hello {{ name }}', 'Hello {{ nmae }}'));

    const result = check(context, {});

    expect(result.ok).toBe(false);
    expect(result.counts.errors).toBe(1);
    expect(result.diagnostics).toEqual([{
      file: 'src/hello-card.component.ts',
      line: 5,
      column: 59,
      endLine: 5,
      endColumn: 63,
      code: 2339,
      category: 'error',
      message: 'Property \'nmae\' does not exist on type \'HelloCard\'.',
      source: '  template: html`<p (click)="greeted.emit(name)">Hello {{ nmae }}</p>`,',
      component: 'HelloCard',
    }]);
  });

  it('sees edits between calls although parsed files are cached', () => {
    expect(check(context, {}).ok).toBe(true);

    project.write('src/hello-card.component.ts', GREETING.replace('greeted.emit(name)', 'greeted.emit(42)'));
    const broken = check(context, {});
    expect(broken.diagnostics.map((entry) => [entry.code, entry.component])).toEqual([[2345, 'HelloCard']]);

    project.write('src/hello-card.component.ts', GREETING);
    expect(check(context, {}).ok).toBe(true);
  });

  it('picks up files added after the first call', () => {
    check(context, {});
    project.write('src/broken.ts', 'export const n: number = \'one\';\n');

    const result = check(context, {});

    expect(result.diagnostics).toMatchObject([{ file: 'src/broken.ts', line: 1, code: 2322, source: 'export const n: number = \'one\';' }]);
    expect(result.diagnostics[0].component).toBeUndefined();
  });

  it('narrows the report to one file but still counts the project\'s errors', () => {
    project.write('src/broken.ts', 'export const n: number = \'one\';\n');

    const clean = check(context, { file: 'src/hello-card.component.ts' });
    expect(clean).toMatchObject({ ok: true, counts: { errors: 0, projectErrors: 1 }, diagnostics: [] });

    const broken = check(context, { file: 'src/broken.ts' });
    expect(broken).toMatchObject({ ok: false, counts: { errors: 1, projectErrors: 1 } });
  });

  it('finds the project from the file when no project is given', () => {
    const elsewhere = new ToolContext('/');

    const result = check(elsewhere, { file: `${project.directory}/src/hello-card.component.ts` });

    expect(result.tsconfig).toBe(project.tsconfig);
  });

  it('reports a templateUrl template in its .html file, also when narrowed to the component file', () => {
    project.write('src/hello-card.component.ts', GREETING.replace(/template: html`.*`,/, 'templateUrl: \'./hello-card.html\','));
    project.write('src/hello-card.html', '<p>\n  {{ missing }}\n</p>\n');

    const result = check(context, { file: 'src/hello-card.component.ts' });

    expect(result.diagnostics).toEqual([expect.objectContaining({
      file: 'src/hello-card.html',
      line: 2,
      column: 6,
      code: 2339,
      source: '  {{ missing }}',
      component: 'HelloCard',
    })]);
  });

  it('warns about a templateUrl it cannot find, and drops warnings on request', () => {
    project.write('src/hello-card.component.ts', GREETING.replace(/template: html`.*`,/, 'templateUrl: \'./nowhere.html\','));

    const result = check(context, {});
    expect(result).toMatchObject({ ok: true, counts: { errors: 0, warnings: 1 } });
    expect(result.diagnostics).toMatchObject([{ code: 90001, category: 'warning', file: 'src/hello-card.component.ts' }]);

    expect(check(context, { includeWarnings: false }).diagnostics).toEqual([]);
  });

  it('returns errors first and at most `limit` diagnostics', () => {
    project.write('src/hello-card.component.ts', GREETING.replace(/template: html`.*`,/, 'templateUrl: \'./nowhere.html\','));
    project.write('src/broken.ts', 'export const a: number = \'one\';\nexport const b: number = \'two\';\n');

    const result = check(context, { limit: 1 });

    expect(result.truncated).toBe(true);
    expect(result.diagnostics).toHaveLength(1);
    expect(result.diagnostics[0].category).toBe('error');
    expect(result.counts).toMatchObject({ errors: 2, warnings: 1 });
  });

  it('type-checks declaration files only with libCheck', () => {
    project.write('src/broken.d.ts', 'declare const n: Missing;\n');

    expect(check(context, {}).counts.errors).toBe(0);
    expect(check(context, { libCheck: true }).diagnostics).toMatchObject([{ file: 'src/broken.d.ts', code: 2304 }]);
  });

  it('reports problems in tsconfig.json that do not stop it from being read', () => {
    project.write('tsconfig.json', JSON.stringify({ compilerOptions: { target: 'nonsense', paths: { '@microphi/flux': ['x'] } }, include: ['src/**/*'] }));

    const result = check(context, {});

    expect(result.ok).toBe(false);
    expect(result.diagnostics).toEqual(expect.arrayContaining([expect.objectContaining({ file: 'tsconfig.json', code: 6046, category: 'error' })]));
  });

  it('reports a tsconfig.json that is not valid JSON as diagnostics on it', () => {
    project.write('tsconfig.json', '{ "compilerOptions": { "strict": true, } oops }');

    const result = check(context, {});

    expect(result.ok).toBe(false);
    expect(result.diagnostics[0]).toMatchObject({ file: 'tsconfig.json', category: 'error' });
  });

  it('fails with FLUXMCP002 when tsconfig.json disappears', () => {
    check(context, {});
    fs.rmSync(project.tsconfig);

    expect(() => check(context, { project: project.directory + '/tsconfig.json' })).toThrow(/^FLUXMCP001/);
    expect(() => new ProjectSession({ tsconfig: project.tsconfig, directory: project.directory }).check()).toThrow(/^FLUXMCP002: .* could not be read: Cannot read file/);
  });

  it('fails with FLUXMCP001 when there is no tsconfig.json', () => {
    const nowhere = new ToolContext('/');

    expect(() => check(nowhere, {})).toThrow(FluxMcpError);
    expect(() => check(nowhere, {})).toThrow(/^FLUXMCP001: No tsconfig.json found at or above "\/"/);
  });

  it('checks apps/flux-showcase without errors', () => {
    const result = check(new ToolContext(SHOWCASE), {});

    expect(result).toMatchObject({ ok: true, counts: { errors: 0, projectErrors: 0 } });
    expect(result.counts.templatesChecked).toBeGreaterThanOrEqual(10);
  });
});
