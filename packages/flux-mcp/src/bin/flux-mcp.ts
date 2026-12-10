#!/usr/bin/env node
import * as path from 'path';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { createServer } from '../lib/server';

/**
 * flux-mcp [--root <dir>]
 *
 * MCP server over stdio. Relative paths in tool arguments (and the default
 * project) are resolved against --root, else the working directory.
 */

const args = process.argv.slice(2);

if (args.includes('-h') || args.includes('--help')) {
  console.log('Usage: flux-mcp [--root <dir>]\n\nMCP server (stdio) for @microphi/flux projects: list_components, check, explain_error, scaffold_component.');
  process.exit(0);
}

const index = args.indexOf('--root');
const root = path.resolve(index !== -1 && args[index + 1] ? args[index + 1] : process.cwd());

createServer(root).connect(new StdioServerTransport()).catch((error: unknown) => {
  // stdout belongs to the protocol
  console.error(error);
  process.exit(1);
});
