/** messages between the playground (parent) and the preview iframe */

export interface RunMessage {
  type: 'run';
  code: string;
  html: string;
}

export type LogLevel = 'log' | 'info' | 'warn' | 'error';

export type PreviewMessage =
  | { type: 'ready' }
  | { type: 'ran' }
  | { type: 'log'; level: LogLevel; text: string };
