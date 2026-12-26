import type { Doc } from './docs';
import { FOOTPRINTS, footprintOf, kilobytes } from './footprints';
import { SCRIPTS, UPDATES, micros, timerCpuRatio, type Scenario } from './benchmarks';

const REPO = 'https://github.com/microph1/microphi/tree/master';

const ratio = (name: string): string => (footprintOf(name).js.gzip / footprintOf('flux').js.gzip).toFixed(1);

const sizeRows = (): [string, string][] =>
  [...FOOTPRINTS.frameworks]
    .sort((a, b) => a.js.gzip - b.js.gzip)
    .map((framework) => [
      `${framework.name} ${framework.version}`,
      `${kilobytes(framework.js.gzip)} KB gzip, ${kilobytes(framework.js.brotli)} KB brotli, ${kilobytes(framework.js.raw)} KB minified`,
    ]);

const updateRows = (scenario: Scenario): [string, string][] =>
  [...UPDATES.scenarios[scenario].frameworks]
    .sort((a, b) => a.taskMicrosPerUpdate.median - b.taskMicrosPerUpdate.median)
    .map((framework) => {
      const { median, min, max } = framework.taskMicrosPerUpdate;
      return [`${framework.name} ${framework.version}`, `${micros(median)} per update (runs: ${micros(min)} to ${micros(max)})`];
    });

/** /docs/performance: the numbers behind the home page's charts, as tables */
export const PERFORMANCE_DOC: Doc = {
  slug: 'performance',
  kicker: 'Resources',
  title: 'Performance',
  tagline: 'Size and update cost, measured against eight other frameworks',
  lead: [
    `The same small apps in nine frameworks, built for production with each one's default setup, then weighed and driven with real clicks in headless Chromium. Measured ${UPDATES.measuredAt}; every number on this page comes from the [measurement scripts](${SCRIPTS}) and the JSON they write.`,
    `The short version: the counter app ships ${ratio('Angular')}× smaller with flux than with Angular and ${ratio('React')}× smaller than with React, gzipped, though Preact, Lit, Solid and Svelte ship less. On 1000 rows updated from a timer, React and Vue spend ${timerCpuRatio()}× flux's CPU per update; on the same rows updated from a click, Angular is faster than flux.`,
  ],
  sections: [
    {
      heading: 'Size',
      text: [
        'JavaScript shipped by the production build of the Vite starter counter (the `ng new` app with the same counter for Angular), compressed with gzip -9 and brotli 11. flux\'s figure includes `@microphi/di`, RxJS and `reflect-metadata`. Angular is measured with zone.js, as its sample ships, and zoneless, as `ng new` generates today.',
      ],
      rows: sizeRows(),
    },
    {
      heading: 'Updates: a counter',
      text: [
        'The starter counter clicked 500 times, 25 ms apart (a person\'s pace, so every click gets its frame). The figure is the renderer\'s main-thread CPU, event to painted frame, divided by the clicks: most of it is the browser\'s own work, which Vanilla TS, with no framework, shows.',
      ],
      rows: updateRows('counter'),
    },
    {
      heading: 'Updates: 1000 rows, from a click',
      text: [
        'A count and 1000 rows in one component, written the way each framework\'s docs show a list (no memoised row components); each click changes the count and one row.',
      ],
      rows: updateRows('rows'),
      after: [
        'After a template event handler flux re-evaluates every binding of the component, so handlers can mutate in place; here that means all 1000 rows on every click. Angular\'s change detection makes the same walk faster.',
      ],
    },
    {
      heading: 'Updates: 1000 rows, from a timer',
      text: [
        'The same page; 1000 `setTimeout` callbacks each change only the count. Outside an event handler flux re-evaluates only the bindings that read the property that changed, here one; Vue and React render the whole component, all 1000 rows, again.',
      ],
      rows: updateRows('ticks'),
    },
    {
      heading: 'Why',
      text: [
        'A flux template is compiled once into a list of bindings. Each binding records the properties it read during its last evaluation (reads inside getters and methods count), and assigning a property re-evaluates only those bindings, batched into one update per task in a microtask, writing the DOM only where a value differs. There is no virtual DOM to rebuild and diff, and no zone.js patching every timer and promise to run change detection over the whole tree. [What re-renders, and when](/docs/templates).',
      ],
    },
    {
      heading: 'Method and limits',
      list: [
        `${UPDATES.runs} runs per framework and scenario, interleaved so a slow spell on the machine hits every framework alike; the figures are medians, the ranges the fastest and slowest run.`,
        `Machine: ${UPDATES.machine.cpu}, ${UPDATES.machine.logicalCores} threads, Node ${UPDATES.machine.node}, ${UPDATES.browser}. Absolute numbers depend on it; the ratios are what carries over.`,
        'CPU is TaskDuration from the Chrome DevTools Protocol (`Performance.getMetrics`, thread ticks): everything the main thread did, scripts, style, layout and paint. Not ScriptDuration, which leaves out microtasks, where Vue, React and flux run their updates.',
        'A counter and a 1000-row list are micro-benchmarks: they isolate the update path, not a whole application, its data fetching or its first load.',
        'The samples are each framework\'s starter app; the 1000-row variants are in `scripts/samples/rows`, and `prepare-samples.mjs` lists every change made to the starters.',
      ],
    },
    {
      heading: 'Run it yourself',
      code: `cd apps/flux-showcase
node scripts/prepare-samples.mjs <starter samples> /tmp/samples --install yes
for sample in /tmp/samples/*/; do (cd "$sample" && npm run build); done
node scripts/measure-footprints.mjs /tmp/samples   # src/data/footprints.json
node scripts/measure-updates.mjs /tmp/samples      # src/data/updates.json`,
    },
  ],
  source: `${REPO}/apps/flux-showcase/scripts`,
};
