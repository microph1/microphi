/**
 * <task-composer> as a standalone module for any page: it defines the
 * element and boots flux. Built to a stable URL, /elements/task-composer.js.
 *
 *   <script type="module" src="https://<site>/elements/task-composer.js"></script>
 *   <task-composer></task-composer>
 *
 * It emits `taskSubmit` with the title as `event.detail`.
 */
import 'reflect-metadata';
import { App, bootstrap } from '@microphi/flux';
import { TaskComposer } from '../components/task-composer.component';

// the site's look as defaults; a page can override any of these on task-composer
const defaults = document.createElement('style');
defaults.textContent = `
  task-composer {
    --text: #ece2ff;
    --muted: #9d86d6;
    --bg: #07020f;
    --surface-2: #21104d;
    --line: rgba(157, 134, 214, 0.3);
    --accent: #ff2bd6;
    --accent-ink: #1a0016;
    --magenta: #ff2bd6;
    --amber: #ffb347;
    --danger: #ff7a3c;
    --ink-200: #cbb8f2;
    --ink-700: #21104d;
    --mono: ui-monospace, monospace;
    --display: system-ui, sans-serif;
    --glow-magenta: 0 0 12px rgba(255, 43, 214, 0.6);
    display: block;
    max-width: 560px;
    font-family: system-ui, sans-serif;
  }
`;
document.head.prepend(defaults);

@App({ declarations: [TaskComposer] })
class StandaloneComposer {}

bootstrap(StandaloneComposer);
