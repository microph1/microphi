# @microphi/flux errors

Every error flux throws is a `FluxError`: `error.code` is one of the codes below, and the message starts with the code and ends with a link here.

## FLUX001

**An event binding calls a method that does not exist.**

`(click)="save()"` looks `save` up on the component's controller, then on its parent controller (inside `fx-for`).

Fix: check the method name in the template and that it is a method of the component class.

## FLUX002

**A `[[property]]` binding targets an element with no controller.**

`[[prop]]` sets an input on a child component; the child element exists but its component was never registered, so it has no controller.

Fix: import the child component (its module must run, so its `@Component` registers the custom element) before the parent renders.

## FLUX003

**A template expression does not parse.**

Every binding (`{{ }}`, `[prop]`, `[[input]]`, `(event)`) is parsed by flux's own expression parser, which supports a subset of JavaScript: literals, array/object literals, names, `a.b`, `a?.b`, `a[k]`, calls, `! - +`, arithmetic, comparisons, `&& || ??`, `c ? a : b`, assignment and pipes (`value | name:arg`). The message gives the column of the problem.

Fix: rewrite the expression within that subset; move anything more complex into a component method or getter.

## FLUX004

**A template expression accesses `__proto__`, `constructor` or `prototype`.**

Those properties lead from any value to `Function`, i.e. to running arbitrary code, so templates may not reach them.

Fix: expose the value you need through a component property or method.

## FLUX005

**A template expression calls something that is not a function.**

`save()` was looked up (locals first, then the component) and the value found is not a function, often because of a typo or a missing method.

Fix: check the name in the template and declare the method on the component.

## FLUX006

**A template expression uses a pipe that is not registered.**

`{{ value | currency }}` looks `currency` up among the pipes registered with `registerPipe` when the expression runs.

Fix: call `registerPipe('currency', fn)` before the component renders.

## FLUX007

**A template expression assigns through `null` or `undefined`.**

`(click)="form.name = 'x'"` needs `form` to be an object when the handler runs.

Fix: initialise the object in the component (e.g. `form = { name: '' }`).
