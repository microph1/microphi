/* eslint-disable @typescript-eslint/no-explicit-any */
import { Injectable } from '@microphi/di';
import { Subject } from 'rxjs';
import { FxComponent, addWatchers, connectStreams, disconnectStreams, watchReads } from './add-watcher';
import { start$ } from './app.decorator';
import { getInputMetadata } from './input.decorator';
import { EventEmitter, getOutputMetadata } from './output.decorator';
import { getHostListeners } from './decorators/host-listener.decorator';
import { getViewChildMetadata } from './decorators/view-child.decorator';
import { getHydrateFromMetadata, readFromStorage, writeToStorage } from './hydrate-from/hydrate-from.decorator';
import { FluxError } from './errors';
import { MarkForCheckSymbol } from './mark-for-check';
import { LifecycleSymbol, endLife } from './lifecycle';
import { devtools, reportError } from './devtools-hook';
import { TemplatePlan, compileTemplate, templateReads } from './render/template-compiler';
import { Claim, hydration } from './render/hydration';
import { View, ViewHost } from './render/view';

export { pipes, registerPipe } from './pipes';
export type { Pipe, FluxPipes } from './pipes';


export type Directive = (node: Element, value: any, controller: any) => void;

export const directives: { [name: string]: Directive; } = {};

export function registerDirective(name: string, fn: (node: any, value: string, controller: any) => void) {
  directives[name] = fn;
}

const globalStyles: string[] = [];
export function registerGlobalStyles(...styles: string[]) {
  globalStyles.push(...styles);
}

export interface FxElement<T> {
  controller: T;
}

const ComponentSymbol = Symbol('@Component');

export interface ComponentOptions {
  selector: string;
  template?: string;
  templateUrl?: string;
  inputs?: string[];
  style?: string;
  styleUrls?: string[];
}

export interface OnInit {
  fxOnInit(): void;
}

export function hasOnInit(instance: unknown): instance is OnInit {
  return typeof (instance as OnInit).fxOnInit === 'function';
}


export interface OnViewInit {
  fxOnViewInit(): void;
}

export function hasOnViewInit(instance: unknown): instance is OnViewInit {
  return typeof (instance as OnViewInit).fxOnViewInit === 'function';
}

export interface OnDestroy {
  fxOnDestroy(): void;
}

export function hasOnDestroy(instance: unknown): instance is OnDestroy {
  return typeof (instance as OnDestroy).fxOnDestroy === 'function';
}

export interface PropertyChange<k extends string|number|symbol, T = unknown> {
  name: k;
  oldValue: T;
  newValue: T;
}

/** the inputs that changed since the last call, keyed by input name */
export type Changes<T extends object> = {
  [k in keyof T]: PropertyChange<k, T[k]>;
};


export interface OnChanges<T extends object> {
  fxOnChanges(changes: Partial<Changes<T>>): void;
}

export function hasOnChange(instance: unknown): instance is OnChanges<any> {
  return typeof (instance as OnChanges<any>).fxOnChanges === 'function';
}

function kebab(name: string): string {
  return name.replace(/[A-Z]/g, (char) => `-${char.toLowerCase()}`);
}

/** the template source as written: the compiler needs its original attribute casing */
function loadTemplate(options: ComponentOptions): Promise<string> {
  const { template, templateUrl, selector } = options;

  if (template !== undefined) {
    return Promise.resolve(template);
  }

  if (templateUrl) {
    return fetch(templateUrl)
      .then((response) => {
        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }
        return response.text();
      })
      .catch((error) => {
        // render the component empty rather than leave it waiting forever
        reportError(new FluxError('FLUX012', `<${selector}> could not load its templateUrl "${templateUrl}" (${error?.message ?? error}); check the URL and that the server serves it.`));
        return '';
      });
  }

  return Promise.resolve('');
}

/** prerendered elements not mounted yet, with the mounts of the prerendered children waiting for them */
const unmounted = new WeakMap<Element, (() => void)[]>();

