import { Component, Input, OnChanges, OnInit, css, html } from '@microphi/flux';
import { codeStyles, highlight, highlightHtml } from '../highlight';
import { DOCS, Doc, PACKAGE_DOCS } from '../data/docs';
import { neighbours } from '../data/nav';
import { docStyles } from './doc.styles';
import './docs-shell.component';

const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** prose in the data: `code` and [links](/path); other origins open as external */
function prose(text: string): string {
  return escape(text)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_match, label: string, href: string) =>
      `<a href="${href}"${/^[/#]/.test(href) ? '' : ' rel="external"'}>${label}</a>`);
}

const code = (sample: string) => sample.trimStart().startsWith('<') ? highlightHtml(sample) : highlight(sample);

const anchor = (heading: string) => heading.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** where a doc lives: the introduction is /docs itself */
export function docPath(doc: Doc): string {
  if (PACKAGE_DOCS.includes(doc)) {
    return `/ecosystem/${doc.slug}`;
  }
  return doc.slug === 'introduction' ? '/docs' : `/docs/${doc.slug}`;
}

/** a doc, ready for the template: prose as HTML, code highlighted */
function view(doc: Doc) {
  const isPackage = PACKAGE_DOCS.includes(doc);

  return {
    ...doc,
    kicker: isPackage ? `Ecosystem · ${doc.kicker}` : doc.kicker,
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
    ...neighbours(docPath(doc)),
  };
}

/**
 * The long pages: the docs (/docs, /docs/:doc) and a package of the
 * ecosystem (/ecosystem/:doc), read from src/data/docs.ts by the route's
 * parameter, in the docs frame.
 */
@Component({
  selector: 'site-doc',
  style: codeStyles + docStyles + css`
    :host {
      display: block;
    }
  `,
  template: html`
    <docs-shell>
      <div class="page" fx-if="page">
        <article>
          <header>
            <div class="kicker">{{ page.kicker }}</div>
            <h1>{{ page.title }}</h1>
            <p class="tagline">{{ page.tagline }}</p>
            <div class="lead">
              <p fx-for="paragraph of page.lead; track paragraph" [innerHTML]="paragraph"></p>
            </div>
            <pre class="install" fx-if="page.install" [innerHTML]="page.install"></pre>
            <div class="links">
              <a [href]="page.source" rel="external">Source on GitHub ↗</a>
              <a fx-if="page.npm" [href]="page.npm" rel="external">npm ↗</a>
            </div>
          </header>

          <section fx-for="section of page.sections; track section.id" [id]="section.id">
            <h2><a class="hash" [href]="'#' + section.id" aria-hidden="true" tabindex="-1">#</a>{{ section.heading }}</h2>
            <p fx-for="paragraph of section.text; track paragraph" [innerHTML]="paragraph"></p>
            <ul fx-if="section.list.length > 0">
              <li fx-for="item of section.list; track item" [innerHTML]="item"></li>
            </ul>
            <div class="table" fx-if="section.rows.length > 0">
              <table>
                <tr fx-for="row of section.rows; track row.term">
                  <td [innerHTML]="row.term"></td>
                  <td [innerHTML]="row.what"></td>
                </tr>
              </table>
            </div>
            <pre fx-if="section.code" [innerHTML]="section.code"></pre>
            <p fx-for="paragraph of section.after; track paragraph" [innerHTML]="paragraph"></p>
          </section>

          <nav class="pager" aria-label="Previous and next page">
            <a class="previous" fx-if="page.previous" [href]="page.previous.href"><small>Previous</small>{{ page.previous.label }}</a>
            <a class="next" fx-if="page.next" [href]="page.next.href"><small>Next</small>{{ page.next.label }}</a>
          </nav>
        </article>

        <nav class="toc" aria-label="On this page">
          <p class="title">On this page</p>
          <ul>
            <li fx-for="section of page.sections; track section.id"><a [href]="'#' + section.id">{{ section.heading }}</a></li>
          </ul>
        </nav>
      </div>

      <article fx-if="!page">
        <header>
          <div class="kicker">404</div>
          <h1>No such page</h1>
          <p class="tagline">Nothing is documented under this name.</p>
          <div class="links"><a href="/docs">← Docs</a><a href="/ecosystem">← Ecosystem</a></div>
        </header>
      </article>
    </docs-shell>
  `,
})
export class SiteDoc implements OnInit, OnChanges<SiteDoc> {
  /** the slug, from :doc; none on /docs */
  @Input() doc: string | undefined = undefined;

  page: ReturnType<typeof view> | undefined = undefined;

  fxOnInit() {
    this.show();
  }

  fxOnChanges() {
    this.show();
  }

  private show() {
    const slug = this.doc ?? 'introduction';
    const doc = DOCS.find((candidate) => candidate.slug === slug);
    this.page = doc ? view(doc) : undefined;
  }
}
