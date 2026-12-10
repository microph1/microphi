const DOCS = 'https://github.com/microph1/microphi/blob/master/packages/flux-mcp/ERRORS.md';

/** see ERRORS.md for what each code means and how to fix it */
export type FluxMcpErrorCode = 'FLUXMCP001' | 'FLUXMCP002' | 'FLUXMCP003' | 'FLUXMCP004' | 'FLUXMCP005' | 'FLUXMCP006' | 'FLUXMCP007' | 'FLUXMCP008';

/**
 * Errors thrown by @microphi/flux-mcp. The message starts with the code and
 * ends with a link to its entry in ERRORS.md. The server turns them into tool
 * results with `isError: true`, so the agent reads the message.
 */
export class FluxMcpError extends Error {
  override readonly name = 'FluxMcpError';

  constructor(readonly code: FluxMcpErrorCode, message: string) {
    super(`${code}: ${message}\nSee ${DOCS}#${code.toLowerCase()}`);
  }
}
