import * as path from 'path';
import * as ts from 'typescript';
import { findComponents } from '@microphi/flux-language-service/check';
import type { ComponentInfo } from '@microphi/flux-language-service/check';
import { findApps } from '../apps';
import type { ToolContext } from '../context';
import { displayPath } from '../project';

export interface ListComponentsInput {
  project?: string;
  /** only components declared in this file */
  file?: string;
  /** only the component with this selector */
  selector?: string;
}

export interface ComponentEntry {
  class: string;
  selector: string;
  file: string;
  line: number;
  exported: boolean;
  inputs: string[];
  /** `event` is what a parent listens to: `(event)="..."` */
  outputs: { event: string; property: string }[];
  template: { kind: 'inline' | 'templateUrl' | 'none'; url?: string };
  /** the @App classes listing it in `declarations`; empty means it is not declared anywhere */
  declaredIn: string[];
}

export interface AppEntry {
  class: string;
  file: string;
  line: number;
  declarations: string[];
}

export interface ListComponentsResult {
  [key: string]: unknown;
  tsconfig: string;
  components: ComponentEntry[];
  apps: AppEntry[];
}

function lineOf(file: ts.SourceFile, position: number): number {
  return file.getLineAndCharacterOfPosition(position).line + 1;
}

function templateKind(component: ComponentInfo): ComponentEntry['template'] {
  if (component.templateUrl) {
    return { kind: 'templateUrl', url: component.templateUrl.url };
  }
  return { kind: component.template ? 'inline' : 'none' };
}

export function listComponents(context: ToolContext, input: ListComponentsInput): ListComponentsResult {
  const { location, session } = context.project(input.project);
  const files = session.sourceFiles();
  const only = input.file ? path.resolve(context.root, input.file) : undefined;

  const apps = files.flatMap((file) => findApps(file).map((app) => ({ app, file })));
  const appEntries: AppEntry[] = apps.map(({ app, file }) => ({
    class: app.name,
    file: displayPath(app.fileName, location.directory),
    line: lineOf(file, app.start),
    declarations: app.declarations,
  }));

  const components: ComponentEntry[] = [];
  for (const file of files) {
    if (only && path.resolve(file.fileName) !== only) {
      continue;
    }
    for (const component of findComponents(file)) {
      if (input.selector && component.selector !== input.selector) {
        continue;
      }
      components.push({
        class: component.name,
        selector: component.selector,
        file: displayPath(component.fileName, location.directory),
        line: lineOf(file, component.decoratorStart),
        exported: component.exported,
        inputs: [...component.inputs],
        outputs: [...component.outputs].map(([event, property]) => ({ event, property })),
        template: templateKind(component),
        declaredIn: appEntries.filter((app) => app.declarations.includes(component.name)).map((app) => `${app.class} (${app.file}:${app.line})`),
      });
    }
  }

  return { tsconfig: location.tsconfig, components, apps: appEntries };
}
