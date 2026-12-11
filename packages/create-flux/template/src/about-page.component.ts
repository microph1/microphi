import { Component, html } from '@microphi/flux';

@Component({
  selector: 'about-page',
  template: html`
    <h1>About</h1>
    <p>Every component here is a native custom element: open the devtools and look for <code>&lt;app-shell&gt;</code>.</p>
  `,
})
export class AboutPage {}
