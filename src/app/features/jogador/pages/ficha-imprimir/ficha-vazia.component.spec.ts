import { Component, Input } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router } from '@angular/router';
import { fireEvent, render, screen } from '@testing-library/angular';
import { of, throwError } from 'rxjs';

import { ConfigApiService } from '@core/services/api/config-api.service';
import { ContextService } from '@core/services/context.service';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { BarraAcoesComponent } from '@shared/components/barra-acoes/barra-acoes.component';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { EmptyStateComponent } from '@shared/components/empty-state.component';
import { FichaVaziaComponent } from './ficha-vazia.component';

@Component({ selector: 'app-empty-state', standalone: true, template: '{{ message }}' })
class VazioStub {
  @Input() message = '';
}
@Component({ selector: 'app-barra-acoes', standalone: true, template: '' })
class BarraStub {
  @Input() principal: unknown;
}

const config = () => ({
  listAtributos: vi.fn(() => of([{ nome: 'Garra', abreviacao: 'GAR', ordemExibicao: 2 }, { nome: 'Fôlego', abreviacao: 'FOL', ordemExibicao: 1 }])),
  listBonus: vi.fn(() => of([{ nome: 'Mira', formulaBase: 'GAR / 3', ordemExibicao: 1 }])),
  listMembrosCorpo: vi.fn(() => of([{ nome: 'Cauda', posicao: 'FORA', ordemExibicao: 1 }])),
  listAptidoes: vi.fn(() => of([{ nome: 'Nadar', tipoAptidaoNome: 'Físicas' }, { nome: 'Ler runas', tipoAptidaoNome: 'Mentais' }])),
  listMoedas: vi.fn(() => of([{ nome: 'Coroa', ordemExibicao: 1 }])),
});

async function montar({ jogoId = null as string | null, desligadas = [] as string[], imprimir = false, api = config() as Record<string, unknown> } = {}) {
  TestBed.overrideComponent(FichaVaziaComponent, {
    remove: { imports: [EmptyStateComponent, BarraAcoesComponent] }, add: { imports: [VazioStub, BarraStub] },
  });
  const t = await render(FichaVaziaComponent, {
    providers: [
      { provide: ActivatedRoute, useValue: { snapshot: { paramMap: { get: () => jogoId } } } },
      { provide: Router, useValue: { navigate: vi.fn(), currentNavigation: () => (imprimir ? { extras: { state: { imprimir: true } } } : null) } },
      { provide: ConfigApiService, useValue: api },
      { provide: ContextService, useValue: { ehMestreAtivo: () => false, contextOptions: () => [{ jogoId: 7, label: 'Mesa de Sexta' }] } },
      { provide: PartesJogoService, useValue: { carregar: () => of(undefined), ligada: (p: string) => !desligadas.includes(p) } },
      { provide: TelaCelular, useValue: { celular: () => false } },
    ],
  });
  await t.fixture.whenStable();
  t.fixture.detectChanges();
  const papel = () => t.container.querySelector('.folhas');
  const blocos = () => [...(papel()?.querySelectorAll('[data-bloco]') ?? [])].map((b) => b.getAttribute('data-bloco'));
  const bloco = (nome: string) => papel()!.querySelector(`[data-bloco="${nome}"]`)!.textContent!;
  return { ...t, papel, blocos, bloco, api };
}

