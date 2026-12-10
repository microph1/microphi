import { execFileSync } from 'node:child_process';
import { join } from 'node:path';

/**
 * llms.txt, llms-full.txt and the Claude Code plugin's reference are generated
 * from this package's README, AGENTS.md, ERRORS.md and examples/ (plus di's and
 * flux-language-service's docs) by the showcase's build-llms.mjs. Editing any
 * of them without regenerating fails here.
 */
it('the generated agent docs are up to date with the package docs', () => {
  const script = join(__dirname, '../../../apps/flux-showcase/scripts/build-llms.mjs');
  let output = '';
  try {
    execFileSync('node', [script, '--check'], { stdio: 'pipe' });
  } catch (error) {
    output = String((error as { stderr?: Buffer }).stderr ?? error);
  }
  expect(output).toBe('');
});
