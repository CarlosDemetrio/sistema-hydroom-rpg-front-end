/** A resposta de uma gravação só mexe no diálogo que a enviou, e no mesmo jogo. */
import { Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Subject, of } from 'rxjs';
import { vi } from 'vitest';

import { AptidoesConfigComponent } from '@features/mestre/pages/config/configs/aptidoes-config/aptidoes-config.component';
import { AtributosConfigComponent } from '@features/mestre/pages/config/configs/atributos-config/atributos-config.component';
import { BonusConfigComponent } from '@features/mestre/pages/config/configs/bonus-config/bonus-config.component';
import { CategoriaVantagemConfigComponent } from '@features/mestre/pages/config/configs/categorias-vantagem-config/categorias-vantagem-config.component';
import { GenerosConfigComponent } from '@features/mestre/pages/config/configs/generos-config/generos-config.component';
import { HabilidadesConfigComponent } from '@features/mestre/pages/config/configs/habilidades-config/habilidades-config.component';
import { IndolesConfigComponent } from '@features/mestre/pages/config/configs/indoles-config/indoles-config.component';
import { MembrosCorpoConfigComponent } from '@features/mestre/pages/config/configs/membros-corpo-config/membros-corpo-config.component';
import { NiveisConfigComponent } from '@features/mestre/pages/config/configs/niveis-config/niveis-config.component';
import { PontosVantagemConfigComponent } from '@features/mestre/pages/config/configs/pontos-vantagem-config/pontos-vantagem-config.component';
import { PresencasConfigComponent } from '@features/mestre/pages/config/configs/presencas-config/presencas-config.component';
import { ProspeccaoConfigComponent } from '@features/mestre/pages/config/configs/prospeccao-config/prospeccao-config.component';
import { TiposAptidaoConfigComponent } from '@features/mestre/pages/config/configs/tipos-aptidao-config/tipos-aptidao-config.component';
import {
  AptidaoConfigService,
  AtributoConfigService,
  BonusConfigService,
  CategoriaVantagemConfigService,
  GeneroConfigService,
  IndoleConfigService,
  NivelConfigService,
  PontosVantagemConfigService,
  PresencaConfigService,
  ProspeccaoConfigService,
  TipoAptidaoConfigService,
} from '@core/services/business/config';
import { HabilidadeConfigService } from '@core/services/business/config/habilidade-config.service';
import { MembroCorpoConfigService } from '@core/services/business/config';
import { montarTela } from './tela.spec-helper';

type Tela = [string, Type<unknown>, Type<unknown>, Record<string, unknown>];

const TELAS: Tela[] = [
  ['Gêneros', GenerosConfigComponent, GeneroConfigService, { nome: 'Novo' }],
  ['Índoles', IndolesConfigComponent, IndoleConfigService, { nome: 'Novo' }],
  ['Presenças', PresencasConfigComponent, PresencaConfigService, { nome: 'Novo' }],
  ['Prospecção', ProspeccaoConfigComponent, ProspeccaoConfigService, { nome: 'Novo', numeroFaces: 20 }],
  ['Habilidades', HabilidadesConfigComponent, HabilidadeConfigService, { nome: 'Novo' }],
  ['Categorias', CategoriaVantagemConfigComponent, CategoriaVantagemConfigService, { nome: 'Novo' }],
  ['Atributos', AtributosConfigComponent, AtributoConfigService, { nome: 'Novo', abreviacao: 'NOV' }],
  ['Bônus', BonusConfigComponent, BonusConfigService, { nome: 'Novo', sigla: 'NOV' }],
  ['Tipos de aptidão', TiposAptidaoConfigComponent, TipoAptidaoConfigService, { nome: 'Novo' }],
  ['Aptidões', AptidoesConfigComponent, AptidaoConfigService, { nome: 'Novo', tipoAptidaoId: 1 }],
  ['Membros', MembrosCorpoConfigComponent, MembroCorpoConfigService, { nome: 'Novo', porcentagemVida: 50 }],
  ['Níveis', NiveisConfigComponent, NivelConfigService, { nivel: 5 }],
  ['Pontos de vantagem', PontosVantagemConfigComponent, PontosVantagemConfigService, { nivel: 5 }],
];

async function montar([, tela, servico, dados]: Tela) {
  const resposta = new Subject<unknown>();
  const criar = vi.fn(() => resposta);
  const api = {
    createBonus: criar,
    createHabilidade: criar,
    listAptidoes: () => of([]),
    listAtributos: () => of([]),
    listVantagens: () => of([]),
    listTiposAptidao: () => of([{ id: 1, nome: 'Física' }]),
  };
  const t = await montarTela(tela, servico, { api });
  t.service.createItem.mockImplementation(criar);
  const enviar = async (criarOutro: boolean) => {
    await t.abrir();
    t.comp.form.patchValue(dados);
    if (criarOutro) t.comp.salvarECriarOutro();
    else t.comp.save();
  };
  const responder = async () => {
    resposta.next({ id: 99, jogoId: 10, ...dados });
    await t.atualizar();
  };
  return { ...t, resposta, criar, dados, enviar, responder };
}

describe.each(TELAS)('%s: resposta atrasada', (...tela) => {
  afterEach(() => {
    TestBed.resetTestingModule();
    document.body.innerHTML = '';
  });

  it.each([false, true])('cancelar antes da resposta: nada reabre (criar outro: %s)', async (criarOutro) => {
    const t = await montar(tela);
    await t.enviar(criarOutro);
    t.comp.closeDrawer();
    await t.responder();
    expect(t.comp.drawerVisible()).toBe(false);
  });

  it.each([false, true])('trocar de jogo: o item do jogo anterior não entra (criar outro: %s)', async (criarOutro) => {
    const t = await montar(tela);
    await t.enviar(criarOutro);
    t.service.loadItems.mockReturnValue(new Subject());
    t.jogo.set(11);
    // a resposta chega antes mesmo de a tela reagir à troca
    await t.responder();
    expect(t.comp.drawerVisible()).toBe(false);
    expect(t.comp.items().some((i: { id: number }) => i.id === 99)).toBe(false);
  });

  it.each([false, true])('outro diálogo aberto antes da resposta fica como está (criar outro: %s)', async (criarOutro) => {
    const t = await montar(tela);
    await t.enviar(criarOutro);
    t.comp.closeDrawer();
    await t.abrir();
    t.comp.form.patchValue({ ...t.dados, descricao: 'o segundo' });
    const antes = t.comp.form.getRawValue();
    await t.responder();
    expect(t.comp.drawerVisible()).toBe(true);
    expect(t.comp.form.getRawValue()).toEqual(antes);
  });

  it('o erro atrasado não libera o botão do envio seguinte', async () => {
    const t = await montar(tela);
    await t.enviar(false);
    t.comp.closeDrawer();
    t.criar.mockReturnValueOnce(new Subject());
    await t.enviar(false);
    t.resposta.error({ status: 409 });
    expect(t.comp.drawerVisible()).toBe(true);
    expect(t.comp.saving()).toBe(true);
  });

  it('Enter duas vezes grava um só', async () => {
    const t = await montar(tela);
    await t.enviar(false);
    t.comp.save();
    expect(t.criar).toHaveBeenCalledTimes(1);
  });
});
