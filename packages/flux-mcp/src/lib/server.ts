import * as fs from 'fs';
import * as path from 'path';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import * as z from 'zod';
import { ToolContext } from './context';
import { DOC_FILES, readDoc } from './docs';
import { FluxMcpError } from './errors';
import { check } from './tools/check';
import { explainError } from './tools/explain-error';
import { listComponents } from './tools/list-components';
import { scaffoldComponent } from './tools/scaffold-component';

// lib/lib/server.js and src/lib/server.ts are both two levels below the package root
const VERSION = (JSON.parse(fs.readFileSync(path.join(__dirname, '../../package.json'), 'utf8')) as { version: string }).version;

const INSTRUCTIONS = `Tools for projects built with @microphi/flux (web components with @Component, template bindings, fx-for / fx-if). It is not Angular: read the flux://docs/AGENTS.md resource before writing flux code.
Workflow: list_components to see what exists; scaffold_component to add a component; check after every edit to a component or template (it type-checks templates against their classes, which tsc alone does not); explain_error when a runtime FluxError (FLUXnnn) shows up.
"project" accepts a tsconfig.json, the project directory, or any file inside the project; it defaults to the server's working directory.`;

const project = z.string().optional().describe('Path of the tsconfig.json, of the project directory, or of any file inside the project (the nearest tsconfig.json above it is used). Relative to the server\'s working directory; defaults to it.');

const diagnostic = z.object({
  file: z.string().optional(),
  line: z.number().optional(),
  column: z.number().optional(),
  endLine: z.number().optional(),
  endColumn: z.number().optional(),
  code: z.number(),
  category: z.enum(['error', 'warning', 'suggestion', 'message']),
  message: z.string(),
  source: z.string().optional(),
  component: z.string().optional(),
});

const component = z.object({
  class: z.string(),
  selector: z.string(),
  file: z.string(),
  line: z.number(),
  exported: z.boolean(),
  inputs: z.array(z.string()),
  outputs: z.array(z.object({ event: z.string(), property: z.string() })),
  template: z.object({ kind: z.enum(['inline', 'templateUrl', 'none']), url: z.string().optional() }),
  declaredIn: z.array(z.string()),
});

/** a tool result: the structured value, also as JSON text for clients that only read text */
function result(value: { [key: string]: unknown }, summary: string): CallToolResult {
  return {
    content: [{ type: 'text', text: `${summary}\n\n${JSON.stringify(value, null, 2)}` }],
    structuredContent: value,
  };
}

/** a FluxMcpError (or anything else thrown) becomes an error result the agent can read */
function failure(error: unknown): CallToolResult {
  const message = error instanceof FluxMcpError ? error.message : `Unexpected error: ${error instanceof Error ? error.stack ?? error.message : String(error)}`;
  return { content: [{ type: 'text', text: message }], isError: true };
}

function guarded<A>(handler: (args: A) => CallToolResult): (args: A) => CallToolResult {
  return (args) => {
    try {
      return handler(args);
    } catch (error) {
      return failure(error);
    }
  };
}

/**
 * The flux MCP server, not yet connected to a transport.
 * @param root directory that relative paths in tool arguments are resolved against
 */
