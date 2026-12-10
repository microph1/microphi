import { expect, test } from '@playwright/test';

/**
 * The prerendered build (npm run build:ssg, served by vite preview): the page
 * paints from Declarative Shadow DOM before any script runs, and the client
 * mounts over that markup without duplicating it or leaving a blank frame.
 * Run with: npm run e2e:ssg
 */

test('paints the components with JavaScript disabled', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto('/');

  // CSS locators pierce the declarative shadow roots like any open root
  await expect(page.locator('task-item')).toHaveCount(4);
  await expect(page.locator('task-item .title').first()).toHaveText('Double-click a task to rename it');
  await expect(page.locator('dependency-demo h2')).toHaveText('Dependency tracking');
  // no script ran: the client never assigned an fx-id
  await expect(page.locator('flux-tasks')).not.toHaveAttribute('fx-id', /.+/);

  await context.close();
});

test('the client takes over without duplicating the markup', async ({ page }) => {
  await page.goto('/');

  await expect(page.locator('flux-tasks')).toHaveAttribute('fx-id', /.+/);
  await expect(page.locator('task-item')).toHaveCount(4);
  await expect(page.locator('flux-tasks task-composer')).toHaveCount(1);

  // and it is live
  await page.locator('task-composer input').fill('Prerendered and alive');
  await page.locator('task-composer button.primary').click();
  await expect(page.locator('task-item')).toHaveCount(5);
  await expect(page.locator('task-item .title').first()).toHaveText('Prerendered and alive');
});

test('no frame shows the components empty', async ({ page }) => {
  await page.addInitScript(() => {
    const samples: number[] = [];
    (window as unknown as { samples: number[] }).samples = samples;
    const sample = () => {
      const items = document.querySelector('flux-tasks')?.shadowRoot?.querySelectorAll('task-item').length ?? -1;
      samples.push(items);
      if (samples.length < 30) {
        requestAnimationFrame(sample);
      }
    };
    requestAnimationFrame(sample);
  });
  await page.goto('/');
  await page.waitForFunction(() => (window as unknown as { samples: number[] }).samples.length >= 30);

  const samples = await page.evaluate(() => (window as unknown as { samples: number[] }).samples);
  expect(samples.every((count) => count === 4)).toBe(true);
});

test('state stored in the browser replaces the prerendered defaults', async ({ page }) => {
  await page.goto('/');
  await page.locator('task-item button[aria-label="Delete"]').first().click();
  await expect(page.locator('task-item')).toHaveCount(3);

  // the server markup still has 4 rows; the client renders the stored 3
  await page.reload();
  await expect(page.locator('flux-tasks')).toHaveAttribute('fx-id', /.+/);
  await expect(page.locator('task-item')).toHaveCount(3);
});
