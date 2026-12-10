import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { createProject, GREETING, MAIN } from '../testing/project';
import type { TestProject } from '../testing/project';
import { createServer } from './server';

describe('createServer', () => {
  let project: TestProject;
  let client: Client;

  beforeEach(async () => {
    project = createProject({ 'src/hello-card.component.ts': GREETING, 'src/main.ts': MAIN });
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    await createServer(project.directory).connect(serverTransport);
    client = new Client({ name: 'test', version: '0.0.0' });
    await client.connect(clientTransport);
  });

  afterEach(async () => {
    await client.close();
    project.remove();
  });

  const call = (name: string, args: Record<string, unknown>) => client.callTool({ name, arguments: args }) as Promise<CallToolResult>;

  it('describes itself to the client', async () => {
    expect(client.getServerVersion()).toEqual({ name: 'flux-mcp', version: expect.stringMatching(/^\d+\.\d+\.\d+/) });
    expect(client.getInstructions()).toContain('check after every edit');

    const { tools } = await client.listTools();
    expect(tools.map((tool) => tool.name).sort()).toEqual(['check', 'explain_error', 'list_components', 'scaffold_component']);
    for (const tool of tools) {
      expect(tool.description!.length, tool.name).toBeGreaterThan(150);
      expect(tool.outputSchema, tool.name).toBeDefined();
    }
  });

  it('returns structured content plus a summary and the JSON as text', async () => {
    const result = await call('list_components', {});

    expect(result.isError).toBeFalsy();
    expect(result.structuredContent).toMatchObject({ components: [{ class: 'HelloCard', declaredIn: ['Main (src/main.ts:5)'] }] });
    const text = (result.content[0] as { text: string }).text;
    expect(text.split('\n')[0]).toBe(`1 component(s) in ${project.tsconfig}.`);
    expect(JSON.parse(text.slice(text.indexOf('\n\n') + 2))).toEqual(result.structuredContent);
  });

  it('summarises a check and names undeclared components', async () => {
    project.write('src/stray.component.ts', 'import { Component } from \'@microphi/flux\';\n@Component({ selector: \'stray-thing\', template: \'{{ nope }}\' })\nexport class StrayThing {}\n');

    const listed = await call('list_components', {});
    expect((listed.content[0] as { text: string }).text).toContain('not in any @App declarations: StrayThing');

    const checked = await call('check', {});
    expect(checked.structuredContent).toMatchObject({ ok: false, counts: { errors: 1 }, diagnostics: [{ component: 'StrayThing', code: 2339 }] });
    expect((checked.content[0] as { text: string }).text).toMatch(/^1 error\(s\), 0 warning\(s\) \(2 templates checked in \d+ ms\)\./);
  });

  it('explains errors and scaffolds components', async () => {
    const explained = await call('explain_error', { error: 'FLUX011' });
    expect((explained.content[0] as { text: string }).text).toMatch(/^FLUX011: A template uses the removed `\[\[input]]` syntax.\nFix: replace `\[\[input]]="expr"` with `\[input]="expr"`.\n\n/);

    const scaffolded = await call('scaffold_component', { selector: 'user-card' });
    expect((scaffolded.content[0] as { text: string }).text).toMatch(/^Generated \(not written\) src\/user-card.component.ts. Next: in src\/main.ts add `import \{ UserCard \} from '.\/user-card.component';` and UserCard to declarations \(line 5\), then run check./);

    const written = await call('scaffold_component', { selector: 'user-card', write: true });
    expect((written.content[0] as { text: string }).text).toMatch(/^Wrote src\/user-card.component.ts./);
  });

  it('turns a FluxMcpError into an error result', async () => {
    const result = await call('explain_error', { error: 'nothing here' });

    expect(result.isError).toBe(true);
    expect((result.content[0] as { text: string }).text).toMatch(/^FLUXMCP003: No FLUX error code found/);
  });

  it('rejects arguments that do not match the schema', async () => {
    const result = await call('list_components', { file: 42 });

    expect(result.isError).toBe(true);
  });

  it('serves the flux docs as resources', async () => {
    const { resources } = await client.listResources();
    expect(resources.map((resource) => resource.uri)).toEqual(['flux://docs/README.md', 'flux://docs/AGENTS.md', 'flux://docs/ERRORS.md']);
    expect(resources.every((resource) => resource.mimeType === 'text/markdown' && resource.description)).toBe(true);

    const agents = await client.readResource({ uri: 'flux://docs/AGENTS.md' });
    expect(agents.contents[0]).toMatchObject({ uri: 'flux://docs/AGENTS.md', mimeType: 'text/markdown' });
    expect((agents.contents[0] as { text: string }).text).toContain('It is **not Angular**');
  });
});
