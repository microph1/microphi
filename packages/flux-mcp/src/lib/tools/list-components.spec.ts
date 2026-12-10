import * as path from 'path';
import { ToolContext } from '../context';
import { createProject, GREETING, MAIN, SHOWCASE } from '../../testing/project';
import type { TestProject } from '../../testing/project';
import { listComponents } from './list-components';

describe('listComponents', () => {
  let project: TestProject;
  let context: ToolContext;

  beforeEach(() => {
    project = createProject({ 'src/hello-card.component.ts': GREETING, 'src/main.ts': MAIN });
    context = new ToolContext(project.directory);
  });

  afterEach(() => project.remove());

  it('describes each component and the @App declaring it', () => {
    expect(listComponents(context, {})).toEqual({
      tsconfig: project.tsconfig,
      components: [{
        class: 'HelloCard',
        selector: 'hello-card',
        file: 'src/hello-card.component.ts',
        line: 3,
        exported: true,
        inputs: ['name'],
        outputs: [{ event: 'greet', property: 'greeted' }],
        template: { kind: 'inline' },
        declaredIn: ['Main (src/main.ts:5)'],
      }],
      apps: [{ class: 'Main', file: 'src/main.ts', line: 5, declarations: ['HelloCard'] }],
    });
  });

  it('shows a component missing from every @App, and a templateUrl component', () => {
    project.write('src/other.component.ts', `import { Component } from '@microphi/flux';

@Component({ selector: 'other-thing', templateUrl: '/other.html' })
class OtherThing {}
`);

    const other = listComponents(context, { selector: 'other-thing' }).components;

    expect(other).toEqual([expect.objectContaining({
      class: 'OtherThing',
      exported: false,
      template: { kind: 'templateUrl', url: '/other.html' },
      declaredIn: [],
    })]);
  });

  it('marks a component whose template is not a literal', () => {
    project.write('src/dynamic.component.ts', `import { Component } from '@microphi/flux';
const markup = '<p></p>';
@Component({ selector: 'dynamic-thing', template: markup })
export class DynamicThing {}
`);

    expect(listComponents(context, { selector: 'dynamic-thing' }).components[0].template).toEqual({ kind: 'none' });
  });

  it('filters by file', () => {
    project.write('src/other.component.ts', 'import { Component } from \'@microphi/flux\';\n@Component({ selector: \'other-thing\', template: \'\' })\nexport class OtherThing {}\n');

    const all = listComponents(context, {}).components.map((component) => component.class);
    const one = listComponents(context, { file: 'src/other.component.ts' }).components.map((component) => component.class);

    expect(all.sort()).toEqual(['HelloCard', 'OtherThing']);
    expect(one).toEqual(['OtherThing']);
  });

  it('lists every component of apps/flux-showcase, all declared', () => {
    const result = listComponents(new ToolContext(path.dirname(SHOWCASE)), { project: 'flux-showcase' });

    expect(result.tsconfig).toBe(path.join(SHOWCASE, 'tsconfig.json'));
    expect(result.components.length).toBeGreaterThanOrEqual(15);
    expect(result.components.find((component) => component.selector === 'task-item')).toMatchObject({
      class: 'TaskItem',
      file: 'src/components/task-item.component.ts',
      inputs: ['task', 'now', 'first', 'last', 'focused'],
      outputs: expect.arrayContaining([{ event: 'taskRename', property: 'taskRename' }]),
      // the line moves whenever the showcase's main.ts does
      declaredIn: [expect.stringMatching(/^Showcase \(src\/main\.ts:\d+\)$/)],
    });
    expect(result.apps.map((app) => app.class)).toEqual(expect.arrayContaining(['Showcase', 'StandaloneComposer']));
  });
});
