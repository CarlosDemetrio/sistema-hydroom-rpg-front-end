/**
 * Em cada cadastro de verdade: fechar sem mexer não pergunta nada; com o nome mudado, pergunta e o
 * diálogo fica (ONDE-EDITA T3). Kits, companheiros, NPC e vantagens têm o caso no spec próprio.
 */
import { Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { vi } from 'vitest';

import { montarTela } from '@shared/components/config-dialogo/tela.spec-helper';
import { AptidaoConfigService } from '@core/services/business/config';
import { AtributoConfigService } from '@core/services/business/config';
import { BadalarConfigService } from '@core/services/business/config/badalar-config.service';
import { BonusConfigService } from '@core/services/business/config';
import { CategoriaVantagemConfigService } from '@core/services/business/config';
import { CondicaoConfigService } from '@core/services/business/config/condicao-config.service';
import { GeneroConfigService } from '@core/services/business/config';
import { HabilidadeConfigService } from '@core/services/business/config/habilidade-config.service';
import { IndoleConfigService } from '@core/services/business/config';
import { MembroCorpoConfigService } from '@core/services/business/config';
import { MoedaConfigService } from '@core/services/business/config/moeda-config.service';
import { NivelConfigService } from '@core/services/business/config';
import { PontosVantagemConfigService } from '@core/services/business/config';
import { PresencaConfigService } from '@core/services/business/config';
import { ProspeccaoConfigService } from '@core/services/business/config';
import { RaridadeItemConfigService } from '@core/services/business/config/raridade-item-config.service';
import { TipoAptidaoConfigService } from '@core/services/business/config';
import { TipoItemConfigService } from '@core/services/business/config/tipo-item-config.service';
import { AptidoesConfigComponent } from './aptidoes-config/aptidoes-config.component';
import { AtributosConfigComponent } from './atributos-config/atributos-config.component';
import { BadalaresConfigComponent } from './badalares-config/badalares-config.component';
import { BonusConfigComponent } from './bonus-config/bonus-config.component';
import { CategoriaVantagemConfigComponent } from './categorias-vantagem-config/categorias-vantagem-config.component';
import { CondicoesConfigComponent } from './condicoes-config/condicoes-config.component';
import { GenerosConfigComponent } from './generos-config/generos-config.component';
import { HabilidadesConfigComponent } from './habilidades-config/habilidades-config.component';
import { IndolesConfigComponent } from './indoles-config/indoles-config.component';
import { MembrosCorpoConfigComponent } from './membros-corpo-config/membros-corpo-config.component';
import { MoedasConfigComponent } from './moedas-config/moedas-config.component';
import { NiveisConfigComponent } from './niveis-config/niveis-config.component';
import { PontosVantagemConfigComponent } from './pontos-vantagem-config/pontos-vantagem-config.component';
import { PresencasConfigComponent } from './presencas-config/presencas-config.component';
import { ProspeccaoConfigComponent } from './prospeccao-config/prospeccao-config.component';
import { RaridadesItemConfigComponent } from './raridades-item-config/raridades-item-config.component';
import { TiposAptidaoConfigComponent } from './tipos-aptidao-config/tipos-aptidao-config.component';
import { TiposItemConfigComponent } from './tipos-item-config/tipos-item-config.component';

const item = {
  id: 1, jogoId: 10, nome: 'Guardado', ordemExibicao: 1, descricao: 'texto', abreviacao: 'GDO', sigla: 'GDO',
  cor: '#8D6E63', numeroFaces: 6, nivel: 1, pontosGanhos: 2, xpNecessaria: 0, pontosAtributo: 3, pontosAptidao: 3,
  limitadorAtributo: 10, porcentagemVida: 0.5, pecas: [], efeitos: [], requisitos: [], preRequisitos: [],
  valores: [], tags: [], classeIds: [], duracaoTipo: 'ATE_RETIRAR', tipoVantagem: 'VANTAGEM', formulaCusto: '2',
  nivelMaximo: 1, categoriaVantagemId: 1, categoria: 'ARMA', foco: 'EQUILIBRADO', percentual: null,
};

const TELAS: [string, Type<unknown>, Type<unknown>][] = [
  ['aptidões', AptidoesConfigComponent, AptidaoConfigService],
  ['atributos', AtributosConfigComponent, AtributoConfigService],
  ['badalares', BadalaresConfigComponent, BadalarConfigService],
  ['bônus', BonusConfigComponent, BonusConfigService],
  ['categorias', CategoriaVantagemConfigComponent, CategoriaVantagemConfigService],
  ['condições', CondicoesConfigComponent, CondicaoConfigService],
  ['gêneros', GenerosConfigComponent, GeneroConfigService],
  ['habilidades', HabilidadesConfigComponent, HabilidadeConfigService],
  ['índoles', IndolesConfigComponent, IndoleConfigService],
  ['membros do corpo', MembrosCorpoConfigComponent, MembroCorpoConfigService],
  ['moedas', MoedasConfigComponent, MoedaConfigService],
  ['níveis', NiveisConfigComponent, NivelConfigService],
  ['pontos de vantagem', PontosVantagemConfigComponent, PontosVantagemConfigService],
  ['presenças', PresencasConfigComponent, PresencaConfigService],
  ['dados de prospecção', ProspeccaoConfigComponent, ProspeccaoConfigService],
  ['raridades', RaridadesItemConfigComponent, RaridadeItemConfigService],
  ['tipos de aptidão', TiposAptidaoConfigComponent, TipoAptidaoConfigService],
  ['tipos de item', TiposItemConfigComponent, TipoItemConfigService],
];

/** Qualquer leitura de apoio responde com uma lista de um atributo */
const api = () => new Proxy({} as Record<string, unknown>, {
  get: (alvo, nome: string) => (alvo[nome] ??= () => of([{ ...item }])),
});

describe.each(TELAS)('Fechar o cadastro de %s', (_nome, tela, servico) => {
  afterEach(() => {
    TestBed.resetTestingModule();
    document.body.innerHTML = '';
  });

  async function abrir(registro?: unknown) {
    const t = await montarTela(tela, servico, { itens: [{ ...item }], api: api() });
    const comp = t.comp;
    (comp.openDrawer ?? comp.openDialog).call(comp, registro);
    await t.atualizar();
    const aberto = () => (comp.drawerVisible ?? comp.dialogVisible)() as boolean;
    const pergunta = vi.spyOn(t.confirmacao, 'confirm');
    const fechar = async () => {
      (comp.cancelar ?? comp.pedirFechar).call(comp);
      await t.atualizar();
    };
    return { ...t, comp, aberto, pergunta, fechar };
  }

  it('novo sem mexer: fecha direto', async () => {
    const t = await abrir();
    expect(t.aberto()).toBe(true);
    await t.fechar();
    expect(t.pergunta).not.toHaveBeenCalled();
    expect(t.aberto()).toBe(false);
  });

  it('editando sem mexer: fecha direto', async () => {
    const t = await abrir({ ...item });
    await t.fechar();
    expect(t.pergunta).not.toHaveBeenCalled();
    expect(t.aberto()).toBe(false);
  });

  it('com o nome mudado: pergunta, o diálogo fica e o aceite fecha', async () => {
    const t = await abrir({ ...item });
    const campo = t.comp.form.get('nome') ?? t.comp.form.get('nivel') ?? t.comp.form.get('numeroFaces');
    campo.setValue(campo.value === 'Outro' ? 'Mais um' : 'Outro');
    await t.fechar();
    expect(t.pergunta).toHaveBeenCalledTimes(1);
    expect(t.aberto()).toBe(true);
    t.pergunta.mock.calls[0][0].accept!();
    expect(t.aberto()).toBe(false);
  });
});
