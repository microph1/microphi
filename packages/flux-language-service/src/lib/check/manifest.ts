import * as path from 'path';
import * as ts from 'typescript';
import { ComponentInfo } from './components';

/**
 * What a component library ships so templates in other projects can be
 * checked against its components: a published package has only `.d.ts`
 * files, where the `@Component` decorators (selector, inputs, outputs) are
 * gone. The package points at it with `"fluxComponents": "<file>"` in its
 * package.json; `flux-check --manifest <file>` writes it.
 */
export interface ComponentManifest {
  version: 1;
  /** the specifier the classes are imported from (the package name) */
  module: string;
  components: ManifestComponent[];
}

export interface ManifestComponent {
  selector: string;
  /** the exported class */
  name: string;
  inputs: string[];
  /** event name → @Output property */
  outputs: Record<string, string>;
}

/** the manifest of a project's exported, selector-bearing components */
export function manifestOf(components: readonly ComponentInfo[], module: string): ComponentManifest {
  return {
    version: 1,
    module,
    components: components
      .filter((component) => component.exported && component.selector)
      .map((component) => ({
        selector: component.selector,
        name: component.name,
        inputs: [...component.inputs].sort(),
        outputs: Object.fromEntries([...component.outputs].sort(([a], [b]) => a.localeCompare(b))),
      }))
      .sort((a, b) => a.selector.localeCompare(b.selector)),
  };
}

interface PackageJson {
  name?: string;
  fluxComponents?: string;
}

/**
 * The components of the libraries the program uses: for every package that
 * one of its declaration files belongs to, the manifest its package.json
 * names in `fluxComponents`. A manifest that is missing or unreadable is
 * skipped, so a broken library never stops the check.
 */
export function libraryComponents(program: ts.Program, host: Pick<ts.CompilerHost, 'fileExists' | 'readFile'>): ComponentInfo[] {
  const packageOf = new Map<string, string | null>();
  const seen = new Set<string>();
  const components: ComponentInfo[] = [];

  /** the directory of the nearest package.json above `directory` */
  const findPackage = (directory: string): string | null => {
    const cached = packageOf.get(directory);
    if (cached !== undefined) {
      return cached;
    }
    const parent = path.dirname(directory);
    const found = host.fileExists(path.join(directory, 'package.json'))
      ? directory
      : parent === directory ? null : findPackage(parent);
    packageOf.set(directory, found);
    return found;
  };

  for (const file of program.getSourceFiles()) {
    // declaration files only; a workspace link resolves outside node_modules
    if (!file.isDeclarationFile) {
      continue;
    }
    const directory = findPackage(path.dirname(file.fileName));
    if (!directory || seen.has(directory)) {
      continue;
    }
    seen.add(directory);

    const manifest = readManifest(directory, host);
    if (!manifest) {
      continue;
    }
    for (const component of manifest.components) {
      components.push({
        name: component.name,
        fileName: path.join(directory, 'package.json'),
        selector: component.selector,
        exported: true,
        module: manifest.module,
        inputs: new Set(component.inputs),
        outputs: new Map(Object.entries(component.outputs)),
        decoratorStart: 0,
      });
    }
  }

  return components;
}

function readManifest(directory: string, host: Pick<ts.CompilerHost, 'readFile'>): ComponentManifest | undefined {
  try {
    const pkg = JSON.parse(host.readFile(path.join(directory, 'package.json')) ?? '{}') as PackageJson;
    if (!pkg.fluxComponents) {
      return undefined;
    }
    const text = host.readFile(path.join(directory, pkg.fluxComponents));
    const manifest = text ? JSON.parse(text) as ComponentManifest : undefined;
    if (manifest?.version !== 1 || !Array.isArray(manifest.components)) {
      return undefined;
    }
    return { ...manifest, module: manifest.module || pkg.name || '' };
  } catch {
    return undefined;
  }
}
