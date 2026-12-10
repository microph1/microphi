import { locateProject } from './project';
import type { ProjectLocation } from './project';
import { ProjectSession, Sessions } from './session';

/** what every tool handler needs; one per server */
export class ToolContext {
  private readonly sessions = new Sessions();

  /** @param root directory that relative paths are resolved against (the server's working directory by default) */
  constructor(readonly root: string) {}

  project(input: string | undefined): { location: ProjectLocation; session: ProjectSession } {
    const location = locateProject(input, this.root);
    return { location, session: this.sessions.get(location) };
  }
}
