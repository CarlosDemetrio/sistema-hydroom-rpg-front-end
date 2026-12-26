import { TestBed } from '@angular/core/testing';
import { Type } from '@angular/core';
import { Observable, Subject, firstValueFrom, of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AvisoNaoSalvoService } from '@core/services/aviso-nao-salvo.service';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { CurrentGameService } from '@core/services/current-game.service';
import { ToastService } from '@services/toast.service';
import { AptidaoConfigService } from './aptidao-config.service';
import { AtributoConfigService } from './atributo-config.service';
import { BaseConfigService } from './base-config.service';
import { BonusConfigService } from './bonus-config.service';
import { CategoriaVantagemConfigService } from './categoria-vantagem-config.service';
import { ClasseConfigService } from './classe-config.service';
import { CondicaoConfigService } from './condicao-config.service';
import { EXCLUIDO_POR_OUTRO, EdicaoAtrasada, MUDOU_POR_OUTRO } from './edicao-atrasada';
import { GeneroConfigService } from './genero-config.service';
import { HabilidadeConfigService } from './habilidade-config.service';
import { IndoleConfigService } from './indole-config.service';
import { ItemConfigService } from './item-config.service';
import { MembroCorpoConfigService } from './membro-corpo-config.service';
import { MoedaConfigService } from './moeda-config.service';
import { NivelConfigService } from './nivel-config.service';
import { PontosVantagemConfigService } from './pontos-vantagem-config.service';
import { PresencaConfigService } from './presenca-config.service';
import { ProspeccaoConfigService } from './prospeccao-config.service';
import { RacaConfigService } from './raca-config.service';
import { RaridadeItemConfigService } from './raridade-item-config.service';
import { TipoAptidaoConfigService } from './tipo-aptidao-config.service';
import { TipoItemConfigService } from './tipo-item-config.service';
import { VantagemConfigService } from './vantagem-config.service';

type Registro = { id?: number; jogoId?: number } & Record<string, unknown>;

const SERVICOS: Type<BaseConfigService<Registro>>[] = [
  AptidaoConfigService, AtributoConfigService, BonusConfigService, CategoriaVantagemConfigService, ClasseConfigService,
  CondicaoConfigService, GeneroConfigService, HabilidadeConfigService, IndoleConfigService, ItemConfigService,
  MembroCorpoConfigService, MoedaConfigService, NivelConfigService, PontosVantagemConfigService, PresencaConfigService,
  ProspeccaoConfigService, RacaConfigService, RaridadeItemConfigService, TipoAptidaoConfigService, TipoItemConfigService,
  VantagemConfigService,
] as unknown as Type<BaseConfigService<Registro>>[];

const ABERTO: Registro = { id: 5, nome: 'Antigo', tipo: { id: 2 }, ordemExibicao: 1 };

