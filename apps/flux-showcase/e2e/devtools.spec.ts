import { Page, expect, test } from '@playwright/test';
import type { FluxDevtools } from '@microphi/flux/lib/devtools';

/**
 * window.__flux, used the way an agent driving the browser would: every call
 * goes through page.evaluate and comes back as JSON.
 */

type Flux = { __flux: FluxDevtools };

const flux = <T>(page: Page, fn: (flux: FluxDevtools) => T) =>
  page.evaluate(`(${fn.toString()})(window.__flux)`) as Promise<Awaited<T>>;

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.waitForFunction(() => (window as unknown as Flux).__flux?.find('flux-tasks').length === 1);
});

test('an agent finds the task board, reads its state, and sees an added task attributed', async ({ page }) => {
  expect(await flux(page, (f) => f.help())).toContain('inspect(target)');

  const tree = await flux(page, (f) => f.tree({ inputs: false }));
  expect(tree.map((node) => node.selector)).toContain('flux-site');

  const before = await flux(page, (f) => f.inspect('flux-tasks'));
  expect(before.class).toBe('FluxTasks');
  const tasks = before.state['tasks'] as { title: string }[];
  expect(tasks.length).toBeGreaterThan(0);
  expect(before.bindings.find((binding) => binding.binding === 'fx-for="task of visible; track task.id"')).toMatchObject({
    dependsOn: ['visible'],
    rows: tasks.length,
  });
  expect(before.events.map((event) => event.binding)).toContain('(taskSubmit)="add($event.detail)"');

  const since = await flux(page, (f) => f.clear());
  await page.locator('task-composer input').fill('Ask __flux');
  await page.locator('task-composer button.primary').click();
  await expect(page.locator('task-item .title').first()).toHaveText('Ask __flux');

  const after = await flux(page, (f) => f.inspect('flux-tasks'));
  expect((after.state['tasks'] as { title: string }[])[0].title).toBe('Ask __flux');

  const updates = await page.evaluate((since) => (window as unknown as Flux).__flux.updates({ since }), since);
  const board = updates.find((update) => update.selector === 'flux-tasks' && update.reason === '(taskSubmit)');
  expect(board).toBeDefined();
  expect(board!.applied.map((applied) => applied.binding)).toEqual(expect.arrayContaining(['{{ counts[option] }}']));
  // the new row's <task-item> mounts; the composer re-rendered after its own (submit)
  expect(updates.some((update) => update.selector === 'task-item' && update.reason === 'mount')).toBe(true);
  expect(updates.some((update) => update.selector === 'task-composer' && update.reason === '(submit)')).toBe(true);
});

test('an agent reads a binding error back, with the component and the binding', async ({ page }) => {
  const since = await flux(page, (f) => f.clear());
  // `[disabled]="!draft.trim()"` cannot call trim() on a number
  await flux(page, (f) => {
    f.element('task-composer').controller.draft = 42;
  });

  await expect.poll(() => page.evaluate((since) => (window as unknown as Flux).__flux.errors({ since }).length, since)).toBeGreaterThan(0);
  const [error] = await page.evaluate((since) => (window as unknown as Flux).__flux.errors({ since }), since);
  expect(error).toMatchObject({ code: 'FLUX005', name: 'FluxError', component: { selector: 'task-composer' }, binding: '[disabled]="!draft.trim()"' });
  expect(error.message).toMatch(/^FLUX005: /);

  const failing = async () => (await flux(page, (f) => f.inspect('task-composer'))).bindings.filter((binding) => binding.error);
  expect((await failing()).map((binding) => binding.binding)).toEqual(['[disabled]="!draft.trim()"']);

  await flux(page, (f) => {
    f.element('task-composer').controller.draft = '';
  });
  await expect.poll(async () => (await failing()).length).toBe(0);
});

test('route() and highlight() describe where the agent is', async ({ page }) => {
  const route = await flux(page, (f) => f.route());
  expect(route).toMatchObject({ route: '', path: '/', component: { selector: 'site-home' } });

  const highlighted = await flux(page, (f) => f.highlight('focus-timer', { ms: 0 }));
  expect(highlighted!.rect.width).toBeGreaterThan(0);
  await expect(page.locator('#flux-devtools-highlight')).toHaveText(`<focus-timer> ${highlighted!.id}`);

  await page.locator('flux-site nav a', { hasText: 'Router' }).click();
  await expect.poll(() => flux(page, (f) => f.route()?.component?.selector)).toBe('site-router');
});
