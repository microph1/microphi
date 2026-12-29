import { compileString } from 'sass';
import { join } from 'node:path';

const loadPaths = [join(__dirname, '../scss')];

const compile = (source: string) => compileString(source, { loadPaths, style: 'expanded' }).css;

/** lightningcss (Vite 8) rejects a media query whose width is empty */
const emptyWidth = /@media[^{]*\((?:min|max)-width:\s*px\)/;

describe('@microphi/styles', () => {

  it('compiles the whole entry point with no empty media query', () => {
    const css = compile(`@use 'main';`);
    expect(css).toContain('@media (min-width: 640px)');
    expect(css).not.toMatch(emptyWidth);
  });

  it('keeps the output when $values is overridden, with no empty media query', () => {
    const css = compile(`
      @use 'variables' with ($values: ('0': 0, '1': 4px));
      @use 'display';
    `);
    expect(css).toContain('.fx-hidden');
    expect(css).not.toMatch(emptyWidth);
  });

  it('emits no media query for a breakpoint without a width', () => {
    const css = compile(`
      @use 'main' with ($breakpoints: ('': null, 'xs': '', 'sm': 640));
    `);
    expect(css).toContain('@media (min-width: 640px)');
    expect(css).toContain('@media (max-width: 640px)');
    expect(css).not.toMatch(emptyWidth);
    expect(css).not.toContain('xs\\:');
  });

});
