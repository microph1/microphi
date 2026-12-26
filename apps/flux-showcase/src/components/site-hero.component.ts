import { Component, OnDestroy, css, html } from '@microphi/flux';
import { footprintOf, kilobytes } from '../data/footprints';
import { timerCpuRatio } from '../data/benchmarks';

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

    .tagline {
      max-width: 40ch;
      margin: 18px 0 0;
      font: 500 22px / 1.35 var(--font);
      color: var(--text);
      animation: rise 0.9s 0.4s both;
    }

    .lede {
      max-width: 58ch;
      margin: 14px 0 34px;
      font-size: 18px;
      color: var(--ink-200);
      animation: rise 0.9s 0.5s both;
    }

    .lede b {
      color: var(--text);
      font-weight: 600;
    }

    /* the measured claims, each with its comparator and a link to its method */
    .facts {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 1px;
      max-width: 980px;
      margin: 40px 0 0;
      padding: 0;
      list-style: none;
      background: var(--line);
      border: 1px solid var(--line);
      border-radius: var(--radius);
      overflow: hidden;
      animation: rise 0.9s 0.85s both;
    }

    .facts a {
      display: flex;
      flex-direction: column;
      gap: 6px;
      height: 100%;
      padding: 16px 18px;
      text-decoration: none;
      background: rgba(7, 2, 15, 0.8);
      transition: background 150ms;
    }

    .facts a:hover {
      background: rgba(13, 2, 33, 0.95);
    }

    .facts b {
      font: 600 16px / 1.3 var(--font);
      color: var(--cyan);
    }

    .facts span {
      font-size: 13.5px;
      line-height: 1.5;
      color: var(--ink-200);
    }

    @media (max-width: 860px) {
      .facts {
        grid-template-columns: minmax(0, 1fr);
      }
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
      <div class="eyebrow">@microphi/flux · open source, MIT</div>
      <div class="sign" aria-hidden="true"><span class="tube">FL</span><span class="tube weak">U</span><span class="tube">X</span></div>
      <h1>Streams in. <em>Elements out.</em></h1>
      <p class="tagline">The reactive front-end framework built around RxJS, rendering native web components.</p>
      <p class="lede">
        Bind an <b>Observable</b> in a template and flux renders its latest value, subscribing while the element is on
        the page and unsubscribing when it leaves. Every component is a <b>native custom element</b> that works in plain
        HTML, React or Vue. Dependency injection and a store come with it, built on the same streams.
      </p>
      <div class="actions">
        <a class="button primary" href="/docs/quick-start">Get started</a>
        <a class="button ghost" href="/playground">Try the playground</a>
      </div>
      <div class="install">
        <span><span class="prompt">$</span> {{ install }}</span>
        <button [class.copied]="copied" (click)="copy()">{{ copied ? 'Copied' : 'Copy' }}</button>
      </div>
      <ul class="facts" aria-label="Measured">
        <li>
          <a href="#size">
            <b>{{ ratio }}× smaller than Angular</b>
            <span>{{ fluxSize }} KB vs {{ angularSize }} KB gzipped for the same counter app, flux's figure with DI and RxJS. Zoneless Angular: {{ zonelessSize }} KB, React: {{ reactSize }} KB.</span>
          </a>
        </li>
        <li>
          <a href="#updates">
            <b>React and Vue use {{ cpuRatio }}× the CPU</b>
            <span>Per update, on 1000 rows changed from a timer. On a 1000-row click, Angular is faster than flux.</span>
          </a>
        </li>
        <li>
          <a href="/ecosystem">
            <b>No runtime dependencies</b>
            <span>flux, flux-ui, di, store and list install nothing of their own. Peers: rxjs and reflect-metadata.</span>
          </a>
        </li>
      </ul>
    </div>
  `,
})
export class SiteHero implements OnDestroy {
  city = skyline();
  install = INSTALL;
  copied = false;

  fluxSize = kilobytes(footprintOf('flux').js.gzip);
  angularSize = kilobytes(footprintOf('Angular').js.gzip);
  zonelessSize = kilobytes(footprintOf('Angular zoneless').js.gzip);
  reactSize = kilobytes(footprintOf('React').js.gzip);
  ratio = (footprintOf('Angular').js.gzip / footprintOf('flux').js.gzip).toFixed(1);
  cpuRatio = timerCpuRatio();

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