describe.each(SERVICOS.map((s) => [s.name, s] as const))('Dois Mestres: %s', (_nome, classe) => {
  let agora: () => Observable<Registro[]>;
  let gravar: ReturnType<typeof vi.fn>;
  let aviso: ReturnType<typeof vi.fn>;
  let servico: BaseConfigService<Registro>;

  const salvar = () => firstValueFrom(servico.updateItem(5, { nome: 'Meu', tipoId: 2, ordemExibicao: 1 }));

  beforeEach(() => {
    agora = () => of([ABERTO]);
    gravar = vi.fn(() => of({ ...ABERTO, nome: 'Meu' }));
    aviso = vi.fn();
    const api = new Proxy({} as Record<string, unknown>, {
      get: (_, nome) => {
        const n = String(nome);
        if (n === 'then' || n === 'ngOnDestroy') return undefined;
        if (n.startsWith('update')) return gravar;
        if (n === 'getItem') return () => agora().pipe(
          // o item vem sozinho, e excluído é 404
          (fonte) => new Observable((destino) => fonte.subscribe({
            next: (l) => (l[0] ? (destino.next(l[0]), destino.complete()) : destino.error({ status: 404 })),
            error: (e) => destino.error(e),
          })),
        );
        return () => agora();
      },
    });
    TestBed.configureTestingModule({
      providers: [
        { provide: ConfigApiService, useValue: api },
        { provide: CurrentGameService, useValue: { currentGameId: () => 7 } },
        { provide: ToastService, useValue: { warning: aviso } },
      ],
    });
    servico = TestBed.inject(classe);
    servico.abrirEdicao(ABERTO);
  });

  it('outro mudou o que vou gravar: não grava e avisa', async () => {
    agora = () => of([{ ...ABERTO, nome: 'Do outro' }]);
    await expect(salvar()).rejects.toBeInstanceOf(EdicaoAtrasada);
    expect(gravar).not.toHaveBeenCalled();
    expect(aviso).toHaveBeenCalledWith(MUDOU_POR_OUTRO, 'Não foi salvo');
  });

  it('outro mudou um vínculo que o formulário manda como id: não grava', async () => {
    agora = () => of([{ ...ABERTO, tipo: { id: 3 } }]);
    await expect(salvar()).rejects.toBeInstanceOf(EdicaoAtrasada);
    expect(gravar).not.toHaveBeenCalled();
  });

  it('outro excluiu: não grava e diz que foi excluído', async () => {
    agora = () => of([]);
    await expect(salvar()).rejects.toBeInstanceOf(EdicaoAtrasada);
    expect(gravar).not.toHaveBeenCalled();
    expect(aviso).toHaveBeenCalledWith(EXCLUIDO_POR_OUTRO, 'Não foi salvo');
  });

  it('só reordenaram: grava', async () => {
    agora = () => of([{ ...ABERTO, ordemExibicao: 9 }]);
    await salvar();
    expect(gravar).toHaveBeenCalledTimes(1);
  });

  // O corpo enviado: último argumento objeto da chamada ao servidor
  const enviado = () => gravar.mock.lastCall!.filter((a) => a && typeof a === 'object').at(-1) as Registro;

  it('outro reordenou e eu não mexi na ordem: não levo a ordem velha', async () => {
    agora = () => of([{ ...ABERTO, ordemExibicao: 9 }]);
    const dados: Registro = { nome: 'Meu', tipoId: 2, ordemExibicao: 1 };
    await firstValueFrom(servico.updateItem(5, dados));
    if (enviado() && 'ordemExibicao' in enviado()) expect(enviado()['ordemExibicao']).toBe(9);
    expect(dados['ordemExibicao']).toBe(9);
  });

  it('gravei duas vezes sem mexer na ordem: a segunda também não leva a velha', async () => {
    agora = () => of([{ ...ABERTO, ordemExibicao: 9 }]);
    gravar.mockImplementation(() => of({ ...ABERTO, nome: 'Meu', ordemExibicao: 9 }));
    await salvar();
    agora = () => of([{ ...ABERTO, nome: 'Meu', ordemExibicao: 9 }]);
    const dados: Registro = { nome: 'Meu', tipoId: 2, ordemExibicao: 1 };
    await firstValueFrom(servico.updateItem(5, dados));
    expect(dados['ordemExibicao']).toBe(9);
  });

  it('eu mexi na ordem: vale a minha', async () => {
    agora = () => of([{ ...ABERTO, ordemExibicao: 9 }]);
    const dados: Registro = { nome: 'Meu', tipoId: 2, ordemExibicao: 3 };
    await firstValueFrom(servico.updateItem(5, dados));
    expect(dados['ordemExibicao']).toBe(3);
  });

  it('abri outro cadastro com a conferência no ar: a recusa não aparece na janela dele', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    const janela = TestBed.inject(AvisoNaoSalvoService);
    const resposta = new Subject<Registro[]>();
    agora = () => resposta;
    const salvando = salvar();
    janela.abrirJanela();
    servico.abrirEdicao({ ...ABERTO, id: 6 });
    resposta.next([{ ...ABERTO, nome: 'Do outro' }]);
    await expect(salvando).rejects.toBeInstanceOf(EdicaoAtrasada);
    expect(janela.texto()).toBe('');
    expect(aviso).toHaveBeenCalledWith(MUDOU_POR_OUTRO, 'Não foi salvo');
    vi.unstubAllGlobals();
  });

  it('sem como conferir: grava como sempre', async () => {
    agora = () => throwError(() => ({ status: 0 }));
    await salvar();
    expect(gravar).toHaveBeenCalledTimes(1);
    expect(aviso).not.toHaveBeenCalled();
  });

  it('o que acabei de gravar vira a base', async () => {
    await salvar();
    agora = () => of([{ ...ABERTO, nome: 'Meu' }]);
    await salvar();
    expect(gravar).toHaveBeenCalledTimes(2);
  });
});
