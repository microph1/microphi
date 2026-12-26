/** projects in production on microphi packages: the "Built with microphi" section of the home page */
export interface Project {
  name: string;
  url: string;
  /** what it is, one line */
  what: string;
  /** the UI it is built with */
  ui: 'flux' | 'Angular';
  packages: string[];
  /** the public repository, when the source is published */
  source?: string;
}

export const PROJECTS: Project[] = [
  {
    name: 'Microgamma',
    url: 'https://microgamma.io',
    what: 'A music player for the music you already own: one library, played on your machine, the box wired to your amp or your phone.',
    ui: 'flux',
    packages: ['flux', 'flux-ui', 'di', 'store', 'debug', 'styles'],
  },
  {
    name: 'Speakerlab',
    url: 'https://speakerlab.microphi.io',
    what: 'Loudspeaker design: drivers, cabinets and their simulated response, with an agent that works the same tools you do.',
    ui: 'flux',
    packages: ['flux', 'flux-ui', 'di', 'store', 'list', 'endpoint', 'sql', 'json-db', 'debug', 'styles', 'forma'],
  },
  {
    name: 'forma',
    url: 'https://forma.microphi.io',
    source: 'https://github.com/microph1/forma',
    what: 'Agent-first 3D CAD as one web component: a feature tree in JSON, built by OpenCascade in a Web Worker, drawn with three.js.',
    ui: 'flux',
    packages: ['flux', 'di'],
  },
  {
    name: 'The Cover',
    url: 'https://cover.microgamma.io',
    what: 'Prints CD jewel-case and cassette J-card sleeves as an A4 PDF, from Discogs artwork or your own pictures.',
    ui: 'flux',
    packages: ['flux', 'di', 'styles'],
  },
  {
    name: 'Testly',
    url: 'https://testly.microphi.io',
    what: 'Multiple-choice tests: write them, administer them to invited candidates, take them.',
    ui: 'Angular',
    packages: ['di', 'endpoint', 'sql', 'workos', 'ngx-shortcuts'],
  },
  {
    name: 'sonde',
    url: 'https://sonde.microphi.io',
    source: 'https://github.com/microph1/sonde',
    what: 'An OpenTelemetry receiver in Rust, with a console to explore the traces, metrics and logs it takes in.',
    ui: 'Angular',
    packages: ['store', 'styles'],
  },
];
