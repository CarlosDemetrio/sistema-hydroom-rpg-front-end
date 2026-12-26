import { TestBed } from '@angular/core/testing';
import { MessageService } from 'primeng/api';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AvisoNaoSalvoService } from '@core/services/aviso-nao-salvo.service';
import { MUDOU_POR_OUTRO } from '@core/services/business/config/edicao-atrasada';
import { RodapeDialogoComponent } from '@shared/components/config-dialogo/dialogo.components';

describe('"Não foi salvo" com a janela aberta (FE-174)', () => {
  let toast: ReturnType<typeof vi.fn>;
  const celular = (sim: boolean) => vi.stubGlobal('matchMedia', () => ({ matches: sim }));
  const avisar = () => TestBed.inject(AvisoNaoSalvoService).avisar(MUDOU_POR_OUTRO);
  const abrirJanela = () => {
    const janela = TestBed.createComponent(RodapeDialogoComponent);
    janela.detectChanges();
    return janela;
  };
  const texto = (janela: ReturnType<typeof abrirJanela>) => {
    janela.detectChanges();
    return (janela.nativeElement as HTMLElement).textContent ?? '';
  };

  beforeEach(() => {
    toast = vi.fn();
    TestBed.configureTestingModule({ providers: [{ provide: MessageService, useValue: { add: toast } }] });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('no celular o aviso sai dentro da janela, acima dos botões, e não em cima dela', () => {
    celular(true);
    const janela = abrirJanela();
    avisar();
    expect(texto(janela)).toContain('Não foi salvo');
    expect(texto(janela)).toContain(MUDOU_POR_OUTRO);
    expect(toast).not.toHaveBeenCalled();
  });

  it('o leitor de tela anuncia uma vez só', () => {
    celular(true);
    const janela = abrirJanela();
    avisar();
    janela.detectChanges();
    expect((janela.nativeElement as HTMLElement).querySelectorAll('[role="alert"]')).toHaveLength(1);
  });

  it('sem janela aberta, o aviso de sempre', () => {
    celular(true);
    avisar();
    expect(toast).toHaveBeenCalledWith(expect.objectContaining({ summary: 'Não foi salvo', detail: MUDOU_POR_OUTRO }));
  });

  it('no computador, o aviso de sempre', () => {
    celular(false);
    const janela = abrirJanela();
    avisar();
    expect(toast).toHaveBeenCalledTimes(1);
    expect(texto(janela)).not.toContain(MUDOU_POR_OUTRO);
  });

  it('fechada a janela, a próxima abre sem o aviso antigo', () => {
    celular(true);
    const primeira = abrirJanela();
    avisar();
    primeira.destroy();
    expect(texto(abrirJanela())).not.toContain(MUDOU_POR_OUTRO);
  });
});
