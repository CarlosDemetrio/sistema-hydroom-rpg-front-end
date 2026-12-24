import { render, screen, fireEvent } from '@testing-library/angular';
import { ɵSIGNAL as SIGNAL_SYM } from '@angular/core';
import { vi, describe, it, expect } from 'vitest';
import { AnotacaoCardComponent } from './anotacao-card.component';
import { Anotacao } from '@models/anotacao.model';

// ============================================================
// Helper JIT: atribuir valor a input.required() signal
// antes do primeiro detectChanges (evita NG0950 em JIT)
// ============================================================
function setSignalInput<T>(component: unknown, inputName: string, value: T): void {
  const signalFn = (component as Record<string, unknown>)[inputName];
  if (signalFn && (signalFn as Record<symbol, unknown>)[SIGNAL_SYM as symbol]) {
    const node = (signalFn as Record<symbol, unknown>)[SIGNAL_SYM as symbol] as {
      applyValueToInputSignal: (node: unknown, v: T) => void;
    };
    node.applyValueToInputSignal(node, value);
  }
}

/**
 * Clica em um p-button pelo seu aria-label.
 * PrimeNG p-button renderiza um <button> interno — ao usar (onClick), o evento
 * é emitido pelo host component, mas o click precisa atingir o <button> nativo.
 */
function clickPButton(nativeElement: HTMLElement, ariaLabel: string): void {
  const inner = nativeElement.querySelector(
    `p-button[aria-label="${ariaLabel}"] button`
  ) as HTMLButtonElement | null;
  if (inner) {
    fireEvent.click(inner);
  } else {
    const host = nativeElement.querySelector(
      `p-button[aria-label="${ariaLabel}"]`
    ) as HTMLElement | null;
    if (host) fireEvent.click(host);
  }
}

// ============================================================
// Mocks
// ============================================================

const anotacaoMock: Anotacao = {
  id: 1,
  fichaId: 10,
  autorId: 42,
  autorNome: 'Gandalf',
  titulo: 'Anotacao de teste',
  conteudo: '<p><strong>Negrito</strong> e <em>italico</em></p>',
  tipoAnotacao: 'JOGADOR',
  visivelParaJogador: true,
  visivelParaTodos: false,
  pastaPaiId: null,
  dataCriacao: '2026-01-01T00:00:00',
  dataUltimaAtualizacao: '2026-01-01T00:00:00',
};

const anotacaoMestre: Anotacao = {
  ...anotacaoMock,
  id: 2,
  tipoAnotacao: 'MESTRE',
  visivelParaJogador: false,
  autorId: 99,
};

// ============================================================
// Helper de render — padrão JIT do projeto
// ============================================================

type RenderAnotacaoCardOpts = {
  anotacao?: Anotacao;
  podeDeletar?: boolean;
  userRole?: 'MESTRE' | 'JOGADOR';
  userId?: number;
};

async function renderAnotacaoCard(opts: RenderAnotacaoCardOpts = {}) {
  const result = await render(AnotacaoCardComponent, {
    detectChangesOnRender: false,
  });

  const component = result.fixture.componentInstance;
  setSignalInput(component, 'anotacao', opts.anotacao ?? anotacaoMock);
  setSignalInput(component, 'podeDeletar', opts.podeDeletar ?? false);
  setSignalInput(component, 'userRole', opts.userRole ?? 'JOGADOR');
  setSignalInput(component, 'userId', opts.userId ?? 42);

  result.fixture.detectChanges();
  return result;
}

// ============================================================
// Testes
// ============================================================

