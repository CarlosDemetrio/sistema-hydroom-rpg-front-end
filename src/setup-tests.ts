import { getTestBed } from '@angular/core/testing';
import {
  BrowserDynamicTestingModule,
  platformBrowserDynamicTesting,
} from '@angular/platform-browser-dynamic/testing';
import { acelerarSeletores } from './testing/jsdom-seletores';

/**
 * O Node 26 define `localStorage` no escopo global com valor indefinido (sem
 * `--localstorage-file`), e o Vitest não o sobrescreve com o do jsdom.
 * Aqui o global volta a ser o Storage do jsdom, igual ao navegador.
 */
const comJsdom = globalThis as typeof globalThis & { jsdom?: { window: Window } };
if (!globalThis.localStorage && comJsdom.jsdom) {
  Object.defineProperty(globalThis, 'localStorage', {
    value: comJsdom.jsdom.window.localStorage,
    configurable: true,
    writable: true,
  });
}

acelerarSeletores(document);

getTestBed().initTestEnvironment(
  BrowserDynamicTestingModule,
  platformBrowserDynamicTesting(),
  { teardown: { destroyAfterEach: true } },
);
