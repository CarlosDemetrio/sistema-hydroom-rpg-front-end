import { signal } from '@angular/core';
import { fireEvent, render, screen } from '@testing-library/angular';

import { AptidaoRequisito } from '@core/models/aptidao-config.model';
import { AjudaComponent } from '@shared/ajuda/ajuda.component';
import { registrarInputs, setInput } from '@shared/components/distribuidor-pontos/signal-inputs.testing';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { EditorRequisitosComponent } from './editor-requisitos.component';

registrarInputs(AjudaComponent, ['chave', 'titulo', 'valores']);

interface Campos {
  abrir(grupo: number | null): void;
  trocarTipo(tipo: string): void;
  alvoId: { set(v: number): void };
  valor: { set(v: number): void };
  adicionar(): void;
  opcoes(): { nome: string }[];
}

async function montar(requisitos: AptidaoRequisito[] = [], inputs: Record<string, unknown> = {}) {
  const r = await render(EditorRequisitosComponent, {
    detectChangesOnRender: false,
    providers: [{ provide: TelaCelular, useValue: { celular: signal(false), deitado: signal(false) } }],
  });
  const comp = r.fixture.componentInstance;
  const tudo = {
    atributos: [{ id: 1, nome: 'Agilidade' }],
    aptidoes: [{ id: 4, nome: 'Furtividade' }],
    vantagens: [{ id: 3, nome: 'Mãos Leves' }],
    carregado: true,
    ...inputs,
  };
  for (const [nome, valor] of Object.entries(tudo)) setInput(comp, nome, valor);
  comp.requisitos.set(requisitos);
  r.fixture.detectChanges();
  const campos = comp as unknown as Campos;
  const adicionar = (grupo: number | null, tipo: string, alvo: number, valor: number) => {
    campos.abrir(grupo);
    campos.trocarTipo(tipo);
    campos.alvoId.set(alvo);
    campos.valor.set(valor);
    campos.adicionar();
    r.fixture.detectChanges();
  };
  const texto = () => r.fixture.nativeElement.textContent.replace(/\s+/g, ' ') as string;
  return { ...r, comp, campos, adicionar, texto };
}

const maos: AptidaoRequisito = { grupo: 1, tipo: 'VANTAGEM', requisitoId: 3, requisitoNome: 'Mãos Leves', nivelMinimo: 1 };

describe('EditorRequisitosComponent', () => {
  it('sem exigência diz que todos podem', async () => {
    const t = await montar();
    expect(t.texto()).toContain('Todos podem pôr pontos.');
    expect(screen.getByRole('button', { name: 'Adicionar exigência' })).toBeTruthy();
  });

  it('monta duas exigências, a segunda com outra opção', async () => {
    const t = await montar();

    t.adicionar(null, 'VANTAGEM', 3, 1);
    t.adicionar(null, 'ATRIBUTO', 1, 10);
    t.adicionar(2, 'APTIDAO', 4, 3);

    expect(t.comp.requisitos().map((r) => [r.grupo, r.tipo])).toEqual([[1, 'VANTAGEM'], [2, 'ATRIBUTO'], [2, 'APTIDAO']]);
    expect(t.texto()).toContain('Só põe pontos quem tiver Mãos Leves e também Agilidade 10 ou Furtividade 3.');
  });

  it('tirar a última opção tira a exigência', async () => {
    const t = await montar([maos]);

    fireEvent.click(screen.getByRole('button', { name: 'Remover Mãos Leves' }));
    t.fixture.detectChanges();

    expect(t.comp.requisitos()).toEqual([]);
    expect(t.texto()).toContain('Todos podem pôr pontos.');
  });

  it('não oferece o que a mesma exigência já usa', async () => {
    const t = await montar([maos]);
    t.campos.abrir(1);
    t.campos.trocarTipo('VANTAGEM');
    expect(t.campos.opcoes()).toEqual([]);
  });

  it('Enter nos campos não envia o formulário', async () => {
    const t = await montar();
    t.campos.abrir(null);
    t.campos.trocarTipo('NIVEL');
    t.fixture.detectChanges();

    const seguiu = fireEvent.keyDown(t.container.querySelector('p-inputnumber input')!, { key: 'Enter' });

    expect(seguiu).toBe(false);
    expect(t.comp.requisitos()).toEqual([{ grupo: 1, tipo: 'NIVEL', valorMinimo: 1 }]);
  });

  it('o exigido que foi excluído aparece como tal', async () => {
    const t = await montar([maos], { vantagens: [] });
    expect(t.texto()).toContain('(excluído)');
    expect(t.texto()).toContain('Remova ou troque para salvar.');
  });

  it('sem as listas, usa os nomes que vieram e deixa tentar de novo', async () => {
    const t = await montar([maos], { carregado: false, falhou: true });
    expect(t.texto()).toContain('Só põe pontos quem tiver Mãos Leves.');
    expect(t.texto()).toContain('Não carregou');
    expect(screen.getByRole('button', { name: 'Tentar novamente' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Adicionar exigência' })).toBeNull();
  });

  it('renascimento e ascensão entram sem alvo, contados de 1 a 20; com a parte desligada não se oferecem', async () => {
    const t = await montar();
    const opcoes = () => (t.comp as unknown as { tipos(): { valor: string }[] }).tipos().map((o) => o.valor);
    expect(opcoes()).toEqual(expect.arrayContaining(['RENASCIMENTO', 'ASCENSAO']));
    t.campos.abrir(null);
    t.campos.trocarTipo('RENASCIMENTO');
    t.campos.valor.set(21);
    t.campos.adicionar();
    expect(t.comp.requisitos()).toEqual([]);
    t.campos.valor.set(2);
    t.campos.adicionar();
    expect(t.comp.requisitos()).toEqual([{ grupo: 1, tipo: 'RENASCIMENTO', valorMinimo: 2 }]);

    setInput(t.comp, 'comRenascimento', false);
    expect(opcoes()).not.toContain('RENASCIMENTO');
    expect(opcoes()).not.toContain('ASCENSAO');
    expect(t.comp.requisitos()).toHaveLength(1);
  });
});
