#!/usr/bin/env node
import * as ts from 'typescript';
import * as fs from 'fs';
import * as path from 'path';
import { checkProject } from '../lib/check/checker';
import { manifestOf } from '../lib/check/manifest';

/**
 * flux-check [-p tsconfig.json] [--manifest file.json]
 *
 * Type-checks the project like `tsc --noEmit`, plus every @Component template
 * against its component class. Exits 1 when there are errors. With
 * --manifest, a library also writes the manifest of its exported components
 * (selector, class, inputs, outputs), for projects that use it: name the file
 * in package.json as "fluxComponents" and ship it.
 */

function option(args: string[], ...names: string[]): string | undefined {
  const index = args.findIndex((arg) => names.includes(arg));
  return index !== -1 ? args[index + 1] : undefined;
}

function configPath(args: string[]): string {
  return option(args, '-p', '--project') ?? 'tsconfig.json';
}

/** the name in the package.json nearest to `directory` */
function packageName(directory: string): string | undefined {
  for (let current = path.resolve(directory); ; current = path.dirname(current)) {
    const file = path.join(current, 'package.json');
    if (fs.existsSync(file)) {
      return (JSON.parse(fs.readFileSync(file, 'utf8')) as { name?: string }).name;
    }
    if (path.dirname(current) === current) {
      return undefined;
    }
  }
}

const args = process.argv.slice(2);

if (args.includes('-h') || args.includes('--help')) {
  console.log('Usage: flux-check [-p tsconfig.json] [--manifest file.json]\n\nType-checks the project and every @microphi/flux template in it.\n--manifest writes the exported components of a library, for the projects that use it.');
  process.exit(0);
}

const { diagnostics, configErrors, components } = checkProject(configPath(args));
const all = [...configErrors, ...diagnostics];

const manifestFile = option(args, '--manifest');
if (manifestFile) {
  const project = configPath(args);
  const module = packageName(path.dirname(path.resolve(project)));
  if (!module) {
    console.error('flux-check --manifest: no package.json with a name above ' + project + ': the manifest needs the package name to import the components from.');
    process.exit(1);
  }
  fs.writeFileSync(manifestFile, JSON.stringify(manifestOf(components, module), null, 2) + '\n');
}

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
