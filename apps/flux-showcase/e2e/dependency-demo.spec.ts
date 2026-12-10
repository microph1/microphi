import { Locator, Page, expect, test } from '@playwright/test';

/**
 * The "Limitation: getters" panel: a timer assigns a new `items` list every
 * 2 seconds. The binding that names `items` follows it; a getter and a method
 * that read `items` internally stay stale until markForCheck re-checks every
 * binding. Playwright's clock drives the timer, so no test waits in real time.
 */

const TICK = 2_000;

/** the "shows" and "should be" cells of the row whose first cell contains `binding` */
function row(page: Page, binding: string): { shows: Locator; shouldBe: Locator } {
  // CSS locators pierce the open shadow roots of flux-tasks and dependency-demo
  const cells = page.locator('dependency-demo tr', { hasText: binding }).locator('td');
  return { shows: cells.nth(1), shouldBe: cells.nth(2) };
}

test.beforeEach(async ({ page }) => {
  await page.clock.install();
  await page.goto('/');
  await expect(page.locator('dependency-demo h2')).toHaveText('Limitation: getters');
});

test('starts with every binding in sync', async ({ page }) => {
  await expect(row(page, 'items.length').shows).toHaveText('3');
  await expect(row(page, 'even.length').shows).toHaveText('1');
  await expect(row(page, 'countOdd()').shows).toHaveText('2');
});

test('only the binding that names items follows its assignment', async ({ page }) => {
  await page.clock.runFor(TICK * 2);

  const items = row(page, 'items.length');
  await expect(items.shows).toHaveText('5');
  await expect(items.shouldBe).toHaveText('5');

  const getter = row(page, 'even.length');
  await expect(getter.shouldBe).toHaveText('2');
  await expect(getter.shows).toHaveText('1');

  const method = row(page, 'countOdd()');
  await expect(method.shouldBe).toHaveText('3');
  await expect(method.shows).toHaveText('2');
});

test('markForCheck brings the getter and the method up to date', async ({ page }) => {
  await page.clock.runFor(TICK * 2);
  await page.locator('dependency-demo button', { hasText: 'markForCheck(this)' }).click();

  await expect(row(page, 'even.length').shows).toHaveText('2');
  await expect(row(page, 'countOdd()').shows).toHaveText('3');
});

test('goes stale again on the next tick', async ({ page }) => {
  await page.clock.runFor(TICK * 2);
  await page.locator('dependency-demo button', { hasText: 'markForCheck(this)' }).click();
  await expect(row(page, 'even.length').shows).toHaveText('2');

  await page.clock.runFor(TICK * 2);

  await expect(row(page, 'items.length').shows).toHaveText('7');
  await expect(row(page, 'even.length').shouldBe).toHaveText('3');
  await expect(row(page, 'even.length').shows).toHaveText('2');
});
