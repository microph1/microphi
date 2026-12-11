import { defineConfig, devices } from '@playwright/test';

const port = 5319;

// the prerendered, hydrated production build: npm run build:ssg, then vite
// preview; the site's own suite runs on it too
export default defineConfig({
  testDir: './e2e',
  testMatch: ['*.ssg.ts', 'site.spec.ts'],
  forbidOnly: !!process.env['CI'],
  reporter: process.env['CI'] ? 'line' : 'list',
  use: {
    baseURL: `http://localhost:${port}`,
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    // served the way CloudFront serves it, through the deployed rewrite function
    command: `npm run build:ssg && node scripts/serve-dist.mjs ${port}`,
    url: `http://localhost:${port}`,
    reuseExistingServer: false,
  },
});
