import { Route, Routes } from '@angular/router';
import { describe, expect, it } from 'vitest';

import { routes } from './app.routes';

const todas = (lista: Routes): Route[] => lista.flatMap((r) => [r, ...todas(r.children ?? [])]);

describe('rota antiga de Habilidades do jogador', () => {
  it('leva à lista de fichas: há quem tenha o endereço salvo', () => {
    const antiga = todas(routes).find((r) => r.path === 'habilidades' && r.redirectTo);
    expect(antiga?.redirectTo).toBe('/jogador/fichas');
  });
});
