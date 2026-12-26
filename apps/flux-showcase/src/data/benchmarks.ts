import updates from './updates.json';

/** median, fastest and slowest run */
export interface Spread {
  median: number;
  min: number;
  max: number;
}

export interface Machine {
  cpu: string;
  logicalCores: number;
  memoryGB: number;
  os: string;
  node: string;
  loadAverage: number[];
  loadAverageAfter?: number[];
}

export interface UpdateResult {
  name: string;
  version: string;
  note?: string;
  /** main-thread CPU per update, µs */
  taskMicrosPerUpdate: Spread;
  wallMsPerUpdate: Spread;
  /** main-thread CPU in 3 s with nothing to do, ms */
  idleTaskMsPer3s: Spread;
}

export type Scenario = 'counter' | 'rows' | 'ticks';

/** written by scripts/measure-updates.mjs */
export const UPDATES = updates as {
  measuredAt: string;
  method: string;
  clicks: number;
  runs: number;
  browser: string;
  machine: Machine;
  scenarios: Record<Scenario, { app: string; frameworks: UpdateResult[] }>;
};

export const SCRIPTS = 'https://github.com/microph1/microphi/tree/master/apps/flux-showcase/scripts';

/** one bar of a benchmark chart */
export interface BenchRow {
  name: string;
  version: string;
  /** the median, drawn as the bar */
  value: number;
  /** fastest and slowest run, drawn as a band */
  min: number;
  max: number;
  /** the median as shown, with its unit */
  label: string;
  /** the fastest and the slowest run, as shown */
  rangeLabel: string;
  flux: boolean;
  /** no framework: the floor the others stand on */
  baseline: boolean;
  note?: string;
}

/** how flux compares with one framework, worded the way the numbers fall */
export interface Verdict {
  figure: string;
  text: string;
  /** flux uses less (or the same, within the runs' noise) */
  favourable: boolean;
}

/** the frameworks the site compares flux with, in this order */
export const RIVALS = ['Angular', 'React', 'Vue'];

/**
 * `ratio` is theirs / flux's, for a "less is better" measure. Within 10% is
 * "on par": the spread of the runs is about that wide.
 */
export function verdict(name: string, ratio: number, less: string, more: string): Verdict {
  if (ratio >= 1.1) {
    return { figure: `${ratio.toFixed(1)}×`, text: `${less} ${name}`, favourable: true };
  }
  if (ratio > 1 / 1.1) {
    return { figure: '≈', text: `on par with ${name}`, favourable: true };
  }
  return { figure: `${(1 / ratio).toFixed(1)}×`, text: `${more} ${name}`, favourable: false };
}

export function rowsOf<T extends { name: string; version: string; note?: string }>(results: T[], spread: (result: T) => Spread, label: (value: number) => string): BenchRow[] {
  return [...results]
    .sort((a, b) => spread(a).median - spread(b).median)
    .map((result) => ({
      name: result.name,
      version: result.version,
      value: spread(result).median,
      min: spread(result).min,
      max: spread(result).max,
      label: label(spread(result).median),
      rangeLabel: `${label(spread(result).min)} to ${label(spread(result).max)}`,
      flux: result.name === 'flux',
      baseline: result.name === 'Vanilla TS',
      note: result.note,
    }));
}

export function updateOf(scenario: Scenario, name: string): UpdateResult {
  const result = UPDATES.scenarios[scenario].frameworks.find((framework) => framework.name === name);
  if (!result) {
    throw new Error(`No ${scenario} result for ${name} in updates.json; re-run scripts/measure-updates.mjs`);
  }
  return result;
}

export const micros = (value: number): string => (value >= 1000 ? `${(value / 1000).toFixed(2)} ms` : `${Math.round(value)} µs`);

/** one way of reading a benchmark: a tab of a bench-panel */
export interface BenchView {
  key: string;
  /** the tab */
  label: string;
  /** what the bars are, above the chart */
  legend: string;
  /** what the scenario does and what the bars show, under the chart */
  about: string;
  rows: BenchRow[];
  verdicts: Verdict[];
}

const SCENARIO_TEXT: Record<Scenario, { label: string; about: string }> = {
  counter: {
    label: 'Counter',
    about: 'The starter counter, clicked 500 times, 25 ms apart. Most of each millisecond is the browser\'s own work (input, style, layout, paint): the hatched Vanilla TS bar, with no framework at all. Each framework adds its update path on top of it.',
  },
  rows: {
    label: '1000 rows, click',
    about: 'A count and 1000 rows in one component; each click changes the count and one row. After a template event handler flux re-evaluates every binding of the component, so in-place changes show up without ceremony: all 1000 rows are checked on every click. Angular\'s change detection makes the same walk for less, and is faster than flux here.',
  },
  ticks: {
    label: '1000 rows, timer',
    about: 'The same page; 1000 setTimeout callbacks each change only the count. Outside an event handler flux re-evaluates only the bindings that read what changed, here the count alone; Vue and React render the whole component again, 1000 rows included, to find the one text that differs.',
  },
};

/** React's scheduler keeps working when nothing happens; the others sit still */
function idle(): string {
  const at = (name: string) => updateOf('counter', name).idleTaskMsPer3s.median;
  return `At rest, React keeps the main thread busy for ${at('React')} ms every 3 s, ${Math.round(at('React') / at('flux'))}× flux's ${at('flux')} ms.`;
}

export function updateViews(): BenchView[] {
  return (['counter', 'rows', 'ticks'] as Scenario[]).map((scenario) => {
    const frameworks = UPDATES.scenarios[scenario].frameworks;
    const flux = updateOf(scenario, 'flux').taskMicrosPerUpdate.median;
    return {
      key: scenario,
      label: SCENARIO_TEXT[scenario].label,
      legend: `main-thread CPU per update, median of ${UPDATES.runs} runs · less is better`,
      about: scenario === 'counter' ? `${SCENARIO_TEXT.counter.about} ${idle()}` : SCENARIO_TEXT[scenario].about,
      rows: rowsOf(frameworks, (result) => result.taskMicrosPerUpdate, micros),
      verdicts: RIVALS.map((name) => verdict(name, updateOf(scenario, name).taskMicrosPerUpdate.median / flux, 'less CPU than', 'more CPU than')),
    };
  });
}


/** how many times flux's CPU per update React and Vue spend on the 1000-row timer case, the smaller of the two */
export function timerCpuRatio(): string {
  const flux = updateOf('ticks', 'flux').taskMicrosPerUpdate.median;
  const ratio = Math.min(...['React', 'Vue'].map((name) => updateOf('ticks', name).taskMicrosPerUpdate.median / flux));
  return ratio.toFixed(1);
}
