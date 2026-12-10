import * as fs from 'fs';
import * as path from 'path';
import { FluxMcpError } from './errors';

export const DOC_FILES = ['README.md', 'AGENTS.md', 'ERRORS.md'] as const;
export type DocFile = typeof DOC_FILES[number];

/**
 * The directory of the @microphi/flux package whose docs to serve: the one the
 * project at `root` installed (so the docs match the version in use), else the
 * one installed with flux-mcp.
 */
export function fluxPackageDirectory(root: string): string {
  for (const paths of [[root], undefined]) {
    try {
      return path.dirname(require.resolve('@microphi/flux/package.json', paths ? { paths } : undefined));
    } catch {
      // try the next location
    }
  }
  throw new FluxMcpError('FLUXMCP008', `@microphi/flux is not installed, neither for "${root}" nor next to @microphi/flux-mcp. Run \`npm i @microphi/flux\` in the project.`);
}

export function readDoc(root: string, name: DocFile): string {
  const fileName = path.join(fluxPackageDirectory(root), name);
  try {
    return fs.readFileSync(fileName, 'utf8');
  } catch {
    throw new FluxMcpError('FLUXMCP008', `${fileName} is missing: the installed @microphi/flux does not ship ${name}. Update @microphi/flux.`);
  }
}

export interface ErrorEntry {
  code: string;
  /** the one-line description in bold under the heading */
  title: string;
  /** set when the code is no longer thrown, saying what replaced it */
  status?: string;
  cause: string;
  fix: string;
}

const BOLD = /^\*\*(.+)\*\*$/s;

/** the `## FLUXnnn` sections of ERRORS.md */
export function parseErrors(markdown: string): Map<string, ErrorEntry> {
  const entries = new Map<string, ErrorEntry>();

  for (const section of markdown.split(/^## /m).slice(1)) {
    const [heading, ...rest] = section.split('\n');
    const code = heading.trim();
    const paragraphs = rest.join('\n').split(/\n\s*\n/).map((paragraph) => paragraph.trim()).filter(Boolean);

    const entry: ErrorEntry = { code, title: '', cause: '', fix: '' };
    const cause: string[] = [];
    for (const paragraph of paragraphs) {
      const bold = BOLD.exec(paragraph);
      if (paragraph.startsWith('**No longer thrown')) {
        entry.status = paragraph.replace(/\*\*/g, '');
      } else if (bold && !entry.title) {
        entry.title = bold[1];
      } else if (paragraph.startsWith('Fix:')) {
        entry.fix = paragraph.slice('Fix:'.length).trim();
      } else {
        cause.push(paragraph);
      }
    }
    entry.cause = cause.join('\n\n');
    entries.set(code, entry);
  }

  return entries;
}
