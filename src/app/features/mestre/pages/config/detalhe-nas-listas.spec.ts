/** Tocar no nome abre o detalhe em cada lista, e "Editar" abre o diálogo daquele registro. */
import { Type, signal } from '@angular/core';
import { render } from '@testing-library/angular';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Subject, of, throwError } from 'rxjs';
import { vi } from 'vitest';

import { AuthService } from '@services/auth.service';
import { ToastService } from '@services/toast.service';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { TempoRealService } from '@core/services/tempo-real/tempo-real.service';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { BaseConfigTableComponent } from '@shared/components/base-config/base-config-table.component';
import { DetalheGavetaComponent } from '@shared/components/detalhe/detalhe-gaveta.component';
import { DetalheConteudoComponent } from '@shared/components/detalhe/detalhe-conteudo.component';
import { DetalheCadastroComponent } from '@shared/components/detalhe-cadastro/detalhe-cadastro.component';
import { AjudaComponent } from '@shared/ajuda/ajuda.component';
import { FonteDetalheService } from '@shared/components/detalhe/fonte-detalhe.service';
import { registrarInputs, registrarOutputs } from '@shared/components/distribuidor-pontos/signal-inputs.testing';
import { AtributosConfigComponent } from './configs/atributos-config/atributos-config.component';
import { AptidoesConfigComponent } from './configs/aptidoes-config/aptidoes-config.component';
import { TiposAptidaoConfigComponent } from './configs/tipos-aptidao-config/tipos-aptidao-config.component';
import { BonusConfigComponent } from './configs/bonus-config/bonus-config.component';
import { NiveisConfigComponent } from './configs/niveis-config/niveis-config.component';
import { PontosVantagemConfigComponent } from './configs/pontos-vantagem-config/pontos-vantagem-config.component';
import { CategoriaVantagemConfigComponent } from './configs/categorias-vantagem-config/categorias-vantagem-config.component';
import { MembrosCorpoConfigComponent } from './configs/membros-corpo-config/membros-corpo-config.component';
import { ProspeccaoConfigComponent } from './configs/prospeccao-config/prospeccao-config.component';
import { GenerosConfigComponent } from './configs/generos-config/generos-config.component';
import { IndolesConfigComponent } from './configs/indoles-config/indoles-config.component';
import { PresencasConfigComponent } from './configs/presencas-config/presencas-config.component';
import { CondicoesConfigComponent } from './configs/condicoes-config/condicoes-config.component';
import { MoedasConfigComponent } from './configs/moedas-config/moedas-config.component';
import { NpcDificuldadesConfigComponent } from './configs/npc-dificuldades-config/npc-dificuldades-config.component';
import { CompanheiroModelosConfigComponent } from './configs/companheiro-modelos-config/companheiro-modelos-config.component';
import { KitsConfigComponent } from './configs/kits-config/kits-config.component';
import { RaridadesItemConfigComponent } from './configs/raridades-item-config/raridades-item-config.component';
import { TiposItemConfigComponent } from './configs/tipos-item-config/tipos-item-config.component';
import { AtributoConfigService, AptidaoConfigService, TipoAptidaoConfigService, BonusConfigService, NivelConfigService, PontosVantagemConfigService, CategoriaVantagemConfigService, MembroCorpoConfigService, ProspeccaoConfigService, GeneroConfigService, IndoleConfigService, PresencaConfigService, NpcDificuldadeConfigService, CompanheiroModeloConfigService } from '@core/services/business/config';
import { CondicaoConfigService } from '@core/services/business/config/condicao-config.service';
import { KitConfigService } from '@core/services/business/config/kit-config.service';
import { ItemConfigService } from '@core/services/business/config/item-config.service';
import { MoedaConfigService } from '@core/services/business/config/moeda-config.service';
import { NpcTabelaApiService } from '@core/services/api/npc-tabela-api.service';
import { CurrentGameService } from '@core/services/current-game.service';
import { RaridadeItemConfigService } from '@core/services/business/config/raridade-item-config.service';
import { TipoItemConfigService } from '@core/services/business/config/tipo-item-config.service';
import { registrarPreco } from '@shared/preco/moedas.testing';

registrarPreco();

registrarInputs(AjudaComponent, ['chave', 'valores']);
registrarInputs(BaseConfigTableComponent, ['titulo', 'subtitulo', 'ajuda', 'ajudaValores', 'labelNovo', 'items', 'loading',
  'columns', 'filtrado', 'grupos', 'canReorder', 'rowsPerPage', 'comDetalhe', 'abertoId']);
registrarOutputs(BaseConfigTableComponent, ['onDetalhe', 'onCreate', 'onEdit', 'onDelete', 'onReorder', 'onSearch', 'alternarGrupo']);
registrarInputs(DetalheGavetaComponent, ['jogoId', 'tipo', 'linhas', 'itens', 'indice', 'podeEditar', 'moeda', 'editando', 'daTela']);
registrarOutputs(DetalheGavetaComponent, ['indiceMudou', 'editar', 'fechou']);
registrarInputs(DetalheConteudoComponent, ['detalhe', 'comLigacoes']);
registrarOutputs(DetalheConteudoComponent, ['abrir']);
registrarInputs(DetalheCadastroComponent, ['nome', 'imagem', 'descricao']);

