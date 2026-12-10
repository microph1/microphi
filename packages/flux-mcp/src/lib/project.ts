import * as fs from 'fs';
import * as path from 'path';
import { FluxMcpError } from './errors';

export interface ProjectLocation {
  /** absolute path of the tsconfig.json */
  tsconfig: string;
  /** directory of the tsconfig.json; reported paths are relative to it */
  directory: string;
}

function isFile(candidate: string): boolean {
  try {
    return fs.statSync(candidate).isFile();
  } catch {
    return false;
  }
}

function isDirectory(candidate: string): boolean {
  try {
    return fs.statSync(candidate).isDirectory();
  } catch {
    return false;
  }
}

/**
 * Finds the tsconfig.json of a project from what an agent is likely to pass:
 * the tsconfig itself, the project directory, or any file or directory inside
 * the project (then the nearest tsconfig.json above it wins). Relative paths
 * are resolved against `root`.
 */
export function locateProject(input: string | undefined, root: string): ProjectLocation {
  const target = path.resolve(root, input ?? '.');

  if (isFile(target) && target.endsWith('.json')) {
    return { tsconfig: target, directory: path.dirname(target) };
  }

  let directory = isDirectory(target) ? target : path.dirname(target);
  for (;;) {
    const candidate = path.join(directory, 'tsconfig.json');
    if (isFile(candidate)) {
      return { tsconfig: candidate, directory };
    }
    const parent = path.dirname(directory);
    if (parent === directory) {
      break;
    }
    directory = parent;
  }

  throw new FluxMcpError('FLUXMCP001', `No tsconfig.json found at or above "${target}". Pass "project" as the path of the app's tsconfig.json (or its directory).`);
}

/** a path as shown to the agent: relative to the project when inside it, absolute otherwise */
export function displayPath(fileName: string, directory: string): string {
  const relative = path.relative(directory, fileName);
  return relative.startsWith('..') || path.isAbsolute(relative) ? fileName : relative.split(path.sep).join('/');
}
