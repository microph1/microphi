import { injector } from '@microphi/di';
import { Router } from '@microphi/flux';
import { Countly } from '@microphi/countly-web';
import { Events } from '@microphi/countly-web/events';
import { Sessions } from '@microphi/countly-web/sessions';
import { Views } from '@microphi/countly-web/views';
import { COUNTLY } from './config';

/**
 * Countly analytics for www.microphi.io: sessions, one view per route the
 * router shows (the SDK's own history hooks are off: the router owns the
 * URL), and a click event for the hero calls to action and the install line.
 * Anonymous: no Users feature, no consent feature; Global Privacy Control is
 * honoured by the caller, which never starts this module.
 */
export function startCountly(): void {
  const countly = new Countly({
    url: COUNTLY.url,
    appKey: COUNTLY.appKey,
    features: [Sessions, Events, [Views, { auto: false }]],
  });

  injector(Router).route$.subscribe(({ path }) => countly.get(Views).track(path));

  // the buttons live in shadow roots: the composed path finds them from the document
  document.addEventListener('click', (event) => {
    for (const node of event.composedPath()) {
      if (!(node instanceof HTMLElement)) continue;
      if (node instanceof HTMLAnchorElement && node.classList.contains('button') && event.composedPath().some((n) => n instanceof HTMLElement && n.localName === 'site-hero')) {
        const target = node.getAttribute('href') === '/playground' ? 'playground' : 'get_started';
        countly.get(Events).add({ key: 'hero_cta', segmentation: { target } });
        return;
      }
      if (node instanceof HTMLButtonElement && node.parentElement?.classList.contains('install')) {
        countly.get(Events).add({ key: 'copy_install' });
        return;
      }
    }
  });
}
