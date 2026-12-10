import { Injectable } from '@microphi/di';
import { BehaviorSubject, Observable } from 'rxjs';

export interface Todo {
  id: number;
  text: string;
  done: boolean;
}

/** a plain @microphi/di service: provided in @App({ providers }), or TestBed.configure in tests */
@Injectable()
export class TodoStore {
  private readonly _todos = new BehaviorSubject<Todo[]>([]);
  private nextId = 1;

  todos(): Observable<Todo[]> {
    return this._todos.asObservable();
  }

  add(text: string): Todo {
    const todo = { id: this.nextId++, text, done: false };
    this._todos.next([...this._todos.value, todo]);
    return todo;
  }
}
