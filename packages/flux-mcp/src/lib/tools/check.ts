import * as path from 'path';
import * as ts from 'typescript';
import type { ComponentInfo } from '@microphi/flux-language-service/check';
import type { ToolContext } from '../context';
import { displayPath } from '../project';

export interface CheckInput {
  project?: string;
  /** only report diagnostics in this file (a component's .ts, or a templateUrl .html) */
  file?: string;
  /** most diagnostics to return; counts always cover all of them */
  limit?: number;
  /** also type-check .d.ts files, as tsc does without skipLibCheck (default false: much faster) */
  libCheck?: boolean;
  /** also report warnings and suggestions (default true) */
  includeWarnings?: boolean;
}

export type Category = 'error' | 'warning' | 'suggestion' | 'message';

export interface DiagnosticEntry {
  /** relative to the tsconfig's directory; absent for project-wide problems */
  file?: string;
  /** 1-based */
  line?: number;
  /** 1-based */
  column?: number;
  endLine?: number;
  endColumn?: number;
  /** TypeScript's code, e.g. 2339; 90001 is flux-check's "templateUrl not found" */
  code: number;
  category: Category;
  message: string;
  /** the source line the diagnostic starts on */
  source?: string;
  /** the component whose template this is in, when it is in a template */
  component?: string;
}

export interface CheckResultOutput {
  [key: string]: unknown;
  tsconfig: string;
  /** true when there is no error in what was checked (the file, or the whole project) */
  ok: boolean;
  counts: {
    errors: number;
    warnings: number;
    /** errors anywhere in the project, also when `file` narrowed the report */
    projectErrors: number;
    templatesChecked: number;
  };
  diagnostics: DiagnosticEntry[];
  /** more diagnostics matched than `limit` allowed */
  truncated: boolean;
  durationMs: number;
}

const CATEGORIES: Record<ts.DiagnosticCategory, Category> = {
  [ts.DiagnosticCategory.Error]: 'error',
  [ts.DiagnosticCategory.Warning]: 'warning',
  [ts.DiagnosticCategory.Suggestion]: 'suggestion',
  [ts.DiagnosticCategory.Message]: 'message',
};

/** the component whose template holds the position, if any */
function templateOwner(diagnostic: ts.Diagnostic, components: ComponentInfo[]): ComponentInfo | undefined {
  const file = diagnostic.file;
  if (!file || diagnostic.start === undefined) {
    return undefined;
  }
  return components.find((component) => {
    const template = component.template;
    if (!template) {
      return false;
    }
    if (template.fileName) {
      return path.resolve(template.fileName) === path.resolve(file.fileName);
    }
    return component.fileName === file.fileName && diagnostic.start! >= template.offset && diagnostic.start! <= template.offset + template.text.length;
  });
}

function entry(diagnostic: ts.Diagnostic, components: ComponentInfo[], directory: string): DiagnosticEntry {
  const result: DiagnosticEntry = {
    code: diagnostic.code,
    category: CATEGORIES[diagnostic.category],
    message: ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n'),
  };

  const file = diagnostic.file;
  if (file) {
    result.file = displayPath(file.fileName, directory);
    if (diagnostic.start !== undefined) {
      const start = file.getLineAndCharacterOfPosition(diagnostic.start);
      const end = file.getLineAndCharacterOfPosition(diagnostic.start + (diagnostic.length ?? 0));
      const lines = file.getLineStarts();
      result.line = start.line + 1;
      result.column = start.character + 1;
      result.endLine = end.line + 1;
      result.endColumn = end.character + 1;
      result.source = file.text.slice(lines[start.line], lines[start.line + 1] ?? file.text.length).replace(/\r?\n$/, '');
    }
    const owner = templateOwner(diagnostic, components);
    if (owner) {
      result.component = owner.name;
    }
  }
  return result;
}

/** the files whose diagnostics belong to `file`: itself, plus the templateUrl files of its components */
function scope(file: string, components: ComponentInfo[]): Set<string> {
  const files = new Set([file]);
  for (const component of components) {
    if (path.resolve(component.fileName) === file && component.template?.fileName) {
      files.add(path.resolve(component.template.fileName));
    }
  }
  return files;
}

export function check(context: ToolContext, input: CheckInput): CheckResultOutput {
  const started = performance.now();
  const { location, session } = context.project(input.project ?? input.file);
  const { diagnostics, configErrors, components } = session.check({ libCheck: input.libCheck });

  const all = [...configErrors, ...diagnostics];
  const projectErrors = all.filter((diagnostic) => diagnostic.category === ts.DiagnosticCategory.Error).length;

  const files = input.file ? scope(path.resolve(context.root, input.file), components) : undefined;
  const includeWarnings = input.includeWarnings ?? true;
  const relevant = all.filter((diagnostic) =>
    (!files || (diagnostic.file && files.has(path.resolve(diagnostic.file.fileName))))
    && (includeWarnings || diagnostic.category === ts.DiagnosticCategory.Error))
    // errors first, so a limit never hides one behind warnings; sort is stable
    .sort((a, b) => Number(b.category === ts.DiagnosticCategory.Error) - Number(a.category === ts.DiagnosticCategory.Error));

  const limit = Math.max(1, input.limit ?? 50);
  const errors = relevant.filter((diagnostic) => diagnostic.category === ts.DiagnosticCategory.Error).length;

  return {
    tsconfig: location.tsconfig,
    ok: errors === 0,
    counts: {
      errors,
      warnings: relevant.filter((diagnostic) => diagnostic.category === ts.DiagnosticCategory.Warning).length,
      projectErrors,
      templatesChecked: components.filter((component) => component.template).length,
    },
    diagnostics: relevant.slice(0, limit).map((diagnostic) => entry(diagnostic, components, location.directory)),
    truncated: relevant.length > limit,
    durationMs: Math.round(performance.now() - started),
  };
}
