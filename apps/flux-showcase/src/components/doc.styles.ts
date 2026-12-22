import { css } from '@microphi/flux';

/**
 * Typography of a docs page, inside `docs-shell`: the page header (kicker,
 * h1, tagline, lead), prose, tables, the pager and the "on this page" column.
 * Pages that are not built from data (the router, the agents, the ecosystem)
 * use the same classes so every docs page reads alike.
 */
export const docStyles = css`
  .page {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 200px;
    gap: 48px;
    align-items: start;
  }

  article {
    min-width: 0;
    max-width: 780px;
  }

  header {
    padding: 24px 0 40px;
    margin-bottom: 40px;
    border-bottom: 1px solid var(--line);
  }

  .kicker {
    font: 600 12px / 1.2 var(--mono);
    letter-spacing: 0.2em;
    text-transform: uppercase;
    color: var(--amber);
  }

  h1 {
    margin: 14px 0 10px;
    font: 400 clamp(30px, 4vw, 46px) / 1.12 var(--display);
    letter-spacing: 0.01em;
    overflow-wrap: anywhere;
    text-wrap: balance;
  }

  .tagline {
    margin: 0 0 24px;
    font: 500 18px / 1.4 var(--font);
    color: var(--ink-200);
  }

  .lead p {
    margin: 0 0 14px;
    font-size: 17.5px;
    line-height: 1.7;
    color: var(--ink-100);
  }

  .install {
    margin: 24px 0 0;
  }

  .links {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    margin-top: 24px;
  }

  .links a {
    padding: 7px 14px;
    font: 500 13px var(--mono);
    color: var(--ink-100);
    text-decoration: none;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    transition: border-color 120ms, color 120ms;
  }

  .links a:hover {
    color: var(--cyan);
    border-color: var(--cyan-dim);
  }

  a {
    color: var(--cyan);
    text-underline-offset: 3px;
  }

  a:focus-visible,
  button:focus-visible {
    outline: 2px solid var(--cyan);
    outline-offset: 3px;
    border-radius: 2px;
  }

  article section {
    scroll-margin-top: calc(var(--nav-height) + 24px);
    padding-bottom: 40px;
  }

  article h2 {
    position: relative;
    margin: 0 0 16px;
    font: 600 clamp(22px, 2.4vw, 26px) / 1.25 var(--font);
    letter-spacing: 0;
    color: var(--text);
  }

  .hash {
    position: absolute;
    left: -1.1em;
    color: var(--magenta-dim);
    text-decoration: none;
    opacity: 0;
    transition: opacity 120ms;
  }

  article h2:hover .hash {
    opacity: 1;
  }

  article h3 {
    margin: 28px 0 10px;
    font: 600 18px / 1.3 var(--font);
  }

  article p,
  article li {
    font-size: 16.5px;
    line-height: 1.75;
    color: var(--ink-200);
  }

  article p {
    margin: 0 0 16px;
  }

  article ul {
    margin: 0 0 16px;
    padding-left: 20px;
  }

  article li + li {
    margin-top: 8px;
  }

  article li::marker {
    color: var(--magenta);
  }

  code {
    padding: 1px 5px;
    -webkit-box-decoration-break: clone;
    box-decoration-break: clone;
    font-variant-ligatures: none;
    font: 0.88em var(--mono);
    color: var(--cyan);
    background: rgba(0, 229, 255, 0.07);
    border-radius: 3px;
  }

  pre code {
    padding: 0;
    color: inherit;
    background: none;
  }

  pre {
    margin: 8px 0 20px;
  }

  .table {
    margin: 4px 0 20px;
    overflow-x: auto;
    border: 1px solid var(--line);
    border-radius: var(--radius);
  }

  table {
    width: 100%;
    border-collapse: collapse;
    font-size: 15px;
    line-height: 1.6;
  }

  td {
    padding: 12px 16px;
    vertical-align: top;
    color: var(--ink-200);
  }

  tr + tr td {
    border-top: 1px solid var(--line);
  }

  td:first-child {
    width: 36%;
    color: var(--text);
    background: rgba(24, 10, 61, 0.35);
  }

  .pager {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 16px;
    margin-top: 24px;
    padding-top: 32px;
    border-top: 1px solid var(--line);
  }

  .pager a {
    display: block;
    padding: 14px 18px;
    font: 600 15px var(--font);
    color: var(--text);
    text-decoration: none;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    transition: border-color 120ms;
  }

  .pager a:hover {
    border-color: var(--magenta);
  }

  .pager small {
    display: block;
    margin-bottom: 2px;
    font: 500 11px var(--mono);
    letter-spacing: 0.18em;
    text-transform: uppercase;
    color: var(--muted);
  }

  .pager .next {
    grid-column: 2;
    text-align: right;
  }

  .toc {
    position: sticky;
    top: calc(var(--nav-height) + 48px);
    padding-top: 24px;
  }

  .toc .title {
    margin: 0 0 10px;
    font: 600 11px / 1.4 var(--mono);
    letter-spacing: 0.2em;
    text-transform: uppercase;
    color: var(--muted);
  }

  .toc ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .toc li + li {
    margin-top: 8px;
  }

  .toc a {
    font-size: 13.5px;
    line-height: 1.4;
    color: var(--ink-300);
    text-decoration: none;
  }

  .toc a:hover {
    color: var(--cyan);
  }

  @media (max-width: 1200px) {
    .page {
      grid-template-columns: minmax(0, 1fr);
    }

    .toc {
      display: none;
    }
  }

  @media (max-width: 600px) {
    td {
      display: block;
      width: auto !important;
      padding: 10px 14px;
    }

    td:first-child {
      padding-bottom: 6px;
    }

    tr + tr td:last-child,
    td:last-child {
      border-top: 0;
      padding-top: 0;
    }

    .pager {
      grid-template-columns: 1fr;
    }

    .pager .next {
      grid-column: 1;
    }
  }
`;
