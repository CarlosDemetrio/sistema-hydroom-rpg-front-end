import { NiveisConfigComponent } from './niveis-config.component';
import { NivelConfigService } from '@core/services/business/config';
import { botao, montarTela, texto } from '@shared/components/config-dialogo/tela.spec-helper';

const nivel = {
  id: 1, jogoId: 10, nivel: 2, xpNecessaria: 3000, pontosAtributo: 3, pontosAptidao: 1,
  limitadorAtributo: 10, permitirRenascimento: false,
};

const montar = () => montarTela(NiveisConfigComponent, NivelConfigService, { itens: [nivel] });

describe('Tela de Níveis', () => {
  it('aceita o nível 36: não há máximo (CT-47)', async () => {
    const { abrir, comp } = await montar();
    await abrir();

    comp.form.get('nivel').setValue(36);

    expect(comp.form.get('nivel').valid).toBe(true);
    expect(texto()).not.toContain('35');
  });

  it('campo inválido mostra a mensagem no próprio campo (QA-16)', async () => {
    const { abrir, comp, atualizar } = await montar();
    await abrir();

    comp.form.get('xpNecessaria').setValue(null);
    botao('Salvar')!.click();
    await atualizar();

    expect(document.getElementById('xpNecessaria-erro')?.textContent).toContain('Informe');
  });

  it('a linha resume o que se ganha no nível', async () => {
    const { comp } = await montar();

    expect(comp.filteredItems()[0].xp).toBe('3.000');
    expect(comp.filteredItems()[0].ganhos).toBe('3 atributos · 1 aptidão · teto 10');
  });

  it('salvar e criar outro já sugere o nível seguinte', async () => {
    const { abrir, comp, atualizar } = await montar();
    await abrir();
    comp.form.patchValue({ nivel: 4 });

    comp.salvarECriarOutro();
    await atualizar();

    expect(comp.form.get('nivel').value).toBe(5);
  });

  it('na edição o número do nível é só leitura, com o porquê', async () => {
    const { abrir, comp } = await montar();
    await abrir(nivel);

    expect((document.getElementById('nivel') as HTMLInputElement).readOnly).toBe(true);
    expect(document.querySelector('.p-dialog #nivel')!.closest('.p-inputnumber')!.querySelector('button')).toBeNull();
    expect(texto()).toContain('não muda depois de criado');
    expect(comp.form.value.nivel).toBe(2);
  });

  it('no nível novo o número pode ser digitado', async () => {
    const { abrir } = await montar();
    await abrir();

    expect((document.getElementById('nivel') as HTMLInputElement).readOnly).toBe(false);
    expect(texto()).not.toContain('não muda depois de criado');
  });

  it('o limite por atributo começa em 1', async () => {
    const { abrir, comp } = await montar();
    await abrir();

    comp.form.get('limitadorAtributo').setValue(0);
    expect(comp.form.get('limitadorAtributo').valid).toBe(false);
    comp.form.get('limitadorAtributo').setValue(1);
    expect(comp.form.get('limitadorAtributo').valid).toBe(true);
  });
});
