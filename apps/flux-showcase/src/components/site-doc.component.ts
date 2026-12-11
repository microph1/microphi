import { Component, Input, OnChanges, css, html } from '@microphi/flux';
import { codeStyles, highlight, highlightHtml } from '../highlight';
import { DOCS, Doc, GUIDE_DOCS, PACKAGE_DOCS } from '../data/docs';
import { bands } from './shared.styles';

const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** prose in the data: `code` and [links](/path); other origins open as external */
function prose(text: string): string {
  return escape(text)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_match, label: string, href: string) =>
      `<a href="${href}"${href.startsWith('/') ? '' : ' rel="external"'}>${label}</a>`);
}

const code = (sample: string) => sample.trimStart().startsWith('<') ? highlightHtml(sample) : highlight(sample);

const anchor = (heading: string) => heading.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

interface Link {
  href: string;
  label: string;
}

/** a doc, ready for the template: prose as HTML, code highlighted */
function view(doc: Doc) {
  const group = PACKAGE_DOCS.includes(doc) ? PACKAGE_DOCS : GUIDE_DOCS;
  const base = group === PACKAGE_DOCS ? '/stack' : '/guides';
  const index = group.indexOf(doc);
  const link = (other: Doc | undefined): Link | undefined => other && { href: `${base}/${other.slug}`, label: other.title };

  return {
    ...doc,
    lead: doc.lead.map(prose),
    install: doc.install ? highlight(doc.install) : '',
    sections: doc.sections.map((section) => ({
      ...section,
      id: anchor(section.heading),
      text: (section.text ?? []).map(prose),
      list: (section.list ?? []).map(prose),
      rows: (section.rows ?? []).map(([term, what]) => ({ term: prose(term), what: prose(what) })),
      code: section.code ? code(section.code) : '',
      after: (section.after ?? []).map(prose),
    })),
    back: group === PACKAGE_DOCS ? { href: '/stack', label: 'The whole stack' } : { href: '/', label: 'Home' },
    previous: link(group[index - 1]),
    next: link(group[index + 1]),
  };
}

/**
 * The long pages: a package of the stack (/stack/:doc) or a guide
 * (/guides/:doc), read from src/data/docs.ts by the route's parameter.
 */
