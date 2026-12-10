import data from './footprints.json';

/** sizes in bytes */
export interface Sizes {
  raw: number;
  gzip: number;
  brotli: number;
}

export interface Footprint {
  name: string;
  version: string;
  package: string;
  note?: string;
  js: Sizes;
  css: Sizes;
}

export interface Footprints {
  measuredAt: string;
  app: string;
  compression: string;
  frameworks: Footprint[];
}

/** written by scripts/measure-footprints.mjs */
export const FOOTPRINTS: Footprints = data;

export function footprintOf(name: string): Footprint {
  const footprint = FOOTPRINTS.frameworks.find((framework) => framework.name === name);
  if (!footprint) {
    throw new Error(`No footprint for ${name} in footprints.json; re-run scripts/measure-footprints.mjs`);
  }
  return footprint;
}

export const kilobytes = (bytes: number): string => (bytes / 1024).toFixed(1);
