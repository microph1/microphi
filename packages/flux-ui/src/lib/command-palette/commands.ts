import { BehaviorSubject, Observable } from 'rxjs';

/** One line of the command palette. */
export interface Command {
  /** unique among the commands showing at once */
  id: string;
  label: string;
  /** the heading it is listed under */
  group: string;
  /** secondary text on the right: a tag, a size, "current" */
  hint?: string;
  /** shortcuts that do the same, shown as key caps (`mod+k`, `g a`) */
  keys?: readonly string[];
  run: () => void;
}

/**
 * Commands looked up as the user types: a search over an API, say. `search`
 * is called with the trimmed query once typing pauses (and with `''` when the
 * palette opens, for "recent" items: return `[]` to show nothing); a newer
 * query cancels the lookup in flight. A source that fails lists nothing.
 */
export interface CommandSource {
  search: (query: string) => Observable<Command[]> | Promise<Command[]>;
  /** at most this many of its results are listed (default 8) */
  limit?: number;
}

/** what `registerCommands` takes: commands, or a function read each time the palette opens */
export type CommandList = readonly Command[] | (() => readonly Command[]);

/** the open state of `<fx-command-palette>` */
export const paletteOpen$ = new BehaviorSubject(false);

export const openPalette = (): void => paletteOpen$.next(true);
export const closePalette = (): void => paletteOpen$.next(false);
export const togglePalette = (): void => paletteOpen$.next(!paletteOpen$.value);

/** registered commands and sources, newest last */
export const commandLists$ = new BehaviorSubject<CommandList[]>([]);
export const commandSources$ = new BehaviorSubject<CommandSource[]>([]);

/**
 * Lists commands in the palette until the returned function is called: the
 * app's in its shell, a page's own while it is open. A function is read each
 * time the palette opens, so labels and hints can follow the state.
 */
export function registerCommands(commands: CommandList): () => void {
  commandLists$.next([...commandLists$.value, commands]);
  return () => commandLists$.next(commandLists$.value.filter((list) => list !== commands));
}

/** Adds a source of looked-up commands until the returned function is called. */
export function registerCommandSource(source: CommandSource): () => void {
  commandSources$.next([...commandSources$.value, source]);
  return () => commandSources$.next(commandSources$.value.filter((each) => each !== source));
}
