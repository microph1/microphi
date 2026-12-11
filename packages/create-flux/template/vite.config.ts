import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    // components are native custom elements: jsdom has customElements and shadow DOM
    environment: 'jsdom',
  },
});
