import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const fromHere = (path: string) => fileURLToPath(new URL(path, import.meta.url));

// the showcase runs on the library sources, so changes to flux show up live
export default defineConfig({
  resolve: {
    // in order: the devtools entry before '@microphi/flux', which would also match it as a prefix
    alias: [
      { find: '@microphi/flux/lib/devtools', replacement: fromHere('../../packages/flux/src/devtools/index.ts') },
      { find: '@microphi/flux', replacement: fromHere('../../packages/flux/src/index.ts') },
      { find: '@microphi/di', replacement: fromHere('../../packages/di/src/index.ts') },
    ],
  },
  build: {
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
});
