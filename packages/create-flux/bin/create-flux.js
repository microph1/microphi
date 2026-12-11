#!/usr/bin/env node
// `npm create @microphi/flux <dir>`: copies template/ into <dir>, named after it.
import { cpSync, existsSync, readdirSync, readFileSync, realpathSync, renameSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, relative, resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const template = join(here, '..', 'template');

/**
 * The @microphi versions this release of create-flux was tested with: its own
 * devDependencies, which lerna bumps whenever one of them is released.
 */
function microphiVersions() {
  const own = JSON.parse(readFileSync(join(here, '..', 'package.json'), 'utf8'));
  return Object.fromEntries(Object.entries(own.devDependencies ?? {}).filter(([name]) => name.startsWith('@microphi/')));
}

/** a valid npm package name from a directory name */
function packageName(dir) {
  return basename(resolve(dir)).toLowerCase().replace(/[^a-z0-9._-]+/g, '-').replace(/^[._-]+/, '') || 'flux-app';
}

export function create(dir) {
  const target = resolve(dir);
  if (existsSync(target) && readdirSync(target).length > 0) {
    throw new Error(`${target} is not empty: pick a new directory`);
  }

  cpSync(template, target, {
    recursive: true,
    // a workspace checkout may hold an install or a build of the template
    filter: (source) => !/[\\/](node_modules|dist|coverage)([\\/]|$)/.test(relative(template, source)),
  });
  // npm never publishes a file named .gitignore
  renameSync(join(target, 'gitignore'), join(target, '.gitignore'));

  const pkgFile = join(target, 'package.json');
  const pkg = JSON.parse(readFileSync(pkgFile, 'utf8'));
  pkg.name = packageName(dir);
  for (const [name, version] of Object.entries(microphiVersions())) {
    if (pkg.dependencies?.[name]) {
      pkg.dependencies[name] = version;
    }
  }
  writeFileSync(pkgFile, `${JSON.stringify(pkg, null, 2)}\n`);
  return target;
}

// run as a bin (npm links it, so compare real paths), not imported by the tests
if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  const dir = process.argv[2];
  if (!dir || dir.startsWith('-')) {
    console.error('Usage: npm create @microphi/flux <directory>');
    process.exit(1);
  }
  try {
    const target = create(dir);
    const cd = relative(process.cwd(), target) || '.';
    console.log(`\nCreated a flux app in ${target}\n\n  cd ${cd}\n  npm install\n  npm run dev\n`);
  } catch (e) {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  }
}
