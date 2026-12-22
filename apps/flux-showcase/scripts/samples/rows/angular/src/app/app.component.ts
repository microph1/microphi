import { Component, signal } from '@angular/core';

interface Row {
  id: number;
  value: number;
}

const TICKS = 1000;

@Component({
  selector: 'app-root',
  standalone: true,
  templateUrl: './app.component.html',
  styleUrl: './app.component.css'
})
export class AppComponent {
  count = signal(0);
  total = TICKS;
  rows: Row[] = Array.from({ length: 1000 }, (_, id) => ({ id, value: 0 }));

  increment() {
    this.rows[this.count() % this.rows.length].value++;
    this.count.update((count) => count + 1);
  }

  ticks() {
    let left = TICKS;
    const step = () => {
      this.count.update((count) => count + 1);
      if (--left) setTimeout(step);
    };
    setTimeout(step);
  }
}
