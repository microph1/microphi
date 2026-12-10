#!/usr/bin/env node
import * as ts from 'typescript';
import { checkProject } from '../lib/check/checker';

/**
 * flux-check [-p tsconfig.json]
 *
 * Type-checks the project like `tsc --noEmit`, plus every @Component template
 * against its component class. Exits 1 when there are errors.
 */

function configPath(args: string[]): string {
  const index = args.findIndex((arg) => arg === '-p' || arg === '--project');
  return index !== -1 && args[index + 1] ? args[index + 1] : 'tsconfig.json';
}

const args = process.argv.slice(2);

if (args.includes('-h') || args.includes('--help')) {
  console.log('Usage: flux-check [-p tsconfig.json]\n\nType-checks the project and every @microphi/flux template in it.');
  process.exit(0);
}

const { diagnostics, configErrors, components } = checkProject(configPath(args));
const all = [...configErrors, ...diagnostics];

const formatHost: ts.FormatDiagnosticsHost = {
  getCanonicalFileName: (fileName) => fileName,
  getCurrentDirectory: ts.sys.getCurrentDirectory,
  getNewLine: () => ts.sys.newLine,
};

if (all.length > 0) {
  const pretty = process.stdout.isTTY && !args.includes('--pretty=false');
  process.stdout.write(pretty ? ts.formatDiagnosticsWithColorAndContext(all, formatHost) : ts.formatDiagnostics(all, formatHost));
}

const errors = all.filter((diagnostic) => diagnostic.category === ts.DiagnosticCategory.Error).length;
const templates = components.filter((component) => component.template).length;
console.log(`\n${errors === 0 ? 'No errors' : `Found ${errors} error${errors === 1 ? '' : 's'}`} (${templates} template${templates === 1 ? '' : 's'} checked).`);

process.exit(errors > 0 ? 1 : 0);
