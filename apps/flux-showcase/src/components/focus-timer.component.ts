import { Component, HydrateFrom, Input, OnDestroy, css, html, markForCheck } from '@microphi/flux';
import type { Task } from '../model';
import { controls } from './shared.styles';

const MINUTE = 60;

/**
 * A pomodoro timer. Its state is one object mutated in place from a
 * setInterval, outside any template event handler, so it calls
 * markForCheck(this) after each tick.
 */
@Component({
  selector: 'focus-timer',
  style: controls + css`
    section {
      padding: 20px;
      border: 1px solid var(--line);
      border-radius: var(--radius);
      background: var(--surface);
      text-align: center;
    }

    h2 {
      margin: 0 0 4px;
      font-size: 13px;
      letter-spacing: 0.12em;
      text-transform: uppercase;
      color: var(--muted);
    }

    .task {
      margin: 0 0 16px;
      min-height: 1.5em;
      overflow-wrap: anywhere;
    }

    .task.muted {
      color: var(--muted);
    }

    .dial {
      --progress: 0;
      width: 180px;
      aspect-ratio: 1;
      margin: 0 auto 16px;
      border-radius: 50%;
      display: grid;
      place-items: center;
      background: conic-gradient(var(--accent) calc(var(--progress) * 1turn), var(--surface-2) 0);
      transition: background 300ms;
    }

    .dial::before {
      content: '';
      grid-area: 1 / 1;
      width: 84%;
      aspect-ratio: 1;
      border-radius: 50%;
      background: var(--surface);
    }

    .time {
      grid-area: 1 / 1;
      font: 600 34px var(--mono);
      letter-spacing: 0.02em;
    }

    .running .time {
      color: var(--accent);
    }

    .durations {
      display: flex;
      justify-content: center;
      gap: 6px;
      margin-bottom: 12px;
    }

    .durations button.active {
      border-color: var(--accent);
      color: var(--accent);
    }

    .controls {
      display: flex;
      justify-content: center;
      gap: 8px;
    }

    .sessions {
      margin: 14px 0 0;
      color: var(--muted);
      font-size: 13px;
    }
  `,
  template: html`
    <section [class.running]="state.running">
      <h2>Focus</h2>
      <p class="task" fx-if="task">{{ task.title }}</p>
      <p class="task muted" fx-else>Pick a task with ◎</p>

      <div class="dial" [style.--progress]="1 - state.remaining / (state.minutes * 60)">
        <span class="time" role="timer">{{ state.remaining | mmss }}</span>
      </div>

      <div class="durations">
        <button fx-for="minutes of durations" [class.active]="state.minutes === minutes" [disabled]="state.running" (click)="setDuration(minutes)">{{ minutes }}′</button>
      </div>

      <div class="controls">
        <button class="primary" (click)="toggle()">{{ state.running ? 'Pause' : state.remaining < state.minutes * 60 ? 'Resume' : 'Start' }}</button>
        <button class="link" (click)="reset()">Reset</button>
      </div>

      <p class="sessions">{{ sessions | plural:'session':'sessions' }} completed</p>
    </section>
  `,
})
export class FocusTimer implements OnDestroy {
  @Input() task: Task | null = null;

  durations = [25, 15, 5];
  state = { minutes: 25, remaining: 25 * MINUTE, running: false };

  @HydrateFrom(localStorage) sessions = 0;

  private interval?: ReturnType<typeof setInterval>;

  setDuration(minutes: number) {
    this.state.minutes = minutes;
    this.state.remaining = minutes * MINUTE;
  }

  toggle() {
    this.state.running = !this.state.running;

    if (this.state.running) {
      this.interval = setInterval(() => this.tick(), 1000);
    } else {
      clearInterval(this.interval);
    }
  }

  reset() {
    clearInterval(this.interval);
    this.state.running = false;
    this.state.remaining = this.state.minutes * MINUTE;
  }

  fxOnDestroy() {
    clearInterval(this.interval);
  }

  private tick() {
    this.state.remaining--;

    if (this.state.remaining <= 0) {
      this.reset();
      // a plain assignment: this one re-renders (and persists) by itself
      this.sessions++;
    }

    // everything above mutated `state` in place, outside a template handler
    markForCheck(this);
  }
}
