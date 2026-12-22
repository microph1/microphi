import { css } from '@microphi/flux';
import { modalStyles, tokens as t } from '../tokens';

/**
 * Styles for a sheet: a modal panel over a scrim, docked to the bottom on a
 * phone and centred on a wider screen. Include them in a component whose
 * template is `<div class="scrim"><div class="panel sheet">...</div></div>`;
 * inside: `.sheet__head` (an `h2` and a `span`), `.field` inputs and `.actions`.
 */
export const sheetStyles = css`
  ${modalStyles}

  .scrim { z-index: 70; }

  .sheet {
    width: min(100%, 480px);
    max-height: min(80vh, 640px);
    padding: 22px;
    overflow: hidden;
  }

  .sheet__head { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
  .sheet__head span { color: ${t.textMuted}; font-size: ${t.textS}; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

  @media (max-width: 599px) {
    .scrim { place-items: end stretch; padding: 0; }
    .sheet {
      width: 100%;
      max-height: 85vh;
      border-radius: ${t.radiusL} ${t.radiusL} 0 0;
      padding-bottom: calc(22px + env(safe-area-inset-bottom));
    }
  }
`;

/**
 * Puts one `<tag>` on <body> the first time it is called, so any component can
 * open a sheet without the app shell declaring it.
 */
export function mountOnce(tag: string): void {
  if (!document.body.querySelector(tag)) {
    document.body.append(document.createElement(tag));
  }
}
