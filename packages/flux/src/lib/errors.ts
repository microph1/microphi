const DOCS = 'https://github.com/microph1/microphi/blob/master/packages/flux/ERRORS.md';

/** see ERRORS.md for what each code means and how to fix it */
export type FluxErrorCode = 'FLUX001' | 'FLUX002' | 'FLUX003' | 'FLUX004' | 'FLUX005' | 'FLUX006' | 'FLUX007' | 'FLUX008' | 'FLUX009' | 'FLUX010' | 'FLUX011' | 'FLUX012' | 'FLUX013' | 'FLUX014' | 'FLUX015' | 'FLUX016' | 'FLUX017' | 'FLUX020' | 'FLUX021' | 'FLUX022' | 'FLUX023' | 'FLUX024' | 'FLUX025' | 'FLUX026' | 'FLUX027' | 'FLUX028' | 'FLUX030' | 'FLUX031' | 'FLUX032';

/**
 * Errors thrown by @microphi/flux. The message starts with the code and ends
 * with a link to its entry in ERRORS.md.
 */
export class FluxError extends Error {
  override readonly name = 'FluxError';

  constructor(readonly code: FluxErrorCode, message: string) {
    super(`${code}: ${message}\nSee ${DOCS}#${code.toLowerCase()}`);
  }
}
