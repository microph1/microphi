import { Component, OnDestroy, css, html } from '@microphi/flux';
import { footprintOf, kilobytes } from '../data/footprints';

const INSTALL = 'npm i @microphi/flux @microphi/di rxjs reflect-metadata';

/** a deterministic skyline: the same city on every load */
function skyline(): string {
  let seed = 7;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };

  let buildings = '';
  let windows = '';
  for (let x = 0; x < 1600;) {
    const width = 40 + Math.floor(random() * 90);
    const height = 90 + Math.floor(random() * 260);
    const y = 400 - height;
    buildings += `<rect x="${x}" y="${y}" width="${width}" height="${height}"/>`;

    // a few lit windows; most of the city is asleep
    for (let wy = y + 14; wy < 390; wy += 16) {
      for (let wx = x + 8; wx < x + width - 8; wx += 12) {
        const lit = random();
        if (lit > 0.93) {
          windows += `<rect x="${wx}" y="${wy}" width="4" height="6" class="${lit > 0.985 ? 'w-mag' : 'w-amb'}"/>`;
        }
      }
    }
    if (random() > 0.7) {
      // a rooftop antenna with a warning light
      windows += `<rect x="${x + width / 2}" y="${y - 28}" width="2" height="28" class="mast"/><circle cx="${x + width / 2 + 1}" cy="${y - 30}" r="2.5" class="beacon"/>`;
    }
    x += width + Math.floor(random() * 6);
  }

  return `<svg viewBox="0 0 1600 400" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
    <g class="far">${buildings}</g>${windows}</svg>`;
}

