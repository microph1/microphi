import * as fs from 'fs';
import * as path from 'path';
import * as ts from 'typescript';
import { checkProgram, findComponents } from '@microphi/flux-language-service/check';
import type { CheckResult, ComponentInfo } from '@microphi/flux-language-service/check';
import { FluxMcpError } from './errors';
import type { ProjectLocation } from './project';

interface CachedSourceFile {
  /** mtime and size when parsed; a change in either means the file changed */
  stamp: string;
  file: ts.SourceFile;
}

export interface ParsedProject {
  fileNames: string[];
  options: ts.CompilerOptions;
  /** problems in tsconfig.json that did not stop it from being read */
  configErrors: ts.Diagnostic[];
}

function stampOf(fileName: string): string {
  try {
    const stat = fs.statSync(fileName);
    return `${stat.mtimeMs}:${stat.size}`;
  } catch {
    return 'missing';
  }
}

/**
 * One project's state between tool calls. Parsed source files (lib.dom.d.ts
 * alone is ~1 MB) are kept, and reused by the next program, until their file
 * changes on disk; the type check itself runs every time.
 */
export class ProjectSession {
  private readonly cache = new Map<string, CachedSourceFile>();

  constructor(readonly location: ProjectLocation) {}

  /** reads tsconfig.json again on every call, so added or removed files are picked up */
  parse(): ParsedProject {
    const fatal: ts.Diagnostic[] = [];
    const parsed = ts.getParsedCommandLineOfConfigFile(this.location.tsconfig, {}, {
      ...ts.sys,
      onUnRecoverableConfigFileDiagnostic: (diagnostic) => fatal.push(diagnostic),
    });

    if (!parsed || fatal.length > 0) {
      const reason = fatal.map((diagnostic) => ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n')).join('; ');
      throw new FluxMcpError('FLUXMCP002', `${this.location.tsconfig} could not be read${reason ? `: ${reason}` : ''}. Fix the file (it must be valid JSON with "compilerOptions"), or pass another tsconfig as "project".`);
    }

    return { fileNames: parsed.fileNames, options: { ...parsed.options, noEmit: true }, configErrors: parsed.errors };
  }

  /** the project's own TypeScript files, parsed but not type-checked */
  sourceFiles(): ts.SourceFile[] {
    const { fileNames, options } = this.parse();
    const target = options.target ?? ts.ScriptTarget.Latest;
    return fileNames
      .filter((fileName) => /\.[cm]?tsx?$/.test(fileName) && !fileName.endsWith('.d.ts'))
      .map((fileName) => this.sourceFile(fileName, target))
      .filter((file): file is ts.SourceFile => file !== undefined);
  }

  /** @Component classes of the project's own files, found without type-checking */
  components(): ComponentInfo[] {
    return this.sourceFiles().flatMap((file) => findComponents(file));
  }

  /**
   * flux-check over the whole project, reusing parsed files from earlier calls.
   *
   * Without `libCheck`, .d.ts files are not type-checked (as with
   * `skipLibCheck`): on a typical app that is ~90% of the time, and errors
   * inside declaration files are rarely what an edit broke.
   */
  check({ libCheck = false }: { libCheck?: boolean } = {}): CheckResult & { configErrors: ts.Diagnostic[] } {
    const { fileNames, options, configErrors } = this.parse();
    const effective = libCheck ? options : { ...options, skipLibCheck: true };
    const host = this.host(effective);
    return { ...checkProgram(fileNames, effective, host), configErrors };
  }

  private host(options: ts.CompilerOptions): ts.CompilerHost {
    const host = ts.createCompilerHost(options);
    host.getCurrentDirectory = () => this.location.directory;
    host.getSourceFile = (fileName, languageVersionOrOptions, onError) => {
      const target = typeof languageVersionOrOptions === 'object' ? languageVersionOrOptions.languageVersion : languageVersionOrOptions;
      const format = typeof languageVersionOrOptions === 'object' ? languageVersionOrOptions.impliedNodeFormat : undefined;
      try {
        return this.sourceFile(fileName, target, format);
      } catch (error) {
        onError?.((error as Error).message);
        return undefined;
      }
    };
    return host;
  }

  private sourceFile(fileName: string, target: ts.ScriptTarget, format?: ts.ResolutionMode): ts.SourceFile | undefined {
    const key = `${path.resolve(fileName)}|${target}|${format ?? ''}`;
    const stamp = stampOf(fileName);
    const cached = this.cache.get(key);
    if (cached && cached.stamp === stamp) {
      return cached.file;
    }

    const text = ts.sys.readFile(fileName);
    if (text === undefined) {
      this.cache.delete(key);
      return undefined;
    }
    const file = ts.createSourceFile(fileName, text, format === undefined ? target : { languageVersion: target, impliedNodeFormat: format }, true);
    this.cache.set(key, { stamp, file });
    return file;
  }
}

/** sessions by tsconfig path, kept for the life of the server */
export class Sessions {
  private readonly sessions = new Map<string, ProjectSession>();

  get(location: ProjectLocation): ProjectSession {
    let session = this.sessions.get(location.tsconfig);
    if (!session) {
      session = new ProjectSession(location);
      this.sessions.set(location.tsconfig, session);
    }
    return session;
  }
}
