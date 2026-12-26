import { injector } from '@microphi/di';
import { Component, OnInit, Router, css, html, takeUntilDestroyed } from '@microphi/flux';
import { DOCS_NAV } from '../data/nav';

/**
 * The frame of every docs page: the grouped sidebar on the left, the page
 * (slotted) on the right. On narrow screens the sidebar folds into a menu
 * button above the page.
 */
@Component({
  selector: 'docs-shell',
  style: css`
    :host {
      display: block;
      max-width: var(--page-width);
      margin: 0 auto;
      padding: calc(var(--nav-height) + 24px) 32px 0;
    }

    .layout {
      display: grid;
      grid-template-columns: 232px minmax(0, 1fr);
      gap: 56px;
      align-items: start;
    }

    aside {
      position: sticky;
      top: calc(var(--nav-height) + 24px);
      max-height: calc(100vh - var(--nav-height) - 48px);
      overflow-y: auto;
      padding: 24px 8px 40px 0;
      overscroll-behavior: contain;
      scrollbar-width: none;
    }

    aside:hover {
      scrollbar-width: thin;
      scrollbar-color: var(--ink-700) transparent;
    }

    .toggle {
      display: none;
    }

    .title {
      margin: 0 0 8px;
      font: 600 11px / 1.4 var(--mono);
      letter-spacing: 0.2em;
      text-transform: uppercase;
      color: var(--amber);
    }

    ul {
      margin: 0 0 28px;
      padding: 0;
      list-style: none;
      border-left: 1px solid var(--line);
    }

    a {
      display: block;
      margin-left: -1px;
      padding: 5px 0 5px 14px;
      font-size: 14.5px;
      line-height: 1.4;
      color: var(--ink-200);
      text-decoration: none;
      border-left: 1px solid transparent;
      transition: color 120ms, border-color 120ms;
    }

    a:hover {
      color: var(--text);
      border-left-color: var(--ink-300);
    }

    a.active {
      color: var(--magenta-hot);
      border-left-color: var(--magenta);
    }

    a .ext {
      font-size: 12px;
      color: var(--muted);
    }

    a:focus-visible,
    button:focus-visible {
      outline: 2px solid var(--cyan);
      outline-offset: 2px;
      border-radius: 2px;
    }

    main {
      min-width: 0;
      padding-bottom: 96px;
    }

    @media (max-width: 960px) {
      :host {
        padding: calc(var(--nav-height) + 8px) 20px 0;
      }

      .layout {
        grid-template-columns: minmax(0, 1fr);
        gap: 0;
      }

      aside {
        position: static;
        max-height: none;
        padding: 0;
        overflow: visible;
      }

      .toggle {
        display: flex;
        align-items: center;
        justify-content: space-between;
        width: 100%;
        padding: 12px 14px;
        font: 600 12px var(--mono);
        letter-spacing: 0.16em;
        text-transform: uppercase;
        color: var(--text);
        background: rgba(24, 10, 61, 0.6);
        border: 1px solid var(--line);
        border-radius: var(--radius);
        cursor: pointer;
      }

      .toggle span {
        color: var(--muted);
        letter-spacing: 0;
        text-transform: none;
        font-weight: 400;
      }

      .groups {
        display: none;
        padding: 20px 4px 4px;
      }

      .groups.open {
        display: block;
      }
    }
  `,
  template: html`
    <div class="layout">
      <aside>
        <button class="toggle" [attr.aria-expanded]="open ? 'true' : 'false'" aria-controls="docs-groups" (click)="open = !open">
          Docs menu <span>{{ open ? 'close' : current }}</span>
        </button>
        <nav id="docs-groups" class="groups" [class.open]="open" aria-label="Documentation">
          <div fx-for="group of groups; track group.title">
            <p class="title">{{ group.title }}</p>
            <ul>
              <li fx-for="link of group.links; track link.href">
                <a fx-if="link.external" [href]="link.href" rel="external">{{ link.label }} <span class="ext">↗</span></a>
                <a fx-else [href]="link.href" [class.active]="isActive(link.href, path)" [attr.aria-current]="isActive(link.href, path) ? 'page' : null" (click)="open = false">{{ link.label }}</a>
              </li>
            </ul>
          </div>
        </nav>
      </aside>
      <main>
        <slot></slot>
      </main>
    </div>
  `,
})
export class DocsShell implements OnInit {
  readonly groups = DOCS_NAV;

  /** the path shown, for the active link */
  path = '';
  /** the mobile menu */
  open = false;

  fxOnInit() {
    injector(Router).route$.pipe(takeUntilDestroyed(this)).subscribe((route) => {
      this.path = route.path;
      this.open = false;
    });
  }

  /** the label of the page shown, for the folded menu */
  get current(): string {
    return this.groups.flatMap((group) => group.links).find((link) => this.isActive(link.href, this.path))?.label ?? '';
  }

  isActive(href: string, path: string): boolean {
    // /router/ada is still the routing page
    return path === href || (href !== '/docs' && href !== '/ecosystem' && path.startsWith(`${href}/`));
  }
}
