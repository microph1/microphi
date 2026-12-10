/** a span of generated code copied from the template, at `source` (absolute offset in the .ts file) */
export interface Mapping {
  generated: number;
  source: number;
  length: number;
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
}

/**
 * Builds generated TypeScript while remembering which pieces came from the
 * template, so a diagnostic in generated code can be moved back onto it.
 */
export class Emitter {
  text = '';
  private readonly mappings: Mapping[] = [];
  private readonly fallbacks: Fallback[] = [];

  emit(code: string): void {
    this.text += code;
  }

  mapped(code: string, source: number): void {
    this.mappings.push({ generated: this.text.length, source, length: code.length });
    this.text += code;
  }

  /** glue the compiler may report on (`__ctx.`), attributed to the `tokenLength` token at `source` */
  glue(code: string, source: number, tokenLength: number): void {
    this.mappings.push({ generated: this.text.length, source, length: code.length, glueFor: tokenLength });
    this.text += code;
  }

  /** maps whatever `fn` emits, when no token mapping is more precise, to `[source, source + length)` */
  covering(source: number, length: number, fn: () => void): void {
    const generatedStart = this.text.length;
    fn();
    this.fallbacks.push({ generatedStart, generatedEnd: this.text.length, source, length: Math.max(1, length) });
  }

  /** template position of a generated offset, or undefined for glue outside any binding */
  toSource(generated: number, length: number): { start: number; length: number } | undefined {
    for (const mapping of this.mappings) {
      if (generated >= mapping.generated && generated < mapping.generated + mapping.length) {
        if (mapping.glueFor !== undefined) {
          return { start: mapping.source, length: Math.max(1, mapping.glueFor) };
        }
        const delta = generated - mapping.generated;
        return { start: mapping.source + delta, length: Math.max(1, Math.min(length, mapping.length - delta)) };
      }
    }

    let best: Fallback | undefined;
    for (const fallback of this.fallbacks) {
      const contains = generated >= fallback.generatedStart && generated <= fallback.generatedEnd;
      if (contains && (!best || fallback.generatedEnd - fallback.generatedStart < best.generatedEnd - best.generatedStart)) {
        best = fallback;
      }
    }
    return best ? { start: best.source, length: best.length } : undefined;
  }
}
