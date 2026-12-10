import { Component } from '../component.decorator';
import { Input } from '../input.decorator';

/** loaded by router.spec.ts through `import()`: <lazy-page> is defined only once it is */
@Component({
  selector: 'lazy-page',
  template: '<p>lazy {{ topic }}</p>',
})
export class LazyPage {
  @Input() topic?: string;
}
