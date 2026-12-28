// Tree-shake guard: consumer apps built with esbuild against the built package.
// An app importing only the core must contain no feature code; an app
// importing every feature must contain all of it (the control that proves the
// markers are real).

import { build } from 'esbuild';
import { mkdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';

const root = new URL('..', import.meta.url).pathname;
const dir = `${root}test-results/treeshake`;

/** A string literal only that feature's code contains. */
const MARKERS = { Sessions: 'begin_session', Events: 'was not started', Consent: 'remote-config', Views: '[CLY]_view', Users: 'user_details', Otel: 'route_change' };
const CORE_MARKER = 'countly-sender';

const apps = {
  'core-only': `import { Countly } from '@microphi/countly-web';
new Countly({ appKey: 'k', url: 'https://x' });`,
  all: `import { Countly } from '@microphi/countly-web';
import { Sessions } from '@microphi/countly-web/sessions';
import { Events } from '@microphi/countly-web/events';
import { Consent } from '@microphi/countly-web/consent';
import { Views } from '@microphi/countly-web/views';
import { Users } from '@microphi/countly-web/users';
import { Otel } from '@microphi/countly-web/otel';
new Countly({ appKey: 'k', url: 'https://x', features: [Consent, Sessions, Events, Views, Users, Otel] });`,
};

rmSync(dir, { recursive: true, force: true });
mkdirSync(`${dir}/node_modules/@microphi`, { recursive: true });
symlinkSync(root, `${dir}/node_modules/@microphi/countly-web`, 'dir');
for (const [name, src] of Object.entries(apps)) writeFileSync(`${dir}/${name}.js`, src);

const failures = [];
for (const app of Object.keys(apps)) {
  const out = await build({
    entryPoints: [`${dir}/${app}.js`],
    bundle: true,
    format: 'esm',
    minify: true,
    write: false,
    absWorkingDir: dir,
  });
  const code = out.outputFiles[0].text;
  if (!code.includes(CORE_MARKER)) failures.push(`${app}: the core is missing`);
  for (const [feature, marker] of Object.entries(MARKERS)) {
    const has = code.includes(marker);
    if (app === 'core-only' && has) failures.push(`${app}: contains ${feature} code ("${marker}")`);
    if (app === 'all' && !has) failures.push(`${app}: ${feature} code is missing ("${marker}")`);
  }
  console.log(`${app}: ${code.length} B`);
}

if (failures.length) {
  console.error(failures.join('\n'));
  process.exit(1);
}
console.log('tree-shaking ok: a core-only app ships no feature code');