export function createServer(root: string = process.cwd()): McpServer {
  const context = new ToolContext(root);
  const server = new McpServer({ name: 'flux-mcp', version: VERSION }, { instructions: INSTRUCTIONS });

  server.registerTool('list_components', {
    title: 'List flux components',
    description: 'List every @Component in a flux project: class, selector, file:line, @Input names, @Output events (the name a parent listens to with (event)="..."), template kind (inline or templateUrl) and which @App declares it. Use it before using or editing components, to find a component by selector, or to see whether a component is missing from @App({ declarations }) (declaredIn is empty). Reads files without type-checking, so it is fast.',
    inputSchema: {
      project,
      file: z.string().optional().describe('Only components in this file.'),
      selector: z.string().optional().describe('Only the component with this selector, e.g. "task-item".'),
    },
    outputSchema: {
      tsconfig: z.string(),
      components: z.array(component),
      apps: z.array(z.object({ class: z.string(), file: z.string(), line: z.number(), declarations: z.array(z.string()) })),
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  }, guarded((args) => {
    const value = listComponents(context, args);
    const undeclared = value.components.filter((entry) => entry.declaredIn.length === 0).map((entry) => entry.class);
    return result(value, `${value.components.length} component(s) in ${value.tsconfig}${undeclared.length > 0 ? `; not in any @App declarations: ${undeclared.join(', ')}` : ''}.`);
  }));

  server.registerTool('check', {
    title: 'Type-check a flux project and its templates',
    description: 'Run flux-check: type-check the project like `tsc --noEmit` AND every @Component template (inline or templateUrl) against its class: unknown properties, wrong @Input types, handlers that are not methods, misspelled events, $event types. Call it after every edit to a flux component or template, and before saying the work is done. Pass "file" to report only one component file (its templateUrl .html included); the whole project is still checked, and counts.projectErrors tells whether other files have errors. Each diagnostic has file, 1-based line/column, TypeScript code, message, the source line and, inside a template, the component. Parsed files are cached between calls, so repeated calls are faster than the first.',
    inputSchema: {
      project,
      file: z.string().optional().describe('Only report diagnostics in this file (a component .ts file or a templateUrl .html file). Also locates the project when "project" is omitted.'),
      limit: z.number().int().positive().optional().describe('Most diagnostics to return (default 50); counts always cover all of them.'),
      includeWarnings: z.boolean().optional().describe('Also return warnings and suggestions (default true).'),
      libCheck: z.boolean().optional().describe('Also type-check .d.ts files, as tsc does unless the tsconfig sets skipLibCheck. Default false: errors inside declaration files are skipped, which makes the check several times faster. Set it for a final full check.'),
    },
    outputSchema: {
      tsconfig: z.string(),
      ok: z.boolean(),
      counts: z.object({ errors: z.number(), warnings: z.number(), projectErrors: z.number(), templatesChecked: z.number() }),
      diagnostics: z.array(diagnostic),
      truncated: z.boolean(),
      durationMs: z.number(),
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  }, guarded((args) => {
    const value = check(context, args);
    const { errors, warnings, templatesChecked } = value.counts;
    return result(value, `${errors === 0 ? 'No errors' : `${errors} error(s)`}, ${warnings} warning(s) (${templatesChecked} templates checked in ${value.durationMs} ms).`);
  }));

  server.registerTool('explain_error', {
    title: 'Explain a FLUX error code',
    description: 'Explain a runtime @microphi/flux error (a FluxError, code FLUXnnn): what causes it and how to fix it, from the ERRORS.md of the installed @microphi/flux. Use it when a test, the browser console or a stack trace shows a FLUXnnn code. Pass the code or paste the whole message; every distinct code in it is explained. Not for TypeScript codes from `check`.',
    inputSchema: {
      error: z.string().min(1).describe('A code ("FLUX005", "flux5", "5") or an error message / stack trace containing one or more codes.'),
    },
    outputSchema: {
      errors: z.array(z.object({ code: z.string(), title: z.string(), status: z.string().optional(), cause: z.string(), fix: z.string(), link: z.string() })),
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  }, guarded((args) => {
    const value = explainError(context, args);
    return result(value, value.errors.map((entry) => `${entry.code}: ${entry.title}${entry.status ? ` (${entry.status})` : ''}\nFix: ${entry.fix}`).join('\n\n'));
  }));

  server.registerTool('scaffold_component', {
    title: 'Scaffold a flux component',
    description: 'Generate a new @Component file following flux conventions (@Input properties, @Output EventEmitters, inline or templateUrl template, shadow-DOM style), plus the import and the @App({ declarations }) entry to add. Use it instead of writing a component from scratch. By default it only returns the content; pass write: true to create the file(s). It never edits the @App file: add the returned importStatement and declarations yourself, then run `check`. Fails if the selector or class name is already used in the project.',
    inputSchema: {
      selector: z.string().describe('Custom element name: lowercase, must contain a dash, e.g. "user-card".'),
      className: z.string().optional().describe('Class name; defaults to the selector in PascalCase ("user-card" -> "UserCard").'),
      inputs: z.array(z.object({
        name: z.string(),
        type: z.string().optional().describe('TypeScript type; inferred from default for literals, else string.'),
        default: z.string().optional().describe('Initializer as TypeScript source, e.g. "0", "\'idle\'", "[]".'),
      })).optional().describe('@Input() properties, set by parents with [name]="expr".'),
      outputs: z.array(z.object({
        name: z.string().describe('Property and event name; parents listen with (name)="handler($event.detail)".'),
        type: z.string().optional().describe('Type of the event detail; omit for an event without detail.'),
      })).optional().describe('@Output() EventEmitters.'),
      template: z.enum(['inline', 'templateUrl']).optional().describe('inline (default): template: html`...`; templateUrl: a sibling .html file.'),
      style: z.enum(['inline', 'none']).optional().describe('inline (default): style: css`...` scoped by the shadow DOM; none: no style.'),
      styleUrls: z.array(z.string()).optional().describe('Stylesheet URLs linked into the shadow root.'),
      path: z.string().optional().describe('Target .ts file, or a directory for <selector>.component.ts. Default: src/components (or src/app, src) of the project.'),
      project,
      write: z.boolean().optional().describe('Create the file(s). Default false: only return the content.'),
      overwrite: z.boolean().optional().describe('With write: replace existing files. Default false (fails instead).'),
    },
    outputSchema: {
      className: z.string(),
      selector: z.string(),
      files: z.array(z.object({ file: z.string(), content: z.string() })),
      written: z.boolean(),
      registrations: z.array(z.object({ app: z.string(), file: z.string(), line: z.number(), importStatement: z.string(), declarations: z.string() })),
      notes: z.array(z.string()),
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  }, guarded((args) => {
    const value = scaffoldComponent(context, args);
    const where = value.files.map((file) => file.file).join(', ');
    const next = value.registrations[0] ? ` Next: in ${value.registrations[0].file} add \`${value.registrations[0].importStatement}\` and ${value.className} to declarations (line ${value.registrations[0].line}), then run check.` : '';
    return result(value, `${value.written ? 'Wrote' : 'Generated (not written)'} ${where}.${next}`);
  }));

  for (const name of DOC_FILES) {
    server.registerResource(`flux-${name.replace('.md', '').toLowerCase()}`, `flux://docs/${name}`, {
      title: `@microphi/flux ${name}`,
      description: {
        'README.md': 'The @microphi/flux documentation: components, template syntax, inputs/outputs, pipes, lifecycle, routing.',
        'AGENTS.md': 'Rules and pitfalls for coding agents writing @microphi/flux code. Read it before writing flux code.',
        'ERRORS.md': 'Every FLUX error code with its cause and fix.',
      }[name],
      mimeType: 'text/markdown',
    }, (uri) => ({ contents: [{ uri: uri.href, mimeType: 'text/markdown', text: readDoc(root, name) }] }));
  }

  return server;
}
