export interface Page {
  /** the URL path the page is served at */
  path: string;
  /** the file it is written to, relative to dist/ */
  out: string;
  title: string;
  description: string;
  /** kept out of the sitemap and of search indexes */
  noindex?: boolean;
}

export const SITE_ORIGIN: string;
export const PAGES: Page[];
export function head(page: Page): string;
