import { Page, Route, expect, test } from '@playwright/test';
import { MOVED, PAGES } from '../scripts/pages.mjs';

/**
 * The prerendered production build (npm run build:ssg, served by vite
 * preview): the page paints from Declarative Shadow DOM before any script
 * runs, and the client adopts that markup (enableHydration in main.ts)
 * instead of re-creating it. site.spec.ts runs against this build too.
 * Run with: npm run e2e:ssg
 */

interface Probe {
  /** elements captured before the client script ran */
  before: Record<string, Element | null>;
  /** the hero heading's opacity on every animation frame */
  opacity: number[];
}

declare global {
  interface Window {
    probe: Probe;
  }
}

/** elements to compare before and after the takeover, as selectors through each shadow root */
const PICKS: Record<string, string[]> = {
  heading: ['flux-site', 'site-home', 'site-hero', 'h1'],
  firstTask: ['flux-site', 'site-home', 'flux-tasks', 'task-item'],
  firstTaskTitle: ['flux-site', 'site-home', 'flux-tasks', 'task-item', '.title'],
  chartRow: ['flux-site', 'site-home', 'size-chart', 'li'],
  composer: ['flux-site', 'site-home', 'flux-tasks', 'task-composer', 'input'],
};

/** records, before the client runs, the elements to compare and the heading's opacity per frame */
async function installProbe(page: Page) {
  await page.addInitScript((picks: Record<string, string[]>) => {
    // the page's CSP forbids eval, so this helper is repeated in compareProbe
    const find = (selectors: string[]): Element | null => {
      let scope: ParentNode = document;
      let found: Element | null = null;
      for (const selector of selectors) {
        found = scope.querySelector(selector);
        if (!found) {
          return null;
        }
        scope = found.shadowRoot ?? found;
      }
      return found;
    };

    window.probe = { before: {}, opacity: [] };

    // module scripts run after the document is parsed, i.e. after 'interactive'
    document.addEventListener('readystatechange', () => {
      if (document.readyState === 'interactive') {
        for (const [name, selectors] of Object.entries(picks)) {
          window.probe.before[name] = find(selectors);
        }
      }
    });

    const sample = () => {
      const heading = find(picks['heading']);
      if (heading) {
        window.probe.opacity.push(Number(getComputedStyle(heading).opacity));
      }
      if (window.probe.opacity.length < 300) {
        requestAnimationFrame(sample);
      }
    };
    requestAnimationFrame(sample);
  }, PICKS);
}

/** for each picked element: is it the very node the server rendered? */
function compareProbe(page: Page): Promise<Record<string, boolean>> {
  return page.evaluate((picks: Record<string, string[]>) => {
    const find = (selectors: string[]): Element | null => {
      let scope: ParentNode = document;
      let found: Element | null = null;
      for (const selector of selectors) {
        found = scope.querySelector(selector);
        if (!found) {
          return null;
        }
        scope = found.shadowRoot ?? found;
      }
      return found;
    };
    return Object.fromEntries(Object.entries(picks).map(([name, selectors]) => {
      const before = window.probe.before[name];
      return [name, !!before && before === find(selectors)];
    }));
  }, PICKS);
}

/** holds the client bundle until `release()`: the page shows only the prerendered markup meanwhile */
async function holdClient(page: Page): Promise<() => void> {
  let release!: () => void;
  const released = new Promise<void>((resolve) => release = resolve);
  await page.route(/\/assets\/main-.*\.js$/, async (route: Route) => {
    await released;
    await route.continue();
  });
  return release;
}

const hydrated = (page: Page) => expect(page.locator('flux-site')).toHaveAttribute('fx-id', /.+/);

test('paints the whole site with JavaScript disabled', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto('/');

  // CSS locators pierce the declarative shadow roots like any open root
  await expect(page.locator('site-hero h1')).toContainText('Streams in. Elements out.');
  await expect(page.locator('site-hero .facts li')).toHaveCount(3);
  await expect(page.locator('size-chart li')).toHaveCount(10);
  await expect(page.locator('bench-panel li.flux')).toHaveCount(1);
  await expect(page.locator('task-item')).toHaveCount(4);
  await expect(page.locator('dependency-demo h2')).toHaveText('Dependency tracking');
  // no script ran: the client never assigned an fx-id
  await expect(page.locator('flux-site')).not.toHaveAttribute('fx-id', /.+/);

  await context.close();
});

