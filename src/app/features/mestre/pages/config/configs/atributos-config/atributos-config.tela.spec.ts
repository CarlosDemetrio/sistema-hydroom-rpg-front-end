import { of, throwError } from 'rxjs';
import { vi } from 'vitest';

import { AtributosConfigComponent } from './atributos-config.component';
import { AtributoConfigService } from '@core/services/business/config';
import { botao, montarTela, texto, principal } from '@shared/components/config-dialogo/tela.spec-helper';

const forca = {
  id: 1, jogoId: 10, nome: 'Força', abreviacao: 'FOR', descricao: '', formulaImpeto: 'total / 10',
  descricaoImpeto: '', valorMinimo: 1, valorMaximo: 20, ordemExibicao: 1,
};

const montar = (api: Record<string, unknown> = {}) =>
  montarTela(AtributosConfigComponent, AtributoConfigService, { itens: [forca], api });

describe('Tela de Atributos', () => {
  it('os botões ficam no rodapé do diálogo e não há campo Ativo', async () => {
    const { abrir, comp } = await montar();
    await abrir();

    const rodape = document.querySelector('.p-dialog-footer')!;
    expect(rodape.textContent).toContain('Cancelar');
    expect(rodape.textContent).toContain('Criar ');
    expect(comp.form.contains('ativo')).toBe(false);
  });

  it('a sigla digitada em minúsculas é convertida (FM-14)', async () => {
    const { abrir, comp } = await montar();
    await abrir();
    const campo = document.getElementById('abreviacao') as HTMLInputElement;

    campo.value = 'for';
    campo.dispatchEvent(new Event('input'));

    expect(comp.form.get('abreviacao').value).toBe('FOR');
    expect(campo.value).toBe('FOR');
    expect(comp.form.get('abreviacao').errors).toBeNull();
  });

  it('fórmula de ímpeto inválida não salva e diz por quê, com o botão ligado (QA-28)', async () => {
    const { abrir, comp, service, escreverFormula } = await montar();
    await abrir(forca);

    await escreverFormula('total +');

    expect(principal()!.disabled).toBe(false);
    expect(texto()).toContain('Corrija a fórmula do ímpeto para salvar.');
    principal()!.click();
    comp.save();
    expect(service.updateItem).not.toHaveBeenCalled();
  });

  it('aceita min e max na fórmula de ímpeto (QA-26)', async () => {
    const { abrir, escreverFormula } = await montar();
    await abrir(forca);

    await escreverFormula('min(total / 20, 3)');

    expect(principal()!.disabled).toBe(false);
  });

  it('mínimo maior que máximo não salva e a mensagem aparece no campo (QA-30)', async () => {
    const { abrir, comp, service, atualizar } = await montar();
    await abrir(forca);

    comp.form.patchValue({ valorMinimo: 50, valorMaximo: 5 });
    comp.save();
    await atualizar();

    expect(service.updateItem).not.toHaveBeenCalled();
    expect(texto()).toContain('O máximo não pode ser menor que o mínimo.');
  });

  it('campo obrigatório mostra a mensagem no próprio campo', async () => {
    const { abrir, comp, atualizar } = await montar();
    await abrir();

    comp.save();
    await atualizar();

    expect(document.getElementById('nome-erro')?.textContent).toContain('Informe o nome.');
  });

  it('salvar e criar outro grava, limpa e mantém o diálogo aberto', async () => {
    const { abrir, comp, service, atualizar } = await montar();
    await abrir();
    comp.form.patchValue({ nome: 'Agilidade', abreviacao: 'AGI', ordemExibicao: 2 });
    await atualizar();

    botao('Criar e abrir outro')!.click();
    await atualizar();

    expect(service.createItem).toHaveBeenCalledTimes(1);
    expect(comp.drawerVisible()).toBe(true);
    expect(comp.form.get('nome').value).toBe('');
    expect(comp.form.get('ordemExibicao').value).toBe(3);
  });

  it('editando não há "Criar e abrir outro"', async () => {
    const { abrir } = await montar();
    await abrir(forca);

    expect(botao('Criar e abrir outro')).toBeUndefined();
  });

  it.each([
    ['sucesso', () => of(void 0)],
    ['recusa', () => throwError(() => new Error('não'))],
  ])('recarrega a lista depois de reordenar, com %s (FM-03)', async (_caso, resposta) => {
    const { comp, service } = await montar({ reordenarAtributos: vi.fn(resposta) });

    comp.handleReorder([{ itemId: 1, novaOrdem: 1 }]);

    expect(service.loadItems).toHaveBeenCalledTimes(2);
  });
});

describe('Tela de Atributos: botões dentro do formulário', () => {
  it('abrir "Mais opções" e usar os botões de número não salva', async () => {
    const { abrir, service, atualizar } = await montar();
    await abrir(forca);
    const dentro = [...document.querySelectorAll<HTMLButtonElement>('form button:not([hidden])')];
    expect(dentro.length).toBeGreaterThan(0);

    for (const b of dentro) b.click();
    await atualizar();

    expect(service.updateItem).not.toHaveBeenCalled();
  });
});
