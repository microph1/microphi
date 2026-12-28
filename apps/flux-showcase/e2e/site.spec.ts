import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

/**
 * The developer site around the demo: the hero quotes the measured numbers, the
 * chart sorts by the selected compression, and the custom-elements readout
 * finds the flux elements on the page. CSS locators pierce the open shadow
 * roots of every flux component.
 */

interface Sizes { raw: number; gzip: number; brotli: number }
interface Footprint { name: string; js: Sizes }

const footprints: { frameworks: Footprint[] } = JSON.parse(
  readFileSync(new URL('../src/data/footprints.json', import.meta.url), 'utf8'),
);
const updates: { scenarios: Record<string, { frameworks: { name: string; taskMicrosPerUpdate: { median: number } }[] }> } = JSON.parse(
  readFileSync(new URL('../src/data/updates.json', import.meta.url), 'utf8'),
);
const kb = (bytes: number) => (bytes / 1024).toFixed(1);
const size = (name: string, metric: keyof Sizes) => footprints.frameworks.find((framework) => framework.name === name)!.js[metric];
const sortedBy = (metric: keyof Sizes) => [...footprints.frameworks].sort((a, b) => a.js[metric] - b.js[metric]).map((framework) => framework.name);

test.beforeEach(async ({ page }) => {
  await page.goto('/');
});

test('the hero qualifies every number with its comparator', async ({ page }) => {
  const ratio = (size('Angular', 'gzip') / size('flux', 'gzip')).toFixed(1);
  await expect(page.locator('site-hero h1')).toContainText('Streams in. Elements out.');
  await expect(page.locator('site-hero .tagline')).toContainText('built around RxJS');

  const sizeFact = page.locator('site-hero .facts a[href="#size"]');
  await expect(sizeFact).toContainText(`${ratio}× smaller than Angular`);
  await expect(sizeFact).toContainText(`${kb(size('flux', 'gzip'))} KB vs ${kb(size('Angular', 'gzip'))} KB gzipped`);
  await expect(sizeFact).toContainText(`React: ${kb(size('React', 'gzip'))} KB`);

  const cpu = (name: string) => updates.scenarios.ticks.frameworks.find((framework) => framework.name === name)!.taskMicrosPerUpdate.median;
  const cpuRatio = Math.min(cpu('React') / cpu('flux'), cpu('Vue') / cpu('flux')).toFixed(1);
  const cpuFact = page.locator('site-hero .facts a[href="#updates"]');
  await expect(cpuFact).toContainText(`React and Vue use ${cpuRatio}× the CPU`);
  // the case flux loses is said next to the one it wins
  await expect(cpuFact).toContainText('Angular is faster than flux');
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

test('the updates chart shows the measured CPU per scenario, sorted, with honest verdicts', async ({ page }) => {
  const panel = page.locator('site-home #updates bench-panel');
  const cpu = (scenario: string, name: string) => updates.scenarios[scenario].frameworks.find((framework) => framework.name === name)!.taskMicrosPerUpdate.median;
  const shown = (micros: number) => (micros >= 1000 ? `${(micros / 1000).toFixed(2)} ms` : `${Math.round(micros)} µs`);
  const names = () => panel.locator('ol > li').evaluateAll((rows) => rows.map((row) => row.querySelector('.name')!.firstChild!.textContent!.trim()));
  const sorted = (scenario: string) => [...updates.scenarios[scenario].frameworks].sort((a, b) => a.taskMicrosPerUpdate.median - b.taskMicrosPerUpdate.median).map((framework) => framework.name);

  await expect(panel.locator('li.flux .value')).toContainText(shown(cpu('counter', 'flux')));
  expect(await names()).toEqual(sorted('counter'));

  await panel.locator('.views button', { hasText: '1000 rows, click' }).click();
  await expect(panel.locator('.views button.active')).toHaveAttribute('aria-pressed', 'true');
  await expect(panel.locator('li.flux .value')).toContainText(shown(cpu('rows', 'flux')));
  expect(await names()).toEqual(sorted('rows'));
  // the verdict follows the data: within 10% is on par, beyond it says who spends more
  const angular = panel.locator('.verdict li', { hasText: 'Angular' });
  const ratio = cpu('rows', 'flux') / cpu('rows', 'Angular');
  await expect(angular).toContainText(ratio > 1.1 ? 'more CPU than Angular' : ratio < 1 / 1.1 ? 'less CPU than Angular' : 'on par with Angular');

  await panel.locator('.views button', { hasText: '1000 rows, timer' }).click();
  await expect(panel.locator('.verdict li', { hasText: 'React' }).locator('b')).toHaveText(`${(cpu('ticks', 'React') / cpu('ticks', 'flux')).toFixed(1)}×`);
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

  test('a link scrolls to its section and updates the hash', async ({ page }) => {
    await page.locator('site-home .pillars a', { hasText: 'Compare nine frameworks' }).click();
    await expect.poll(() => inView(page, 'size')).toBe(true);
    expect(new URL(page.url()).hash).toBe('#size');
  });

  test('a link inside a nested component works too', async ({ page }) => {
    await page.locator('site-hero .facts a', { hasText: 'smaller than Angular' }).click();
    await expect.poll(() => inView(page, 'size')).toBe(true);
    expect(new URL(page.url()).hash).toBe('#size');
  });

  test('opening the page with a hash lands on the section', async ({ page }) => {
    await page.goto('/#features');
    await expect.poll(() => inView(page, 'features')).toBe(true);
  });
});

test.describe('navigation', () => {

  test('the top bar names the areas of the site, with Docs leading to the docs', async ({ page }) => {
    const links = page.locator('flux-site nav.top .links a');
    await expect(links).toHaveText(['Docs', 'Ecosystem', 'Playground', 'Agents', 'GitHub']);

    await page.locator('flux-site nav.top a', { hasText: 'Docs' }).click();
    await expect(page.locator('site-doc h1')).toHaveText('Introduction');
    await expect(page.locator('flux-site nav.top a.active')).toHaveText('Docs');
    await expect(page.locator('docs-shell a.active')).toHaveText('Introduction');
  });

  test('on a phone the top bar folds into a menu', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const docs = page.locator('flux-site nav.top .links a', { hasText: 'Docs' });
    await expect(docs).toBeHidden();

    await page.locator('flux-site nav.top button.menu').click();
    await expect(page.locator('flux-site nav.top button.menu')).toHaveAttribute('aria-expanded', 'true');
    await docs.click();
    await expect(page.locator('site-doc h1')).toHaveText('Introduction');
    // the menu closes once the route changed
    await expect(docs).toBeHidden();
  });

  test('the docs pager follows the sidebar', async ({ page }) => {
    await page.goto('/docs/quick-start');
    await expect(page.locator('site-doc .pager .previous')).toContainText('Introduction');
    await page.locator('site-doc .pager .next').click();
    await expect(page.locator('site-doc h1')).toHaveText('Components');
    expect(new URL(page.url()).pathname).toBe('/docs/components');
  });
});

test('analytics stay off outside the live origins', async ({ page }) => {
  const requests: string[] = [];
  page.on('request', (request) => requests.push(request.url()));
  await page.goto('/playground');
  await page.waitForTimeout(500);
  expect(requests.filter((url) => url.includes('count.ly'))).toEqual([]);
});
