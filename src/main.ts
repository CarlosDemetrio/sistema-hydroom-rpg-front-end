import { bootstrapApplication } from '@angular/platform-browser';
import { configurarApp } from './app/app.config';
import { temaDaAbertura } from './app/services/theme.service';
import { App } from './app/app';

temaDaAbertura()
  .then((tema) => bootstrapApplication(App, configurarApp(tema)))
  .catch((err) => console.error(err));