const janela = () => ({ larga: signal(true), muitoLarga: signal(false) });

async function abrir(tela: Type<unknown>, servico: Type<unknown>, registros: object[], medidas = janela()) {
  const vazio = () => of([]);
  const r = await render(tela, {
    providers: [
      provideRouter([]),
      // A tabela embaixo das dificuldades de NPC, como num servidor sem ela
      { provide: CurrentGameService, useValue: { currentGameId: () => 1 } },
      { provide: NpcTabelaApiService, useValue: { tabela: () => throwError(() => ({ status: 404 })) } },
      { provide: servico, useValue: {
        loadItems: () => of(registros.map((x, i) => ({ id: i + 1, jogoId: 1, ordemExibicao: i + 1, ...x }))),
        currentGameId: () => 1, hasCurrentGame: () => true, currentGame: () => ({ nome: 'Campanha' }),
      } },
      { provide: ConfigApiService, useValue: new Proxy({}, { get: (_, k) => (k === 'then' ? undefined : vazio) }) },
      { provide: TelaCelular, useValue: { celular: signal(false), deitado: signal(false), ...medidas } },
      { provide: PartesJogoService, useValue: { modoCusto: () => 'TOTAL', ligada: () => true, ler: () => of(null) } },
      { provide: TempoRealService, useValue: { versoesDasRegras: () => new Subject() } },
      { provide: FonteDetalheService, useValue: { regras: () => of({}) } },
      ...(servico === KitConfigService ? [{ provide: ItemConfigService, useValue: { loadItems: vazio } }] : []),
      { provide: AuthService, useValue: { currentUser: () => ({ id: '1' }) } },
      { provide: ToastService, useValue: { success: vi.fn(), warning: vi.fn(), error: vi.fn(), info: vi.fn() } },
    ],
  });
  const atualizar = async () => {
    TestBed.tick();
    r.fixture.detectChanges();
    await r.fixture.whenStable();
    r.fixture.detectChanges();
  };
  await atualizar();
  const el = r.fixture.nativeElement as HTMLElement;
  const nomes = () => el.querySelectorAll<HTMLButtonElement>('button[aria-label^="Detalhes de "]');
  const titulo = () => el.querySelector('aside h2')?.textContent?.trim();
  const botao = (rotulo: string) =>
    [...el.querySelectorAll<HTMLButtonElement>('aside button')].find(
      (b) => b.getAttribute('aria-label') === rotulo || b.textContent?.trim() === rotulo,
    );
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const comp = r.fixture.componentInstance as any;
  return { comp, el, atualizar, nomes, titulo, botao };
}