describe('AnotacaoCardComponent', () => {

  describe('modo visualizacao', () => {
    it('deve renderizar o titulo da anotacao', async () => {
      await renderAnotacaoCard({ anotacao: anotacaoMock, userRole: 'JOGADOR', userId: 42 });

      expect(screen.getByText('Anotacao de teste')).toBeTruthy();
    });

    it('deve exibir tag JOGADOR para anotacao do tipo JOGADOR', async () => {
      await renderAnotacaoCard({ anotacao: anotacaoMock, userRole: 'JOGADOR', userId: 42 });

      expect(screen.getByText('JOGADOR')).toBeTruthy();
    });

    it('deve exibir tag MESTRE para anotacao do tipo MESTRE', async () => {
      await renderAnotacaoCard({ anotacao: anotacaoMestre, userRole: 'MESTRE', userId: 99 });

      expect(screen.getByText('MESTRE')).toBeTruthy();
    });

    it('deve exibir botao Editar para MESTRE em qualquer anotacao', async () => {
      await renderAnotacaoCard({ anotacao: anotacaoMock, userRole: 'MESTRE', userId: 99 });

      expect(screen.getByLabelText('Editar anotacao Anotacao de teste')).toBeTruthy();
    });

    it('deve exibir botao Editar para JOGADOR que e autor da anotacao', async () => {
      await renderAnotacaoCard({ anotacao: anotacaoMock, userRole: 'JOGADOR', userId: 42 });

      expect(screen.getByLabelText('Editar anotacao Anotacao de teste')).toBeTruthy();
    });

    it('NAO deve exibir botao Editar para JOGADOR que NAO e autor', async () => {
      await renderAnotacaoCard({ anotacao: anotacaoMock, userRole: 'JOGADOR', userId: 999 });

      expect(screen.queryByLabelText('Editar anotacao Anotacao de teste')).toBeNull();
    });

    it('deve exibir botao Deletar quando podeDeletar=true', async () => {
      await renderAnotacaoCard({ anotacao: anotacaoMock, podeDeletar: true, userRole: 'MESTRE', userId: 99 });

      expect(screen.getByLabelText('Deletar anotacao Anotacao de teste')).toBeTruthy();
    });

    it('NAO deve exibir botao Deletar quando podeDeletar=false', async () => {
      await renderAnotacaoCard({ anotacao: anotacaoMock, podeDeletar: false, userRole: 'JOGADOR', userId: 999 });

      expect(screen.queryByLabelText('Deletar anotacao Anotacao de teste')).toBeNull();
    });

    it('deve emitir id da anotacao ao clicar em Deletar', async () => {
      const deletarSpy = vi.fn();

      const { fixture } = await renderAnotacaoCard({
        anotacao: anotacaoMock,
        podeDeletar: true,
        userRole: 'MESTRE',
        userId: 99,
      });

      fixture.componentInstance.deletar.subscribe(deletarSpy);

      clickPButton(fixture.nativeElement, 'Deletar anotacao Anotacao de teste');
      fixture.detectChanges();

      expect(deletarSpy).toHaveBeenCalledWith(1);
    });

    it('deve emitir anotacao completa ao clicar em Editar (output abrirEdicao)', async () => {
      const abrirEdicaoSpy = vi.fn();

      const { fixture } = await renderAnotacaoCard({
        anotacao: anotacaoMock,
        userRole: 'MESTRE',
        userId: 99,
      });

      fixture.componentInstance.abrirEdicao.subscribe(abrirEdicaoSpy);

      clickPButton(fixture.nativeElement, 'Editar anotacao Anotacao de teste');
      fixture.detectChanges();

      expect(abrirEdicaoSpy).toHaveBeenCalledWith(
        expect.objectContaining({ id: 1, titulo: 'Anotacao de teste' })
      );
    });
  });

  describe('badges e indicadores', () => {
    it('deve exibir badge "Compartilhado" quando visivelParaTodos=true', async () => {
      const anotacaoCompartilhada: Anotacao = {
        ...anotacaoMock,
        visivelParaTodos: true,
      };

      await renderAnotacaoCard({ anotacao: anotacaoCompartilhada, userRole: 'JOGADOR', userId: 42 });

      expect(screen.getByText('Compartilhado')).toBeTruthy();
    });

    it('NAO deve exibir badge "Compartilhado" quando visivelParaTodos=false', async () => {
      await renderAnotacaoCard({ anotacao: anotacaoMock, userRole: 'JOGADOR', userId: 42 });

      expect(screen.queryByText('Compartilhado')).toBeNull();
    });

    it('deve exibir badge "Visivel ao jogador" para anotacao MESTRE com visivelParaJogador=true', async () => {
      const anotacaoMestreVisivel: Anotacao = {
        ...anotacaoMestre,
        visivelParaJogador: true,
      };

      await renderAnotacaoCard({ anotacao: anotacaoMestreVisivel, userRole: 'MESTRE', userId: 99 });

      expect(screen.getByText('Visivel ao jogador')).toBeTruthy();
    });

    it('NAO deve exibir badge "Visivel ao jogador" para anotacao do tipo JOGADOR', async () => {
      await renderAnotacaoCard({ anotacao: anotacaoMock, userRole: 'JOGADOR', userId: 42 });

      expect(screen.queryByText('Visivel ao jogador')).toBeNull();
    });
  });

  describe('renderizacao de conteudo', () => {
    it('deve renderizar conteudo via [innerHTML] no elemento com aria-label correto', async () => {
      await renderAnotacaoCard({ anotacao: anotacaoMock, userRole: 'JOGADOR', userId: 42 });

      // O componente usa [innerHTML] com MarkdownPipe
      expect(screen.getByLabelText('Conteudo da anotacao')).toBeTruthy();
    });

    it('deve exibir o nome do autor no rodape', async () => {
      await renderAnotacaoCard({ anotacao: anotacaoMock, userRole: 'JOGADOR', userId: 42 });

      expect(screen.getByText('Gandalf')).toBeTruthy();
    });
  });

  describe('cardClass para anotacoes do mestre', () => {
    it('deve aplicar classe anotacao-mestre-oculta para anotacao do Mestre nao visivel', async () => {
      const { fixture } = await renderAnotacaoCard({
        anotacao: anotacaoMestre, // tipoAnotacao: 'MESTRE', visivelParaJogador: false
        userRole: 'MESTRE',
        userId: 99,
      });

      const cardEl = fixture.nativeElement.querySelector('p-card');
      expect(cardEl?.className).toContain('anotacao-mestre-oculta');
    });

    it('NAO deve aplicar classe anotacao-mestre-oculta para anotacao do tipo JOGADOR', async () => {
      const { fixture } = await renderAnotacaoCard({
        anotacao: anotacaoMock,
        userRole: 'JOGADOR',
        userId: 42,
      });

      const cardEl = fixture.nativeElement.querySelector('p-card');
      expect(cardEl?.className).not.toContain('anotacao-mestre-oculta');
    });
  });
});
