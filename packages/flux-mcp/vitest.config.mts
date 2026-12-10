import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    name: 'flux-mcp',
    globals: true,
    environment: 'node',
    include: ['src/**/*.spec.ts'],
    globalSetup: ['./vitest.setup.mts'],
    // check builds a TypeScript program with the DOM lib; the e2e test spawns the built server
    testTimeout: 60_000,
    coverage: {
      provider: 'v8',
      reportsDirectory: '../../coverage/flux-mcp',
      reporter: ['json', 'lcov', 'text-summary', 'html'],
      include: ['src/**/*.ts'],
      exclude: ['src/**/*.spec.ts', 'src/**/index.ts', 'src/bin/**', 'src/testing/**'],
      thresholds: {
        statements: 95,
        branches: 85,
        functions: 95,
        lines: 95,
      },
    },
  },
});
