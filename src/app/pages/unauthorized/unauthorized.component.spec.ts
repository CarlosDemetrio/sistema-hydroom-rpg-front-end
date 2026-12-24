import { ɵresolveComponentResources as resolverRecursos } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { describe, it, expect, vi, beforeEach, beforeAll } from 'vitest';
import { UnauthorizedComponent } from './unauthorized.component';
// @ts-expect-error -- o sufixo ?raw é do Vite e não tem tipos aqui
import template from './unauthorized.component.html?raw';

describe('UnauthorizedComponent', () => {
  const router = { navigate: vi.fn() };

  // O Vitest não resolve templateUrl: entrega o template real ao Angular.
  beforeAll(() => resolverRecursos(() => Promise.resolve(template)));

  beforeEach(() => {
    router.navigate.mockClear();
    TestBed.configureTestingModule({
      imports: [UnauthorizedComponent],
      providers: [{ provide: Router, useValue: router }],
    });
  });

  it('"Ir para Home" leva a uma rota que existe', () => {
    TestBed.createComponent(UnauthorizedComponent).componentInstance.goHome();

    expect(router.navigate).toHaveBeenCalledWith(['/dashboard']);
  });

  it('explica sem supor que a página é só do Mestre', () => {
    const fixture = TestBed.createComponent(UnauthorizedComponent);
    fixture.detectChanges();
    const texto = (fixture.nativeElement as HTMLElement).textContent ?? '';

    expect(texto).toContain('Você não tem acesso a esta página neste jogo.');
    expect(texto).not.toContain('mestres');
  });
});