@Component({
  selector: 'site-hero',
  style: css`
    :host {
      display: block;
      position: relative;
      min-height: min(100vh, 940px);
      overflow: hidden;
      isolation: isolate;
    }

    /* the synthwave horizon, sinking into the fog behind the city */
    .horizon {
      position: absolute;
      inset: auto -40% 0 -40%;
      height: 62vh;
      z-index: -1;
      background:
        repeating-linear-gradient(90deg, rgba(255, 43, 214, 0.6) 0 1px, transparent 1px 72px),
        repeating-linear-gradient(0deg, rgba(255, 43, 214, 0.6) 0 1px, transparent 1px 48px);
      transform: perspective(340px) rotateX(64deg);
      transform-origin: bottom;
      mask-image: linear-gradient(to top, rgba(0, 0, 0, 0.9) 10%, transparent 80%);
      animation: drive 3.5s linear infinite;
    }

    @keyframes drive {
      from { background-position: 0 0, 0 0; }
      to { background-position: 0 0, 0 48px; }
    }

    .sun {
      position: absolute;
      right: 6%;
      bottom: 34vh;
      width: min(34vw, 440px);
      aspect-ratio: 1;

      z-index: -4;
      border-radius: 50%;
      background: linear-gradient(180deg, var(--amber) 0%, var(--amber-deep) 38%, var(--magenta) 78%);
      /* the sliced bands of a synthwave sun, blurred by smog */
      mask-image: repeating-linear-gradient(180deg, #000 0 14px, transparent 14px 20px);
      filter: blur(1.5px) saturate(1.15);
      opacity: 0.55;
    }

    .city {
      position: absolute;
      inset: auto 0 16vh 0;
      height: 36vh;
      z-index: -2;
    }

    .city svg {
      width: 100%;
      height: 100%;
    }

    .city .far rect {
      fill: #0a0318;
    }

    .city .w-amb {
      fill: var(--amber);
      opacity: 0.75;
    }

    .city .w-mag {
      fill: var(--magenta);
    }

    .city .mast {
      fill: #0a0318;
    }

    .city .beacon {
      fill: #ff3b3b;
      animation: beacon 2.4s ease-in-out infinite;
    }

    @keyframes beacon {
      0%, 60%, 100% { opacity: 0.15; }
      70% { opacity: 1; }
    }

    /* fog rolling over the street */
    .fog {
      position: absolute;
      inset: auto 0 0 0;
      height: 26vh;
      z-index: 0;
      pointer-events: none;
      background:
        radial-gradient(60% 80% at 20% 100%, rgba(255, 122, 60, 0.18), transparent 70%),
        linear-gradient(to top, rgba(7, 2, 15, 0.85) 0%, rgba(7, 2, 15, 0.25) 45%, transparent);
    }

    .content {
      position: relative;
      z-index: 1;
      max-width: var(--page-width);
      margin: 0 auto;
      padding: calc(var(--nav-height) + 11vh) 32px 28vh;
    }

    .eyebrow {
      font: 500 13px var(--mono);
      letter-spacing: 0.28em;
      text-transform: uppercase;
      color: var(--cyan);
      animation: rise 0.9s 0.1s both;
    }

    /* the neon sign */
    .sign {
      margin: 18px 0 8px;
      font: 400 clamp(64px, 12vw, 164px) / 0.9 var(--display);
      letter-spacing: 0.06em;
      color: #ffe3fa;
      text-shadow:
        0 0 2px #fff,
        0 0 8px var(--magenta-hot),
        0 0 18px var(--magenta),
        0 0 36px rgba(255, 43, 214, 0.8),
        0 0 80px rgba(255, 43, 214, 0.35);
      animation: rise 0.9s 0.2s both, flicker 7s 1.4s infinite;
    }

    .sign .tube {
      display: inline-block;
    }

    .sign .tube.weak {
      animation: buzz 4.3s 2s infinite;
    }

    @keyframes flicker {
      0%, 18%, 22%, 25%, 53%, 57%, 100% { opacity: 1; }
      20%, 24%, 55% { opacity: 0.45; }
    }

    @keyframes buzz {
      0%, 40%, 44%, 100% { opacity: 1; }
      42% { opacity: 0.2; }
    }

    h1 {
      margin: 0;
      max-width: 21ch;
      font: 600 clamp(30px, 4.2vw, 54px) / 1.08 var(--font);
      letter-spacing: -0.01em;
      animation: rise 0.9s 0.35s both;
    }

    h1 em {
      font-style: normal;
      color: var(--amber);

    }

    .lede {
      max-width: 58ch;
      margin: 22px 0 34px;
      font-size: 18px;
      color: var(--ink-200);
      animation: rise 0.9s 0.5s both;
    }

    .lede b {
      color: var(--text);
      font-weight: 600;
    }

    .lede code {
      font: 15px var(--mono);
      color: var(--cyan);
    }

    .badges {
      display: flex;
      flex-wrap: wrap;
      gap: 10px;
      margin: 26px 0 0;
      padding: 0;
      list-style: none;
      animation: rise 0.9s 0.42s both;
    }

    .badges li {
      padding: 6px 12px;
      font: 600 12px var(--font);
      letter-spacing: 0.14em;
      text-transform: uppercase;
      color: var(--ink-200);
      border: 1px solid var(--line);
      border-radius: 2px;
      background: rgba(7, 2, 15, 0.55);
    }

    /* the one that matters most: a cyan neon tube */
    .badges li.primary {
      color: var(--accent-ink);
      background: var(--cyan);
      border-color: var(--cyan);
    }

    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: 14px;
      align-items: center;
      animation: rise 0.9s 0.65s both;
    }

    .install {
      display: inline-flex;
      align-items: center;
      gap: 14px;
      max-width: 100%;
      padding: 8px 8px 8px 16px;
      font: 14px var(--mono);
      color: var(--ink-100);
      background: rgba(7, 2, 15, 0.8);
      border: 1px solid var(--line);
      border-radius: var(--radius);
    }

    .install > span {
      min-width: 0;
      overflow-x: auto;
      white-space: nowrap;
    }

    .install .prompt {
      color: var(--magenta-hot);
    }

    button,
    a.button {
      font: 600 15px var(--font);
      border-radius: var(--radius);
      cursor: pointer;
      text-decoration: none;
      white-space: nowrap;
      transition: color 150ms, background 150ms, border-color 150ms;
    }

    .install button {
      flex: none;
      padding: 6px 12px;
      font-size: 12px;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: var(--ink-100);
      background: transparent;
      border: 1px solid var(--line);
    }

    .install button:hover,
    .install button.copied {
      color: var(--cyan);
      border-color: var(--cyan);
    }

    a.button {
      padding: 13px 22px;
    }

    a.primary {
      color: var(--accent-ink);
      background: var(--magenta);
    }

    a.primary:hover {
      background: var(--magenta-hot);
    }

    a.ghost {
      color: var(--text);
      background: rgba(7, 2, 15, 0.55);
      border: 1px solid var(--line);
    }

    a.ghost:hover {
      border-color: var(--cyan);
    }

    .content > .install {
      display: flex;
      width: fit-content;
      margin-top: 18px;
      animation: rise 0.9s 0.75s both;
    }

    button:focus-visible,
    a:focus-visible {
      outline: 2px solid var(--cyan);
      outline-offset: 3px;
    }

    @keyframes rise {
      from { opacity: 0; transform: translateY(18px); filter: blur(4px); }
      to { opacity: 1; transform: none; filter: none; }
    }

    @media (prefers-reduced-motion: reduce) {
      *, .sign, .horizon {
        animation: none !important;
      }
    }
  `,
  template: html`
    <div class="sun"></div>
    <div class="horizon"></div>
    <div class="city" [innerHTML]="city"></div>
    <div class="fog"></div>

    <div class="content">
      <div class="eyebrow">@microphi/flux · web components</div>
      <div class="sign" aria-hidden="true"><span class="tube">FL</span><span class="tube weak">U</span><span class="tube">X</span></div>
      <h1>Built around RxJS. <em>{{ ratio }}× lighter.</em></h1>
      <ul class="badges" aria-label="Highlights">
        <li class="primary">RxJS built in</li>
        <li>Native custom elements</li>
        <li>Shadow DOM</li>
        <li>No virtual DOM</li>
        <li>Typed templates</li>
        <li>CSP-safe</li>
        <li>No dependencies</li>
      </ul>
      <p class="lede">
        Put an <b>Observable</b> in a component and the template shows its latest value: subscribed while the element
        is on the page, gone when it leaves. Every component is a <b>native custom element</b>, usable from plain HTML,
        React or Vue, with dependency injection and a store built on the same streams,
        and a whole app ships in <b>{{ fluxSize }} KB</b> gzipped, against <b>{{ angularSize }} KB</b> for Angular and <b>{{ reactSize }} KB</b> for React.
      </p>
      <div class="actions">
        <a class="button primary" href="/docs/quick-start">Get started</a>
        <a class="button ghost" href="#demo">Live demo</a>
      </div>
      <div class="install">
        <span><span class="prompt">$</span> {{ install }}</span>
        <button [class.copied]="copied" (click)="copy()">{{ copied ? 'Copied' : 'Copy' }}</button>
      </div>
    </div>
  `,
})
export class SiteHero implements OnDestroy {
  city = skyline();
  install = INSTALL;
  copied = false;

  fluxSize = kilobytes(footprintOf('flux').js.gzip);
  angularSize = kilobytes(footprintOf('Angular').js.gzip);
  reactSize = kilobytes(footprintOf('React').js.gzip);
  ratio = (footprintOf('Angular').js.gzip / footprintOf('flux').js.gzip).toFixed(1);

  private reset?: ReturnType<typeof setTimeout>;

  async copy() {
    await navigator.clipboard.writeText(INSTALL);
    this.copied = true;
    clearTimeout(this.reset);
    this.reset = setTimeout(() => {
      this.copied = false;
    }, 1800);
  }

  fxOnDestroy() {
    clearTimeout(this.reset);
  }
}
