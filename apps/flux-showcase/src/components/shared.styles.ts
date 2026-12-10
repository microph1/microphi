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
