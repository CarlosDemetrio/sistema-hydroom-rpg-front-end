import { describe, it, expect } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { NEVER } from 'rxjs';
import { AvisoAcordandoComponent } from './aviso-acordando.component';
import { ServidorService } from '@core/services/servidor.service';

describe('AvisoAcordandoComponent', () => {
  it.each([true, false])('não fica por cima da tela nem segura o toque (já navegou: %s)', (navegou) => {
    TestBed.configureTestingModule({
      providers: [
        { provide: ServidorService, useValue: { acordando: () => true } },
        { provide: Router, useValue: { events: NEVER, navigated: navegou } },
      ],
    });
    const fixture = TestBed.createComponent(AvisoAcordandoComponent);
    fixture.detectChanges();

    const aviso = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('[role="status"] > div')!;
    expect(aviso.textContent).toContain('Acordando o servidor');
    // Fora do fluxo ele cobriria o cabeçalho e o X dos diálogos
    expect(aviso.className).not.toMatch(/\b(fixed|absolute|sticky)\b/);
    expect(aviso.style.pointerEvents).toBe('none');
  });
});
