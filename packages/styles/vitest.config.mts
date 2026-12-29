import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    name: 'styles',
    globals: true,
    environment: 'node',
    include: ['test/**/*.spec.ts'],
  },
});
