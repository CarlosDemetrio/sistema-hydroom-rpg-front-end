/** Kits de aventureiro (FE-167) */
import { HttpContext } from '@angular/common/http';
import { Observable, of, throwError } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ItemConfigService } from '@core/services/business/config/item-config.service';
import { EdicaoAtrasada, mudouPorOutro } from '@core/services/business/config/edicao-atrasada';
import { KitConfigService } from '@core/services/business/config/kit-config.service';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { montarTela, principal, texto as textoCru } from '@shared/components/config-dialogo/tela.spec-helper';
import { TestBed } from '@angular/core/testing';
import { KitsConfigComponent } from './kits-config.component';
import { registrarPreco } from '@shared/preco/moedas.testing';

registrarPreco();

/** O preço usa espaço que não quebra */
const texto = () => textoCru().replace(/\s+/g, ' ');

const item = (id: number, nome: string, peso: number, valor: number | null, raridadeId = 1) => ({
  id, nome, peso, valor, raridadeId, raridadeNome: raridadeId === 1 ? 'Comum' : 'Rara', categoria: 'AVENTURA',
});

const CATALOGO = [item(1, 'Corda', 5, 100), item(2, 'Tocha', 0.5, 2), item(3, 'Anel antigo', 0.1, 900, 2), item(4, 'Mapa', 1, null)];

const kit = (mudanca: object = {}) => ({
  id: 7, jogoId: 10, nome: 'Viajante', descricao: 'Para a estrada', icone: 'lorc/knapsack', ordemExibicao: 2,
  pesoTotal: 6, valorTotal: 104, jogadorPodeAbrir: true,
  pecas: [
    { itemConfigId: 1, nome: 'Corda', quantidade: 1, peso: 5, valor: 100 },
    { itemConfigId: 2, nome: 'Tocha', quantidade: 2, peso: 0.5, valor: 2 },
  ],
  ...mudanca,
});

async function montar({ itens = [] as unknown[], formula = 'total * 8', pesoLigado = true } = {}) {
  localStorage.setItem('regras:10', JSON.stringify({ desligadas: pesoLigado ? [] : ['PESO_CARGA'], afetaVida: true }));
  const api = {
    listRaridadesItem: vi.fn(() => of([{ id: 1, podeJogadorAdicionar: true }, { id: 2, podeJogadorAdicionar: false }])),
    listMoedas: vi.fn(() => of([{ nome: 'Prata', valorBase: 1, precoCatalogo: true }, { nome: 'Ouro', valorBase: 100 }])),
    listAtributos: vi.fn(() => of([{ id: 3, nome: 'Força', formulaImpeto: formula }])),
    createKit: vi.fn((dto: object, _ctx?: HttpContext): Observable<unknown> => of({ id: 9, ...dto })),
    updateKit: vi.fn((id: number, dto: object, _ctx?: HttpContext): Observable<unknown> => of({ id, ...dto })),
  };
  const catalogo = { loadItems: vi.fn(() => of(CATALOGO)) };
  vi.spyOn(PartesJogoService.prototype, 'ler').mockReturnValue(of({ atributoCargaId: 3 }));
  TestBed.overrideProvider(ItemConfigService, { useValue: catalogo });
  const tela = await montarTela(KitsConfigComponent, KitConfigService, { itens, api });
  // O dublê do serviço confere como o de verdade: compara o aberto, o de agora e o que vai no envio
  const agora = { kit: null as object | null };
  let aberto: object | null = null;
  Object.assign(tela.service, {
    abrirEdicao: (kitAberto: object) => (aberto = kitAberto),
    conferindo: (_id: number, dados: object, gravar: () => Observable<unknown>) =>
      agora.kit && mudouPorOutro(aberto!, agora.kit, dados)
        ? throwError(() => new EdicaoAtrasada('mudou'))
        : gravar(),
  });
  return { ...tela, api, agora };
}

