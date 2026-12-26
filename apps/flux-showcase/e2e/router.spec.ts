import { Page, expect, test } from '@playwright/test';

/**
 * The site's routes: `/` (the sections), the docs (lazy, in the docs frame),
 * `/router` and `/router/:name` (a lazy page), the moved pages and `**`. CSS
 * locators pierce the open shadow roots.
 */

const inView = (page: Page, selector: string) =>
  page.locator(selector).evaluate((element) => {
    const top = element.getBoundingClientRect().top;
    return top >= 0 && top < window.innerHeight / 2;
  });

const routerPageDefined = (page: Page) => page.evaluate(() => customElements.get('site-router') !== undefined);

test('the router page is loaded on first visit, from the docs sidebar, without reloading', async ({ page }) => {
  await page.goto('/docs');
  await expect(page.locator('site-doc h1')).toHaveText('Introduction');
  expect(await routerPageDefined(page)).toBe(false);
  await page.evaluate(() => (window as unknown as { marker: boolean }).marker = true);

  const chunk = page.waitForRequest((request) => /site-router\.component/.test(request.url()));
  await page.locator('site-doc docs-shell a', { hasText: 'Routing' }).click();
  await chunk;

  await expect(page.locator('site-router h1')).toHaveText('Routing');
  await expect(page.locator('site-router .tagline')).toHaveText('A router that sees into shadow roots');
  expect(new URL(page.url()).pathname).toBe('/router');
  expect(await routerPageDefined(page)).toBe(true);
  await expect(page.locator('site-doc')).toHaveCount(0);
  await expect(page.locator('flux-site nav.top a.active')).toHaveText('Docs');
  await expect(page.locator('site-router docs-shell a.active')).toHaveText('Routing');
  // a client-side navigation: the page was not reloaded
  expect(await page.evaluate(() => (window as unknown as { marker?: boolean }).marker)).toBe(true);
});

test('params and query arrive as inputs; the same route keeps its instance', async ({ page }) => {
  await page.goto('/router');
  await expect(page.locator('site-router dd.name')).toHaveText('(none)');

  await page.locator('site-router a#to-ada').click();
  await expect(page.locator('site-router dd.name')).toHaveText('ada');
  await expect(page.locator('site-router dd.from')).toHaveText('(none)');
  const changes = Number(await page.locator('site-router dd.changes').textContent());

  await page.locator('site-router a#to-grace').click();
  await expect(page.locator('site-router dd.name')).toHaveText('grace');
  await expect(page.locator('site-router dd.from')).toHaveText('nav');
  // fxOnChanges on the same instance: the counter went on
  await expect(page.locator('site-router dd.changes')).toHaveText(String(changes + 1));
  expect(new URL(page.url()).search).toBe('?from=nav');
});

test('back and forward move between routes', async ({ page }) => {
  await page.goto('/');
  await page.locator('flux-site nav.top a', { hasText: 'Docs' }).click();
  await expect(page.locator('site-doc h1')).toHaveText('Introduction');
  await page.locator('site-doc docs-shell a', { hasText: 'Routing' }).click();
  await expect(page.locator('site-router')).toHaveCount(1);
  await page.locator('site-router a#to-ada').click();
  await expect(page.locator('site-router dd.name')).toHaveText('ada');

  await page.goBack();
  await expect(page.locator('site-router dd.name')).toHaveText('(none)');
  await page.goBack();
  await expect(page.locator('site-doc h1')).toHaveText('Introduction');
  await page.goBack();
  await expect(page.locator('site-home site-hero')).toBeVisible();
  await expect(page.locator('site-router')).toHaveCount(0);

  await page.goForward();
  await page.goForward();
  await expect(page.locator('site-router')).toHaveCount(1);
});

test('a deep link renders its route on load', async ({ page }) => {
  await page.goto('/router/linus?from=link');
  await expect(page.locator('site-router dd.name')).toHaveText('linus');
  await expect(page.locator('site-router dd.from')).toHaveText('link');
});

test('an unknown path shows the not-found route', async ({ page }) => {
  await page.goto('/no/such/page');
  await expect(page.locator('site-not-found h2')).toHaveText('Nothing routes here');
  await page.locator('site-not-found a', { hasText: 'Back home' }).click();
  await expect(page.locator('site-home site-hero')).toBeVisible();
});

test('a link to a section of another page lands on that section once it renders', async ({ page }) => {
  await page.goto('/router');
  await page.locator('site-router a#to-demo').click();
  await expect.poll(() => inView(page, 'site-home #demo')).toBe(true);
  expect(new URL(page.url()).pathname + new URL(page.url()).hash).toBe('/#demo');
});

test.describe('pages that moved keep their old address', () => {
  for (const [from, to, heading] of [
    ['/stack', '/ecosystem', 'flux is one part of microphi'],
    ['/stack/di', '/ecosystem/di', '@microphi/di'],
    ['/guides/ssr', '/docs/ssr', 'Prerendering and hydration'],
    ['/guides/this-site', '/docs/this-site', 'How this site is built'],
  ]) {
    test(`${from} → ${to}`, async ({ page }) => {
      await page.goto(from);
      await expect(page.locator('router-outlet > * h1')).toHaveText(heading);
      expect(new URL(page.url()).pathname).toBe(to);
    });
  }

  test('a section of a moved page is kept', async ({ page }) => {
    await page.goto('/stack#server');
    await expect.poll(() => inView(page, 'site-ecosystem #server')).toBe(true);
    expect(new URL(page.url()).pathname + new URL(page.url()).hash).toBe('/ecosystem#server');
  });
});

test('runs under its CSP with no console errors across routes', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') {
      errors.push(message.text());
    }
  });
  await page.goto('/router/ada');
  await expect(page.locator('site-router dd.name')).toHaveText('ada');
  await page.locator('flux-site nav.top a.brand').click();
  await page.locator('site-home .pillars a', { hasText: 'Compare nine frameworks' }).click();
  await expect.poll(() => inView(page, 'site-home #size')).toBe(true);
  await page.locator('flux-site nav.top a', { hasText: 'Ecosystem' }).click();
  await expect(page.locator('site-ecosystem h1')).toHaveText('flux is one part of microphi');
  expect(errors.filter((error) => !error.includes('favicon'))).toEqual([]);
});
