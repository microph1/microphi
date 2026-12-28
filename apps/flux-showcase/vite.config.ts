import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const fromHere = (path: string) => fileURLToPath(new URL(path, import.meta.url));

// the showcase runs on the library sources, so changes to flux show up live
export default defineConfig(({ isSsrBuild }) => ({
  resolve: {
    alias: [
      // only the prerender build (src/entry-server.ts) imports the ssr entry
      { find: /^@microphi\/flux\/ssr$/, replacement: fromHere('../../packages/flux/src/ssr/index.ts') },
      { find: /^@microphi\/flux\/hydrate$/, replacement: fromHere('../../packages/flux/src/hydrate/index.ts') },
      { find: /^@microphi\/flux\/lib\/devtools$/, replacement: fromHere('../../packages/flux/src/devtools/index.ts') },
      { find: /^@microphi\/flux$/, replacement: fromHere('../../packages/flux/src/index.ts') },
      { find: /^@microphi\/di$/, replacement: fromHere('../../packages/di/src/index.ts') },
      { find: /^@microphi\/countly-web\/(sessions|events|views)$/, replacement: fromHere('../../packages/countly-web/src/features/$1.ts') },
      { find: /^@microphi\/countly-web$/, replacement: fromHere('../../packages/countly-web/src/index.ts') },
    ],
  },
  // the client build has several pages; the prerender build (--ssr src/entry-server.ts) keeps its own single entry
  build: isSsrBuild ? {} : {
    rollupOptions: {
      input: {
        main: fromHere('index.html'),
        // the playground's sandbox document
        preview: fromHere('preview.html'),
        // <task-composer> on a plain page, and as a module any page can load
        'try-composer': fromHere('try/task-composer.html'),
        'elements/task-composer': fromHere('src/elements/task-composer.ts'),
      },
      output: {
        // a stable URL for the embeddable element; everything else is hashed
        entryFileNames: (chunk) => chunk.name.startsWith('elements/') ? '[name].js' : 'assets/[name]-[hash].js',
      },
    },
  },
}));
