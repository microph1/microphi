import 'reflect-metadata';
import { App, bootstrap, provideRouter } from '@microphi/flux';
import { AboutPage } from './about-page.component';
import { AppShell } from './app-shell.component';
import { CounterStore } from './counter.store';
import { HomePage } from './home-page.component';

@App({
  declarations: [AppShell, HomePage, AboutPage],
  providers: [
    CounterStore,
    provideRouter([
      { path: '', component: HomePage },
      { path: 'about', component: AboutPage },
    ]),
  ],
})
class FluxApp {}

bootstrap(FluxApp);
