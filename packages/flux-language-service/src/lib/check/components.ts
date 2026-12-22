import * as ts from 'typescript';

export interface TemplateSource {
  /**
   * the template as written; `${...}` substitutions are blanked out with
   * spaces so offsets stay aligned with the file
   */
  text: string;
  /** absolute offset of `text` in the file holding it */
  offset: number;
  /** set for a templateUrl template: the .html file; otherwise the template is inline in the component's file */
  fileName?: string;
}

export interface ComponentInfo {
  name: string;
  fileName: string;
  selector: string;
  exported: boolean;
  inputs: ReadonlySet<string>;
  /** event name → @Output property */
  outputs: ReadonlyMap<string, string>;
  template?: TemplateSource;
  /** `templateUrl` as written, with the position of its string in the component's file */
  templateUrl?: { url: string; start: number; length: number };
  /** a library component (from a manifest): the specifier its class is imported from */
  module?: string;
  /** where to report problems that have no better place */
  decoratorStart: number;
}

function decoratorsOf(node: ts.Node): readonly ts.Decorator[] {
  return ts.canHaveDecorators(node) ? ts.getDecorators(node) ?? [] : [];
}

function calleeName(decorator: ts.Decorator): string | undefined {
  const expression = decorator.expression;
  if (!ts.isCallExpression(expression)) {
    return undefined;
  }
  const callee = expression.expression;
  if (ts.isIdentifier(callee)) {
    return callee.text;
  }
  if (ts.isPropertyAccessExpression(callee)) {
    return callee.name.text;
  }
  return undefined;
}

function property(literal: ts.ObjectLiteralExpression, name: string): ts.Expression | undefined {
  for (const element of literal.properties) {
    if (ts.isPropertyAssignment(element) && (ts.isIdentifier(element.name) || ts.isStringLiteral(element.name)) && element.name.text === name) {
      return element.initializer;
    }
  }
  return undefined;
}

/** a string or template literal (optionally tagged, e.g. html`...`) as written in the file */
export function templateSource(node: ts.Expression, file: ts.SourceFile): TemplateSource | undefined {
  const literal = ts.isTaggedTemplateExpression(node) ? node.template : node;

  if (!ts.isStringLiteral(literal) && !ts.isNoSubstitutionTemplateLiteral(literal) && !ts.isTemplateExpression(literal)) {
    return undefined;
  }

  const start = literal.getStart(file) + 1;
  const end = literal.getEnd() - 1;
  let text = file.text.slice(start, end);

  if (ts.isTemplateExpression(literal)) {
    for (const span of literal.templateSpans) {
      // blank `${` + expression + `}`, keeping the length
      const from = span.expression.getStart(file) - 2 - start;
      const to = span.literal.getStart(file) + 1 - start;
      text = text.slice(0, from) + ' '.repeat(to - from) + text.slice(to);
    }
  }

  return { text, offset: start };
}

/** every @Component class in the file */
export function findComponents(file: ts.SourceFile): ComponentInfo[] {
  const components: ComponentInfo[] = [];

  const visit = (node: ts.Node) => {
    if (ts.isClassDeclaration(node) && node.name) {
      for (const decorator of decoratorsOf(node)) {
        if (calleeName(decorator) !== 'Component') {
          continue;
        }

        const [options] = (decorator.expression as ts.CallExpression).arguments;
        if (!options || !ts.isObjectLiteralExpression(options)) {
          continue;
        }

        const selector = property(options, 'selector');
        const template = property(options, 'template');
        const templateUrl = property(options, 'templateUrl');
        const inputs = new Set<string>();
        const outputs = new Map<string, string>();

        for (const member of node.members) {
          if (!member.name || !ts.isIdentifier(member.name)) {
            continue;
          }
          for (const decorator of decoratorsOf(member)) {
            const kind = calleeName(decorator);
            if (kind === 'Input') {
              inputs.add(member.name.text);
            } else if (kind === 'Output') {
              // @Output('event-name') renames the event; the property name is the default
              const [name] = (decorator.expression as ts.CallExpression).arguments;
              outputs.set(name && ts.isStringLiteralLike(name) ? name.text : member.name.text, member.name.text);
            }
          }
        }

        components.push({
          name: node.name.text,
          fileName: file.fileName,
          selector: selector && ts.isStringLiteralLike(selector) ? selector.text : '',
          exported: (ts.getCombinedModifierFlags(node) & ts.ModifierFlags.Export) !== 0,
          inputs,
          outputs,
          template: template ? templateSource(template, file) : undefined,
          templateUrl: templateUrl && ts.isStringLiteralLike(templateUrl)
            ? { url: templateUrl.text, start: templateUrl.getStart(file), length: templateUrl.getWidth(file) }
            : undefined,
          decoratorStart: decorator.getStart(file),
        });
      }
    }
    ts.forEachChild(node, visit);
  };

  visit(file);
  return components;
}
