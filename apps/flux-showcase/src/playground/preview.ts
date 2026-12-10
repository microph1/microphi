import 'reflect-metadata';
import * as di from '@microphi/di';
import * as flux from '@microphi/flux';
import * as rxjs from 'rxjs';
import * as operators from 'rxjs/operators';
import type { PreviewMessage, RunMessage } from './protocol';

/**
 * The preview document: a fresh one per run (custom elements can be defined
 * only once per document). It receives the compiled module from the
 * playground, runs it, and reports logs and errors back.
 */

(globalThis as unknown as { __fluxModules: Record<string, unknown> }).__fluxModules = {
  '@microphi/flux': flux,
  '@microphi/di': di,
  rxjs,
  'rxjs/operators': operators,
};

const post = (message: PreviewMessage) => parent.postMessage(message, location.origin);

function describe(value: unknown): string {
  if (value instanceof Error) {
    return `${value.name}: ${value.message}`;
  }
  if (typeof value === 'string') {
    return value;
  }
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

for (const level of ['log', 'info', 'warn', 'error'] as const) {
  const original = console[level].bind(console);
  console[level] = (...args: unknown[]) => {
    post({ type: 'log', level, text: args.map(describe).join(' ') });
    original(...args);
  };
}

addEventListener('error', (event) => {
  post({ type: 'log', level: 'error', text: describe(event.error ?? event.message) });
});

addEventListener('unhandledrejection', (event) => {
  post({ type: 'log', level: 'error', text: describe(event.reason) });
});

addEventListener('message', async (event: MessageEvent<RunMessage>) => {
  if (event.source !== parent || event.origin !== location.origin || event.data?.type !== 'run') {
    return;
  }

  document.body.innerHTML = event.data.html;
  const url = URL.createObjectURL(new Blob([event.data.code], { type: 'text/javascript' }));

  try {
    await import(/* @vite-ignore */ url);
    post({ type: 'ran' });
  } catch (error) {
    post({ type: 'log', level: 'error', text: describe(error) });
    post({ type: 'ran' });
  } finally {
    URL.revokeObjectURL(url);
  }
});

post({ type: 'ready' });