describe('(FE-200) FichaVaziaComponent', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => vi.unstubAllGlobals());

  it('modelo: nomes do sistema padrão, nada preenchido, sem fórmula e sem pedir nada ao servidor', async () => {
    const t = await montar();
    expect(t.blocos()).toEqual([
      'identidade', 'atributos', 'vida', 'bonus', 'armas', 'dinheiro', 'aptidoes', 'vantagens', 'habilidades', 'itens', 'quem', 'historia',
    ]);
    for (const nome of ['Força', 'Intuição', 'FOR · ímpeto']) expect(t.bloco('atributos')).toContain(nome);
    for (const nome of ['Cabeça', 'Sangue', 'Vida', 'Essência']) expect(t.bloco('vida')).toContain(nome);
    for (const nome of ['Bronze', 'Joia']) expect(t.bloco('dinheiro')).toContain(nome);
    expect(t.bloco('aptidoes')).toMatch(/Físicas.*Acrobacia.*Arte da Fuga.*Mentais.*Idiomas.*Operação de Mecanismos.*Outras/s);
    const aptidoes = [...t.papel()!.querySelectorAll('[data-bloco="aptidoes"] li:not(.tipo) span')].map((s) => s.textContent);
    expect(aptidoes.filter(Boolean)).toHaveLength(24);
    expect(aptidoes.filter((nome) => !nome).length).toBeGreaterThan(2);
    const semRodape = t.papel()!.cloneNode(true) as HTMLElement;
    semRodape.querySelectorAll('.rodape').forEach((r) => r.remove());
    expect(semRodape.textContent).not.toMatch(/\d/);
    expect(t.papel()!.querySelector('.formula')).toBeNull();
    expect(t.api['listAtributos']).not.toHaveBeenCalled();
  });

  it('do jogo: os nomes cadastrados, na ordem dele, e o bônus com a fórmula', async () => {
    const t = await montar({ jogoId: '7' });
    expect(t.bloco('atributos')).toMatch(/Fôlego.*Garra/s);
    expect(t.bloco('atributos')).not.toContain('Força');
    expect(t.bloco('bonus')).toMatch(/Mira.*GAR \/ 3/s);
    expect(t.bloco('vida')).toContain('Cauda');
    expect(t.bloco('aptidoes')).toMatch(/Físicas.*Nadar.*Mentais.*Ler runas/s);
    expect(t.bloco('aptidoes')).not.toMatch(/Acrobacia|Outras/);
    expect(t.bloco('dinheiro')).toContain('Coroa');
    expect(t.papel()!.querySelector('.rodape')!.textContent).toContain('Mesa de Sexta');
  });

  it('do jogo: parte desligada não aparece nem é pedida', async () => {
    const t = await montar({ jogoId: '7', desligadas: ['APTIDOES', 'HABILIDADES', 'ESSENCIA', 'DANO_MEMBRO', 'PESO_CARGA'] });
    expect(t.blocos()).not.toContain('aptidoes');
    expect(t.blocos()).not.toContain('habilidades');
    expect(t.bloco('vida')).not.toMatch(/Essência|Parte do corpo/);
    expect(t.bloco('itens')).not.toContain('Peso');
    expect(t.api['listAptidoes']).not.toHaveBeenCalled();
    expect(t.api['listMembrosCorpo']).not.toHaveBeenCalled();
  });

  it('do jogo: sem resposta, avisa em vez de mostrar o modelo', async () => {
    const t = await montar({ jogoId: '7', api: { ...config(), listBonus: () => throwError(() => ({ status: 500 })) } });
    expect(t.papel()).toBeNull();
    expect(screen.getByRole('alert').textContent).toContain('Não foi possível montar a ficha vazia');
  });

  it('quem tocou em Baixar já recebe a impressão, uma vez só; quem abriu o endereço, não', async () => {
    const print = vi.fn();
    vi.stubGlobal('print', print);
    const t = await montar({ imprimir: true });
    await vi.waitFor(() => expect(print).toHaveBeenCalledTimes(1));
    fireEvent.click(screen.getByRole('switch'));
    t.fixture.detectChanges();
    await t.fixture.whenStable();
    expect(t.papel()!.classList.contains('tinta')).toBe(true);
    expect(print).toHaveBeenCalledTimes(1);
    t.fixture.destroy();
    TestBed.resetTestingModule();

    await montar();
    await new Promise((segue) => setTimeout(segue, 20));
    expect(print).toHaveBeenCalledTimes(1);
  });
});