describe('detalhe nas listas de configuração', () => {
  afterEach(() => localStorage.clear());

  it.each<[string, Type<unknown>, Type<unknown>, object, string]>([
    ['atributo', AtributosConfigComponent, AtributoConfigService, { nome: 'Força', abreviacao: 'FOR' }, 'Força'],
    ['aptidao', AptidoesConfigComponent, AptidaoConfigService, { nome: 'Escalar', tipoAptidaoNome: 'Física' }, 'Escalar'],
    ['tipoAptidao', TiposAptidaoConfigComponent, TipoAptidaoConfigService, { nome: 'Física' }, 'Física'],
    ['bonus', BonusConfigComponent, BonusConfigService, { nome: 'Defesa' }, 'Defesa'],
    ['nivel', NiveisConfigComponent, NivelConfigService, { nivel: 2, xpNecessaria: 100, pontosAtributo: 1, pontosAptidao: 1, limitadorAtributo: 10 }, 'Nível 2'],
    ['pontosVantagem', PontosVantagemConfigComponent, PontosVantagemConfigService, { nivel: 2, pontosGanhos: 1 }, 'Nível 2'],
    ['categoria', CategoriaVantagemConfigComponent, CategoriaVantagemConfigService, { nome: 'Combate', cor: '#ff0000' }, 'Combate'],
    ['membro', MembrosCorpoConfigComponent, MembroCorpoConfigService, { nome: 'Braço', porcentagemVida: 0.25 }, 'Braço'],
    ['prospeccao', ProspeccaoConfigComponent, ProspeccaoConfigService, { nome: 'Sorte', numeroFaces: 6 }, 'Sorte'],
    ['genero', GenerosConfigComponent, GeneroConfigService, { nome: 'Feminino' }, 'Feminino'],
    ['indole', IndolesConfigComponent, IndoleConfigService, { nome: 'Leal' }, 'Leal'],
    ['presenca', PresencasConfigComponent, PresencaConfigService, { nome: 'Marcante' }, 'Marcante'],
    ['condicao', CondicoesConfigComponent, CondicaoConfigService, { nome: 'Caído', cor: '#00ff00', duracaoTipo: 'ATE_RETIRAR', efeitos: [] }, 'Caído'],
    ['moeda', MoedasConfigComponent, MoedaConfigService, { nome: 'Ouro', cor: '#ffd700', valorBase: 1, relacao: null }, 'Ouro'],
    ['npcDificuldade', NpcDificuldadesConfigComponent, NpcDificuldadeConfigService, { nome: 'Chefe', foco: 'FISICO', valoresAtributo: [] }, 'Chefe'],
    ['companheiroModelo', CompanheiroModelosConfigComponent, CompanheiroModeloConfigService, { nome: 'Lobo', valoresAtributo: [] }, 'Lobo'],
    ['raridade', RaridadesItemConfigComponent, RaridadeItemConfigService, { nome: 'Raro', cor: '#0000ff' }, 'Raro'],
    ['tipoItem', TiposItemConfigComponent, TipoItemConfigService, { nome: 'Espada', categoria: 'ARMA' }, 'Espada'],
    ['kit', KitsConfigComponent, KitConfigService, { nome: 'Viajante', pesoTotal: 1, valorTotal: null, jogadorPodeAbrir: true, pecas: [] }, 'Viajante'],
  ])('%s: tocar no nome abre e Editar abre o diálogo daquele registro', async (_tipo, tela, servico, registro, titulo) => {
    const t = await abrir(tela, servico, [registro]);
    // Dificuldade só abre o formulário com os atributos do jogo carregados
    t.comp.atributos?.set([{ id: 1, nome: 'Força', ordemExibicao: 1 }]);
    t.nomes()[0].click();
    await t.atualizar();
    expect(t.titulo()).toBe(titulo);
    const editar = [...t.el.querySelectorAll('aside button')].filter((b) => b.textContent?.trim() === 'Editar');
    expect(editar).toHaveLength(1);
    (editar[0] as HTMLButtonElement).click();
    await t.atualizar();
    expect(t.comp.drawerVisible?.() || t.comp.dialogVisible()).toBe(true);
    expect(t.comp.currentEditId()).toBe(1);
  });

  it('tipos de item: Próximo segue a ordem mostrada, por categoria', async () => {
    const t = await abrir(TiposItemConfigComponent, TipoItemConfigService, [
      { nome: 'Poção', categoria: 'CONSUMIVEL' }, { nome: 'Espada', categoria: 'ARMA' },
    ]);
    [...t.nomes()].find((b) => b.getAttribute('aria-label') === 'Detalhes de Espada')!.click();
    await t.atualizar();
    t.botao('Próximo')!.click();
    await t.atualizar();
    expect(t.titulo()).toBe('Poção');
  });

  it('moedas: depois de mudar a ordem, o detalhe mostra a relação nova', async () => {
    const t = await abrir(MoedasConfigComponent, MoedaConfigService, [
      { nome: 'Prata', cor: '#cccccc', valorBase: 1, relacao: null },
      { nome: 'Ouro', cor: '#ffd700', valorBase: 10, relacao: 10 },
    ]);
    [...t.nomes()].find((b) => b.getAttribute('aria-label') === 'Detalhes de Ouro')!.click();
    await t.atualizar();
    expect(t.el.querySelector('aside')!.textContent).toContain('1 Ouro = 10 Prata');
    // O que o servidor devolve depois de o Ouro passar para baixo da Prata
    t.comp.items.update(([prata, ouro]: object[]) => [
      { ...ouro, valorBase: 1, relacao: null },
      { ...prata, valorBase: 10, relacao: 10 },
    ]);
    await t.atualizar();
    expect(t.el.querySelector('aside')!.textContent).toContain('É a menor moeda');
  });

  it('encolher abaixo de 1440 com o que abriu sozinho: nenhuma gaveta chega a ser criada', async () => {
    const medidas = janela();
    medidas.muitoLarga.set(true);
    const t = await abrir(AtributosConfigComponent, AtributoConfigService, [{ nome: 'Força', abreviacao: 'FOR' }], medidas);
    await t.atualizar();
    expect(t.titulo()).toBe('Força');
    const gavetas: Element[] = [];
    const vigia = new MutationObserver((mudancas) => mudancas.forEach((m) => m.addedNodes.forEach((n) => {
      const painel = '.p-drawer, .p-drawer-mask';
      if (n instanceof Element && (n.matches(painel) || n.querySelector(painel))) gavetas.push(n);
    })));
    vigia.observe(document.body, { childList: true, subtree: true });

    medidas.muitoLarga.set(false);
    medidas.larga.set(false);
    await t.atualizar();
    await t.atualizar();
    await Promise.resolve();
    vigia.disconnect();

    expect(gavetas).toEqual([]);
    expect(t.titulo()).toBeUndefined();
    // O toque seguinte volta a abrir a gaveta, como sempre
    t.nomes()[0].click();
    await t.atualizar();
    expect(document.querySelector('.p-drawer')).not.toBeNull();
    t.comp.fecharDetalhe();
    await t.atualizar();
  });
});
