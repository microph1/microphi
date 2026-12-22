import * as path from 'path';
import * as ts from 'typescript';
import { ComponentInfo, findComponents } from './components';
import { libraryComponents } from './manifest';
import { Emitter } from './emitter';
import { emitTypeCheckBlock } from './type-check-block';

/** the declarations every type-check block relies on */
export const HELPERS_SOURCE = `
import type { FluxPipes } from '@microphi/flux';

declare global {
  type __FluxElement<K extends string> = K extends keyof HTMLElementTagNameMap ? HTMLElementTagNameMap[K] : HTMLElement;

  /** the event, with target / currentTarget typed as the element the listener is on */
  type __FluxEvent<K extends string, E> =
    Omit<K extends keyof HTMLElementEventMap ? HTMLElementEventMap[K] : CustomEvent<any>, 'target' | 'currentTarget'>
    & { readonly target: E; readonly currentTarget: E };

  /** a listener for a child's @Output() emitter: CustomEvent<detail> */
  type __FluxOutputEvent<O, E> =
    Omit<CustomEvent<O extends { emit(detail: infer D): unknown } ? D : unknown>, 'target' | 'currentTarget'>
    & { readonly target: E; readonly currentTarget: E };

  /** an event on a flux component that is not one of its @Outputs must be a DOM event */
  function __flux_dom_event<K extends string, Message extends string>(name: K, ok: K extends keyof HTMLElementEventMap ? true : Message): void;

  /** an Observable (a Subject, a store select, any stream) reads as its latest value in templates; forEach has a single signature to infer from, subscribe has overloads */
  function __flux_unwrap<T>(value: T): T extends { subscribe(...args: any[]): unknown; forEach(next: (value: infer U) => void, ...rest: any[]): unknown } ? U : T;

  /** pipes declared in FluxPipes are typed; others take and return anything */
  function __flux_pipe<K extends string>(name: K): K extends keyof FluxPipes ? FluxPipes[K] : (...args: any[]) => any;

  function __flux_invalid_fx_for(syntax: 'fx-for must read "item of items" or "item of items; track expression"'): void;

  function __flux_invalid_fx_let(syntax: 'fx-let must read "name = expression", several separated by ";"'): void;
}

export {};
`;

/** diagnostics that only describe the generated scaffolding */
const IGNORED_IN_BLOCKS = new Set([
  6133, // 'x' is declared but its value is never read
  6196, // 'x' is declared but never used
  6198, // all destructured elements are unused
  7027, // unreachable code detected
]);

interface AugmentedFile {
  originalLength: number;
  emitter: Emitter;
}

export interface CheckResult {
  program: ts.Program;
  /** TypeScript's own diagnostics plus template ones, mapped onto the templates */
  diagnostics: ts.Diagnostic[];
  components: ComponentInfo[];
}

function isProjectFile(file: ts.SourceFile, program: ts.Program): boolean {
  return !file.isDeclarationFile && !program.isSourceFileFromExternalLibrary(file) && !file.fileName.includes('/node_modules/');
}

/**
 * Type-checks a project the way `tsc --noEmit` does, and every @Component
 * template in it against its component class.
 */