/** runs `fn` once every component declared in @App is defined (immediately if already so) */
function whenStarted(fn: () => void): void {
  start$.subscribe({ complete: fn });
}

export function Component(options: ComponentOptions): ClassDecorator {

  const templateLoaded = loadTemplate(options);
  let plan: TemplatePlan | undefined;
  /** the component properties the template reads, from the plan */
  let reads: Set<string> | undefined;

  return (target: any) => {

    const inputs: string[] = getInputMetadata(target) || [];
    options.inputs = inputs;
    Reflect.defineMetadata(ComponentSymbol, options, target);

    // attribute names arrive lowercased: accept both `firstname` and `first-name` for `firstName`
    const attributeToInput = new Map<string, string>();
    for (const input of inputs) {
      attributeToInput.set(input.toLowerCase(), input);
      attributeToInput.set(kebab(input), input);
    }

    // the controller available inside every custom element
    const klass = class extends target {
      nativeElement!: HTMLElement;

      propertyChange = new Subject<any>();

      constructor(...args: any[]) {
        super(...args);

        // the initializer (if any) is the default; a stored value wins
        for (const { property, storage, key, options: storageOptions } of hydrated) {
          const stored = readFromStorage(storage, key, storageOptions?.parser);
          this[property] = stored !== undefined ? stored : this[property];
        }

        addWatchers(this as unknown as FxComponent);

        if (hydrated.length > 0) {
          const byProperty = new Map(hydrated.map((entry) => [entry.property, entry]));
          this.propertyChange.subscribe(({ payload }) => {
            const entry = byProperty.get(payload.name);
            if (entry) {
              writeToStorage(entry.storage, entry.key, payload.newValue, entry.options?.serializer);
            }
          });
        }
      }

      setNativeElement(element: HTMLElement) {
        this.nativeElement = element;

        for (const { property, event } of getOutputMetadata(target)) {
          const emitter = this[property];
          if (!(emitter instanceof EventEmitter)) {
            throw new FluxError('FLUX015', `@Output() ${property} on <${options.selector}> is not an EventEmitter; initialise it: \`@Output() ${property} = new EventEmitter<T>();\`.`);
          }
          emitter.connect(element, event);
        }
      }
    };

    // shadow @HydrateFrom's storage accessors with plain properties, so
    // initializers create ordinary own properties that addWatchers can watch
    const hydrated = getHydrateFromMetadata(target);
    for (const { property } of hydrated) {
      Object.defineProperty(klass.prototype, property, { value: undefined, writable: true, configurable: true });
    }
    // on the prototype, so destroyed(this) also works in field initializers
    Object.defineProperty(klass.prototype, LifecycleSymbol, { value: true });

    class FluxElement extends HTMLElement {
      static observedAttributes = [...attributeToInput.keys()];

      /** lets `[prop]` bindings find an input whose name the HTML parser lowercased */
      static fxInputs = inputs;

      public fxId = Math.random().toString(36).slice(2);

      readonly controller = new klass(this);

      private view?: View;
      private initialised = false;
      /** connected, or removed in this task and maybe about to come back */
      private alive = false;
      /** fxOnInit ran in the current life */
      private lifeBegun = false;
      private pending: Set<string> | 'all' | null = null;
      private inputChanges: Record<string, PropertyChange<string>> = {};
      private flushScheduled = false;
      /** why the pending full update was requested, for the devtools */
      private reason?: string;
      /** the element arrived with a declarative shadow root holding server markup */
      private prerendered = false;

      private readonly host: ViewHost = {
        controller: this.controller,
        requestUpdate: (reason: string) => {
          this.pending = 'all';
          this.reason = reason;
          this.scheduleFlush();
        },
      };

      get content(): Node {
        return this.shadowRoot!;
      }

      constructor() {
        super();

        // a prerendered element arrives with a declarative shadow root: keep
        // showing it until mount() swaps in the live view (attachShadow would
        // empty it now, and the page would flash blank while templates load)
        if (this.shadowRoot) {
          this.prerendered = true;
          unmounted.set(this, []);
        } else {
          this.attachShadow({ mode: 'open' });
        }
        this.controller.setNativeElement(this);
        Object.defineProperty(this.controller, MarkForCheckSymbol, { value: () => this.host.requestUpdate('markForCheck()') });

        this.controller.propertyChange.subscribe(({ payload }) => {
          if (this.pending === null) {
            this.pending = new Set();
          }
          if (this.pending !== 'all') {
            this.pending.add(payload.name);
          }
          this.scheduleFlush();
        });

        // a property set on the element before it was upgraded shadows the
        // input accessor: move it through the accessor
        for (const input of inputs) {
          if (Object.prototype.hasOwnProperty.call(this, input)) {
            const value = this[input];
            delete this[input];
            this[input] = value;
          }
        }
      }

      override appendChild<T extends Node>(node: T): T {
        return this.shadowRoot!.appendChild(node);
      }

      setInput(name: string, value: unknown): void {
        const oldValue = this.controller[name];
        if (Object.is(oldValue, value)) {
          return;
        }

        const previous = this.inputChanges[name];
        this.inputChanges[name] = { name, oldValue: previous ? previous.oldValue : oldValue, newValue: value };

        // the controller's watcher schedules the render
        this.controller[name] = value;
      }

      connectedCallback() {
        this.setAttributeNS('fx', 'fx-component', options.selector);
        this.setAttributeNS('fx', 'fx-id', this.fxId);

        // Observable properties are live while the element is in the document
        connectStreams(this.controller as unknown as FxComponent);

        // a move (disconnected and connected again in the same task) keeps the life
        if (this.alive) {
          return;
        }
        this.alive = true;

        // an element already in the page upgrades as soon as its class is
        // defined, before @App has applied its providers: wait for the start so
        // fxOnInit can inject services (immediate when the app already started)
        whenStarted(() => this.beginLife());
      }

      /** runs fxOnInit and starts the view, once per life, unless the element was removed while waiting */
      private beginLife() {
        if (!this.alive || this.lifeBegun) {
          return;
        }
        this.lifeBegun = true;

        // before the template is attached; again when a removed element comes back
        if (hasOnInit(this.controller)) {
          this.controller.fxOnInit();
        }

        if (this.initialised) {
          // a new life of an element whose view is built: its bindings and
          // @ViewChild refs are still valid, so the view hooks run again too
          if (this.view && hasOnViewInit(this.controller)) {
            this.controller.fxOnViewInit();
          }
          return;
        }
        this.initialised = true;

        templateLoaded.then((template) => whenStarted(() => this.mount(template)));
      }

      disconnectedCallback() {
        disconnectStreams(this.controller as unknown as FxComponent);

        // the life ends only if the element is not put back in the same task:
        // moving a node disconnects and reconnects it at once
        queueMicrotask(() => {
          if (this.isConnected || !this.alive) {
            return;
          }
          this.alive = false;
          // removed before the app started: fxOnInit never ran, so neither does fxOnDestroy
          const begun = this.lifeBegun;
          this.lifeBegun = false;
          if (begun && hasOnDestroy(this.controller)) {
            this.controller.fxOnDestroy();
          }
          endLife(this.controller);
        });
      }

      attributeChangedCallback(attribute: string, oldValue: string | null, newValue: string | null) {
        const input = attributeToInput.get(attribute);
        if (input && oldValue !== newValue) {
          this.setInput(input, newValue);
        }
      }

      private mount(template: string) {
        if (this.view) {
          return;
        }

        const { hydrator } = hydration;
        const styleUrls = [...globalStyles, ...options.styleUrls || []];
        let claim: Claim | null = null;

        if (this.prerendered && hydrator) {
          if (!this.isConnected) {
            // a server row or branch its parent's view did not claim: mount if it comes back
            this.initialised = false;
            return;
          }
          // inside a prerendered parent, wait for it: its view sets our inputs
          const parent = (this.getRootNode() as ShadowRoot).host;
          const siblings = parent && unmounted.get(parent);
          if (siblings) {
            // a parent that re-rendered instead of claiming dropped this element
            siblings.push(() => this.isConnected && this.mount(template));
            return;
          }
        }

        plan ??= compileTemplate(template);
        reads ??= templateReads(plan);
        // fields declared without an initializer, or first assigned in fxOnInit, re-render too
        watchReads(this.controller as unknown as FxComponent, reads);

        this.deliverInputChanges();

        if (this.prerendered && hydrator) {
          // the server wrote the styles first, then the view
          claim = hydrator.claim(plan, Array.from(this.shadowRoot!.childNodes).slice(styleUrls.length + (options.style ? 1 : 0)), options.selector);
        }

        this.view = new View(plan, this.host, undefined, claim ?? undefined);
        devtools?.update(this, undefined, 'mount');
        this.view.update(undefined);
        this.pending = null;

        if (!claim) {
          const content = document.createDocumentFragment();

          for (const url of styleUrls) {
            const link = document.createElement('link');
            link.rel = 'stylesheet';
            link.href = url;
            content.appendChild(link);
          }

          if (options.style) {
            const style = document.createElement('style');
            style.textContent = options.style;
            content.appendChild(style);
          }

          content.appendChild(this.view.fragment);

          // a prerendered root not claimed is swapped in one go: the server
          // markup stays on screen until the live view replaces it
          if (this.prerendered) {
            this.shadowRoot!.replaceChildren(content);
          } else {
            this.shadowRoot!.appendChild(content);
          }
        }

        // children that waited for this view (see above) mount now, inputs set
        const waiting = unmounted.get(this) ?? [];
        unmounted.delete(this);
        waiting.forEach((mount) => mount());

        for (const listener of getHostListeners(this.controller)) {
          this.shadowRoot!.addEventListener(listener.event, (event) => {
            this.controller[listener.handler](event);
            this.host.requestUpdate(`@HostListener(${listener.event})`);
          });
        }

        for (const viewChild of getViewChildMetadata(target) ?? []) {
          if (this.controller[viewChild.property] == null) {
            reportError(`<${options.selector}>: @ViewChild('${viewChild.selector}') ${viewChild.property} found no #${viewChild.selector} in the template.`, this.controller);
          }
        }

        if (hasOnViewInit(this.controller)) {
          this.controller.fxOnViewInit();
        }
      }

      private deliverInputChanges() {
        const changes = this.inputChanges;
        this.inputChanges = {};
        if (Object.keys(changes).length > 0 && hasOnChange(this.controller)) {
          this.controller.fxOnChanges(changes);
        }
      }

      private scheduleFlush() {
        if (this.flushScheduled) {
          return;
        }
        this.flushScheduled = true;

        // batch every change made in the same task into one update
        queueMicrotask(() => {
          this.flushScheduled = false;
          this.flush();
        });
      }

      private flush() {
        // before mounting, changes wait: mount renders everything
        if (!this.view) {
          return;
        }

        this.deliverInputChanges();

        const pending = this.pending;
        this.pending = null;
        if (pending) {
          const changed = pending === 'all' ? undefined : pending;
          devtools?.update(this, changed, changed ? 'changes' : this.reason!);
          this.view.update(changed);
        }
      }
    }

    for (const input of inputs) {
      Object.defineProperty(FluxElement.prototype, input, {
        configurable: true,
        get(this: FluxElement) {
          return this.controller[input];
        },
        set(this: FluxElement, value: unknown) {
          this.setInput(input, value);
        },
      });
    }

    customElements.define(options.selector, FluxElement);

    const injectableTarget = Injectable()(klass);
    Reflect.defineMetadata(ComponentSymbol, options, injectableTarget);

    return injectableTarget;
  };
}

export function getComponentMetadata(target: any): ComponentOptions {
  return Reflect.getMetadata(ComponentSymbol, target);
}

export function getComponentMetadataFromInstance(target: any): ComponentOptions {
  return Reflect.getMetadata(ComponentSymbol, target.constructor);
}