test('the client adopts the prerendered nodes instead of re-creating them', async ({ page }) => {
  const messages: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error' || message.type() === 'warning') {
      messages.push(message.text());
    }
  });
  page.on('pageerror', (error) => messages.push(error.message));

  await installProbe(page);
  await page.goto('/');
  await hydrated(page);

  expect(await compareProbe(page)).toEqual({ heading: true, firstTask: true, firstTaskTitle: true, chartRow: true, composer: true });
  // no FLUX017 (a component rendered again instead of hydrated), nor anything else
  expect(messages).toEqual([]);
});

test('the hero entrance animation does not replay when the client takes over', async ({ page }) => {
  await installProbe(page);
  const release = await holdClient(page);
  // 'load' waits for the held script
  await page.goto('/', { waitUntil: 'commit' });

  // let the prerendered heading fade part of the way in, then start the client
  await page.waitForFunction(() => window.probe.opacity.some((value) => value > 0.3));
  release();
  await hydrated(page);
  await page.waitForFunction(() => window.probe.opacity.at(-1) === 1);

  const opacity = await page.evaluate(() => window.probe.opacity);
  const drops = opacity.filter((value, i) => i > 0 && value < opacity[i - 1] - 0.01);
  expect(drops).toEqual([]);
});

test('focus survives the takeover', async ({ page }) => {
  const release = await holdClient(page);
  await page.goto('/', { waitUntil: 'commit' });

  const composer = page.locator('task-composer input');
  await composer.focus();
  release();
  await hydrated(page);

  await expect(composer).toBeFocused();
  await page.keyboard.type('typed after');
  await expect(page.locator('task-composer button.primary')).toBeEnabled();
  await page.keyboard.press('Enter');
  await expect(page.locator('task-item .title').first()).toHaveText('typed after');
});

test('the task board works after the takeover', async ({ page }) => {
  await page.goto('/');
  await hydrated(page);

  await expect(page.locator('task-item')).toHaveCount(4);
  await page.locator('task-composer input').fill('Prerendered and alive');
  await page.locator('task-composer button.primary').click();
  await expect(page.locator('task-item')).toHaveCount(5);
  await expect(page.locator('task-item .title').first()).toHaveText('Prerendered and alive');
});

test('state stored in the browser replaces the prerendered defaults', async ({ page }) => {
  await page.goto('/');
  await hydrated(page);
  await page.locator('task-item button[aria-label="Delete"]').first().click();
  await expect(page.locator('task-item')).toHaveCount(3);

  // the server markup still has 4 rows; the client keeps the 3 stored ones
  await page.reload();
  await hydrated(page);
  await expect(page.locator('task-item')).toHaveCount(3);
});

// every page the prerender writes (scripts/pages.mjs), at the URL CloudFront serves it from
for (const { path, title, noindex } of PAGES.filter((page) => page.path !== '/404')) {
  test(`${path} is prerendered with its own head and hydrates cleanly`, async ({ browser, page }) => {
    const context = await browser.newContext({ javaScriptEnabled: false });
    const plain = await context.newPage();
    await plain.goto(path);
    await expect(plain).toHaveTitle(title);
    await expect(plain.locator('link[rel="canonical"]')).toHaveAttribute('href', `https://www.microphi.io${path}`);
    // the routed page itself is in the markup, not just the shell
    await expect(plain.locator('router-outlet > *')).toHaveCount(1);
    expect(noindex).toBeFalsy();
    await context.close();

    const messages: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'error' || message.type() === 'warning') {
        messages.push(message.text());
      }
    });
    page.on('pageerror', (error) => messages.push(error.message));
    await page.goto(path);
    await hydrated(page);
    expect(messages).toEqual([]);
  });
}

test('an unknown path answers the prerendered 404 page with a 404 status', async ({ page }) => {
  const response = await page.goto('/no/such/page');
  expect(response?.status()).toBe(404);
  await expect(page).toHaveTitle('Not found — flux');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex');
  await expect(page.locator('site-not-found h2')).toHaveText('Nothing routes here');
});

// pages that moved still answer at their old address, and send visitors and crawlers on
for (const { from, to } of MOVED) {
  test(`${from} moved to ${to}`, async ({ browser, page }) => {
    const context = await browser.newContext({ javaScriptEnabled: false });
    const plain = await context.newPage();
    const response = await plain.request.get(from);
    expect(response.status()).toBe(200);
    const html = await response.text();
    expect(html).toContain(`<meta http-equiv="refresh" content="0; url=${to}">`);
    expect(html).toContain(`<link rel="canonical" href="https://www.microphi.io${to}">`);
    await context.close();

    await page.goto(from);
    await expect(page).toHaveURL(new RegExp(`${to}$`));
    await hydrated(page);
    await expect(page.locator('router-outlet > *')).toHaveCount(1);
  });
}
