import * as ts from 'typescript';

/** an `@App({ declarations: [...] })` found in a project file */
export interface AppDeclaration {
  /** the class decorated with @App */
  name: string;
  fileName: string;
  /** names listed in `declarations` (identifiers only) */
  declarations: string[];
  /** the `declarations` array literal, or the decorator when it has none */
  start: number;
  /** position right before the array's `]`, where a new entry goes; undefined when there is no array */
  insertAt?: number;
}

function appOptions(decorator: ts.Decorator): ts.ObjectLiteralExpression | undefined {
  const call = decorator.expression;
  if (!ts.isCallExpression(call)) {
    return undefined;
  }
  const callee = call.expression;
  const name = ts.isIdentifier(callee) ? callee.text : ts.isPropertyAccessExpression(callee) ? callee.name.text : undefined;
  const [options] = call.arguments;
  return name === 'App' && options && ts.isObjectLiteralExpression(options) ? options : undefined;
}

/** every @App class in the file, with the components it declares */
export function findApps(file: ts.SourceFile): AppDeclaration[] {
  const apps: AppDeclaration[] = [];

  const visit = (node: ts.Node) => {
    if (ts.isClassDeclaration(node) && ts.canHaveDecorators(node)) {
      for (const decorator of ts.getDecorators(node) ?? []) {
        const options = appOptions(decorator);
        if (!options) {
          continue;
        }
        const property = options.properties.find((element): element is ts.PropertyAssignment =>
          ts.isPropertyAssignment(element) && ts.isIdentifier(element.name) && element.name.text === 'declarations');
        const array = property && ts.isArrayLiteralExpression(property.initializer) ? property.initializer : undefined;

        apps.push({
          name: node.name?.text ?? '(anonymous)',
          fileName: file.fileName,
          declarations: array ? array.elements.filter(ts.isIdentifier).map((element) => element.text) : [],
          start: (array ?? decorator).getStart(file),
          insertAt: array ? array.getEnd() - 1 : undefined,
        });
      }
    }
    ts.forEachChild(node, visit);
  };

  visit(file);
  return apps;
}
