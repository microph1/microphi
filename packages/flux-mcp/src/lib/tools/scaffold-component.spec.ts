import * as fs from 'fs';
import * as path from 'path';
import { ToolContext } from '../context';
import { createProject, GREETING, MAIN } from '../../testing/project';
import type { TestProject } from '../../testing/project';
import { check } from './check';
import { listComponents } from './list-components';
import { scaffoldComponent } from './scaffold-component';

describe('scaffoldComponent', () => {
  let project: TestProject;
  let context: ToolContext;

  beforeEach(() => {
    project = createProject({ 'src/hello-card.component.ts': GREETING, 'src/main.ts': MAIN });
    context = new ToolContext(project.directory);
  });

  afterEach(() => project.remove());

  it('returns the content without writing by default', () => {
    const result = scaffoldComponent(context, { selector: 'user-card' });

    expect(result).toMatchObject({ className: 'UserCard', selector: 'user-card', written: false });
    expect(result.files).toEqual([{ file: 'src/user-card.component.ts', content: `import { Component, css, html } from '@microphi/flux';

@Component({
  selector: 'user-card',
  style: css\`
    :host {
      display: block;
    }
  \`,
  template: html\`
    <div class="user-card">
      <slot></slot>
    </div>
  \`,
})
export class UserCard {
}
` }]);
    expect(fs.existsSync(path.join(project.directory, 'src/user-card.component.ts'))).toBe(false);
  });

  it('generates inputs and outputs the way flux expects them', () => {
    const { files } = scaffoldComponent(context, {
      selector: 'user-card',
      inputs: [{ name: 'user', type: 'string' }, { name: 'count', default: '0' }, { name: 'mode', default: '\'compact\'' }, { name: 'tags', type: 'string[]', default: '[]' }, { name: 'raw', default: 'null' }],
      outputs: [{ name: 'selected' }, { name: 'renamed', type: 'string' }],
      style: 'none',
    });

    const source = files[0].content;
    expect(source).toContain('import { Component, EventEmitter, Input, Output, html } from \'@microphi/flux\';');
    expect(source).toContain(`  @Input() user?: string;
  @Input() count: number = 0;
  @Input() mode: string = 'compact';
  @Input() tags: string[] = [];
  @Input() raw = null;

  @Output() selected = new EventEmitter();
  @Output() renamed = new EventEmitter<string>();`);
    expect(source).toContain('<button type="button" (click)="selected.emit()">selected</button>');
    expect(source).not.toContain('renamed.emit');
    expect(source).not.toContain('style:');
  });

  it('writes a component that passes check, and says how to declare it', () => {
    const result = scaffoldComponent(context, {
      selector: 'user-card',
      inputs: [{ name: 'user', type: 'string' }, { name: 'count', default: '0' }],
      outputs: [{ name: 'selected' }, { name: 'renamed', type: 'string' }],
      styleUrls: ['/shared.css'],
      write: true,
    });

    expect(result.written).toBe(true);
    expect(result.registrations).toEqual([{
      app: 'Main',
      file: 'src/main.ts',
      line: 5,
      importStatement: 'import { UserCard } from \'./user-card.component\';',
      declarations: 'declarations: [HelloCard, UserCard]',
    }]);
    expect(result.notes).toEqual([expect.stringContaining('Outputs with a detail type')]);
    expect(fs.readFileSync(path.join(project.directory, 'src/user-card.component.ts'), 'utf8')).toBe(result.files[0].content);
    expect(result.files[0].content).toContain('  styleUrls: [\'/shared.css\'],');

    // apply the registration the way an agent would
    const main = fs.readFileSync(path.join(project.directory, 'src/main.ts'), 'utf8');
    project.write('src/main.ts', `${result.registrations[0].importStatement}\n${main.replace('declarations: [HelloCard]', result.registrations[0].declarations)}`);

    expect(check(context, {})).toMatchObject({ ok: true, counts: { errors: 0, templatesChecked: 2 } });
    expect(listComponents(context, { selector: 'user-card' }).components[0].declaredIn).toEqual(['Main (src/main.ts:6)']);
  });

  it('writes a templateUrl component with its .html file, which check finds', () => {
    const result = scaffoldComponent(context, { selector: 'user-card', inputs: [{ name: 'user', type: 'string' }], template: 'templateUrl', path: 'src/cards', write: true });

    expect(result.files.map((file) => file.file)).toEqual(['src/cards/user-card.component.ts', 'src/cards/user-card.component.html']);
    expect(result.files[0].content).toContain('templateUrl: \'./user-card.component.html\',');
    expect(result.files[0].content).not.toContain('html`');
    expect(result.files[1].content).toBe('<div class="user-card">\n  <p>user: {{ user }}</p>\n</div>\n');
    expect(result.notes[0]).toContain('relative to the page URL');
    expect(result.registrations[0].importStatement).toBe('import { UserCard } from \'./cards/user-card.component\';');

    expect(check(context, {})).toMatchObject({ ok: true, counts: { templatesChecked: 2 } });

    project.write('src/cards/user-card.component.html', '<p>{{ usr }}</p>\n');
    expect(check(context, { file: 'src/cards/user-card.component.ts' }).diagnostics).toMatchObject([{ file: 'src/cards/user-card.component.html', code: 2551, component: 'UserCard' }]);
  });

  it('writes to an explicit .ts path with a custom class name', () => {
    const result = scaffoldComponent(context, { selector: 'user-card', className: 'UserCardComponent', path: 'src/x/card.ts', write: true });

    expect(result.files[0].file).toBe('src/x/card.ts');
    expect(result.files[0].content).toContain('export class UserCardComponent {');
    expect(fs.existsSync(path.join(project.directory, 'src/x/card.ts'))).toBe(true);
  });

  it('uses .js in the import for node16 module resolution', () => {
    project.write('tsconfig.json', JSON.stringify({ compilerOptions: { module: 'node16', moduleResolution: 'node16', experimentalDecorators: true }, include: ['src/**/*'] }));

    expect(scaffoldComponent(context, { selector: 'user-card' }).registrations[0].importStatement).toBe('import { UserCard } from \'./user-card.component.js\';');
  });

  it('puts the file in src/components when the project has that folder', () => {
    fs.mkdirSync(path.join(project.directory, 'src/components'));

    expect(scaffoldComponent(context, { selector: 'user-card' }).files[0].file).toBe('src/components/user-card.component.ts');
  });

  it('notes that there is no @App to declare it in', () => {
    fs.rmSync(path.join(project.directory, 'src/main.ts'));

    const result = scaffoldComponent(context, { selector: 'user-card' });

    expect(result.registrations).toEqual([]);
    expect(result.notes).toEqual([expect.stringContaining('No @App was found')]);
  });

  it('does not overwrite unless asked', () => {
    scaffoldComponent(context, { selector: 'user-card', write: true });
    fs.writeFileSync(path.join(project.directory, 'src/user-card.component.ts'), '// mine\n');
    // the selector is now taken by nothing (the file was replaced), so only the existing file stops it
    expect(() => scaffoldComponent(context, { selector: 'user-card', write: true })).toThrow(/^FLUXMCP006: .*user-card.component.ts already exists; nothing was written/);

    scaffoldComponent(context, { selector: 'user-card', write: true, overwrite: true });
    expect(fs.readFileSync(path.join(project.directory, 'src/user-card.component.ts'), 'utf8')).toContain('export class UserCard');
  });

  it.each(['card', 'User-card', '1-card', 'user_card', 'font-face', 'user-card-'])('rejects the selector %j with FLUXMCP004', (selector) => {
    expect(() => scaffoldComponent(context, { selector })).toThrow(/^FLUXMCP004/);
  });

  it('rejects invalid or duplicate member names with FLUXMCP005', () => {
    expect(() => scaffoldComponent(context, { selector: 'user-card', className: 'User Card' })).toThrow(/^FLUXMCP005: "User Card"/);
    expect(() => scaffoldComponent(context, { selector: 'user-card', inputs: [{ name: 'a-b' }] })).toThrow(/^FLUXMCP005/);
    expect(() => scaffoldComponent(context, { selector: 'user-card', inputs: [{ name: 'x' }], outputs: [{ name: 'x' }] })).toThrow(/^FLUXMCP005: "x" is listed more than once/);
  });

  it('rejects a selector or class name the project already uses with FLUXMCP007', () => {
    expect(() => scaffoldComponent(context, { selector: 'hello-card' })).toThrow(/^FLUXMCP007: The project already has HelloCard with selector "hello-card" \(src\/hello-card.component.ts\)/);
    expect(() => scaffoldComponent(context, { selector: 'other-card', className: 'HelloCard' })).toThrow(/^FLUXMCP007/);
  });
});
