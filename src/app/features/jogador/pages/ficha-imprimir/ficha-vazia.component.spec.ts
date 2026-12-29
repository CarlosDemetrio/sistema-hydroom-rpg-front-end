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

async function montar({ jogoId = null as string | null, desligadas = [] as string[], imprimir = false, completa = true, regras = {} as object, api = config() as Record<string, unknown> } = {}) {
  if (!completa) localStorage.setItem('imprimir-ficha', JSON.stringify({ completa: { vazia: false } }));
  TestBed.overrideComponent(FichaVaziaComponent, {
    remove: { imports: [EmptyStateComponent, BarraAcoesComponent] }, add: { imports: [VazioStub, BarraStub] },
  });
  const t = await render(FichaVaziaComponent, {
    providers: [
      { provide: ActivatedRoute, useValue: { snapshot: { paramMap: { get: () => jogoId } } } },
      { provide: Router, useValue: { navigate: vi.fn(), currentNavigation: () => (imprimir ? { extras: { state: { imprimir: true } } } : null) } },
      { provide: ConfigApiService, useValue: api },
      { provide: ContextService, useValue: { ehMestreAtivo: () => false, contextOptions: () => [{ jogoId: 7, label: 'Mesa de Sexta' }] } },
      { provide: PartesJogoService, useValue: { carregar: () => of(undefined), ler: () => of(regras), ligada: (p: string) => !desligadas.includes(p) } },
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
    const t = await montar({ completa: false });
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
    const t = await montar({ jogoId: '7', completa: false });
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
    const t = await montar({ jogoId: '7', completa: false, desligadas: ['APTIDOES', 'HABILIDADES', 'ESSENCIA', 'DANO_MEMBRO', 'PESO_CARGA'] });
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

  describe('(FE-249) Completa', () => {
    const rotulos = (t: Awaited<ReturnType<typeof montar>>, onde: string) =>
      [...t.papel()!.querySelectorAll(onde)].map((n) => n.textContent!.trim());

    it('abre Completa, com espaço para cada origem e a sorte nas aptidões', async () => {
      const t = await montar();
      expect(t.papel()!.classList.contains('completa')).toBe(true);
      expect(t.blocos()).toEqual([
        'identidade', 'atributos', 'vida', 'bonus', 'armas', 'conta-bonus', 'dinheiro', 'habilidades', 'aptidoes', 'itens', 'vantagens', 'quem', 'historia',
      ]);
      expect(t.papel()!.querySelectorAll('[data-bloco="vantagens"] tbody tr')).toHaveLength(13);
      const origens = ['Raça', 'Vantagem', 'Equipamento', 'Ajuste do Mestre', 'Condição', 'Outros'];
      expect(rotulos(t, '[data-bloco="atributos"] tbody th')).toEqual(['Pontos', 'Nível', ...origens]);
      expect(rotulos(t, '[data-bloco="atributos"] tbody tr:first-child td')).toHaveLength(7);
      expect(rotulos(t, '.medida:not(.essencia) dt')).toEqual(['Vigor', 'Nível', 'Vantagem', 'Equipamento', 'Renascimentos', 'Ajuste do Mestre', 'Condição', 'Outros']);
      expect(rotulos(t, '.medida.essencia dt')[0]).toBe('(Vigor + Sabedoria) / 2, para baixo');
      expect(t.bloco('conta-bonus')).toMatch(/Glória.*Total.*B\.B\.A\(FOR \+ AGI\) \/ 3/s);
      expect(t.bloco('vida')).toMatch(/Cabeça75%/);
      expect(t.bloco('aptidoes')).toContain('Sorte: tirou 20 no dado, ganha 1 ponto nesta aptidão.');
      expect(t.bloco('vantagens')).toMatch(/Nível.*Custo.*O que faz/);
      expect(t.bloco('itens')).toContain('O que dá');
    });

    it('do jogo: fórmulas, porcentagens e os atributos de vida e essência são os dele', async () => {
      const api = {
        ...config(),
        listAtributos: () => of([
          { id: 1, nome: 'Garra', abreviacao: 'GAR', formulaImpeto: 'total * 4', ordemExibicao: 1 }, { id: 2, nome: 'Fôlego', abreviacao: 'FOL', ordemExibicao: 2 },
        ]),
        listMembrosCorpo: () => of([{ nome: 'Cauda', posicao: 'FORA', porcentagemVida: 0.2, ordemExibicao: 1 }]),
      };
      const t = await montar({ jogoId: '7', api, regras: { atributoVidaId: 2, atributoEssenciaId: 1 } });
      expect(t.bloco('atributos')).toContain('total × 4');
      expect(t.bloco('conta-bonus')).toContain('GAR / 3');
      expect(t.bloco('vida')).toMatch(/Cauda20%/);
      expect(rotulos(t, '.medida:not(.essencia) dt')[0]).toBe('Fôlego');
      expect(rotulos(t, '.medida.essencia dt')[0]).toBe('(Fôlego + Garra) / 2, para baixo');
    });

    it('do jogo: o que ele desligou não aparece', async () => {
      const t = await montar({ jogoId: '7', desligadas: ['APTIDOES', 'HABILIDADES', 'ESSENCIA', 'DANO_MEMBRO', 'PESO_CARGA', 'RENASCIMENTO', 'CONDICOES'] });
      for (const bloco of ['aptidoes', 'habilidades']) expect(t.blocos()).not.toContain(bloco);
      expect(t.papel()!.textContent).not.toMatch(/Essência|Parte do corpo|Glória|Renascimentos|Condição|Peso total|Sorte/);
      expect(rotulos(t, '[data-bloco="itens"] th')).not.toContain('Peso');
    });

    // Sem uma das partes, outro bloco ocupa o lugar dela, para não sobrar folha quase vazia
    it.each([
      [['HABILIDADES'], ['itens', 'aptidoes', 'quem', 'vantagens', 'historia']],
      [['APTIDOES'], ['habilidades', 'itens', 'quem', 'vantagens', 'historia']],
      [['APTIDOES', 'HABILIDADES'], ['itens', 'quem', 'vantagens', 'historia']],
    ])('sem %s, a ordem muda para encher as folhas', async (desligadas, ordem) => {
      const t = await montar({ jogoId: '7', desligadas });
      const blocos = t.blocos();
      expect(blocos.slice(blocos.indexOf('dinheiro') + 1)).toEqual(ordem);
    });

    it('trocar para Resumida muda a prévia na hora e fica no aparelho, sem mexer na da preenchida', async () => {
      const t = await montar();
      expect(t.container.textContent).toMatch(/Resumida: .*Completa: /s);
      fireEvent.click(screen.getByText('Resumida', { selector: '.p-togglebutton-label' }));
      t.fixture.detectChanges();
      await t.fixture.whenStable();
      expect(t.blocos()).not.toContain('conta-bonus');
      expect(t.papel()!.classList.contains('completa')).toBe(false);
      expect(JSON.parse(localStorage.getItem('imprimir-ficha')!).completa).toEqual({ preenchida: false, vazia: false });
    });
  });
});
