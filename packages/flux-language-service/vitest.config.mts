import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    name: 'flux-language-service',
    globals: true,
    environment: 'node',
    include: ['src/**/*.spec.ts'],
    // each test builds a TypeScript program with the DOM lib
    testTimeout: 30_000,
    coverage: {
      provider: 'v8',
      reportsDirectory: '../../coverage/flux-language-service',
      reporter: ['json', 'lcov', 'text-summary', 'html'],
      include: ['src/lib/check/**/*.ts', 'src/bin/**/*.ts'],
      exclude: ['src/**/*.spec.ts'],
    },
  },
});
