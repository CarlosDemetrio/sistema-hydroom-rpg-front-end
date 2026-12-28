/**
 * Cancelar, X, Esc ou voltar com algo mudado pergunta antes de apagar (ONDE-EDITA T3).
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { FormBuilder } from '@angular/forms';
import { ConfirmationService, Confirmation } from 'primeng/api';
import { vi } from 'vitest';

import { Descarte } from '@shared/components/config-dialogo/descarte';

const form = () => new FormBuilder().group({ nome: ['Elfo'], formula: ['total'] });

function montar(extra: () => unknown = () => null) {
  const f = form();
  const pedidos: Confirmation[] = [];
  const confirmacao = { confirm: vi.fn((c: Confirmation) => void pedidos.push(c)) };
  const descarte = new Descarte(confirmacao as unknown as ConfirmationService, () => [f.getRawValue(), extra()]);
  const fechar = vi.fn();
  descarte.guardar();
  return { f, descarte, confirmacao, pedidos, fechar };
}

describe('Descarte', () => {
  it('sem mudança fecha direto', () => {
    const t = montar();
    t.descarte.fechar(t.fechar);
    expect(t.fechar).toHaveBeenCalled();
    expect(t.confirmacao.confirm).not.toHaveBeenCalled();
  });

  it('com mudança, mesmo feita por código, pergunta e só fecha no aceite', () => {
    const t = montar();
    t.f.controls.formula.setValue('total * 2');
    const dialogo = { visible: false };
    t.descarte.fechar(t.fechar, dialogo);

    expect(t.fechar).not.toHaveBeenCalled();
    expect(dialogo.visible).toBe(true);
    expect(t.pedidos[0].header).toBe('Descartar as alterações?');
    expect(t.pedidos[0].rejectButtonProps).toMatchObject({ label: 'Continuar editando' });
    t.pedidos[0].accept!();
    expect(t.fechar).toHaveBeenCalled();
  });

  it('o que fica fora do formulário também conta', () => {
    const lista: number[] = [];
    const t = montar(() => lista);
    lista.push(1);
    expect(t.descarte.mudou()).toBe(true);
  });

  it('desfazer a mudança volta a fechar sem pergunta', () => {
    const t = montar();
    t.f.controls.nome.setValue('Anão');
    t.f.controls.nome.setValue('Elfo');
    expect(t.descarte.mudou()).toBe(false);
  });
});

/** Classe e raça são de outra entrega (FE-210) */
const DE_OUTRA_ENTREGA = /classes-config|racas-config/;

describe('Cadastros: cobertura da pergunta antes de fechar', () => {
  const raiz = __dirname;
  const telas = (readdirSync(raiz, { recursive: true }) as string[])
    .filter((n) => n.endsWith('.component.ts') && !DE_OUTRA_ENTREGA.test(n))
    .map((nome) => ({ nome, codigo: readFileSync(join(raiz, nome), 'utf8') }))
    // Só quem tem formulário em diálogo: botões "Cancelar" + "Salvar/Criar"
    .filter(({ codigo }) => /<app-rodape-dialogo|\[formGroup\]="form"|edicao\(\); as e/.test(codigo) && /<p-dialog/.test(codigo));

  it('acha as telas de formulário', () => {
    expect(telas.length).toBeGreaterThanOrEqual(24);
  });

  it('nenhum Cancelar fecha direto', () => {
    const erradas = telas
      .filter(({ codigo }) => /\((cancelar|onClick)\)="(closeDrawer|closeDialog)\(\)"/.test(codigo))
      .map((t) => t.nome);
    expect(erradas).toEqual([]);
  });

  it('todo diálogo pode ser mostrado de novo enquanto pergunta', () => {
    expect(telas.filter(({ codigo }) => !/#dialogo\b|viewChild\(Dialog\)/.test(codigo)).map((t) => t.nome)).toEqual([]);
  });
});
