import { ToolContext } from '../context';
import { SHOWCASE } from '../../testing/project';
import { explainError, fluxCodes } from './explain-error';

describe('fluxCodes', () => {
  it.each([
    ['FLUX005', ['FLUX005']],
    ['flux5', ['FLUX005']],
    ['FLUX-011', ['FLUX011']],
    ['5', ['FLUX005']],
    [' 020 ', ['FLUX020']],
    ['FluxError: FLUX003: Unexpected token at column 4\nSee https://x/ERRORS.md#flux003', ['FLUX003']],
    ['FLUX008 then FLUX009 then FLUX008', ['FLUX008', 'FLUX009']],
    ['FLUXMCP001: no tsconfig', []],
    ['TS2339', []],
  ])('reads %j as %j', (text, codes) => {
    expect(fluxCodes(text)).toEqual(codes);
  });
});

describe('explainError', () => {
  const context = new ToolContext(SHOWCASE);

  it('returns title, cause, fix and link for a code', () => {
    const [entry] = explainError(context, { error: 'FLUX008' }).errors;

    expect(entry).toEqual({
      code: 'FLUX008',
      title: 'An `fx-else` element does not follow an `fx-if` element.',
      cause: '`fx-else` belongs to the `fx-if` element immediately before it; only whitespace and comments may sit between them.',
      fix: 'move the `fx-else` element right after its `fx-if` element.',
      link: 'https://github.com/microph1/microphi/blob/master/packages/flux/ERRORS.md#flux008',
    });
  });

  it('says when a code is no longer thrown', () => {
    const [entry] = explainError(context, { error: 'FLUX001' }).errors;

    expect(entry.status).toBe('No longer thrown since the compiled renderer: a call to a missing method is now `FLUX005`.');
    expect(entry.title).toBe('An event binding calls a method that does not exist.');
    expect(entry.cause).toContain('(click)="save()"');
  });

  it('explains every code in a pasted message', () => {
    const result = explainError(context, { error: 'Error: FLUX020: route invalid\n    at provideRouter\nCaused by FLUX021' });

    expect(result.errors.map((entry) => entry.code)).toEqual(['FLUX020', 'FLUX021']);
  });

  it('explains every code of ERRORS.md with a title and a fix', () => {
    for (const code of ['FLUX003', 'FLUX004', 'FLUX005', 'FLUX006', 'FLUX007', 'FLUX009', 'FLUX010', 'FLUX011', 'FLUX012', 'FLUX013', 'FLUX014', 'FLUX015', 'FLUX022', 'FLUX023', 'FLUX024', 'FLUX025']) {
      const [entry] = explainError(context, { error: code }).errors;
      expect(entry.title, code).not.toBe('');
      expect(entry.fix, code).not.toBe('');
    }
  });

  it('fails with FLUXMCP003 when there is no code, listing the known ones', () => {
    expect(() => explainError(context, { error: 'TS2339: Property x does not exist' })).toThrow(/^FLUXMCP003: No FLUX error code found .* known codes: FLUX001, FLUX002/s);
  });

  it('fails with FLUXMCP003 for a code ERRORS.md does not have', () => {
    expect(() => explainError(context, { error: 'FLUX999' })).toThrow(/^FLUXMCP003: FLUX999 is not in the ERRORS.md/);
  });
});
