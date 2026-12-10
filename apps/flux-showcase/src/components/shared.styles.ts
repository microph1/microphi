import { css } from '@microphi/flux';

/** page styles do not cross the shadow boundary: components share these instead */
export const controls = css`
  :host {
    display: block;
  }

  button {
    font: inherit;
    color: var(--text);
    background: var(--surface-2);
    border: 1px solid var(--line);
    border-radius: 8px;
    padding: 6px 12px;
    cursor: pointer;
    transition: background 120ms, border-color 120ms, color 120ms, opacity 120ms;
  }

  button:hover:not(:disabled) {
    border-color: var(--accent);
  }

  button:focus-visible,
  input:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
  }

  button:disabled {
    opacity: 0.35;
    cursor: default;
  }

  button.primary {
    background: var(--accent);
    border-color: var(--accent);
    color: var(--accent-ink);
    font-weight: 600;
  }

  button.link {
    background: none;
    border-color: transparent;
    color: var(--muted);
    padding: 4px 6px;
  }

  button.link:hover:not(:disabled) {
    color: var(--text);
    border-color: transparent;
  }

  input {
    font: inherit;
    color: var(--text);
    background: var(--bg);
    border: 1px solid var(--line);
    border-radius: 8px;
    padding: 9px 12px;
    width: 100%;
  }
`;

/** a page section: kicker, heading, intro; and the window frame around a demo */
export const bands = css`
    section.band,
    site-hero {
      scroll-margin-top: 64px;
    }

    section.band {
      position: relative;
      max-width: 1180px;
      margin: 0 auto;
      padding: 110px 32px;
    }

    .kicker {
      font: 500 12px var(--mono);
      letter-spacing: 0.3em;
      text-transform: uppercase;
      color: var(--amber);
    }

    h2 {
      margin: 10px 0 14px;
      font: 400 clamp(26px, 3.4vw, 40px) / 1.15 var(--display);
      letter-spacing: 0.02em;
    }

    .intro {
      max-width: 62ch;
      margin: 0 0 44px;
      color: var(--ink-200);
      font-size: 17px;
    }

    /* the demo sits in a window frame, like a screen in a rainy street */
    .screen {
      border: 1px solid var(--line);
      border-radius: 6px;
      background: rgba(13, 2, 33, 0.55);
      box-shadow: 0 0 0 1px rgba(255, 43, 214, 0.08), 0 30px 80px -30px rgba(255, 43, 214, 0.35);
      overflow: hidden;
    }

    .screen .bar {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 10px 14px;
      font: 12px var(--mono);
      color: var(--muted);
      border-bottom: 1px solid var(--line);
      background: rgba(7, 2, 15, 0.7);
    }

    .screen .bar i {
      width: 10px;
      height: 10px;
      border-radius: 50%;
      background: var(--ink-700);
    }

    .screen .bar i:first-child {
      background: var(--magenta);
      box-shadow: var(--glow-magenta);
    }
`;
