import { Directive, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormGroup, Validators } from '@angular/forms';
import { Observable, Subject, of, tap, throwError } from 'rxjs';
import { vi } from 'vitest';

import { JogoScopedConfig } from '@core/models/config-base.model';
import { BaseConfigService } from '@core/services/business/config/base-config.service';
import { ToastService } from '@services/toast.service';
import { TempoRealService } from '@core/services/tempo-real/tempo-real.service';
import { BaseConfigComponent } from './base-config.component';
import { ConfigLoadState } from './config-load-state.service';

interface Nivel extends JogoScopedConfig {
  id?: number;
  jogoId: number;
  nome: string;
  nivelMaximo?: number;
  ativo?: boolean;
}

const jogoAtual = signal<number | null>(1);
const loadItems = vi.fn<() => Observable<Nivel[]>>();
let nomeDaEntidade = 'Nível';
const listarTipos = vi.fn<(jogoId: number) => Observable<string[]>>();
const aviso = vi.fn();
const deFora = new Subject<unknown>();

@Directive()
class TelaDeTeste extends BaseConfigComponent<Nivel, BaseConfigService<Nivel>> {
  protected service = {
    loadItems,
    deleteItem: () => of(undefined),
    currentGameId: jogoAtual,
    hasCurrentGame: () => jogoAtual() !== null,
    currentGame: () => null,
  } as unknown as BaseConfigService<Nivel>;

  protected buildForm(): FormGroup {
    return this.fb.group({
      nome: ['', Validators.required],
      nivelMaximo: [1],
      ativo: [true],
    });
  }
  tipos = signal<string[]>([]);
  protected override dadosDeApoio(jogoId: number): Observable<unknown> {
    return listarTipos(jogoId).pipe(tap((tipos) => this.tipos.set(tipos)));
  }
  protected override limparDadosDeApoio(): void {
    this.tipos.set([]);
  }

  protected getEntityName(): string { return nomeDaEntidade; }
  protected getEntityNamePlural(): string { return 'Níveis'; }

  // como nas telas reais: signal próprio, sem existir na base
  protected drawerVisible = signal(false);
  get gaveta(): boolean { return this.drawerVisible(); }
  abrirGaveta(): void { this.drawerVisible.set(true); }
}

const item: Nivel = { id: 7, jogoId: 1, nome: 'Antigo', nivelMaximo: 9, ativo: false };

function criar(): TelaDeTeste {
  const tela = TestBed.runInInjectionContext(() => new TelaDeTeste());
  tela.ngOnInit();
  TestBed.tick();
  return tela;
}

