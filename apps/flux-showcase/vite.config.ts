import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const fromHere = (path: string) => fileURLToPath(new URL(path, import.meta.url));

// the showcase runs on the library sources, so changes to flux show up live
export default defineConfig({
  resolve: {
    alias: {
      '@microphi/flux': fromHere('../../packages/flux/src/index.ts'),
      '@microphi/di': fromHere('../../packages/di/src/index.ts'),
    },
  },
});
