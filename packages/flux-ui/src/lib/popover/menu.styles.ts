import { css } from '@microphi/flux';
import { tokens as t } from '../tokens';

/**
 * Styles for a popover menu shown with `showBeside`: include them in the
 * component that owns the menu. Classes: `.menu` (the `popover="manual"`
 * panel), `.head` (with `b` and `span`), `.item` (a button or link, with
 * `.icon` and `.end`; `.on` when selected), `.rule` and `.note`.
 */
export const menuStyles = css`
  .menu {
    /* undo the popover UA styles (centred, bordered, canvas colours) */
    position: fixed;
    inset: auto;
    margin: 0;
    border: 0;
    color: ${t.text};
    min-width: 230px;
    max-height: calc(100vh - 16px);
    overflow-y: auto;
    padding: 6px;
    border-radius: ${t.radiusM};
    background: ${t.surface};
    box-shadow: 0 0 0 1px ${t.borderStrong}, 0 24px 60px -18px rgb(0 0 0 / 0.95);
    animation: fx-pop ${t.durationFast} ${t.ease} both;
  }

  .head {
    padding: 8px 10px 10px;
    margin-bottom: 4px;
    box-shadow: inset 0 -1px 0 ${t.border};
  }

  .head b, .head span { display: block; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 260px; }
  .head b { font-size: ${t.textS}; }
  .head span { font-size: ${t.textXs}; color: ${t.textMuted}; }

  button.item, a.item {
    display: flex;
    align-items: center;
    gap: 12px;
    width: 100%;
    padding: 9px 10px;
    border: 0;
    border-radius: ${t.radiusS};
    background: none;
    color: ${t.text};
    font: inherit;
    font-size: ${t.textS};
    text-align: left;
    text-decoration: none;
    cursor: pointer;
  }

  .item:hover { background: ${t.fillHover}; }
  .item:focus-visible { outline: 2px solid ${t.accent}; outline-offset: -2px; }
  .item .icon { font-size: 18px; color: ${t.textMuted}; }
  .item .end { margin-left: auto; }
  .item.on .icon { color: ${t.accent}; }
  .rule { height: 1px; margin: 4px 6px; background: ${t.border}; }
  .note { padding: 8px 10px; font-size: ${t.textXs}; color: ${t.textFaint}; }

  @keyframes fx-pop { from { opacity: 0; transform: scale(0.97); } to { opacity: 1; transform: none; } }

  @media (prefers-reduced-motion: reduce) {
    .menu { animation: none; }
  }
`;
