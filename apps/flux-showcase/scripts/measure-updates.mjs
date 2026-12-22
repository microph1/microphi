#!/usr/bin/env node
/**
 * Measures what an update costs in each sample's production build (see
 * frameworks.mjs), driven in headless Chromium, and writes
 * src/data/updates.json.
 *
 *   node scripts/measure-updates.mjs <samples directory> [--scenario counter|rows|ticks] [--runs 7] [--clicks 500]
 *
 * Each sample must already be built (`npm run build`; prepare-samples.mjs
 * writes them). Three scenarios:
 *
 * - counter: the starter apps. 100 warm-up clicks, then --clicks real mouse
 *   clicks (CDP Input.dispatchMouseEvent through Playwright), 25 ms apart.
 *   One binding changes per click: the fixed cost of an update.
 * - rows: a count and 1000 rows in one component; each click changes the
 *   count and one row. How the update path scales with what a component
 *   shows.
 * - ticks: the same app; one click starts 1000 setTimeout callbacks that
 *   change only the count. An update that does not come from a template
 *   event handler.
 *
 * One run, in a fresh browser context: load, warm up, read the renderer's
 * main-thread CPU from CDP Performance.getMetrics (thread ticks), drive the
 * updates, wait until the count shows the last one and two frames have
 * rendered, read again: TaskDuration, everything the main thread did
 * (event dispatch, the framework, style, layout, paint). Not ScriptDuration:
 * it leaves out microtasks, where Vue, React and flux run their updates.
 * Then 3 s with nothing to do, for idle CPU. Runs are
 * interleaved across samples, so a slow spell hits every framework alike.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { dirname, extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { installedVersion, machine, samplesFromArgs, summary } from './frameworks.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');

const { root, samples, rowsSamples, flags } = samplesFromArgs('measure-updates.mjs <samples directory> [--scenario counter|rows|ticks] [--runs N] [--clicks N] [sample dirs...]');
const RUNS = Number(flags.runs ?? 7);
const CLICKS = Number(flags.clicks ?? 500);
// one click per frame or so, like a person and unlike a script: clicking faster
// makes every hit test force the layout a synchronous update left dirty
const CLICK_GAP_MS = 25;
const WARMUP = 100;
// the rows samples' #ticks button makes this many updates (samples/rows)
const TICKS = 1000;
const IDLE_MS = 3000;

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.png': 'image/png',
};

/** dist/ of a Vite sample, dist/<project>/browser of an Angular one */
function distOf(sampleDir) {
  const angular = join(sampleDir, 'dist', 'angular', 'browser');
  return existsSync(angular) ? angular : join(sampleDir, 'dist');
}

function serve(dir) {
  const server = createServer((req, res) => {
    const path = normalize(decodeURIComponent(new URL(req.url, 'http://localhost').pathname));
    const file = join(dir, path === '/' ? 'index.html' : path);
    try {
      const body = readFileSync(file);
      res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' });
      res.end(body);
    } catch {
      res.writeHead(404).end();
    }
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)));
}

const COUNT = /count is (\d+)/i;

async function readCount(page) {
  const text = await page.locator('text=/count is \\d+/i').first().textContent();
  return Number(text.match(COUNT)[1]);
}

async function metrics(cdp) {
  const { metrics: list } = await cdp.send('Performance.getMetrics');
  return Object.fromEntries(list.map(({ name, value }) => [name, value]));
}

const delta = (after, before, name) => (after[name] - before[name]) * 1000;

/** what one run does, per scenario: the button it drives and how many updates that makes */
const DRIVERS = {
  counter: { button: 'button', updates: () => CLICKS, clicks: () => CLICKS, warmup: WARMUP, firstLook: 0 },
  rows: { button: '#increment', updates: () => CLICKS, clicks: () => CLICKS, warmup: WARMUP, firstLook: 0 },
  // setTimeout chains clamp to 4 ms: 1000 ticks take over 4 s
  ticks: { button: '#ticks', updates: () => TICKS, clicks: () => 1, warmup: 1, firstLook: 4000 },
};

async function waitForCount(page, expected, firstLook = 0) {
  // polling runs in the page too: look late when the end is known to be far off
  await page.waitForTimeout(firstLook);
  const deadline = Date.now() + 60_000;
  while ((await readCount(page)) < expected) {
    if (Date.now() > deadline) {
      throw new Error(`count never reached ${expected}`);
    }
    await page.waitForTimeout(250);
  }
}

/** row i was incremented once per 1000 clicks, plus once if the remainder reached it */
async function verifyRows(page, clicks) {
  for (const id of [0, 999]) {
    const expected = `row ${id}: ${Math.floor(clicks / 1000) + (id < clicks % 1000 ? 1 : 0)}`;
    const text = (await page.locator('li').nth(id).textContent()).replace(/\s+/g, ' ').trim();
    if (text !== expected) {
      throw new Error(`row ${id} shows "${text}", expected "${expected}"`);
    }
  }
}

