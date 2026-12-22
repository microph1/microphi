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

export interface Moved {
  /** the old path, still served */
  from: string;
  /** where the page is now */
  to: string;
}

export const MOVED: Moved[];
export function movedPage(page: Moved): string;
