import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const fromHere = (path: string) => fileURLToPath(new URL(path, import.meta.url));

// the showcase runs on the library sources, so changes to flux show up live
export default defineConfig({
  resolve: {
    alias: [
      // only the prerender build (src/entry-server.ts) imports the ssr entry
      { find: /^@microphi\/flux\/ssr$/, replacement: fromHere('../../packages/flux/src/ssr/index.ts') },
      { find: /^@microphi\/flux\/hydrate$/, replacement: fromHere('../../packages/flux/src/hydrate/index.ts') },
      { find: /^@microphi\/flux$/, replacement: fromHere('../../packages/flux/src/index.ts') },
      { find: /^@microphi\/di$/, replacement: fromHere('../../packages/di/src/index.ts') },
    ],
  },
});
