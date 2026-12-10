import type { ToolContext } from '../context';
import { parseErrors, readDoc } from '../docs';
import type { ErrorEntry } from '../docs';
import { FluxMcpError } from '../errors';

export interface ExplainErrorInput {
  /** `FLUX005`, `flux5`, `5`, or a whole error message / stack trace containing the code */
  error: string;
}

export interface ExplainErrorResult {
  [key: string]: unknown;
  /** one entry per distinct FLUX code found in the input */
  errors: (ErrorEntry & { link: string })[];
}

const LINK = 'https://github.com/microph1/microphi/blob/master/packages/flux/ERRORS.md';

/** the FLUX codes mentioned in the input, normalised to FLUXnnn */
export function fluxCodes(text: string): string[] {
  const codes = [...text.matchAll(/\bFLUX[-_ ]?0*(\d{1,3})\b/gi)].map((match) => match[1]);
  if (codes.length === 0 && /^\s*0*\d{1,3}\s*$/.test(text)) {
    codes.push(text.trim());
  }
  return [...new Set(codes.map((digits) => `FLUX${digits.replace(/^0+(?=\d)/, '').padStart(3, '0')}`))];
}

export function explainError(context: ToolContext, input: ExplainErrorInput): ExplainErrorResult {
  const entries = parseErrors(readDoc(context.root, 'ERRORS.md'));
  const codes = fluxCodes(input.error);
  const known = [...entries.keys()].join(', ');

  if (codes.length === 0) {
    throw new FluxMcpError('FLUXMCP003', `No FLUX error code found in "${input.error.slice(0, 200)}". Pass the code (e.g. FLUX005) or the message of a FluxError; known codes: ${known}. TypeScript errors from \`check\` (TS codes) are not FLUX codes.`);
  }

  const errors = codes.map((code) => {
    const entry = entries.get(code);
    if (!entry) {
      throw new FluxMcpError('FLUXMCP003', `${code} is not in the ERRORS.md of the installed @microphi/flux; known codes: ${known}. Check the code, or update @microphi/flux if it is newer than the installed version.`);
    }
    return { ...entry, link: `${LINK}#${code.toLowerCase()}` };
  });

  return { errors };
}
