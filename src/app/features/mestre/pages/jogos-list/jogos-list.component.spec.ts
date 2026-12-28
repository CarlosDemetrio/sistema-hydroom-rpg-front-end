import { TestBed } from '@angular/core/testing';
import { render, screen, fireEvent } from '@testing-library/angular';
import { Component, Input, signal } from '@angular/core';
import { By } from '@angular/platform-browser';
import { Router, provideRouter } from '@angular/router';
import { Subject, of, throwError } from 'rxjs';
import { vi } from 'vitest';

import { JogosListComponent } from './jogos-list.component';
import { JogoManagementFacadeService } from '@features/mestre/services/jogo-management-facade.service';
import { CurrentGameService } from '@core/services/current-game.service';
import { AcaoBarra, BarraAcoesComponent } from '@shared/components/barra-acoes/barra-acoes.component';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { ToastService } from '@services/toast.service';
import { JogoResumo } from '@core/models/jogo.model';
import { JogosApiService } from '@core/services/api/jogos-api.service';

@Component({ selector: 'app-barra-acoes', standalone: true, template: '{{ principal.rotulo }}' })
class BarraStub {
  @Input() principal!: AcaoBarra;
}

const jogo: JogoResumo = {
  id: 1,
  nome: 'Klayrah',
  descricao: 'Campanha principal',
  totalParticipantes: 1,
  ativo: true,
  meuRole: 'MESTRE',
};

interface Cenario {
  atual?: number | null;
  celular?: boolean;
}

const varios = (total: number): JogoResumo[] =>
  Array.from({ length: total }, (_, i) => ({ ...jogo, id: i + 1, nome: `Jogo ${i + 1}` }));

async function renderizar(
  jogos: JogoResumo[] = [jogo],
  carga = of(jogos),
  { atual = null, celular = false }: Cenario = {},
) {
  const facade = {
    jogos: signal(jogos).asReadonly(),
    loading: signal(false).asReadonly(),
    loadJogos: vi.fn().mockReturnValue(carga),
    deleteJogo: vi.fn().mockReturnValue(of(undefined)),
  };
  const toast = { success: vi.fn(), error: vi.fn() };
  const api = {
    exportarConfig: vi.fn(() => of({ atributos: [] })),
    importarConfig: vi.fn(() => of<{ avisos: string[] } | null>(null)),
  };
  const result = await render(JogosListComponent, {
    // O JIT não liga input() do filho: a barra vira um dublê
    configureTestBed: (tb) =>
      tb.overrideComponent(JogosListComponent, {
        remove: { imports: [BarraAcoesComponent] },
        add: { imports: [BarraStub] },
      }),
    providers: [
      provideRouter([]),
      { provide: JogoManagementFacadeService, useValue: facade },
      { provide: ToastService, useValue: toast },
      { provide: JogosApiService, useValue: api },
      { provide: CurrentGameService, useValue: { currentGameId: signal(atual) } },
      { provide: TelaCelular, useValue: { celular: signal(celular), deitado: signal(false) } },
    ],
  });
  const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
  return { ...result, facade, toast, navigate, api };
}

