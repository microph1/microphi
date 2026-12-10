import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

export const REPO = path.resolve(__dirname, '../../../..');
export const SHOWCASE = path.join(REPO, 'apps/flux-showcase');
const FLUX_TYPES = path.join(REPO, 'packages/flux/lib/index.d.ts');

export interface TestProject {
  directory: string;
  tsconfig: string;
  /** writes a file relative to the project, bumping its mtime so caches see the change */
  write(name: string, content: string): string;
  remove(): void;
}

/** a throwaway flux app in the OS temp directory, resolving @microphi/flux to this repo's build */
export function createProject(files: Record<string, string> = {}, compilerOptions: Record<string, unknown> = {}): TestProject {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'flux-mcp-'));
  const tsconfig = path.join(directory, 'tsconfig.json');
  fs.writeFileSync(tsconfig, JSON.stringify({
    compilerOptions: {
      target: 'ES2022',
      module: 'ES2022',
      moduleResolution: 'bundler',
      lib: ['ES2022', 'DOM'],
      experimentalDecorators: true,
      useDefineForClassFields: false,
      strict: true,
      noEmit: true,
      types: [],
      paths: { '@microphi/flux': [FLUX_TYPES] },
      ...compilerOptions,
    },
    include: ['src/**/*'],
  }, null, 2));

  let tick = 0;
  const project: TestProject = {
    directory,
    tsconfig,
    write(name, content) {
      const fileName = path.join(directory, name);
      fs.mkdirSync(path.dirname(fileName), { recursive: true });
      fs.writeFileSync(fileName, content);
      // two writes within one mtime tick must still look different
      const time = new Date(Date.now() + ++tick * 1000);
      fs.utimesSync(fileName, time, time);
      return fileName;
    },
    remove() {
      fs.rmSync(directory, { recursive: true, force: true });
    },
  };

  for (const [name, content] of Object.entries(files)) {
    project.write(name, content);
  }
  return project;
}

export const GREETING = `import { Component, EventEmitter, Input, Output, html } from '@microphi/flux';

@Component({
  selector: 'hello-card',
  template: html\`<p (click)="greeted.emit(name)">Hello {{ name }}</p>\`,
})
export class HelloCard {
  @Input() name = 'world';
  @Output('greet') greeted = new EventEmitter<string>();
}
`;

export const MAIN = `import { App, bootstrap } from '@microphi/flux';
import { HelloCard } from './hello-card.component';

@App({
  declarations: [HelloCard],
})
class Main {}

bootstrap(Main);
`;
