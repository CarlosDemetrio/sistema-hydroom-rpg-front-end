import { ɵresolveComponentResources as resolverRecursos } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { describe, it, expect, vi, beforeEach, beforeAll } from 'vitest';
import { NotFoundComponent } from './not-found.component';
// @ts-expect-error -- o sufixo ?raw é do Vite e não tem tipos aqui
import template from './not-found.component.html?raw';

describe('NotFoundComponent', () => {
  const router = { navigate: vi.fn() };

  // O Vitest não resolve templateUrl: entrega o template real ao Angular.
  beforeAll(() => resolverRecursos(() => Promise.resolve(template)));

  beforeEach(() => {
    router.navigate.mockClear();
    TestBed.configureTestingModule({
      imports: [NotFoundComponent],
      providers: [{ provide: Router, useValue: router }],
    });
  });

  it('"Ir para Home" leva a uma rota que existe', () => {
    TestBed.createComponent(NotFoundComponent).componentInstance.goHome();

    expect(router.navigate).toHaveBeenCalledWith(['/dashboard']);
  });
});
