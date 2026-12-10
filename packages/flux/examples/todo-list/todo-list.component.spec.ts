import 'reflect-metadata';
import { Mocked, TestBed } from '@microphi/di';
import { App } from '@microphi/flux';
import { of } from 'rxjs';
import { TodoList } from './todo-list.component';
import { Todo, TodoStore } from './todo.store';

// components render once every component of an @App is defined: a test
// declares its own (bootstrap() is not needed, TestBed provides the services)
@App({ declarations: [TodoList] })
class TestApp {}

type TodoListElement = HTMLElement & { controller: TodoList };

/** updates are batched: let them flush */
const settle = () => new Promise((resolve) => setTimeout(resolve));

const todos: Todo[] = [
  { id: 1, text: 'write docs', done: false },
  { id: 2, text: 'ship', done: true },
];

describe('todo-list', () => {
  let element: TodoListElement;
  const rows = () => Array.from(element.shadowRoot!.querySelectorAll('li')).map((li) => li.textContent!.trim());

  beforeEach(async () => {
    TestBed.configure({
      providers: [{ provide: TodoStore, useClass: Mocked(TodoStore, { todos: () => of(todos.map((todo) => ({ ...todo }))) }) }],
    });
    element = document.createElement('todo-list') as TodoListElement;
    document.body.appendChild(element);
    await settle();
  });

  afterEach(() => element.remove());

  it('renders a row per todo from the store', () => {
    expect(TestApp).toBeDefined();
    expect(rows()).toEqual(['1. write docs', '2. ship']);
    expect(element.shadowRoot!.querySelector('h2')!.textContent).toBe('Todos (1 open)');
  });

  it('shows fx-else when the list is empty', async () => {
    element.controller.todos = [];
    await settle();
    expect(element.shadowRoot!.querySelector('ul')).toBeNull();
    expect(element.shadowRoot!.querySelector('p')!.textContent).toBe('Nothing to do');
  });

  it('toggles a todo on click', async () => {
    (element.shadowRoot!.querySelector('li') as HTMLLIElement).click();
    await settle();
    expect(element.shadowRoot!.querySelector('li')!.classList.contains('done')).toBe(true);
    expect(element.shadowRoot!.querySelector('h2')!.textContent).toBe('Todos (0 open)');
  });

  it('adds through the store and emits added', async () => {
    const store = TestBed.inject(TodoStore);
    (store.add as jest.Mock).mockReturnValue({ id: 3, text: 'test', done: false });
    const added = jest.fn();
    element.addEventListener('added', (event) => added((event as CustomEvent<Todo>).detail));

    const input = element.shadowRoot!.querySelector('input')!;
    input.value = 'test';
    input.dispatchEvent(new Event('input'));
    await settle(); // the button is enabled by the next update
    element.shadowRoot!.querySelector('button')!.click();
    await settle();

    expect(store.add).toHaveBeenCalledWith('test');
    expect(added).toHaveBeenCalledWith({ id: 3, text: 'test', done: false });
    expect(input.value).toBe('');
  });

  it('takes the heading input and reports it to fxOnChanges', async () => {
    element.setAttribute('heading', 'Chores');
    await settle();
    expect(element.shadowRoot!.querySelector('h2')!.textContent).toBe('Chores (1 open)');
    expect(element.controller.headingChanges).toBeGreaterThan(0);
  });

  it('re-renders after an in-place mutation outside a handler thanks to markForCheck', async () => {
    element.controller.completeAll();
    await settle();
    expect(element.shadowRoot!.querySelector('h2')!.textContent).toBe('Todos (0 open)');
  });
});
