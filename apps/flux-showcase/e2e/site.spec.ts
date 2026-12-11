import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

/**
 * The developer site around the demo: the hero quotes the measured sizes, the
 * chart sorts by the selected compression, and the custom-elements readout
 * finds the flux elements on the page. CSS locators pierce the open shadow
 * roots of every flux component.
 */

interface Sizes { raw: number; gzip: number; brotli: number }
interface Footprint { name: string; js: Sizes }

const footprints: { frameworks: Footprint[] } = JSON.parse(
  readFileSync(new URL('../src/data/footprints.json', import.meta.url), 'utf8'),
);
const kb = (bytes: number) => (bytes / 1024).toFixed(1);
const size = (name: string, metric: keyof Sizes) => footprints.frameworks.find((framework) => framework.name === name)!.js[metric];
const sortedBy = (metric: keyof Sizes) => [...footprints.frameworks].sort((a, b) => a.js[metric] - b.js[metric]).map((framework) => framework.name);

test.beforeEach(async ({ page }) => {
  await page.goto('/');
});

test('the hero quotes the measured sizes', async ({ page }) => {
  const lede = page.locator('site-hero .lede');
  await expect(lede).toContainText(`${kb(size('flux', 'gzip'))} KB gzipped`);
  await expect(lede).toContainText(`${kb(size('Angular', 'gzip'))} KB for Angular`);
  await expect(page.locator('site-hero h1')).toContainText(`${(size('Angular', 'gzip') / size('flux', 'gzip')).toFixed(1)}× lighter`);
  await expect(page.locator('site-hero .badges li.primary')).toHaveText('Native custom elements');
});

test('the chart lists every framework sorted by gzip, flux highlighted and marked native', async ({ page }) => {
  const names = page.locator('size-chart li .name');
  await expect(names).toHaveCount(footprints.frameworks.length);

  const order = await page.locator('size-chart li').evaluateAll((rows) => rows.map((row) => row.querySelector('.name')!.firstChild!.textContent!.trim()));
  expect(order).toEqual(sortedBy('gzip'));

  const flux = page.locator('size-chart li.flux');
  await expect(flux.locator('.size')).toHaveText(`${kb(size('flux', 'gzip'))} KB`);
  await expect(flux.locator('.elements')).toHaveText('native');
  await expect(page.locator('size-chart li .elements.native')).toHaveCount(2);
});

test('switching the compression re-sorts the chart and updates the sizes', async ({ page }) => {
  await page.locator('size-chart .metrics button', { hasText: 'minified' }).click();

  await expect(page.locator('size-chart li.flux .size')).toHaveText(`${kb(size('flux', 'raw'))} KB`);
  const order = await page.locator('size-chart li').evaluateAll((rows) => rows.map((row) => row.querySelector('.name')!.firstChild!.textContent!.trim()));
  expect(order).toEqual(sortedBy('raw'));
  await expect(page.locator('size-chart .verdict b').first()).toHaveText(`${(size('Angular', 'raw') / size('flux', 'raw')).toFixed(1)}×`);
});

test('the readout finds the custom elements on the page and reveals them', async ({ page }) => {
  const readout = page.locator('site-elements .readout');
  await expect(readout.locator('li', { hasText: '<flux-site>' })).toBeVisible();
  await expect(readout.locator('li', { hasText: '<task-item>' })).toBeVisible();
  expect(Number(await readout.locator('header b').textContent())).toBeGreaterThanOrEqual(10);

  await readout.locator('button.reveal').click();
  await expect(readout.locator('button.reveal')).toHaveText('Hide them');
  await expect(page.locator('site-hero')).toHaveCSS('outline-style', 'solid');

  await readout.locator('button.reveal').click();
  await expect(page.locator('site-hero')).toHaveCSS('outline-style', 'none');
});

test('the streams demo subscribes each bar while shown and unsubscribes it when removed', async ({ page }) => {
  const open = page.locator('site-streams .live strong');
  const probes = page.locator('site-streams stream-probe');
  await expect(probes).toHaveCount(2);
  await expect(open).toHaveText('2');
  await expect(probes.first()).toContainText(/tick [1-9]/);

  await page.locator('site-streams button', { hasText: 'add one' }).click();
  await expect(open).toHaveText('3');
  await expect(page.locator('site-streams button', { hasText: 'add one' })).toBeDisabled();

  const remove = page.locator('site-streams button', { hasText: 'remove one' });
  await remove.click();
  await remove.click();
  await remove.click();
  await expect(probes).toHaveCount(0);
  await expect(open).toHaveText('0');
});

test('runs under its CSP with no console errors', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') {
      errors.push(message.text());
    }
  });
  await page.reload();
  await expect(page.locator('size-chart li')).toHaveCount(footprints.frameworks.length);
  expect(errors.filter((error) => !error.includes('favicon'))).toEqual([]);
});

test.describe('in-page links (the sections live in a shadow root)', () => {

  const inView = (page: import('@playwright/test').Page, id: string) =>
    page.locator(`flux-site #${id}`).evaluate((section) => {
      const top = section.getBoundingClientRect().top;
      return top >= 0 && top < window.innerHeight / 2;
    });

  test('a nav link scrolls to its section and updates the hash', async ({ page }) => {
    await page.locator('flux-site nav a', { hasText: 'Size' }).click();
    await expect.poll(() => inView(page, 'size')).toBe(true);
    expect(new URL(page.url()).hash).toBe('#size');
  });

  test('a link inside a nested component works too', async ({ page }) => {
    await page.locator('site-hero a', { hasText: 'Live demo' }).click();
    await expect.poll(() => inView(page, 'demo')).toBe(true);
    expect(new URL(page.url()).hash).toBe('#demo');
  });

  test('opening the page with a hash lands on the section', async ({ page }) => {
    await page.goto('/#features');
    await expect.poll(() => inView(page, 'features')).toBe(true);
  });
});
