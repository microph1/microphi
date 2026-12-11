import { Locator, Page, expect, test } from '@playwright/test';

/**
 * The "Dependency tracking" panel: every 2 seconds a timer assigns a new
 * `items` list and pushes onto `log` in place. Bindings follow what they read,
 * through getters and methods too; the in-place push needs markForCheck.
 * Playwright's clock drives the timer, so no test waits in real time.
 */

const TICK = 2_000;

/** the "shows" and "should be" cells of the row whose first cell contains `binding` */
function row(page: Page, binding: string): { shows: Locator; shouldBe: Locator } {
  // CSS locators pierce the open shadow roots of flux-tasks and dependency-demo
  const cells = page.locator('dependency-demo tr', { hasText: binding }).locator('td');
  return { shows: cells.nth(1), shouldBe: cells.nth(2) };
}

async function expectInSync(page: Page, binding: string, value: string) {
  const { shows, shouldBe } = row(page, binding);
  await expect(shouldBe).toHaveText(value);
  await expect(shows).toHaveText(value);
}

test.beforeEach(async ({ page }) => {
  await page.clock.install();
  // paused: an installed clock still follows real time, and a slow load would tick the timer before the first check
  await page.clock.pauseAt(Date.now() + 1_000);
  await page.goto('/');
  await expect(page.locator('dependency-demo h2')).toHaveText('Dependency tracking');
});

test('starts with every binding in sync', async ({ page }) => {
  await expectInSync(page, 'items.length', '3');
  await expectInSync(page, 'even.length', '1');
  await expectInSync(page, 'countOdd()', '2');
  await expectInSync(page, 'log.length', '0');
});

test('getter and method bindings follow the assignment of what they read', async ({ page }) => {
  await page.clock.runFor(TICK * 2);

  await expectInSync(page, 'items.length', '5');
  await expectInSync(page, 'even.length', '2');
  await expectInSync(page, 'countOdd()', '3');
});

test('a list mutated in place stays stale until markForCheck', async ({ page }) => {
  await page.clock.runFor(TICK * 2);

  const log = row(page, 'log.length');
  await expect(log.shouldBe).toHaveText('2');
  await expect(log.shows).toHaveText('0');

  await page.locator('dependency-demo button', { hasText: 'markForCheck(this)' }).click();
  await expect(log.shows).toHaveText('2');

  await page.clock.runFor(TICK);
  await expect(log.shouldBe).toHaveText('3');
  await expect(log.shows).toHaveText('2');
});
