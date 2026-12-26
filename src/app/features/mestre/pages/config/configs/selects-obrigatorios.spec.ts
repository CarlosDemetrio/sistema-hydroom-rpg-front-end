import { Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { vi } from 'vitest';

import {
  AptidaoConfigService,
  ProspeccaoConfigService,
  ItemConfigService,
  MembroCorpoConfigService,
  NivelConfigService,
  PontosVantagemConfigService,
  TipoItemConfigService,
  VantagemConfigService,
} from '@core/services/business/config';
import { AjudaComponent } from '@shared/ajuda/ajuda.component';
import { montarTela } from '@shared/components/config-dialogo/tela.spec-helper';
import { AptidoesConfigComponent } from './aptidoes-config/aptidoes-config.component';
import { ItensConfigComponent } from './itens-config/itens-config.component';
import { MembrosCorpoConfigComponent } from './membros-corpo-config/membros-corpo-config.component';
import { NiveisConfigComponent } from './niveis-config/niveis-config.component';
import { PontosVantagemConfigComponent } from './pontos-vantagem-config/pontos-vantagem-config.component';
import { ProspeccaoConfigComponent } from './prospeccao-config/prospeccao-config.component';
import { TiposItemConfigComponent } from './tipos-item-config/tipos-item-config.component';
import { VantagensConfigComponent } from './vantagens-config/vantagens-config.component';
import { registrarPreco } from '@shared/preco/moedas.testing';

registrarPreco();

/** Qualquer leitura de apoio devolve lista vazia; sem tipo de aptidão a tela nem deixa salvar */
const api = new Proxy({} as Record<string, unknown>, {
  get: (_, nome) => (nome === 'then' || nome === 'ngOnDestroy'
    ? undefined
    : vi.fn(() => of(nome === 'listTiposAptidao' ? [{ id: 2, nome: 'Física' }] : []))),
});

/** [tela, componente, serviço, { id do campo na tela: nome no formulário }] */
const TELAS: [string, Type<unknown>, Type<unknown>, Record<string, string>][] = [
  ['Tipos de item', TiposItemConfigComponent, TipoItemConfigService, { 'tipo-categoria': 'categoria' }],
  ['Itens', ItensConfigComponent, ItemConfigService,
    { 'item-raridade': 'raridadeId', 'item-tipo': 'tipoId', 'item-nivelMinimo': 'nivelMinimo', 'item-peso': 'peso' }],
  ['Aptidões', AptidoesConfigComponent, AptidaoConfigService, { tipoAptidaoId: 'tipoAptidaoId' }],
  ['Vantagens', VantagensConfigComponent, VantagemConfigService,
    { categoriaVantagemId: 'categoriaVantagemId', nivelMaximo: 'nivelMaximo' }],
  ['Níveis', NiveisConfigComponent, NivelConfigService, {
    nivel: 'nivel', xpNecessaria: 'xpNecessaria', pontosAtributo: 'pontosAtributo',
    pontosAptidao: 'pontosAptidao', limitadorAtributo: 'limitadorAtributo',
  }],
  ['Membros do corpo', MembrosCorpoConfigComponent, MembroCorpoConfigService, { porcentagemVida: 'porcentagemVida' }],
  ['Pontos de vantagem', PontosVantagemConfigComponent, PontosVantagemConfigService,
    { nivel: 'nivel', pontosGanhos: 'pontosGanhos' }],
  ['Prospecção', ProspeccaoConfigComponent, ProspeccaoConfigService, { numeroFaces: 'numeroFaces' }],
];

describe.each(TELAS)('Tela de %s: campo obrigatório de escolha ou número', (_nome, tela, servico, campos) => {
  const comErro = () => Object.keys(campos).filter((id) => {
    const campo = document.getElementById(id)!.closest('p-select, p-inputnumber, p-input-number')!;
    return campo.classList.contains('p-invalid') || !!campo.querySelector('.p-invalid');
  });

  beforeAll(() => vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} }));
  afterAll(() => vi.unstubAllGlobals());

  it('fica com a borda de erro só depois de tentar salvar vazio', async () => {
    // o "?" dos componentes filhos não recebe input em JIT
    TestBed.overrideComponent(AjudaComponent, { set: { template: '' } });
    const { abrir, atualizar, comp, service } = await montarTela(tela, servico, { api });
    // a tela tem de falar com o dublê, não com o serviço de verdade
    expect(service.loadItems).toHaveBeenCalled();
    // as telas maiores não passam pela base de diálogo simples
    if (comp.openDrawer) await abrir();
    else comp.openDialog();
    await atualizar();
    comp.form.patchValue(Object.fromEntries(Object.values(campos).map((c) => [c, null])));
    await atualizar();
    expect(comErro()).toEqual([]);

    comp.save();
    await atualizar();

    expect(comErro()).toEqual(Object.keys(campos));
  });
});
