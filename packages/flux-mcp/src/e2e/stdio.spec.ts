import * as path from 'path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { SHOWCASE } from '../testing/project';

// the server as an MCP client runs it: the built bin over stdio (vitest.setup.mts builds it)
describe('flux-mcp over stdio', () => {
  let client: Client;

  beforeAll(async () => {
    client = new Client({ name: 'e2e', version: '0.0.0' });
    await client.connect(new StdioClientTransport({
      command: process.execPath,
      args: [path.resolve(__dirname, '../../lib/bin/flux-mcp.js'), '--root', SHOWCASE],
      stderr: 'pipe',
    }));
  });

  afterAll(() => client.close());

  it('lists its tools and resources', async () => {
    const { tools } = await client.listTools();
    const { resources } = await client.listResources();

    expect(tools.map((tool) => tool.name).sort()).toEqual(['check', 'explain_error', 'list_components', 'scaffold_component']);
    expect(resources).toHaveLength(3);
  });

  it('lists the components of apps/flux-showcase', async () => {
    const result = await client.callTool({ name: 'list_components', arguments: {} }) as CallToolResult;

    expect(result.isError).toBeFalsy();
    const { components } = result.structuredContent as { components: { selector: string; declaredIn: string[] }[] };
    expect(components.length).toBeGreaterThanOrEqual(15);
    expect(components.map((component) => component.selector)).toEqual(expect.arrayContaining(['task-item', 'flux-tasks', 'flux-site']));
  });

  it('checks apps/flux-showcase without errors, faster the second time', async () => {
    const first = await client.callTool({ name: 'check', arguments: {} }) as CallToolResult;
    const second = await client.callTool({ name: 'check', arguments: { file: 'src/components/task-item.component.ts' } }) as CallToolResult;

    expect(first.structuredContent).toMatchObject({ ok: true, counts: { errors: 0, projectErrors: 0 } });
    expect(second.structuredContent).toMatchObject({ ok: true, diagnostics: [] });
    expect((second.structuredContent as { durationMs: number }).durationMs).toBeLessThan((first.structuredContent as { durationMs: number }).durationMs);
  });
});
