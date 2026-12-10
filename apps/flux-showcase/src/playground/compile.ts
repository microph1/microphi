/**
 * Turns the playground's TypeScript into a module the preview can run.
 *
 * TypeScript itself is loaded on first use, so only the playground pays for
 * it. Imports of the libraries the preview provides become reads of
 * `globalThis.__fluxModules`, because a blob module cannot resolve bare
 * specifiers.
 */

export const PROVIDED = ['@microphi/flux', '@microphi/di', 'rxjs', 'rxjs/operators'] as const;

export interface CompileError {
  message: string;
  line?: number;
  column?: number;
}

export type CompileResult = { ok: true; code: string } | { ok: false; errors: CompileError[] };

type TypeScript = typeof import('typescript');

let compiler: Promise<TypeScript> | undefined;

/** starts loading TypeScript ahead of the first compile */
export function preloadCompiler(): Promise<TypeScript> {
  compiler ??= import('typescript').then((module) => ((module as unknown as { default?: TypeScript }).default ?? module) as TypeScript);
  return compiler;
}

const IMPORT = /^\s*import\s+(?:type\s+)?(\{[^}]*\}|\*\s+as\s+\w+|\w+)\s+from\s+['"]([^'"]+)['"];?\s*$/gm;

function rewriteImports(code: string): { code: string; errors: CompileError[] } {
  const errors: CompileError[] = [];

  const rewritten = code.replace(IMPORT, (_statement, clause: string, source: string) => {
    if (!(PROVIDED as readonly string[]).includes(source)) {
      errors.push({ message: `Cannot import "${source}" in the playground: only ${PROVIDED.join(', ')} are available.` });
      return '';
    }
    const module = `globalThis.__fluxModules[${JSON.stringify(source)}]`;

    if (clause.startsWith('*')) {
      return `const ${clause.replace(/^\*\s+as\s+/, '')} = ${module};`;
    }
    if (clause.startsWith('{')) {
      // `{ a, b as c }` → `{ a, b: c }`
      return `const ${clause.replace(/\s+as\s+/g, ': ')} = ${module};`;
    }
    return `const ${clause} = ${module}.default;`;
  });

  return { code: rewritten, errors };
}

export async function compile(source: string): Promise<CompileResult> {
  const ts = await preloadCompiler();

  const output = ts.transpileModule(source, {
    reportDiagnostics: true,
    fileName: 'playground.ts',
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.ESNext,
      // flux's decorators: legacy decorators, assignment semantics for fields
      experimentalDecorators: true,
      useDefineForClassFields: false,
      verbatimModuleSyntax: false,
    },
  });

  const diagnostics = (output.diagnostics ?? []).filter((diagnostic) => diagnostic.category === ts.DiagnosticCategory.Error);
  if (diagnostics.length > 0) {
    return {
      ok: false,
      errors: diagnostics.map((diagnostic) => {
        const position = diagnostic.file && diagnostic.start !== undefined
          ? diagnostic.file.getLineAndCharacterOfPosition(diagnostic.start)
          : undefined;
        return {
          message: ts.flattenDiagnosticMessageText(diagnostic.messageText, ' '),
          line: position && position.line + 1,
          column: position && position.character + 1,
        };
      }),
    };
  }

  const { code, errors } = rewriteImports(output.outputText);
  return errors.length > 0 ? { ok: false, errors } : { ok: true, code };
}