export function checkProgram(rootNames: readonly string[], options: ts.CompilerOptions, host: ts.CompilerHost = ts.createCompilerHost(options)): CheckResult {
  const plain = ts.createProgram(rootNames, options, host);

  const components: ComponentInfo[] = [];
  for (const file of plain.getSourceFiles()) {
    if (isProjectFile(file, plain)) {
      components.push(...findComponents(file));
    }
  }

  // a library's components first: the project's own win for the same selector
  const registry = new Map([...libraryComponents(plain, host), ...components].filter((component) => component.selector).map((component) => [component.selector, component]));

  const diagnostics: ts.Diagnostic[] = [];
  const projectDirectory = host.getCurrentDirectory();

  // templateUrl templates: read the .html file and check it like an inline template
  for (const component of components) {
    if (component.template || !component.templateUrl) {
      continue;
    }
    const resolved = resolveTemplateUrl(component.templateUrl.url, component.fileName, projectDirectory, host);
    if (resolved) {
      component.template = { text: resolved.text, offset: 0, fileName: resolved.fileName };
    } else {
      diagnostics.push({
        category: ts.DiagnosticCategory.Warning,
        code: TEMPLATE_URL_NOT_FOUND,
        file: plain.getSourceFile(component.fileName),
        start: component.templateUrl.start,
        length: component.templateUrl.length,
        messageText: `templateUrl "${component.templateUrl.url}" was found neither next to this file nor in the project directory (or its public/ folder), so its template is not type-checked.`,
      });
    }
  }

  const augmented = new Map<string, AugmentedFile>();
  let id = 0;
  for (const component of components) {
    if (!component.template) {
      continue;
    }
    const fileName = component.fileName;
    let entry = augmented.get(fileName);
    if (!entry) {
      entry = { originalLength: plain.getSourceFile(fileName)!.text.length, emitter: new Emitter() };
      augmented.set(fileName, entry);
    }
    emitTypeCheckBlock(component, registry, entry.emitter, id++);
  }

  const helpersFile = path.join(host.getCurrentDirectory(), '__flux_check__.d.ts').replace(/\\/g, '/');

  const augmentedHost: ts.CompilerHost = {
    ...host,
    fileExists: (fileName) => fileName === helpersFile || host.fileExists(fileName),
    readFile: (fileName) => fileName === helpersFile ? HELPERS_SOURCE : host.readFile(fileName),
    getSourceFile: (fileName, languageVersion, onError, shouldCreate) => {
      if (fileName === helpersFile) {
        return ts.createSourceFile(fileName, HELPERS_SOURCE, languageVersion, true);
      }
      const entry = augmented.get(fileName);
      const original = plain.getSourceFile(fileName);
      if (entry && original) {
        return ts.createSourceFile(fileName, original.text + entry.emitter.text, languageVersion, true);
      }
      // unchanged files (the DOM lib included) are parsed once
      return original ?? host.getSourceFile(fileName, languageVersion, onError, shouldCreate);
    },
  };

  const program = ts.createProgram([...rootNames, helpersFile], options, augmentedHost);

  const templateFiles = new Map<string, ts.SourceFile>();
  const templateFile = (fileName: string) => {
    let file = templateFiles.get(fileName);
    if (!file) {
      // only used to report positions: line/column lookup and the code excerpt
      file = ts.createSourceFile(fileName, host.readFile(fileName) ?? '', ts.ScriptTarget.Latest, false, ts.ScriptKind.Unknown);
      templateFiles.set(fileName, file);
    }
    return file;
  };

  for (const diagnostic of ts.getPreEmitDiagnostics(program)) {
    const entry = diagnostic.file && augmented.get(diagnostic.file.fileName);

    if (!entry || diagnostic.start === undefined || diagnostic.start < entry.originalLength) {
      diagnostics.push(diagnostic);
      continue;
    }

    if (IGNORED_IN_BLOCKS.has(diagnostic.code) || entry.emitter.isSilenced(diagnostic.start - entry.originalLength)) {
      continue;
    }

    const mapped = entry.emitter.toSource(diagnostic.start - entry.originalLength, diagnostic.length ?? 1);
    const component = components.find((candidate) => candidate.fileName === diagnostic.file!.fileName);
    diagnostics.push({
      ...diagnostic,
      file: mapped?.file ? templateFile(mapped.file) : diagnostic.file,
      messageText: inTemplateTerms(diagnostic.messageText),
      start: mapped?.start ?? component?.decoratorStart ?? 0,
      length: mapped?.length ?? 1,
    });
  }

  return { program, diagnostics, components };
}

/** code of the warning for a templateUrl that cannot be found on disk */
export const TEMPLATE_URL_NOT_FOUND = 90001;

/**
 * The renderer fetches templateUrl relative to the page; on disk it is looked
 * up next to the component's file, then in the project directory. A URL
 * starting with `/` is looked up in the project directory, then in its
 * `public/` folder (where Vite serves `/`).
 */
function resolveTemplateUrl(url: string, componentFile: string, projectDirectory: string, host: ts.CompilerHost): { fileName: string; text: string } | undefined {
  const clean = url.split(/[?#]/)[0];
  const candidates = clean.startsWith('/')
    ? [path.join(projectDirectory, clean), path.join(projectDirectory, 'public', clean)]
    : [path.resolve(path.dirname(componentFile), clean), path.resolve(projectDirectory, clean)];

  for (const candidate of candidates) {
    const fileName = candidate.replace(/\\/g, '/');
    const text = host.readFile(fileName);
    if (text !== undefined) {
      return { fileName, text };
    }
  }
  return undefined;
}

/** the template says `user`, not `__ctx.user` */
function inTemplateTerms(message: string | ts.DiagnosticMessageChain): string | ts.DiagnosticMessageChain {
  const clean = (text: string) => text.replace(/__flux_unwrap\(__ctx\.([\w$]+)\)/g, '$1').replace(/__ctx\./g, '');

  if (typeof message === 'string') {
    return clean(message);
  }
  return { ...message, messageText: clean(message.messageText), next: message.next?.map(inTemplateTerms) as ts.DiagnosticMessageChain[] | undefined };
}

/** reads a tsconfig.json and checks the project it describes */
export function checkProject(configPath: string): CheckResult & { configErrors: ts.Diagnostic[] } {
  const configErrors: ts.Diagnostic[] = [];
  const parsed = ts.getParsedCommandLineOfConfigFile(path.resolve(configPath), {}, {
    ...ts.sys,
    onUnRecoverableConfigFileDiagnostic: (diagnostic) => configErrors.push(diagnostic),
  });

  if (!parsed) {
    return { program: ts.createProgram([], {}), diagnostics: [], components: [], configErrors };
  }

  const options = { ...parsed.options, noEmit: true };
  const host = ts.createCompilerHost(options);
  const projectDirectory = path.dirname(path.resolve(configPath));
  host.getCurrentDirectory = () => projectDirectory;

  return { ...checkProgram(parsed.fileNames, options, host), configErrors: [...configErrors, ...parsed.errors] };
}
