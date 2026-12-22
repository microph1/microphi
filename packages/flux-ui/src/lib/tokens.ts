import { css, html } from '@microphi/flux';

/**
 * The theme contract. Every component reads these custom properties and falls
 * back to the default here, so it renders without any app stylesheet; set
 * them on `:root` (custom properties inherit into shadow roots) to theme.
 *
 * The defaults are a neutral dark theme.
 */
export const tokens = {
  /** a raised panel: dialogs, sheets, menus */
  surface: 'var(--fx-surface, #16181f)',
  /** a field, a switch track, a key cap */
  fill: 'var(--fx-fill, rgb(255 255 255 / 0.06))',
  fillHover: 'var(--fx-fill-hover, rgb(255 255 255 / 0.08))',
  /** a loading placeholder */
  skeleton: 'var(--fx-skeleton, rgb(255 255 255 / 0.04))',
  border: 'var(--fx-border, rgb(255 255 255 / 0.08))',
  borderStrong: 'var(--fx-border-strong, rgb(255 255 255 / 0.14))',

  text: 'var(--fx-text, #f5f7fb)',
  textMuted: 'var(--fx-text-muted, rgb(245 247 251 / 0.62))',
  textFaint: 'var(--fx-text-faint, rgb(245 247 251 / 0.4))',

  /** focus rings, a selected menu item */
  accent: 'var(--fx-accent, #22d3ee)',
  /** the track of a switch that is on: a colour or a gradient */
  on: 'var(--fx-on, var(--fx-accent, #22d3ee))',
  /** the confirm button of a dialog */
  primary: 'var(--fx-primary, #f5f7fb)',
  primaryText: 'var(--fx-primary-text, #0a0b0f)',
  /** the confirm button of a destructive dialog */
  danger: 'var(--fx-danger, #e5484d)',
  dangerText: 'var(--fx-danger-text, #fff)',
  scrim: 'var(--fx-scrim, rgb(3 4 6 / 0.6))',
  shadow: 'var(--fx-shadow, 0 40px 90px -30px rgb(0 0 0 / 0.95))',

  radiusS: 'var(--fx-radius-s, 8px)',
  radiusM: 'var(--fx-radius-m, 12px)',
  radiusL: 'var(--fx-radius-l, 18px)',

  fontDisplay: 'var(--fx-font-display, inherit)',
  fontMono: 'var(--fx-font-mono, ui-monospace, monospace)',
  textXs: 'var(--fx-text-xs, 0.75rem)',
  textS: 'var(--fx-text-s, 0.875rem)',
  textXl: 'var(--fx-text-xl, 1.375rem)',

  durationFast: 'var(--fx-duration-fast, 120ms)',
  duration: 'var(--fx-duration, 220ms)',
  ease: 'var(--fx-ease, cubic-bezier(0.2, 0.8, 0.2, 1))',
} as const;

const t = tokens;

/** the scrim and panel every modal (dialog, sheet, shortcuts help) shares */
export const modalStyles = css`
  .scrim {
    position: fixed;
    inset: 0;
    display: grid;
    place-items: center;
    padding: 16px;
    background: ${t.scrim};
    backdrop-filter: blur(6px);
    animation: fx-fade ${t.durationFast} ${t.ease} both;
  }

  .panel {
    display: flex;
    flex-direction: column;
    gap: 14px;
    border-radius: ${t.radiusL};
    background: ${t.surface};
    color: ${t.text};
    box-shadow: 0 0 0 1px ${t.borderStrong}, ${t.shadow};
    animation: fx-rise ${t.duration} ${t.ease} both;
  }

  h2 { margin: 0; font-family: ${t.fontDisplay}; font-size: ${t.textXl}; letter-spacing: -0.01em; }

  .field {
    padding: 11px 14px;
    border: 0;
    border-radius: ${t.radiusS};
    background: ${t.fill};
    box-shadow: inset 0 0 0 1px ${t.borderStrong};
    color: inherit;
    font: inherit;
    outline: none;
  }

  .field:focus { box-shadow: inset 0 0 0 1px ${t.accent}; }

  .actions { display: flex; justify-content: flex-end; gap: 10px; }

  @keyframes fx-fade { from { opacity: 0; } }
  @keyframes fx-rise { from { opacity: 0; transform: translateY(10px) scale(0.98); } }

  @media (prefers-reduced-motion: reduce) {
    .scrim, .panel { animation: none; }
  }
`;

/** a round button holding an icon */
export const iconButtonStyles = css`
  .icon-button {
    display: inline-grid;
    place-items: center;
    width: 32px;
    height: 32px;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: none;
    color: ${t.textMuted};
    cursor: pointer;
    transition: background ${t.durationFast} ${t.ease}, color ${t.durationFast} ${t.ease};
  }

  .icon-button:hover { color: ${t.text}; background: ${t.fillHover}; }
  .icon-button:focus-visible { outline: 2px solid ${t.accent}; outline-offset: 2px; }
  .icon-button svg { width: 20px; height: 20px; }
`;

/** inline icons, so the library needs no icon font; tagged, like the styles above, so a build that minifies `html`/`css` templates minifies these too */
export const icons = {
  close: html`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>`,
  previous: html`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>`,
  next: html`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>`,
  refresh: html`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.34-5.66M20 4v5h-5"/></svg>`,
} as const;
