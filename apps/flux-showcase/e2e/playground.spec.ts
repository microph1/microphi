import { expect, test } from '@playwright/test';

/**
 * The playground compiles TypeScript in the page and runs it in a sandboxed
 * preview iframe; <task-composer> also works on a plain page outside the site.
 */

test.describe('playground', () => {
  // the first visit loads the TypeScript compiler
  test.setTimeout(60_000);

  test.beforeEach(async ({ page }) => {
    await page.goto('/playground');
    await expect(page.locator('site-playground .status')).toHaveText('ok', { timeout: 30_000 });
  });

  test('runs the default example in the preview', async ({ page }) => {
    const preview = page.frameLocator('site-playground iframe');
    await expect(preview.locator('my-counter strong')).toHaveText('3');

    await preview.locator('my-counter button', { hasText: '+' }).click();
    await expect(preview.locator('my-counter strong')).toHaveText('4');
  });

  test('switches examples', async ({ page }) => {
    await page.locator('site-playground .controls button', { hasText: 'Todo list' }).click();
    const preview = page.frameLocator('site-playground iframe');

    await preview.locator('todo-list form input').fill('Write an e2e test');
    await preview.locator('todo-list form input').press('Enter');
    await expect(preview.locator('todo-item')).toHaveCount(2);
    await expect(preview.locator('todo-list p')).toHaveText('1 left');
  });

  test('reports syntax errors with their position, and runtime errors', async ({ page }) => {
    const editor = page.locator('site-playground code-editor textarea');
    const console = page.locator('site-playground .console li');

    await editor.fill('class Broken {');
    await expect(console).toHaveText(["component.ts:1:15  '}' expected."], { timeout: 10_000 });
    await expect(page.locator('site-playground .status')).toHaveText('errors');

    await editor.fill("throw new Error('boom');");
    await expect(console).toHaveText(['Error: boom'], { timeout: 10_000 });
  });

  test('refuses imports the preview cannot provide', async ({ page }) => {
    await page.locator('site-playground code-editor textarea').fill("import { chunk } from 'lodash';\nconsole.log(chunk);");
    await expect(page.locator('site-playground .console li')).toContainText(['Cannot import "lodash"'], { timeout: 10_000 });
  });
});

test('<task-composer> works on a plain page', async ({ page }) => {
  await page.goto('/try/task-composer.html');
  await page.locator('task-composer input').fill('Hello from a plain page');
  await page.locator('task-composer input').press('Enter');
  await expect(page.locator('#log')).toHaveText('taskSubmit: "Hello from a plain page"');
});

test('the snippet points at a loadable absolute URL', async ({ page, request }) => {
  await page.goto('/#elements');
  const code = await page.locator('site-elements pre').textContent();
  const url = code!.match(/src="([^"]+)"/)![1];

  expect(url).toMatch(/^https?:\/\//);
  const response = await request.get(url);
  expect(response.ok()).toBe(true);
});