describe('JogosListComponent', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('conta os jogadores, com singular e sem zero', async () => {
    const { fixture } = await renderizar([
      jogo,
      { ...jogo, id: 2, nome: 'Vigia', totalParticipantes: 2 },
      { ...jogo, id: 3, nome: 'Mesa nova', totalParticipantes: 0 },
    ]);
    const textos = [...fixture.nativeElement.querySelectorAll('.gente')].map((p: Element) =>
      p.textContent?.replace(/\s+/g, ' ').trim(),
    );
    expect(textos).toEqual(['1 jogador', '2 jogadores', 'Nenhum jogador ainda']);
  });

  it('abre o jogo pelo link do nome', async () => {
    await renderizar();
    expect(screen.getByRole('link', { name: 'Klayrah' }).getAttribute('href')).toBe('/mestre/jogos/1');
  });

  it('põe o jogo atual primeiro e os demais em "Outros jogos"', async () => {
    const { fixture } = await renderizar(varios(3), undefined, { atual: 2 });
    expect(screen.getAllByText('Jogo atual')).toHaveLength(1);
    expect(screen.getByText('Outros jogos')).toBeTruthy();
    const nomes = [...fixture.nativeElement.querySelectorAll('h3 a')].map((a: Element) => a.textContent);
    expect(nomes).toEqual(['Jogo 2', 'Jogo 1', 'Jogo 3']);
  });

  it('sem jogo atual, lista todos sem destaque', async () => {
    await renderizar(varios(3));
    expect(screen.queryByText('Jogo atual')).toBeNull();
    expect(screen.queryByText('Outros jogos')).toBeNull();
    expect(screen.getAllByRole('link')).toHaveLength(3);
  });

  it('guarda Excluir em "Ações" e só exclui depois de confirmar', async () => {
    const { facade } = await renderizar();
    expect(screen.queryByText('Excluir')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Ações de Klayrah' }));
    expect(await screen.findByText('Editar')).toBeTruthy();
    fireEvent.click(await screen.findByText('Excluir'));

    expect(await screen.findByText('Excluir jogo')).toBeTruthy();
    expect(facade.deleteJogo).not.toHaveBeenCalled();
  });

  it('só mostra a busca com mais de 8 jogos', async () => {
    const poucos = await renderizar(varios(8));
    expect(poucos.fixture.nativeElement.querySelector('input[type="search"]')).toBeNull();
    TestBed.resetTestingModule();
    const muitos = await renderizar(varios(9));
    expect(muitos.fixture.nativeElement.querySelector('input[type="search"]')).not.toBeNull();
  });

  it('no celular, a ação principal fica só na barra', async () => {
    await renderizar([jogo], undefined, { celular: true });
    expect(screen.getAllByText('Novo jogo')).toHaveLength(1);
    TestBed.resetTestingModule();
    const vazia = await renderizar([], undefined, { celular: true });
    expect(screen.getAllByText('Criar jogo')).toHaveLength(1);
    expect(vazia.fixture.nativeElement.querySelector('app-empty-state button')).toBeNull();
  });

  it('busca por nome e diz quando nada é encontrado', async () => {
    const { fixture } = await renderizar();
    fixture.componentInstance.searchTerm.set('zzz');
    fixture.detectChanges();
    expect(screen.queryByText('Klayrah')).toBeNull();
    expect(fixture.nativeElement.querySelector('app-empty-state')).not.toBeNull();
  });

  it('erro de carga não parece lista vazia e permite tentar de novo', async () => {
    const { fixture, facade } = await renderizar([], throwError(() => new Error('500')));
    expect(fixture.nativeElement.querySelector('[role="alert"] app-empty-state')).not.toBeNull();

    facade.loadJogos.mockReturnValue(of([]));
    fixture.debugElement.query(By.css('[role="alert"] app-empty-state')).triggerEventHandler('action');

    expect(facade.loadJogos).toHaveBeenCalledTimes(2);
  });

  it('mostra carregando, e não lista vazia, enquanto a resposta não chega', async () => {
    const { fixture } = await renderizar([], new Subject<JogoResumo[]>());
    expect(fixture.nativeElement.querySelector('[aria-busy="true"]')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('app-empty-state')).toBeNull();
  });

  it('não lista o jogo em que o Mestre é só jogador', async () => {
    await renderizar([jogo, { ...jogo, id: 2, nome: 'Mesa do amigo', meuRole: 'JOGADOR' }]);
    expect(screen.getByText('Klayrah')).toBeTruthy();
    expect(screen.queryByText('Mesa do amigo')).toBeNull();
  });

  it('quem só joga vê a lista vazia do Mestre, sem busca', async () => {
    const { fixture } = await renderizar([{ ...jogo, meuRole: 'JOGADOR' }]);
    expect(fixture.nativeElement.querySelector('app-empty-state')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('input[type="search"]')).toBeNull();
  });

  it('não repete em toast o erro de excluir', async () => {
    const { fixture, facade, toast } = await renderizar();
    facade.deleteJogo.mockReturnValue(throwError(() => new Error('409')));
    fixture.componentInstance.excluirJogo(1);
    expect(toast.error).not.toHaveBeenCalled();
  });

  const OBRIGATORIAS = ['atributos', 'tiposAptidao', 'aptidoes', 'bonus', 'classes', 'dadosProspeccao', 'generos',
    'indoles', 'membrosCorpo', 'niveis', 'presencas', 'racas', 'vantagens'];
  const exportacao = (extra: object = {}) => ({
    ...Object.fromEntries(OBRIGATORIAS.map((c) => [c, []])),
    vantagens: [{ nome: 'A' }, { nome: 'B' }],
    ...extra,
  });

  async function escolher(conteudo: string) {
    fireEvent.click(screen.getByRole('button', { name: 'Ações de Klayrah' }));
    fireEvent.click(await screen.findByText('Importar configurações'));
    await screen.findByRole('button', { name: 'Escolher arquivo' });
    const campo = document.querySelector<HTMLInputElement>('input[type="file"]')!;
    const arquivo = { name: 'klayrah.json', text: () => Promise.resolve(conteudo) };
    Object.defineProperty(campo, 'files', { configurable: true, value: [arquivo] });
    fireEvent.change(campo);
    await new Promise((r) => setTimeout(r));
  }

  const texto = () => (document.body.textContent ?? '').replace(/\s+/g, ' ');

  it('exporta as configurações do jogo num arquivo com o nome dele', async () => {
    URL.createObjectURL = vi.fn(() => 'blob:x');
    URL.revokeObjectURL = vi.fn();
    const clicado = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      expect(this.download).toBe('configuracoes-Klayrah.json');
    });
    const { api } = await renderizar();
    fireEvent.click(screen.getByRole('button', { name: 'Ações de Klayrah' }));
    fireEvent.click(await screen.findByText('Exportar configurações'));
    await vi.waitFor(() => expect(clicado).toHaveBeenCalledOnce());
    expect(api.exportarConfig).toHaveBeenCalledExactlyOnceWith(1);
    clicado.mockRestore();
  });

  const comRegras = () => exportacao({
    regras: { dadoTeste: 20 }, moedas: [{ nome: 'Ouro' }], itens: [{ nome: 'Corda', valor: 5 }],
  });
  const opcao = () => screen.getByRole('checkbox', { name: 'Trazer também as regras do jogo e as moedas' });

  it('por padrão traz só os cadastros: o arquivo vai sem as regras e sem as moedas', async () => {
    const { api, fixture, toast } = await renderizar();
    await escolher(JSON.stringify(comRegras()));
    fixture.detectChanges();
    expect(texto()).toContain('2 vantagens');
    expect(texto()).toContain('1 item');
    expect(texto()).not.toContain('1 moeda');
    expect(texto()).not.toContain('0 atributos');
    expect(texto()).toContain('Cadastros que já existem não são apagados');
    expect((opcao() as HTMLInputElement).checked).toBe(false);
    expect(texto()).toContain('Substitui as regras deste jogo');
    expect(texto()).toContain('mesmo número do arquivo, sem conversão');
    expect(api.importarConfig).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Importar neste jogo' }));
    const cadastros: Record<string, unknown> = comRegras();
    delete cadastros['regras'];
    delete cadastros['moedas'];
    expect(api.importarConfig).toHaveBeenCalledExactlyOnceWith(1, cadastros);
    expect(toast.success).toHaveBeenCalledWith('Configurações importadas');
  });

  it('com a opção ligada conta as moedas e envia o arquivo inteiro', async () => {
    const { api, fixture } = await renderizar();
    await escolher(JSON.stringify(comRegras()));
    fixture.detectChanges();
    fireEvent.click(opcao());
    fixture.detectChanges();
    expect(texto()).toContain('1 moeda');
    expect(texto()).not.toContain('sem conversão');
    fireEvent.click(screen.getByRole('button', { name: 'Importar neste jogo' }));
    expect(api.importarConfig).toHaveBeenCalledExactlyOnceWith(1, comRegras());
  });

  it('arquivo escolhido de novo volta com a opção desligada', async () => {
    const { fixture } = await renderizar();
    await escolher(JSON.stringify(comRegras()));
    fixture.detectChanges();
    fireEvent.click(opcao());
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    fixture.detectChanges();
    await escolher(JSON.stringify(comRegras()));
    fixture.detectChanges();
    expect((opcao() as HTMLInputElement).checked).toBe(false);
  });

  it('mostra os avisos do servidor depois de importar', async () => {
    const { api, fixture } = await renderizar();
    api.importarConfig.mockReturnValue(of({ avisos: ['Preços convertidos.'] }));
    await escolher(JSON.stringify(exportacao()));
    fixture.detectChanges();
    expect(screen.queryByRole('checkbox')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Importar neste jogo' }));
    fixture.detectChanges();
    expect(texto()).toContain('Preços convertidos.');
    expect(screen.queryByRole('button', { name: 'Importar neste jogo' })).toBeNull();
  });

  it('recusa arquivo que não é uma exportação', async () => {
    const { api, fixture } = await renderizar();
    await escolher('{"nome":"outra coisa"}');
    fixture.detectChanges();
    expect(texto()).toContain('não é um arquivo de configurações');
    expect(screen.queryByRole('button', { name: 'Importar neste jogo' })).toBeNull();
    expect(api.importarConfig).not.toHaveBeenCalled();
  });

  it('(FE-226) o menu tem as mesmas ações de dentro do jogo, e duplicar abre a cópia lá', async () => {
    const { navigate } = await renderizar();
    fireEvent.click(screen.getByRole('button', { name: 'Ações de Klayrah' }));
    await screen.findByText('Editar');
    expect([...document.querySelectorAll('.p-menu-item-label')].map((i) => i.textContent!.trim()))
      .toEqual(['Editar', 'Duplicar jogo', 'Exportar configurações', 'Importar configurações', 'Excluir']);
    fireEvent.click(screen.getByText('Duplicar jogo'));
    expect(navigate).toHaveBeenCalledWith(['/mestre/jogos', 1], { queryParams: { duplicar: 1 } });
  });
});