describe('KitsConfigComponent', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('jogo sem kit: a tabela recebe a lista vazia e oferece "Criar kit" no estado vazio padrão', async () => {
    const t = await montar();

    expect(t.comp.items()).toEqual([]);
    expect(document.querySelector('app-base-config-table')!.getAttribute('labelNovo')).toBe('Criar kit');
  });

  it('preço na lista: total, "Incompleto" se só parte das peças tem, e traço se nenhuma tem', async () => {
    const peca = (itemConfigId: number, valor: number | null) => ({ itemConfigId, nome: `P${itemConfigId}`, quantidade: 1, peso: 1, valor });
    const t = await montar({
      itens: [
        kit({ id: 1, nome: 'Cheio' }),
        kit({ id: 2, nome: 'Parcial', valorTotal: null, pecas: [peca(1, 100), peca(4, null)] }),
        kit({ id: 3, nome: 'Vazio', valorTotal: null, pecas: [peca(4, null)] }),
      ],
    });

    expect(t.comp.linhas().map((l: { preco: string }) => l.preco)).toEqual(['Incompleto', 'Incompleto', '—']);
  });

  it('a busca não liga para acento nem maiúscula', async () => {
    const t = await montar({ itens: [kit({ nome: 'Kit do Caçador' }), kit({ id: 8, nome: 'Viajante' })] });
    t.comp.searchQuery.set(' CACADOR');
    expect(t.comp.linhas().map((l: { nome: string }) => l.nome)).toEqual(['Kit do Caçador']);
  });

  it('os totais mudam com a quantidade, sem ir ao servidor', async () => {
    const t = await montar();
    await t.abrir();
    t.comp.adicionar(1);
    await t.atualizar();
    expect(texto()).toContain('Peso: 5 kg');
    expect(texto()).toContain('Preço: 1 Ouro');
    expect(texto()).toContain('Cabe em quem tem Força 1');

    t.comp.definirQuantidade(1, 3);
    await t.atualizar();

    expect(texto()).toContain('Peso: 15 kg');
    expect(texto()).toContain('Preço: 3 Ouro');
    expect(texto()).toContain('Cabe em quem tem Força 2');
    expect(t.api.createKit).not.toHaveBeenCalled();
    expect(t.api.updateKit).not.toHaveBeenCalled();
  });

  it('item repetido não cria segunda linha; 0 e 100 são recusados', async () => {
    const t = await montar();
    await t.abrir();
    t.comp.adicionar(1);
    t.comp.adicionar(1);
    t.comp.definirQuantidade(1, 0);
    t.comp.definirQuantidade(1, 100);

    expect(t.comp.pecas()).toEqual([{ itemConfigId: 1, quantidade: 1 }]);
  });

  it('peça Rara mostra que só o Mestre entrega o kit', async () => {
    const t = await montar();
    await t.abrir();
    t.comp.adicionar(1);
    await t.atualizar();
    expect(texto()).not.toContain('Só o Mestre pode entregar');

    t.comp.adicionar(3);
    await t.atualizar();

    expect(texto()).toContain('Só o Mestre pode entregar este kit: Anel antigo é Rara.');
  });

  it('peça sem preço: diz de qual falta', async () => {
    const t = await montar();
    await t.abrir();
    t.comp.adicionar(4);
    await t.atualizar();

    expect(texto()).toContain('Preço: falta o valor de Mapa');
  });

  it('salva nome, descrição, o ícone recebido e as peças na ordem', async () => {
    const t = await montar({ itens: [kit()] });
    await t.abrir(kit());
    t.comp.mover(2, -1);
    t.comp.form.patchValue({ nome: ' Andarilho ' });
    principal()!.click();

    expect(t.api.updateKit).toHaveBeenCalledExactlyOnceWith(7, {
      nome: 'Andarilho', descricao: 'Para a estrada', icone: 'lorc/knapsack', ordemExibicao: 2,
      pecas: [{ itemConfigId: 2, quantidade: 2 }, { itemConfigId: 1, quantidade: 1 }],
    }, expect.any(HttpContext));
  });

  it('sem peça não grava', async () => {
    const t = await montar();
    await t.abrir();
    t.comp.form.patchValue({ nome: 'Vazio' });
    t.comp.save();

    expect(t.api.createKit).not.toHaveBeenCalled();
    expect(t.comp.motivoDoBloqueio()).toBe('Adicione ao menos uma peça.');
  });

  it('a força segue a regra de carga do jogo, não o 8', async () => {
    const t = await montar({ formula: 'total * 2' });
    await t.abrir();
    t.comp.adicionar(1);
    await t.atualizar();

    expect(texto()).toContain('Cabe em quem tem Força 3');
  });

  it('com Peso e carga desligada somem o peso e a frase da força', async () => {
    const t = await montar({ pesoLigado: false });
    await t.abrir();
    t.comp.adicionar(1);
    await t.atualizar();

    expect(texto()).toContain('Preço: 1 Ouro');
    expect(texto()).not.toContain('Cabe em quem');
    expect(texto()).not.toContain('Peso:');
  });

  it('peça incluída por outro Mestre: não sobrescreve e não mostra erro de gravação', async () => {
    const t = await montar({ itens: [kit()] });
    await t.abrir(kit());
    t.agora.kit = kit({ pecas: [...kit().pecas, { itemConfigId: 4, nome: 'Mapa', quantidade: 1, peso: 1, valor: null }] });
    t.comp.form.patchValue({ nome: 'Andarilho' });
    principal()!.click();
    await t.atualizar();

    expect(t.api.updateKit).not.toHaveBeenCalled();
    expect(texto()).not.toContain('Não foi possível salvar o kit');
  });

  it('nome ou preço de peça mudado no catálogo não é conflito', async () => {
    const t = await montar({ itens: [kit()] });
    await t.abrir(kit());
    t.agora.kit = kit({ pecas: kit().pecas.map((p) => ({ ...p, nome: `${p.nome} nova`, valor: 999 })) });
    t.comp.form.patchValue({ nome: 'Andarilho' });
    principal()!.click();

    expect(t.api.updateKit).toHaveBeenCalledTimes(1);
  });
});

describe('Fechar o kit', () => {
  it('sem mexer fecha direto; com peça tirada pergunta antes', async () => {
    const t = await montar();
    const pergunta = vi.spyOn(t.confirmacao, 'confirm');
    await t.abrir(kit());
    t.comp.cancelar();
    expect(pergunta).not.toHaveBeenCalled();
    expect(t.comp.drawerVisible()).toBe(false);

    await t.abrir(kit());
    t.comp.remover(kit().pecas[0].itemConfigId);
    t.comp.cancelar();
    expect(pergunta).toHaveBeenCalledTimes(1);
    expect(t.comp.drawerVisible()).toBe(true);
  });
});
