import { defineConfig } from '@playwright/test';

const PORT = Number(process.env.PORT ?? 4518);

export default defineConfig({
  testDir: './tests/browser',
  timeout: 15_000,
  expect: { timeout: 5_000 },
  // The fake server's request log is shared: one test at a time.
  workers: 1,
  fullyParallel: false,
  retries: 0,
  reporter: 'list',
  use: { baseURL: `http://127.0.0.1:${PORT}`, browserName: 'chromium' },
  // Serves the built package (`npm run build` first): the pages import ./lib.
  webServer: {
    command: 'node tests/server.mjs',
    env: { PORT: String(PORT) },
    url: `http://127.0.0.1:${PORT}/tests/pages/index.html`,
    reuseExistingServer: false,
  },
});
