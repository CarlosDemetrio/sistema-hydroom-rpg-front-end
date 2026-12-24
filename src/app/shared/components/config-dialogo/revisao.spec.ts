/** Ajustes da revisão: negativos no celular, apoio que falha e reabrir com envio pendente. */
import { TestBed } from '@angular/core/testing';
import { Subject, of, throwError } from 'rxjs';
import { vi } from 'vitest';

import { AtributosConfigComponent } from '@features/mestre/pages/config/configs/atributos-config/atributos-config.component';
import { BonusConfigComponent } from '@features/mestre/pages/config/configs/bonus-config/bonus-config.component';
import { GenerosConfigComponent } from '@features/mestre/pages/config/configs/generos-config/generos-config.component';
import { MembrosCorpoConfigComponent } from '@features/mestre/pages/config/configs/membros-corpo-config/membros-corpo-config.component';
import { PontosVantagemConfigComponent } from '@features/mestre/pages/config/configs/pontos-vantagem-config/pontos-vantagem-config.component';
import {
  AtributoConfigService,
  BonusConfigService,
  GeneroConfigService,
  MembroCorpoConfigService,
  PontosVantagemConfigService,
} from '@core/services/business/config';
import { botao, montarTela, texto } from './tela.spec-helper';

afterEach(() => {
  TestBed.resetTestingModule();
  document.body.innerHTML = '';
});

describe('Atributo: valor negativo sem teclado com sinal', () => {
  it.each(['valorMinimo', 'valorMaximo'])('%s tem botões de menos e mais, e chega a negativo', async (campo) => {
    const t = await montarTela(AtributosConfigComponent, AtributoConfigService);
    await t.abrir();
    const numero = document.getElementById(campo)!.closest('.p-inputnumber')!;
    expect(numero.classList).toContain('p-inputnumber-horizontal');
    const menos = numero.querySelector<HTMLButtonElement>('.p-inputnumber-decrement-button')!;

    menos.dispatchEvent(new MouseEvent('mousedown', { button: 0 }));
    menos.dispatchEvent(new MouseEvent('mouseup'));
    await t.atualizar();

    expect(t.comp.form.get(campo).value).toBe(-1);
  });
});

describe('Bônus: os atributos não carregaram', () => {
  it('o diálogo diz o que houve e tenta de novo ali mesmo', async () => {
    const listAtributos = vi
      .fn()
      .mockReturnValueOnce(throwError(() => ({ status: 500 })))
      .mockReturnValue(of([{ id: 1, nome: 'Força', abreviacao: 'FOR' }]));
    const t = await montarTela(BonusConfigComponent, BonusConfigService, { api: { listAtributos } });
    await t.abrir();

    expect(texto()).toContain('Não deu para carregar os atributos');
    expect(texto()).not.toContain('Carregando os atributos');

    botao('Tentar de novo')!.click();
    await t.atualizar();

    expect(listAtributos).toHaveBeenCalledTimes(2);
    expect(document.querySelector('app-formula-editor')).not.toBeNull();
    expect(texto()).not.toContain('Não deu para carregar');
  });
});

describe('Editar um registro com envio pendente', () => {
  const genero = { id: 1, jogoId: 10, nome: 'Antigo', descricao: '', ordemExibicao: 1 };
  const montar = async () => {
    const resposta = new Subject<unknown>();
    const t = await montarTela(GenerosConfigComponent, GeneroConfigService, { itens: [genero] });
    t.service.updateItem.mockReturnValue(resposta as never);
    // a lista nova ainda não chegou
    t.service.loadItems.mockReturnValue(new Subject());
    await t.abrir(genero);
    t.comp.form.patchValue({ nome: 'Novo' });
    t.comp.save();
    t.comp.closeDrawer();
    await t.abrir(genero);
    return { ...t, resposta };
  };

  it('espera a resposta e abre com o que o servidor devolveu', async () => {
    const t = await montar();
    expect(t.comp.drawerVisible()).toBe(false);
    expect(t.toast.info).toHaveBeenCalled();

    t.resposta.next({ ...genero, nome: 'Novo' });
    await t.atualizar();

    expect(t.comp.drawerVisible()).toBe(true);
    expect(t.comp.form.value.nome).toBe('Novo');
  });

  it('se o envio falha, abre com o que continua gravado', async () => {
    const t = await montar();
    t.resposta.error({ status: 500 });
    await t.atualizar();

    expect(t.comp.drawerVisible()).toBe(true);
    expect(t.comp.form.value.nome).toBe('Antigo');
  });

  it('se abriu outra coisa no meio, nada troca de lugar', async () => {
    const t = await montar();
    await t.abrir();
    t.comp.form.patchValue({ nome: 'Outro' });

    t.resposta.next({ ...genero, nome: 'Novo' });
    await t.atualizar();

    expect(t.comp.editMode()).toBe(false);
    expect(t.comp.form.value.nome).toBe('Outro');
    // e, depois da resposta, a linha antiga já abre atualizada
    t.comp.closeDrawer();
    await t.abrir(t.comp.items()[0]);
    expect(t.comp.form.value.nome).toBe('Novo');
  });

  it('o membro do corpo continua abrindo em porcentagem', async () => {
    const braco = { id: 1, jogoId: 10, nome: 'Braço', porcentagemVida: 0.25, ordemExibicao: 1 };
    const t = await montarTela(MembrosCorpoConfigComponent, MembroCorpoConfigService, { itens: [braco] });
    await t.abrir(braco);
    expect(t.comp.form.value.porcentagemVida).toBe(25);
  });
});

it('Pontos de vantagem: o aviso concorda com "Configuração"', async () => {
  const t = await montarTela(PontosVantagemConfigComponent, PontosVantagemConfigService);
  await t.abrir();
  t.comp.save();
  expect(t.toast.success).toHaveBeenCalledWith('Configuração de Pontos criada com sucesso', 'Sucesso');
});
