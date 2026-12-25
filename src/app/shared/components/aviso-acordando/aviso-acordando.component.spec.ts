import { describe, it, expect } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { NEVER } from 'rxjs';
import { AvisoAcordandoComponent } from './aviso-acordando.component';
import { ServidorService } from '@core/services/servidor.service';

describe('AvisoAcordandoComponent', () => {
  function abrir(navegou: boolean): HTMLElement {
    TestBed.configureTestingModule({
      providers: [
        { provide: ServidorService, useValue: { acordando: () => true } },
        { provide: Router, useValue: { events: NEVER, navigated: navegou } },
      ],
    });
    const fixture = TestBed.createComponent(AvisoAcordandoComponent);
    fixture.detectChanges();
    const aviso = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('[role="status"] > div')!;
    expect(aviso.textContent).toContain('O servidor está demorando para responder.');
    expect(aviso.style.pointerEvents).toBe('none');
    return aviso;
  }

  it('antes da primeira tela é o conteúdo da página', () => {
    expect(abrir(false).classList).not.toContain('fixed');
  });

  // No fluxo, empurrava a tela ao entrar e ao sair, e o toque caía no botão errado
  it('depois dela flutua acima das barras de baixo, sem empurrar nada', () => {
    const aviso = abrir(true);

    expect(aviso.classList).toContain('fixed');
    expect(aviso.getAttribute('style')).toContain('--barra-acoes-altura');
    expect(aviso.style.zIndex).toBe('10000');
  });
});
