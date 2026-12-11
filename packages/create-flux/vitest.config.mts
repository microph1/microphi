import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    name: 'create-flux',
    environment: 'node',
    include: ['test/**/*.spec.ts'],
    // generates an app, then type-checks, tests and builds it
    testTimeout: 180_000,
  },
});
