/** Limites e mensagens dos campos dos diálogos de configuração. */
import { Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';

import { AptidoesConfigComponent } from '@features/mestre/pages/config/configs/aptidoes-config/aptidoes-config.component';
import { AtributosConfigComponent } from '@features/mestre/pages/config/configs/atributos-config/atributos-config.component';
import { BonusConfigComponent } from '@features/mestre/pages/config/configs/bonus-config/bonus-config.component';
import { GenerosConfigComponent } from '@features/mestre/pages/config/configs/generos-config/generos-config.component';
import { IndolesConfigComponent } from '@features/mestre/pages/config/configs/indoles-config/indoles-config.component';
import { MembrosCorpoConfigComponent } from '@features/mestre/pages/config/configs/membros-corpo-config/membros-corpo-config.component';
import { PresencasConfigComponent } from '@features/mestre/pages/config/configs/presencas-config/presencas-config.component';
import { ProspeccaoConfigComponent } from '@features/mestre/pages/config/configs/prospeccao-config/prospeccao-config.component';
import { TiposAptidaoConfigComponent } from '@features/mestre/pages/config/configs/tipos-aptidao-config/tipos-aptidao-config.component';
import {
  AptidaoConfigService,
  AtributoConfigService,
  BonusConfigService,
  GeneroConfigService,
  IndoleConfigService,
  MembroCorpoConfigService,
  PresencaConfigService,
  ProspeccaoConfigService,
  TipoAptidaoConfigService,
} from '@core/services/business/config';
import { montarTela, texto } from './tela.spec-helper';

type Tela = [string, Type<unknown>, Type<unknown>];

const COM_NOME: Tela[] = [
  ['Gêneros', GenerosConfigComponent, GeneroConfigService],
  ['Índoles', IndolesConfigComponent, IndoleConfigService],
  ['Presenças', PresencasConfigComponent, PresencaConfigService],
  ['Prospecção', ProspeccaoConfigComponent, ProspeccaoConfigService],
  ['Tipos de aptidão', TiposAptidaoConfigComponent, TipoAptidaoConfigService],
  ['Membros', MembrosCorpoConfigComponent, MembroCorpoConfigService],
  ['Atributos', AtributosConfigComponent, AtributoConfigService],
  ['Bônus', BonusConfigComponent, BonusConfigService],
  ['Aptidões', AptidoesConfigComponent, AptidaoConfigService],
];

const api = {
  listAtributos: () => of([]),
  listAptidoes: () => of([]),
  listTiposAptidao: () => of([{ id: 1, nome: 'Física' }]),
  listVantagens: () => of([]),
  listRacas: () => of([]),
  listClasses: () => of([]),
  listNiveis: () => of([]),
};

const montar = (nome: string, itens: unknown[] = []) => {
  const [, tela, servico] = COM_NOME.find((t) => t[0] === nome)!;
  return montarTela(tela, servico, { api, itens });
};

const limpar = () => {
  TestBed.resetTestingModule();
  document.body.innerHTML = '';
};
afterEach(limpar);

describe.each(COM_NOME)('%s: nome e ordem', (nome) => {
  it('nome só com espaços não passa', async () => {
    const t = await montar(nome);
    await t.abrir();
    t.comp.form.patchValue({ nome: '   ' });
    expect(t.comp.form.get('nome').errors?.['required']).toBeTruthy();
  });

  it('ordem inválida abre "Mais opções" e diz o que há de errado', async () => {
    const t = await montar(nome);
    await t.abrir();
    t.comp.form.get('ordemExibicao').setValue(-1);
    t.comp.save();
    await t.atualizar();

    expect(document.getElementById('ordemExibicao-erro')?.textContent).toContain('O mínimo é');
    expect(document.querySelector('.p-fieldset-toggle-button')?.getAttribute('aria-expanded')).toBe('true');
  });

  it('"o item vai para o fim" só aparece na criação', async () => {
    const t = await montar(nome);
    await t.abrir();
    expect(texto()).toContain('vai para o fim da lista');
    await t.abrir({ id: 1, jogoId: 10, nome: 'Item', ordemExibicao: 1 });
    expect(texto()).not.toContain('vai para o fim da lista');
  });
});

it.each(['Gêneros', 'Índoles', 'Presenças', 'Prospecção', 'Tipos de aptidão', 'Membros', 'Atributos', 'Bônus', 'Aptidões'])(
  '%s: aceita nome de uma letra, como o servidor',
  async (nome) => {
    const t = await montar(nome);
    await t.abrir();
    t.comp.form.patchValue({ nome: 'A' });
    expect(t.comp.form.get('nome').valid).toBe(true);
  },
);

it.each([
  ['Atributos', 'descricao', 500],
  ['Atributos', 'descricaoImpeto', 200],
  ['Bônus', 'descricao', 500],
  ['Aptidões', 'descricao', 500],
  ['Tipos de aptidão', 'descricao', 500],
])('%s: %s para em %i letras e avisa embaixo do campo', async (nome, campo, limite) => {
  const t = await montar(nome as string);
  await t.abrir();
  expect(document.getElementById(campo as string)?.getAttribute('maxlength')).toBe(String(limite));

  t.comp.form.patchValue({ [campo]: 'a'.repeat((limite as number) + 1) });
  t.comp.save();
  await t.atualizar();
  expect(document.getElementById(`${campo}-erro`)?.textContent).toContain(`${limite}`);
});

it.each([
  ['Atributos', 'formulaImpeto', 100, 'total + '],
  ['Bônus', 'formulaBase', 200, '1 + '],
])('%s: fórmula maior que o limite é dita no campo e no rodapé', async (nome, campo, limite, parte) => {
  const t = await montar(nome as string);
  await t.abrir();
  await t.escreverFormula((parte as string).repeat(60) + '1');

  expect(document.getElementById(`${campo}-erro`)?.textContent).toContain(`${limite}`);
  expect(document.querySelector('app-rodape-dialogo')?.textContent).toContain(`${limite}`);
  t.comp.save();
  expect(t.service.createItem).not.toHaveBeenCalled();
});

it('Atributos: apagar o mínimo e o máximo envia null', async () => {
  const forca = { id: 1, jogoId: 10, nome: 'Força', abreviacao: 'FOR', valorMinimo: 1, valorMaximo: 20, ordemExibicao: 1 };
  const t = await montar('Atributos', [forca]);
  await t.abrir(forca);
  t.comp.form.patchValue({ valorMinimo: null, valorMaximo: null });
  t.comp.save();

  expect(t.service.updateItem).toHaveBeenCalledWith(1, expect.objectContaining({ valorMinimo: null, valorMaximo: null }));
});

it.each(COM_NOME.map((t) => t[0]))('%s: o diálogo não tem setas pequenas no número', async (nome) => {
  const t = await montar(nome);
  await t.abrir();
  // o mínimo e o máximo do atributo têm botões grandes dos lados, para o negativo
  expect(document.querySelector('.p-dialog .p-inputnumber:not(.faixa-numero) button')).toBeNull();
});
