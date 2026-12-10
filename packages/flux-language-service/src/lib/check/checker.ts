import * as path from 'path';
import * as ts from 'typescript';
import { ComponentInfo, findComponents } from './components';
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

  /** a Subject reads as its latest value in templates */
  function __flux_unwrap<T>(value: T): T extends { subscribe(...args: any[]): unknown; next(value: infer U): unknown } ? U : T;

  /** pipes declared in FluxPipes are typed; others take and return anything */
  function __flux_pipe<K extends string>(name: K): K extends keyof FluxPipes ? FluxPipes[K] : (...args: any[]) => any;

  function __flux_invalid_fx_for(syntax: 'fx-for must read "item of items" or "item of items; track expression"'): void;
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

  const registry = new Map(components.filter((component) => component.selector).map((component) => [component.selector, component]));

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

  const diagnostics: ts.Diagnostic[] = [];
  for (const diagnostic of ts.getPreEmitDiagnostics(program)) {
    const entry = diagnostic.file && augmented.get(diagnostic.file.fileName);

    if (!entry || diagnostic.start === undefined || diagnostic.start < entry.originalLength) {
      diagnostics.push(diagnostic);
      continue;
    }

    if (IGNORED_IN_BLOCKS.has(diagnostic.code)) {
      continue;
    }

    const mapped = entry.emitter.toSource(diagnostic.start - entry.originalLength, diagnostic.length ?? 1);
    const component = components.find((candidate) => candidate.fileName === diagnostic.file!.fileName);
    diagnostics.push({
      ...diagnostic,
      messageText: inTemplateTerms(diagnostic.messageText),
      start: mapped?.start ?? component?.decoratorStart ?? 0,
      length: mapped?.length ?? 1,
    });
  }

  return { program, diagnostics, components };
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
