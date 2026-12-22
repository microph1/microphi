import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

/**
 * The files for AI agents (/llms.txt, /llms-full.txt, /errors.json) are served
 * and well-formed, and the /agents page links them and reads the catalog.
 * Their freshness against the package docs is tested in packages/flux
 * (examples/llms.spec.ts, src/lib/errors.spec.ts).
 */

interface CatalogEntry { code: string; title: string; status: string; cause: string; fix: string; docs: string }

const catalog: { errors: CatalogEntry[] } = JSON.parse(
  readFileSync(new URL('../../../packages/flux/errors.json', import.meta.url), 'utf8'),
);

test('/llms.txt is an llmstxt.org index whose site links resolve', async ({ request }) => {
  const response = await request.get('/llms.txt');
  expect(response.ok()).toBe(true);
  expect(response.headers()['content-type']).toContain('text/plain');
  const text = await response.text();

  // H1, then a blockquote summary, then H2 sections of link lists
  const lines = text.split('\n');
  expect(lines[0]).toBe('# @microphi/flux');
  expect(lines.find((line) => line.trim() !== '' && !line.startsWith('# '))).toMatch(/^> /);
  expect(text.match(/^## .+$/gm)).toEqual(['## Docs', '## Errors', '## Tools', '## Optional']);
  for (const line of lines.filter((line) => line.startsWith('- '))) {
    expect(line).toMatch(/^- \[[^\]]+\]\((\/|https:\/\/)[^)]+\)(: .+)?$/);
  }

  const local = [...text.matchAll(/\]\((\/[^)]*)\)/g)].map((match) => match[1]);
  expect(local).toEqual(expect.arrayContaining(['/llms-full.txt', '/errors.json', '/agents']));
  for (const path of local) {
    expect((await request.get(path)).ok(), path).toBe(true);
  }
});

test('/llms-full.txt is the complete reference, every error code included', async ({ request }) => {
  const response = await request.get('/llms-full.txt');
  expect(response.ok()).toBe(true);
  expect(response.headers()['content-type']).toContain('text/plain');
  const text = await response.text();

  expect(text.startsWith('# @microphi/flux')).toBe(true);
  expect(text.match(/^# /gm)).toHaveLength(1);
  expect((text.match(/^```/gm) ?? []).length % 2).toBe(0);
  for (const section of ['## Start here', '## Rules and common mistakes', '## flux reference', '## flux-check: type-checking templates', '## @microphi/di: services, injection, testing', '## Error catalog']) {
    expect(text).toContain(`\n${section}\n`);
  }
  for (const { code } of catalog.errors) {
    expect(text).toContain(`#### ${code}`);
  }
  // includes were expanded, links made absolute
  expect(text).not.toContain('<!-- include:');
  expect(text).not.toMatch(/\]\(\.\.?\//);
  expect(text).toBe(readFileSync(new URL('../public/llms-full.txt', import.meta.url), 'utf8'));
});

test('/errors.json is the flux error catalog', async ({ request }) => {
  const response = await request.get('/errors.json');
  expect(response.ok()).toBe(true);
  expect(response.headers()['content-type']).toContain('application/json');
  const served: { package: string; errors: CatalogEntry[] } = await response.json();

  expect(served).toEqual(catalog);
  expect(served.package).toBe('@microphi/flux');
  expect(new Set(served.errors.map((entry) => entry.code)).size).toBe(served.errors.length);
  for (const entry of served.errors) {
    expect(entry.code).toMatch(/^FLUX\d{3}$/);
    expect(['thrown', 'logged', 'retired']).toContain(entry.status);
    expect(entry.title && entry.cause && entry.fix).toBeTruthy();
    expect(entry.docs).toMatch(new RegExp(`ERRORS\\.md#${entry.code.toLowerCase()}$`));
  }
});

test('the agents page links the files and reads the catalog', async ({ page }) => {
  await page.goto('/');
  await page.locator('flux-site nav.top a', { hasText: 'Agents' }).click();
  await expect(page.locator('site-agents h1')).toHaveText('For AI agents');
  await expect(page.locator('site-agents .tagline')).toHaveText('Docs your coding agent can read');
  await expect(page.locator('flux-site nav.top a.active')).toHaveText('Agents');

  const count = (status: string) => String(catalog.errors.filter((entry) => entry.status === status).length);
  await expect(page.locator('site-agents dd.total')).toHaveText(String(catalog.errors.length));
  await expect(page.locator('site-agents dd.thrown')).toHaveText(count('thrown'));
  await expect(page.locator('site-agents dd.logged')).toHaveText(count('logged'));
  await expect(page.locator('site-agents dd.retired')).toHaveText(count('retired'));
  await expect(page.locator('site-agents .codes li')).toHaveCount(catalog.errors.length);
  await expect(page.locator('site-agents .codes li.retired')).toHaveCount(Number(count('retired')));

  const links = page.locator('site-agents .cards a');
  await expect(links).toHaveCount(4);
  // the router leaves rel="external" links to the browser: the file opens, not the 404 route
  await page.locator('site-agents .cards a', { hasText: '/llms.txt' }).click();
  await expect(page).toHaveURL(/\/llms\.txt$/);
  expect(await page.locator('body').textContent()).toContain('# @microphi/flux');
});

test('the agents page runs under the CSP with no console errors', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') {
      errors.push(message.text());
    }
  });
  await page.goto('/agents');
  await expect(page.locator('site-agents dd.total')).toHaveText(String(catalog.errors.length));
  expect(errors.filter((error) => !error.includes('favicon'))).toEqual([]);
});