async function run(browser, url, scenario) {
  const driver = DRIVERS[scenario];
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(url, { waitUntil: 'load' });

  const buttons = page.locator(driver.button);
  await buttons.first().waitFor();
  if ((await buttons.count()) !== 1) {
    throw new Error(`${url}: expected one ${driver.button}, found ${await buttons.count()}`);
  }
  await page.waitForTimeout(300);
  const box = await buttons.first().boundingBox();
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  const updates = driver.updates();
  const perClick = updates / driver.clicks();

  const cdp = await context.newCDPSession(page);
  await cdp.send('Performance.enable', { timeDomain: 'threadTicks' });

  for (let i = 0; i < driver.warmup; i++) {
    await page.mouse.click(x, y);
    await page.waitForTimeout(CLICK_GAP_MS);
  }
  await waitForCount(page, driver.warmup * perClick, driver.firstLook);
  // settle: a zoneless or scheduled framework may still owe the last frame
  await page.waitForTimeout(300);
  const start = await readCount(page);

  const before = await metrics(cdp);
  const started = performance.now();
  for (let i = 0; i < driver.clicks(); i++) {
    await page.mouse.click(x, y);
    await page.waitForTimeout(CLICK_GAP_MS);
  }
  await waitForCount(page, start + updates, driver.firstLook);
  // the last update is applied; let the frames it scheduled render
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  const wall = performance.now() - started;
  const after = await metrics(cdp);

  const counted = (await readCount(page)) - start;
  if (counted !== updates) {
    throw new Error(`${url}: expected ${updates} updates, counted ${counted}`);
  }
  if (scenario === 'rows') {
    await verifyRows(page, start + updates);
  }

  await page.waitForTimeout(200);
  const idleBefore = await metrics(cdp);
  await page.waitForTimeout(IDLE_MS);
  const idleAfter = await metrics(cdp);

  await context.close();
  if (errors.length) {
    throw new Error(`${url}: ${errors.join('; ')}`);
  }

  return {
    updates,
    taskMs: delta(after, before, 'TaskDuration'),
    wallMs: wall,
    idleTaskMs: delta(idleAfter, idleBefore, 'TaskDuration'),
  };
}

const SCENARIOS = {
  counter: {
    samples,
    app: 'The Vite starter counter app (the default `ng new` app with a counter button for Angular); each click increments the count',
  },
  rows: {
    samples: rowsSamples,
    app: 'A count and a list of 1000 rows in one component (scripts/samples/rows); each click increments the count and one row',
  },
  ticks: {
    samples: rowsSamples,
    app: 'The same count and 1000 rows; one click starts 1000 setTimeout callbacks, each incrementing only the count',
  },
};
const scenarios = flags.scenario ? [flags.scenario] : Object.keys(SCENARIOS);

const target = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'data', 'updates.json');
const previous = existsSync(target) ? JSON.parse(readFileSync(target, 'utf8')) : { scenarios: {} };

const before = machine();
const browser = await chromium.launch();
const browserVersion = browser.version();
// per update, in µs (wall in ms)
const perUpdate = (runs, key, scale) => runs.map((result) => (result[key] * scale) / result.updates);
const measured = {};

try {
  for (const scenario of scenarios) {
    const { samples: list, app } = SCENARIOS[scenario];
    const servers = new Map();
    for (const sample of list) {
      servers.set(sample.dir, await serve(distOf(join(root, sample.dir))));
    }
    const results = new Map(list.map((sample) => [sample.dir, []]));

    try {
      for (let i = 1; i <= RUNS; i++) {
        for (const sample of list) {
          const { port } = servers.get(sample.dir).address();
          const result = await run(browser, `http://127.0.0.1:${port}/`, scenario);
          results.get(sample.dir).push(result);
          console.log(`${scenario} run ${i}/${RUNS} ${sample.name.padEnd(17)} task ${result.taskMs.toFixed(1)} ms  wall ${result.wallMs.toFixed(0)} ms  idle ${result.idleTaskMs.toFixed(2)} ms`);
        }
      }
    } finally {
      for (const server of servers.values()) {
        server.close();
      }
    }

    const frameworks = list.map((sample) => {
      const runs = results.get(sample.dir);
      const pick = (key, transform = (value) => value) => runs.map((result) => transform(result[key]));
      return {
        name: sample.name,
        version: installedVersion(join(root, sample.dir), sample.package),
        ...(sample.note ? { note: sample.note } : {}),
        taskMicrosPerUpdate: summary(perUpdate(runs, 'taskMs', 1000)),
        wallMsPerUpdate: summary(perUpdate(runs, 'wallMs', 1), 3),
        idleTaskMsPer3s: summary(pick('idleTaskMs'), 2),
        samples: runs.map((result) => Object.fromEntries(Object.entries(result).map(([key, value]) => [key, Number(value.toFixed(3))]))),
      };
    });

    measured[scenario] = { app, frameworks };
    for (const framework of frameworks) {
      const { taskMicrosPerUpdate: task } = framework;
      console.log(`${scenario} ${framework.name.padEnd(17)} task ${String(task.median).padStart(7)} µs/update (${task.min}-${task.max})  idle ${framework.idleTaskMsPer3s.median} ms/3 s`);
    }
  }
} finally {
  await browser.close().catch(() => undefined);
}

const result = {
  measuredAt: new Date().toISOString().slice(0, 10),
  method: `${RUNS} runs per framework and scenario, interleaved, each in a fresh headless Chromium context. counter and rows: ${WARMUP} warm-up clicks, then ${CLICKS} real mouse clicks ${CLICK_GAP_MS} ms apart; ticks: one warm-up round, then one click starting ${TICKS} timer updates. Main-thread CPU from CDP Performance.getMetrics (thread ticks) from before the first click to the second frame after the last update, divided by the number of updates; then ${IDLE_MS / 1000} s idle. Medians, min and max across runs`,
  script: 'apps/flux-showcase/scripts/measure-updates.mjs',
  clicks: CLICKS,
  runs: RUNS,
  browser: `Chromium ${browserVersion} (Playwright, headless)`,
  machine: { ...before, loadAverageAfter: machine().loadAverage },
  scenarios: { ...previous.scenarios, ...measured },
};

mkdirSync(dirname(target), { recursive: true });
writeFileSync(target, `${JSON.stringify(result, null, 2)}\n`);
console.log(`\nwritten to ${target}`);