@Component({
  selector: 'site-doc',
  style: bands + codeStyles + css`
    :host {
      display: block;
      padding-top: 40px;
    }

    section.band {
      padding-top: 80px;
      padding-bottom: 40px;
    }

    h1 {
      margin: 10px 0 6px;
      font: 400 clamp(30px, 4.4vw, 52px) / 1.1 var(--display);
      letter-spacing: 0.02em;
      overflow-wrap: anywhere;
    }

    .tagline {
      margin: 0 0 28px;
      font: 500 15px var(--mono);
      letter-spacing: 0.06em;
      color: var(--amber);
    }

    .lead p {
      max-width: 68ch;
      margin: 0 0 16px;
      font-size: 18px;
      color: var(--ink-200);
    }

    .install {
      max-width: 760px;
      margin: 28px 0 0;
    }

    .links {
      display: flex;
      flex-wrap: wrap;
      gap: 22px;
      margin-top: 24px;
      font: 13px var(--mono);
    }

    a {
      color: var(--cyan);
      text-decoration: none;
    }

    a:hover {
      text-shadow: var(--glow-cyan);
    }

    .layout {
      display: grid;
      grid-template-columns: 220px minmax(0, 1fr);
      gap: 56px;
      align-items: start;
    }

    .toc {
      position: sticky;
      top: 90px;
      margin: 0;
      padding: 0 0 0 14px;
      list-style: none;
      border-left: 1px solid var(--line);
      font: 13px / 1.5 var(--mono);
    }

    .toc li + li {
      margin-top: 10px;
    }

    .toc a {
      color: var(--muted);
    }

    .toc a:hover {
      color: var(--cyan);
    }

    article {
      min-width: 0;
      max-width: 820px;
    }

    article section {
      scroll-margin-top: 80px;
      padding-bottom: 48px;
    }

    h2 {
      margin: 0 0 14px;
      font: 400 clamp(21px, 2.4vw, 28px) / 1.2 var(--display);
      letter-spacing: 0.02em;
    }

    h2::before {
      content: '// ';
      color: var(--magenta);
    }

    article p,
    article li {
      font-size: 16px;
      line-height: 1.7;
      color: var(--ink-200);
    }

    article p {
      margin: 0 0 14px;
    }

    article ul {
      margin: 0 0 14px;
      padding-left: 20px;
    }

    article li + li {
      margin-top: 8px;
    }

    article li::marker {
      color: var(--magenta);
    }

    code {
      font: 0.9em var(--mono);
      color: var(--cyan);
    }

    pre code {
      color: inherit;
    }

    pre {
      margin: 6px 0 18px;
    }

    table {
      width: 100%;
      margin: 4px 0 18px;
      border-collapse: collapse;
      font-size: 14.5px;
    }

    td {
      padding: 10px 14px 10px 0;
      vertical-align: top;
      border-top: 1px solid var(--line);
      color: var(--ink-200);
    }

    td:first-child {
      width: 36%;
      white-space: normal;
    }

    .pager {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 18px;
      padding-top: 28px;
      border-top: 1px solid var(--line);
      font: 14px var(--mono);
    }

    .pager a {
      display: block;
      padding: 14px 18px;
      border: 1px solid var(--line);
      border-radius: var(--radius);
    }

    .pager a:hover {
      border-color: var(--cyan);
    }

    .pager small {
      display: block;
      margin-bottom: 4px;
      font-size: 11px;
      letter-spacing: 0.2em;
      text-transform: uppercase;
      color: var(--muted);
    }

    .pager .next {
      grid-column: 2;
      text-align: right;
    }

    @media (max-width: 900px) {
      .layout {
        grid-template-columns: minmax(0, 1fr);
      }

      .toc {
        display: none;
      }

      td:first-child {
        width: 45%;
      }
    }
  `,
  template: html`
    <section class="band" fx-if="page">
      <div class="kicker">{{ page.kicker }}</div>
      <h1>{{ page.title }}</h1>
      <p class="tagline">{{ page.tagline }}</p>
      <div class="lead">
        <p fx-for="paragraph of page.lead; track paragraph" [innerHTML]="paragraph"></p>
      </div>
      <pre class="install" fx-if="page.install" [innerHTML]="page.install"></pre>
      <div class="links">
        <a [href]="page.source" rel="external">source →</a>
        <a fx-if="page.npm" [href]="page.npm" rel="external">npm →</a>
        <a [href]="page.back.href">← {{ page.back.label }}</a>
      </div>
    </section>

    <section class="band" fx-if="page">
      <div class="layout">
        <ul class="toc">
          <li fx-for="section of page.sections; track section.id"><a [href]="'#' + section.id">{{ section.heading }}</a></li>
        </ul>

        <article>
          <section fx-for="section of page.sections; track section.id" [id]="section.id">
            <h2>{{ section.heading }}</h2>
            <p fx-for="paragraph of section.text; track paragraph" [innerHTML]="paragraph"></p>
            <ul fx-if="section.list.length > 0">
              <li fx-for="item of section.list; track item" [innerHTML]="item"></li>
            </ul>
            <table fx-if="section.rows.length > 0">
              <tr fx-for="row of section.rows; track row.term">
                <td [innerHTML]="row.term"></td>
                <td [innerHTML]="row.what"></td>
              </tr>
            </table>
            <pre fx-if="section.code" [innerHTML]="section.code"></pre>
            <p fx-for="paragraph of section.after; track paragraph" [innerHTML]="paragraph"></p>
          </section>

          <nav class="pager">
            <a class="previous" fx-if="page.previous" [href]="page.previous.href"><small>Previous</small>{{ page.previous.label }}</a>
            <a class="next" fx-if="page.next" [href]="page.next.href"><small>Next</small>{{ page.next.label }}</a>
          </nav>
        </article>
      </div>
    </section>

    <section class="band" fx-if="!page">
      <div class="kicker">404</div>
      <h1>No such page</h1>
      <p class="tagline">Nothing is documented under this name.</p>
      <div class="links"><a href="/stack">← The whole stack</a></div>
    </section>
  `,
})
export class SiteDoc implements OnChanges<SiteDoc> {
  /** the slug, from :doc */
  @Input() doc?: string;

  page: ReturnType<typeof view> | undefined = undefined;

  fxOnChanges() {
    const doc = DOCS.find((candidate) => candidate.slug === this.doc);
    this.page = doc ? view(doc) : undefined;
  }
}
