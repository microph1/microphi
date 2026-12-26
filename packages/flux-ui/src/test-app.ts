import { bootstrap } from '@microphi/di';
import { App } from '@microphi/flux';
import { CommandPalette } from './lib/command-palette/command-palette.component';
import { DialogHost } from './lib/dialog/dialog-host.component';
import { Pager } from './lib/pager/pager.component';
import { Shelf } from './lib/shelf/shelf.component';
import { Sheet } from './lib/sheet/sheet.component';
import { ShortcutsHelp } from './lib/shortcuts/shortcuts-help.component';
import { Switch } from './lib/switch/switch.component';

@App({ declarations: [CommandPalette, DialogHost, Pager, Sheet, Shelf, ShortcutsHelp, Switch] })
class TestApp {}

let started = false;

/** starts the app once per test file */
export function start(): void {
  if (!started) {
    bootstrap(TestApp);
    started = true;
  }
}

/** lets the template load, the first render and any batched update run */
export const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

export async function mount<T>(tag: string, attributes: Record<string, string> = {}): Promise<HTMLElement & { controller: T }> {
  start();
  const element = document.createElement(tag) as HTMLElement & { controller: T };
  for (const [name, value] of Object.entries(attributes)) {
    element.setAttribute(name, value);
  }
  document.body.appendChild(element);
  await settle();
  return element;
}
