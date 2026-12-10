/**
 * A span of generated code copied from a template, at `source`: an offset in
 * `file` (a templateUrl .html file) or, when `file` is unset, in the
 * component's own .ts file.
 */
export interface Mapping {
  generated: number;
  source: number;
  length: number;
  file?: string;
  /**
   * set for generated glue standing in front of a template token (`__ctx.`
   * before `user`): any position inside it maps to that whole token
   */
  glueFor?: number;
}

/** a whole binding: catches diagnostics that land on generated glue rather than on a copied token */
interface Fallback {
  generatedStart: number;
  generatedEnd: number;
  source: number;
  length: number;
  file?: string;
}

export interface SourcePosition {
  start: number;
  length: number;
  /** the templateUrl file, or undefined for the component's file */
  file?: string;
}

/**
 * Builds generated TypeScript while remembering which pieces came from the
 * template, so a diagnostic in generated code can be moved back onto it.
 */
export class Emitter {
  text = '';
  /** the file the template being emitted lives in; undefined for inline templates */
  sourceFile: string | undefined;
  private readonly mappings: Mapping[] = [];
  private readonly fallbacks: Fallback[] = [];

  emit(code: string): void {
    this.text += code;
  }

  mapped(code: string, source: number): void {
    this.mappings.push({ generated: this.text.length, source, length: code.length, file: this.sourceFile });
    this.text += code;
  }

  /** glue the compiler may report on (`__ctx.`), attributed to the `tokenLength` token at `source` */
  glue(code: string, source: number, tokenLength: number): void {
    this.mappings.push({ generated: this.text.length, source, length: code.length, glueFor: tokenLength, file: this.sourceFile });
    this.text += code;
  }

  private readonly silences: [number, number][] = [];

  /**
   * code that only helps the compiler (a guard repeated inside a handler):
   * its diagnostics duplicate ones reported elsewhere, so they are dropped
   */
  silent(fn: () => void): void {
    const start = this.text.length;
    fn();
    this.silences.push([start, this.text.length]);
  }

  isSilenced(generated: number): boolean {
    return this.silences.some(([start, end]) => generated >= start && generated < end);
  }

  /** maps whatever `fn` emits, when no token mapping is more precise, to `[source, source + length)` */
  covering(source: number, length: number, fn: () => void): void {
    const generatedStart = this.text.length;
    const file = this.sourceFile;
    fn();
    this.fallbacks.push({ generatedStart, generatedEnd: this.text.length, source, length: Math.max(1, length), file });
  }

  /** template position of a generated offset, or undefined for glue outside any binding */
  toSource(generated: number, length: number): SourcePosition | undefined {
    for (const mapping of this.mappings) {
      if (generated >= mapping.generated && generated < mapping.generated + mapping.length) {
        if (mapping.glueFor !== undefined) {
          return { start: mapping.source, length: Math.max(1, mapping.glueFor), file: mapping.file };
        }
        const delta = generated - mapping.generated;
        return { start: mapping.source + delta, length: Math.max(1, Math.min(length, mapping.length - delta)), file: mapping.file };
      }
    }

    let best: Fallback | undefined;
    for (const fallback of this.fallbacks) {
      const contains = generated >= fallback.generatedStart && generated <= fallback.generatedEnd;
      if (contains && (!best || fallback.generatedEnd - fallback.generatedStart < best.generatedEnd - best.generatedStart)) {
        best = fallback;
      }
    }
    return best ? { start: best.source, length: best.length, file: best.file } : undefined;
  }
}
