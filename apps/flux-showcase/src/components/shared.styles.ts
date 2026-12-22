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

/** the window frame around a live demo, like a screen in a rainy street */
export const screen = css`
    .screen {
      border: 1px solid var(--line);
      border-radius: var(--radius);
      background: rgba(13, 2, 33, 0.6);
      box-shadow: 0 30px 80px -40px rgba(255, 43, 214, 0.35);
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
    }
`;

/**
 * A page section: kicker, heading, intro, in that order and with the same
 * rhythm on every page; the window frame around a demo; links and focus.
 */
export const bands = screen + css`
    section.band,
    site-hero {
      scroll-margin-top: var(--nav-height);
    }

    section.band {
      position: relative;
      max-width: var(--page-width);
      margin: 0 auto;
      padding: clamp(72px, 9vw, 112px) 32px;
    }

    /* a hairline between consecutive sections */
    section.band + section.band::before {
      content: '';
      position: absolute;
      inset: 0 32px auto;
      height: 1px;
      background: linear-gradient(90deg, transparent, var(--line) 20%, var(--line) 80%, transparent);
    }

    .kicker {
      display: flex;
      align-items: center;
      gap: 12px;
      font: 600 12px / 1.2 var(--mono);
      letter-spacing: 0.22em;
      text-transform: uppercase;
      color: var(--amber);
    }

    .kicker::before {
      content: '';
      width: 24px;
      height: 1px;
      background: currentColor;
    }

    h2 {
      margin: 14px 0 16px;
      font: 400 clamp(26px, 3.2vw, 38px) / 1.18 var(--display);
      letter-spacing: 0.01em;
      text-wrap: balance;
    }

    .intro {
      max-width: 64ch;
      margin: 0 0 48px;
      color: var(--ink-200);
      font-size: 17.5px;
      line-height: 1.65;
    }

    .intro code {
      font: 0.9em var(--mono);
      color: var(--cyan);
    }

    .intro a {
      color: var(--cyan);
    }

    a:focus-visible,
    button:focus-visible,
    summary:focus-visible {
      outline: 2px solid var(--cyan);
      outline-offset: 3px;
      border-radius: 2px;
    }

    @media (max-width: 600px) {
      section.band {
        padding-left: 20px;
        padding-right: 20px;
      }

      section.band + section.band::before {
        inset: 0 20px auto;
      }
    }
`;
