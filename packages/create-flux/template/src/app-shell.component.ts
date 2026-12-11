import { Component, css, html } from '@microphi/flux';

/** the page frame: navigation, and the routed page in <router-outlet> */
@Component({
  selector: 'app-shell',
  style: css`
    :host {
      display: block;
      max-width: 720px;
      margin: 0 auto;
      padding: 24px;
    }

    nav {
      display: flex;
      gap: 16px;
      margin-bottom: 32px;
    }
  `,
  template: html`
    <nav>
      <a href="/">Home</a>
      <a href="/about">About</a>
    </nav>
    <router-outlet></router-outlet>
  `,
})
export class AppShell {}
