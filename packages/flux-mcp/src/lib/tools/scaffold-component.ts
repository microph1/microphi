import * as fs from 'fs';
import * as path from 'path';
import * as ts from 'typescript';
import { findApps } from '../apps';
import type { ToolContext } from '../context';
import { FluxMcpError } from '../errors';
import { displayPath } from '../project';

export interface InputSpec {
  name: string;
  /** TypeScript type; inferred from `default` when omitted, else `string` */
  type?: string;
  /** initializer as TypeScript source, e.g. `0`, `'idle'`, `[]` */
  default?: string;
}

export interface OutputSpec {
  /** property name, also the event name parents listen to */
  name: string;
  /** type of the event detail (`$event.detail`); omit for an event without detail */
  type?: string;
}

export interface ScaffoldComponentInput {
  selector: string;
  /** default: the selector in PascalCase (`task-item` -> `TaskItem`) */
  className?: string;
  inputs?: InputSpec[];
  outputs?: OutputSpec[];
  /** `inline` (default) or `templateUrl`, which also creates the .html file */
  template?: 'inline' | 'templateUrl';
  /** `inline` (default): `style: css\`...\``; `none`: no style */
  style?: 'inline' | 'none';
  /** stylesheet URLs linked into the shadow root */
  styleUrls?: string[];
  /** target .ts file, or a directory to put `<selector>.component.ts` in */
  path?: string;
  /** project whose @App should declare the component; also the base for a relative path */
  project?: string;
  /** write the file(s); otherwise only return the content */
  write?: boolean;
  /** replace existing files when writing */
  overwrite?: boolean;
}

export interface GeneratedFile {
  file: string;
  content: string;
}

export interface ScaffoldComponentResult {
  [key: string]: unknown;
  className: string;
  selector: string;
  files: GeneratedFile[];
  written: boolean;
  /**
   * how to declare the component in each @App of the project, the one with the
   * most declarations first; empty when no @App was found
   */
  registrations: Registration[];
  notes: string[];
}

export interface Registration {
  app: string;
  file: string;
  /** line of the `declarations` array */
  line: number;
  importStatement: string;
  /** the `declarations` array with the component appended */
  declarations: string;
}

const SELECTOR = /^[a-z][a-z0-9]*(-[a-z0-9]+)+$/;
const RESERVED = new Set(['annotation-xml', 'color-profile', 'font-face', 'font-face-src', 'font-face-uri', 'font-face-format', 'font-face-name', 'missing-glyph']);
const IDENTIFIER = /^[A-Za-z_$][A-Za-z0-9_$]*$/;

function pascalCase(selector: string): string {
  return selector.split('-').map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join('');
}

