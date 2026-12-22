const DOCS = 'https://github.com/microph1/microphi/blob/master/packages/flux-ui/ERRORS.md';

/** see ERRORS.md for what each code means and how to fix it */
export type FluxUiErrorCode = 'FXUI001';

/**
 * Errors thrown by @microphi/flux-ui. The message starts with the code and ends
 * with a link to its entry in ERRORS.md.
 */
export class FluxUiError extends Error {
  override readonly name = 'FluxUiError';

  constructor(readonly code: FluxUiErrorCode, message: string) {
    super(`${code}: ${message}\nSee ${DOCS}#${code.toLowerCase()}`);
  }
}
