import { TestBed } from '@angular/core/testing';
import { Component } from '@angular/core';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { fireEvent } from '@testing-library/angular';
import { describe, it, expect, beforeEach } from 'vitest';
import { IndisponivelComponent } from './indisponivel.component';

@Component({ template: 'destino' })
class DestinoComponent {}

describe('IndisponivelComponent', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([
        { path: 'indisponivel', component: IndisponivelComponent },
        { path: 'jogador/fichas', component: DestinoComponent },
        { path: 'dashboard', component: DestinoComponent },
      ])],
    });
  });

  it('explica o problema sem falar em login', async () => {
    const harness = await RouterTestingHarness.create('/indisponivel?destino=/jogador/fichas');

    expect(harness.routeNativeElement?.textContent).toContain('Não foi possível carregar seus dados');
    expect(harness.routeNativeElement?.textContent).toContain('Você continua conectado');
  });

  it.each([
    ['/indisponivel?destino=/jogador/fichas', '/jogador/fichas'],
    ['/indisponivel', '/dashboard'],
  ])('"Tentar de novo" em %s vai para %s', async (url, esperado) => {
    const harness = await RouterTestingHarness.create(url);

    fireEvent.click(harness.routeNativeElement!.querySelector('button')!);
    await harness.fixture.whenStable();

    expect(TestBed.inject(Router).url).toBe(esperado);
  });
});