describe('BaseConfigComponent', () => {
  beforeEach(() => {
    jogoAtual.set(1);
    loadItems.mockReset().mockReturnValue(of([item]));
    listarTipos.mockReset().mockImplementation((jogoId) => of([`tipo do jogo ${jogoId}`]));
    TestBed.configureTestingModule({
      providers: [
        { provide: ToastService, useValue: { warning: vi.fn(), success: aviso } },
        { provide: TempoRealService, useValue: { versoesDasRegras: () => deFora } },
      ],
    });
  });

  it('mudança de outro aparelho: relê com o diálogo fechado', () => {
    const tela = criar();
    loadItems.mockReturnValue(of([{ ...item, nome: 'Novo nome' }]));

    deFora.next({ tipo: 'regras', jogoId: 1, v: 2 });
    TestBed.tick();

    expect(tela.items()[0].nome).toBe('Novo nome');
  });

  it('mudança de outro aparelho com o diálogo aberto: só ao fechar', () => {
    const tela = criar();
    tela.openDialog(item);
    loadItems.mockReturnValue(of([{ ...item, nome: 'Novo nome' }]));

    deFora.next({ tipo: 'regras', jogoId: 1, v: 2 });
    TestBed.tick();
    expect(tela.items()[0].nome).toBe('Antigo');
    expect(tela.form.getRawValue().nome).toBe('Antigo');

    tela.closeDialog();
    TestBed.tick();
    expect(tela.items()[0].nome).toBe('Novo nome');
  });

  it('mudança de outro jogo não relê', () => {
    criar();
    deFora.next({ tipo: 'regras', jogoId: 9, v: 2 });
    TestBed.tick();
    expect(loadItems).toHaveBeenCalledTimes(1);
  });

  it('FM-04: "Novo" mantém os valores padrão do formulário', () => {
    const tela = criar();
    tela.openDialog();
    expect(tela.form.getRawValue()).toEqual({ nome: '', nivelMaximo: 1, ativo: true });
  });

  it('FM-05: editar não herda campo do item aberto antes', () => {
    const tela = criar();
    tela.openDialog(item);
    tela.openDialog({ id: 8, jogoId: 1, nome: 'Outro' });
    expect(tela.form.getRawValue()).toEqual({ nome: 'Outro', nivelMaximo: 1, ativo: true });
  });

  it('FM-06: trocar de jogo fecha o dialog, limpa a lista e recarrega', () => {
    const tela = criar();
    tela.openDialog(item);
    tela.abrirGaveta();
    loadItems.mockReturnValue(new Subject<Nivel[]>());

    jogoAtual.set(2);
    TestBed.tick();

    expect(tela.dialogVisible()).toBe(false);
    expect(tela.gaveta).toBe(false);
    expect(tela.items()).toEqual([]);
    expect(loadItems).toHaveBeenCalledTimes(2);
  });

  it('FE-178: trocar de jogo avisa a tabela, e recarregar o mesmo não', () => {
    const tela = criar();
    const estado = TestBed.inject(ConfigLoadState);
    const antes = estado.trocasDeJogo();

    tela.loadData();
    expect(estado.trocasDeJogo()).toBe(antes);
    jogoAtual.set(2);
    TestBed.tick();

    expect(estado.trocasDeJogo()).toBe(antes + 1);
  });

  it('FM-06: resposta atrasada do jogo anterior é descartada', () => {
    const atrasada = new Subject<Nivel[]>();
    loadItems.mockReturnValueOnce(atrasada).mockReturnValue(of([]));
    const tela = criar();

    jogoAtual.set(2);
    TestBed.tick();
    atrasada.next([item]);

    expect(tela.items()).toEqual([]);
  });

  it('FM-06: carrega quando o jogo é escolhido depois de abrir a tela', () => {
    jogoAtual.set(null);
    const tela = criar();
    expect(loadItems).not.toHaveBeenCalled();

    jogoAtual.set(3);
    TestBed.tick();

    expect(tela.items()).toEqual([item]);
  });

  it('FM-16: fica carregando até os dados chegarem', () => {
    const resposta = new Subject<Nivel[]>();
    loadItems.mockReturnValue(resposta);
    criar();
    const estado = TestBed.inject(ConfigLoadState);
    expect(estado.carregando()).toBe(true);

    resposta.next([item]);
    expect(estado.carregando()).toBe(false);
  });

  it('erro de carga fica registrado e "Tentar novamente" recarrega', () => {
    loadItems.mockReturnValueOnce(throwError(() => new Error('falhou'))).mockReturnValue(of([item]));
    const tela = criar();
    const estado = TestBed.inject(ConfigLoadState);
    expect(estado.carregando()).toBe(false);
    expect(estado.erro()).toBe(true);

    estado.tentarNovamente();

    expect(estado.erro()).toBe(false);
    expect(tela.items()).toEqual([item]);
  });

  it.each([
    ['Classe', 'excluída'],
    ['Raça', 'excluída'],
    ['Vantagem', 'excluída'],
    ['Habilidade', 'excluída'],
    ['Índole', 'excluída'],
    ['Aptidão', 'excluída'],
    ['Configuração de Pontos', 'excluída'],
    ['Categoria de Vantagem', 'excluída'],
    ['Nível', 'excluído'],
    ['Bônus', 'excluído'],
    ['Membro do Corpo', 'excluído'],
    ['Tipo de Aptidão', 'excluído'],
    ['Dado de Prospecção', 'excluído'],
  ])('QA-73: "%s" concorda no aviso de exclusão', (nome, particípio) => {
    nomeDaEntidade = nome;
    criar().delete(1);
    expect(aviso).toHaveBeenLastCalledWith(`${nome} ${particípio} com sucesso`, 'Sucesso');
    nomeDaEntidade = 'Nível';
  });

  describe('dados de apoio', () => {
    it('carrega na abertura e de novo a cada troca de jogo', () => {
      const tela = criar();
      expect(tela.tipos()).toEqual(['tipo do jogo 1']);

      jogoAtual.set(2);
      TestBed.tick();
      expect(tela.tipos()).toEqual(['tipo do jogo 2']);
    });

    it('limpa os do outro jogo e cancela o pedido anterior', () => {
      const atrasada = new Subject<string[]>();
      listarTipos.mockReturnValueOnce(atrasada).mockReturnValue(new Subject<string[]>());
      const tela = criar();
      tela.tipos.set(['do jogo 1']);

      jogoAtual.set(2);
      TestBed.tick();
      atrasada.next(['atrasado']);

      expect(tela.tipos()).toEqual([]);
    });

    it('o erro usa o mesmo "Tentar novamente", sem ser apagado pela lista', () => {
      const lista = new Subject<Nivel[]>();
      loadItems.mockReturnValue(lista);
      listarTipos.mockReturnValueOnce(throwError(() => new Error('falhou')));
      const tela = criar();
      const estado = TestBed.inject(ConfigLoadState);

      lista.next([item]);
      expect(estado.erro()).toBe(true);

      estado.tentarNovamente();
      expect(estado.erro()).toBe(false);
      expect(tela.tipos()).toEqual(['tipo do jogo 1']);
      // a lista já tinha chegado: não é pedida de novo
      expect(loadItems).toHaveBeenCalledTimes(1);
    });
  });

  describe('ordem recusada', () => {
    it('relê a lista só quando é do jogo aberto e não resta pedido em voo', () => {
      criar();
      const estado = TestBed.inject(ConfigLoadState);
      loadItems.mockClear();

      estado.reordenacaoIniciou(2);
      estado.reordenacaoTerminou(2, true);
      expect(loadItems).not.toHaveBeenCalled();

      estado.reordenacaoIniciou(1);
      estado.reordenacaoIniciou(1);
      estado.reordenacaoTerminou(1, true);
      expect(loadItems).not.toHaveBeenCalled();
      estado.reordenacaoTerminou(1, false);

      expect(loadItems).toHaveBeenCalledTimes(1);
      expect(estado.ordensDescartadas()).toBe(1);
    });
  });
});