function inferType(initializer: string): string {
  const value = initializer.trim();
  if (/^-?\d/.test(value)) {
    return 'number';
  }
  if (value === 'true' || value === 'false') {
    return 'boolean';
  }
  if (/^['"`]/.test(value)) {
    return 'string';
  }
  return '';
}

function validate(input: ScaffoldComponentInput, className: string): void {
  if (!SELECTOR.test(input.selector) || RESERVED.has(input.selector)) {
    throw new FluxMcpError('FLUXMCP004', `"${input.selector}" is not a valid custom element name. Use lowercase letters and digits, start with a letter and include a dash, e.g. "task-item".`);
  }

  const names = [className, ...(input.inputs ?? []).map((spec) => spec.name), ...(input.outputs ?? []).map((spec) => spec.name)];
  const invalid = names.find((name) => !IDENTIFIER.test(name));
  if (invalid !== undefined) {
    throw new FluxMcpError('FLUXMCP005', `"${invalid}" is not a valid identifier for a class, input or output. Use letters, digits, _ and $, not starting with a digit.`);
  }
  const members = names.slice(1);
  const duplicate = members.find((name, index) => members.indexOf(name) !== index);
  if (duplicate !== undefined) {
    throw new FluxMcpError('FLUXMCP005', `"${duplicate}" is listed more than once among inputs and outputs. Give each input and output its own name.`);
  }
}

function render(input: ScaffoldComponentInput, className: string, templateUrl: string | undefined): { source: string; html: string } {
  const inputs = input.inputs ?? [];
  const outputs = input.outputs ?? [];
  const style = input.style ?? 'inline';

  const imports = ['Component'];
  if (outputs.length > 0) {
    imports.push('EventEmitter');
  }
  if (inputs.length > 0) {
    imports.push('Input');
  }
  if (outputs.length > 0) {
    imports.push('Output');
  }
  if (style === 'inline') {
    imports.push('css');
  }
  if (!templateUrl) {
    imports.push('html');
  }

  const body: string[] = [];
  for (const spec of inputs) {
    const type = spec.type ?? (spec.default !== undefined ? inferType(spec.default) : 'string');
    body.push(spec.default !== undefined
      ? `  @Input() ${spec.name}${type ? `: ${type}` : ''} = ${spec.default};`
      : `  @Input() ${spec.name}?: ${type || 'string'};`);
  }
  if (inputs.length > 0 && outputs.length > 0) {
    body.push('');
  }
  for (const spec of outputs) {
    body.push(`  @Output() ${spec.name} = new EventEmitter${spec.type ? `<${spec.type}>` : ''}();`);
  }

  const content = [
    ...inputs.map((spec) => `  <p>${spec.name}: {{ ${spec.name} }}</p>`),
    // an output with a detail type needs a real value, which only the author knows
    ...outputs.filter((spec) => !spec.type).map((spec) => `  <button type="button" (click)="${spec.name}.emit()">${spec.name}</button>`),
  ];
  const html = [`<div class="${input.selector}">`, ...(content.length > 0 ? content : ['  <slot></slot>']), '</div>'].join('\n');

  const options = [`  selector: '${input.selector}',`];
  if (style === 'inline') {
    options.push('  style: css`', '    :host {', '      display: block;', '    }', '  `,');
  }
  if (input.styleUrls && input.styleUrls.length > 0) {
    options.push(`  styleUrls: [${input.styleUrls.map((url) => `'${url}'`).join(', ')}],`);
  }
  if (templateUrl) {
    options.push(`  templateUrl: '${templateUrl}',`);
  } else {
    options.push('  template: html`', ...html.split('\n').map((line) => `    ${line}`), '  `,');
  }

  const source = [
    `import { ${imports.join(', ')} } from '@microphi/flux';`,
    '',
    '@Component({',
    ...options,
    '})',
    `export class ${className} {`,
    ...body,
    '}',
    '',
  ].join('\n');

  return { source, html: `${html}\n` };
}

function defaultDirectory(projectDirectory: string): string {
  for (const candidate of ['src/components', 'src/app', 'src']) {
    const directory = path.join(projectDirectory, candidate);
    if (fs.existsSync(directory) && fs.statSync(directory).isDirectory()) {
      return directory;
    }
  }
  return projectDirectory;
}

function moduleSpecifier(from: string, to: string): string {
  const relative = path.relative(path.dirname(from), to).split(path.sep).join('/').replace(/\.ts$/, '');
  return relative.startsWith('.') ? relative : `./${relative}`;
}

export function scaffoldComponent(context: ToolContext, input: ScaffoldComponentInput): ScaffoldComponentResult {
  const className = input.className ?? pascalCase(input.selector);
  validate(input, className);

  const { location, session } = context.project(input.project ?? input.path);
  const notes: string[] = [];

  const existing = session.components();
  const clash = existing.find((component) => component.selector === input.selector || component.name === className);
  if (clash) {
    throw new FluxMcpError('FLUXMCP007', `The project already has ${clash.name} with selector "${clash.selector}" (${displayPath(clash.fileName, location.directory)}). Pick another selector or className.`);
  }

  const target = input.path ? path.resolve(context.root, input.path) : defaultDirectory(location.directory);
  const fileName = target.endsWith('.ts') ? target : path.join(target, `${input.selector}.component.ts`);

  const templateFile = input.template === 'templateUrl' ? fileName.replace(/\.ts$/, '.html') : undefined;
  // flux fetches templateUrl relative to the page, not to this file; flux-check looks next to the component first
  const templateUrl = templateFile ? `./${path.basename(templateFile)}` : undefined;
  if (templateUrl) {
    notes.push(`templateUrl is fetched at runtime relative to the page URL: make your server serve ${path.basename(templateFile!)} at "${templateUrl}", or change the URL (flux-check also finds it under the project directory or its public/ folder).`);
  }

  const { source, html } = render(input, className, templateUrl);
  const files: GeneratedFile[] = [{ file: fileName, content: source }];
  if (templateFile) {
    files.push({ file: templateFile, content: html });
  }
  if ((input.outputs ?? []).some((spec) => spec.type)) {
    notes.push('Outputs with a detail type are declared but not emitted yet: call `this.<output>.emit(detail)` from a method or `(event)="<output>.emit(...)"` in the template.');
  }

  // node16/nodenext resolution wants the emitted extension in relative imports
  const resolution = session.parse().options.moduleResolution;
  const extension = resolution === ts.ModuleResolutionKind.Node16 || resolution === ts.ModuleResolutionKind.NodeNext ? '.js' : '';

  const registrations: Registration[] = session.sourceFiles()
    .flatMap((file) => findApps(file).map((app) => ({ app, file })))
    .sort((a, b) => b.app.declarations.length - a.app.declarations.length)
    .map(({ app, file }) => ({
      app: app.name,
      file: displayPath(app.fileName, location.directory),
      line: file.getLineAndCharacterOfPosition(app.start).line + 1,
      importStatement: `import { ${className} } from '${moduleSpecifier(app.fileName, fileName)}${extension}';`,
      declarations: `declarations: [${[...app.declarations, className].join(', ')}]`,
    }));
  if (registrations.length === 0) {
    notes.push(`No @App was found in the project: declare ${className} in the declarations of your @App({ declarations: [...] }).`);
  }

  if (input.write) {
    for (const file of files) {
      if (fs.existsSync(file.file) && !input.overwrite) {
        throw new FluxMcpError('FLUXMCP006', `${file.file} already exists; nothing was written. Pass "overwrite": true to replace it, or choose another "path".`);
      }
    }
    for (const file of files) {
      fs.mkdirSync(path.dirname(file.file), { recursive: true });
      fs.writeFileSync(file.file, file.content);
    }
  }

  return {
    className,
    selector: input.selector,
    files: files.map((file) => ({ file: displayPath(file.file, location.directory), content: file.content })),
    written: input.write === true,
    registrations,
    notes,
  };
}
