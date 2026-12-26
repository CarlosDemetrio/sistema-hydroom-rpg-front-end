import { Navigation, Router } from '@angular/router';
import { TestBed, ComponentFixture } from '@angular/core/testing';
import { Component, EventEmitter, Input, Output, forwardRef, signal, ɵSIGNAL as SIGNAL_SYM } from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { Subject, of } from 'rxjs';
import { Confirmation, ConfirmationService } from 'primeng/api';
import { EditorModule } from 'primeng/editor';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import { FichaAnotacoesTabComponent } from './ficha-anotacoes-tab.component';
import { EditorTextoComponent } from '@shared/components/editor-texto/editor-texto.component';
import { AnotacaoCardComponent } from '../anotacao-card/anotacao-card.component';
import { BarraAcoesComponent } from '@shared/components/barra-acoes/barra-acoes.component';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { FichaBusinessService } from '@core/services/business/ficha-business.service';
import { ToastService } from '@services/toast.service';
import { EmptyStateComponent } from '@shared/components/empty-state.component';
import { Anotacao } from '@models/anotacao.model';
import { AnotacaoPasta } from '@models/anotacao-pasta.model';
import { RecargaDeConta } from '@core/services/dono-da-aba';

@Component({ selector: 'app-anotacao-card', standalone: true, template: '{{ anotacao.titulo }}' })
class CartaoDuble {
  @Input() anotacao!: Anotacao;
  @Input() podeDeletar = false;
  @Input() userRole = '';
  @Input() userId = 0;
  @Output() abrir = new EventEmitter<Anotacao>();
  @Output() abrirEdicao = new EventEmitter<Anotacao>();
  @Output() deletar = new EventEmitter<number>();
}

@Component({
  selector: 'app-barra-acoes',
  standalone: true,
  template: '<button type="button" class="barra-principal" (click)="principal.executar()">{{ principal.rotulo }}</button>',
})
class BarraDuble {
  @Input() principal!: { rotulo: string; executar: () => void };
}

// Ocupa o lugar do editor do PrimeNG.
@Component({
  // eslint-disable-next-line @angular-eslint/component-selector
  selector: 'p-editor',
  standalone: true,
  template: '',
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => EditorDuble), multi: true }],
})
class EditorDuble implements ControlValueAccessor {
  @Input() style: unknown;
  writeValue(): void {}
  registerOnChange(): void {}
  registerOnTouched(): void {}
}

@Component({
  selector: 'app-empty-state',
  standalone: true,
  template: `<p>{{ message }}</p><p>{{ description }}</p>
    @if (actionLabel) {
      <button type="button" (click)="action.emit()">{{ actionLabel }}</button>
    }`,
})
class VazioDuble {
  @Input() icon = '';
  @Input() message = '';
  @Input() description = '';
  @Input() actionLabel = '';
  @Output() action = new EventEmitter<void>();
}

function setSignalInput<T>(component: unknown, nome: string, valor: T): void {
  const fn = (component as Record<string, unknown>)[nome] as Record<symbol, unknown>;
  const node = fn[SIGNAL_SYM as symbol] as { applyValueToInputSignal: (n: unknown, v: T) => void };
  node.applyValueToInputSignal(node, valor);
}

const nota: Anotacao = {
  id: 1,
  fichaId: 10,
  autorId: 42,
  autorNome: 'Bruno',
  titulo: 'Dívida com o ferreiro',
  conteudo: '<p>Devo 30 moedas</p>',
  tipoAnotacao: 'JOGADOR',
  visivelParaJogador: false,
  visivelParaTodos: true,
  pastaPaiId: null,
  dataCriacao: '2026-12-12T10:00:00',
  dataUltimaAtualizacao: '2026-12-12T10:00:00',
};

const pasta = (id: number, nome: string, subPastas: AnotacaoPasta[] = []): AnotacaoPasta => ({
  id,
  fichaId: 10,
  nome,
  pastaPaiId: null,
  ordemExibicao: 0,
  subPastas,
  dataCriacao: '',
  dataUltimaAtualizacao: '',
});

describe('FichaAnotacoesTabComponent', () => {
  let service: Record<string, ReturnType<typeof vi.fn>>;
  let celular: ReturnType<typeof signal<boolean>>;

  beforeEach(() => {
    celular = signal(false);
    service = {
      listarAnotacoes: vi.fn().mockReturnValue(of([nota])),
      listarPastas: vi.fn().mockReturnValue(of([])),
      criarAnotacao: vi.fn().mockReturnValue(new Subject()),
      editarAnotacao: vi.fn().mockReturnValue(new Subject()),
      deletarAnotacao: vi.fn().mockReturnValue(of(undefined)),
      criarPasta: vi.fn().mockReturnValue(new Subject()),
      atualizarPasta: vi.fn().mockReturnValue(new Subject()),
      deletarPasta: vi.fn().mockReturnValue(of(undefined)),
    };
  });

  function montar(userRole: 'MESTRE' | 'JOGADOR' = 'JOGADOR') {
    TestBed.configureTestingModule({
      providers: [
        { provide: FichaBusinessService, useValue: service },
        { provide: ToastService, useValue: { success: vi.fn(), error: vi.fn() } },
        { provide: TelaCelular, useValue: { celular, deitado: signal(false) } },
      ],
    });
    TestBed.overrideComponent(EditorTextoComponent, { remove: { imports: [EditorModule] }, add: { imports: [EditorDuble] } });
    TestBed.overrideComponent(FichaAnotacoesTabComponent, {
      remove: { imports: [AnotacaoCardComponent, BarraAcoesComponent, EmptyStateComponent] },
      add: { imports: [CartaoDuble, BarraDuble, VazioDuble] },
    });
    const fixture = TestBed.createComponent(FichaAnotacoesTabComponent);
    const c = fixture.componentInstance;
    setSignalInput(c, 'fichaId', 10);
    setSignalInput(c, 'userRole', userRole);
    setSignalInput(c, 'userId', 42);
    fixture.detectChanges();
    const confirmar = vi.spyOn(fixture.debugElement.injector.get(ConfirmationService), 'confirm');
    return { fixture, c, confirmar };
  }

  const texto = (f: ComponentFixture<unknown>) => (f.nativeElement as HTMLElement).textContent!;
  const botao = (f: ComponentFixture<unknown>, rotulo: string) =>
    Array.from((f.nativeElement as HTMLElement).querySelectorAll('button')).find(
      (b) => b.textContent!.trim() === rotulo || b.getAttribute('aria-label') === rotulo,
    );

  describe('lista', () => {
    it('carrega anotacoes e pastas', () => {
      const { fixture } = montar();

      expect(service['listarAnotacoes']).toHaveBeenCalledWith(10, undefined);
      expect(service['listarPastas']).toHaveBeenCalledWith(10);
      expect(texto(fixture)).toContain('Dívida com o ferreiro');
      expect(texto(fixture)).toContain('1 anotação');
    });

    it('vazia explica para que serve e oferece escrever a primeira', () => {
      service['listarAnotacoes'].mockReturnValue(of([]));
      const { fixture } = montar();

      expect(texto(fixture)).toContain('Guarde aqui pistas, dívidas e promessas.');
      expect(botao(fixture, 'Escrever a primeira')).toBeTruthy();
    });

    it('erro de carga mostra "Tentar novamente" e nao o vazio', () => {
      const falha = new Subject<Anotacao[]>();
      service['listarAnotacoes'].mockReturnValue(falha);
      const { fixture } = montar();
      falha.error(new Error('500'));
      fixture.detectChanges();

      expect(texto(fixture)).not.toContain('Nenhuma anotação');
      service['listarAnotacoes'].mockReturnValue(of([nota]));
      botao(fixture, 'Tentar novamente')!.click();
      fixture.detectChanges();
      expect(texto(fixture)).toContain('Dívida com o ferreiro');
    });

    it('no celular "Nova anotação" fica so na barra', () => {
      celular.set(true);
      const { fixture } = montar();

      const botoes = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('button')).filter(
        (b) => b.textContent!.trim() === 'Nova anotação',
      );
      expect(botoes.length).toBe(1);
      expect(botoes[0].className).toContain('barra-principal');
    });
  });

  describe('criar e editar', () => {
    it('envia a pasta escolhida e nao envia visivelParaTodos', () => {
      service['listarPastas'].mockReturnValue(of([pasta(5, 'Pistas')]));
      const { c } = montar();
      c['selecionarPasta'](5);
      c['abrirDialogCriar']();
      c['dialogTitulo'].set(' Carta ');
      c['dialogConteudo'].set('<p>selada</p>');
      c['confirmarDialog']();

      expect(service['criarAnotacao']).toHaveBeenCalledWith(10, {
        titulo: 'Carta',
        conteudo: '<p>selada</p>',
        tipoAnotacao: 'JOGADOR',
        pastaPaiId: 5,
      });
    });

    it.each([false, true])('o Mestre grava sempre nota do Mestre; "o jogador tambem" = %s', (leJogador) => {
      const { c } = montar('MESTRE');
      c['abrirDialogCriar']();
      c['dialogTitulo'].set('Segredo');
      c['dialogConteudo'].set('<p>x</p>');
      if (leJogador) c['dialogVisivelParaJogador'].set(true);
      c['confirmarDialog']();

      expect(service['criarAnotacao'].mock.calls[0][1]).toEqual({
        titulo: 'Segredo',
        conteudo: '<p>x</p>',
        tipoAnotacao: 'MESTRE',
        visivelParaJogador: leJogador,
      });
    });

    it('o Mestre escolhe quem le, sem campo Tipo', () => {
      const { c, fixture } = montar('MESTRE');
      c['abrirDialogCriar']();
      fixture.detectChanges();

      expect(document.body.textContent).toContain('Quem pode ler');
      expect(document.body.textContent).toContain('Só o Mestre');
      expect(document.body.textContent).toContain('O jogador também');
      expect(document.body.textContent).not.toContain('Tipo');
    });

    it('o jogador nao ve o campo "Quem pode ler"', () => {
      const { c, fixture } = montar();
      c['abrirDialogCriar']();
      fixture.detectChanges();

      expect(document.body.textContent).not.toContain('Quem pode ler');
    });

    it('nota antiga tipo Jogador do Mestre: avisa, nao mostra a escolha e nao converte', () => {
      service['listarAnotacoes'].mockReturnValue(of([nota]));
      const { c, fixture } = montar('MESTRE');
      expect(c['quemVe'](nota)).toBe('O jogador não vê esta anotação');
      c['onAbrirEdicao'](nota);
      fixture.detectChanges();
      expect(document.body.textContent).not.toContain('Quem pode ler');
      c['dialogConteudo'].set('<p>y</p>');
      c['confirmarDialog']();

      expect(service['editarAnotacao']).toHaveBeenCalledWith(10, 1, {
        titulo: 'Dívida com o ferreiro',
        conteudo: '<p>y</p>',
      });
    });

    it('editar nao envia visivelParaTodos (nao altera o gravado)', () => {
      const { c } = montar();
      c['onAbrirEdicao'](nota);
      c['dialogConteudo'].set('<p>paguei</p>');
      c['confirmarDialog']();

      expect(service['editarAnotacao']).toHaveBeenCalledWith(10, 1, {
        titulo: 'Dívida com o ferreiro',
        conteudo: '<p>paguei</p>',
      });
    });

    it('nao ha interruptor de "todos os participantes"', () => {
      const { fixture, c } = montar('MESTRE');
      c['abrirDialogCriar']();
      fixture.detectChanges();

      expect(document.body.textContent).not.toContain('participantes');
    });

    it('J43: apagar todo o texto nao quebra, e salvar mostra o erro no campo', () => {
      const { fixture, c } = montar();
      c['abrirDialogCriar']();
      c['dialogConteudo'].set('<p>a</p>');
      c['aoEscrever'](null);
      c['confirmarDialog']();
      fixture.detectChanges();

      expect(service['criarAnotacao']).not.toHaveBeenCalled();
      expect(texto(fixture)).toContain('Dê um título');
      expect(texto(fixture)).toContain('Escreva alguma coisa');
    });

    it('texto so com formatacao conta como vazio', () => {
      const { c } = montar();
      c['abrirDialogCriar']();
      c['dialogTitulo'].set('t');
      c['dialogConteudo'].set('<p><br></p><ul><li>&nbsp;</li></ul>');
      c['confirmarDialog']();

      expect(service['criarAnotacao']).not.toHaveBeenCalled();
    });

    it('sair da ficha com o editor sem mudanca, ou fechado, nao pergunta', () => {
      const { c, confirmar } = montar();
      expect(c.podeSair()).toBe(true);
      c['abrirDialogCriar']();
      expect(c.podeSair()).toBe(true);
      expect(confirmar).not.toHaveBeenCalled();
    });

    it('texto nao salvo sai em texto corrido, para copiar; sem mudanca nao sai nada', () => {
      const { c } = montar();
      c['abrirDialogCriar']();
      expect(c.textoNaoSalvo()).toBeNull();
      c['dialogTitulo'].set('Pista');
      c['aoEscrever']('<p>A chave &amp; o mapa</p><ul><li>poço</li></ul>');
      expect(c.textoNaoSalvo()).toBe('Pista\n\nA chave & o mapa\npoço');
    });

    it('sair da ficha com texto nao salvo pergunta, e a resposta decide', async () => {
      const { c, confirmar } = montar();
      c['abrirDialogCriar']();
      c['dialogTitulo'].set('rascunho');

      const fica = c.podeSair();
      (confirmar.mock.calls[0][0] as Confirmation).reject!();
      expect(await fica).toBe(false);
      expect(c['dialogVisivel']()).toBe(true);

      const sai = c.podeSair();
      (confirmar.mock.calls[1][0] as Confirmation).accept!();
      expect(await sai).toBe(true);
    });

    it('segundo voltar com a pergunta aberta so a fecha e continua na tela', async () => {
      const { c, confirmar } = montar();
      const fechar = vi.spyOn(c['confirmationService'], 'close');
      const atual = vi.spyOn(TestBed.inject(Router), 'currentNavigation');
      atual.mockReturnValue({ trigger: 'popstate' } as Navigation);
      c['abrirDialogCriar']();
      c['dialogTitulo'].set('rascunho');

      const primeiro = c.podeSair();
      expect(c.podeSair()).toBe(false);

      expect(await primeiro).toBe(false);
      expect(fechar).toHaveBeenCalledTimes(1);
      expect(confirmar).toHaveBeenCalledTimes(1);
      expect(c['dialogVisivel']()).toBe(true);

      // Fechada, o voltar seguinte pergunta de novo
      void c.podeSair();
      expect(confirmar).toHaveBeenCalledTimes(2);
    });

    function enviando() {
      const resposta = new Subject<Anotacao>();
      service['criarAnotacao'].mockReturnValue(resposta);
      const tela = montar();
      const agora = vi.spyOn(Date, 'now').mockReturnValue(1_000);
      tela.c['abrirDialogCriar']();
      tela.c['dialogTitulo'].set('Pista');
      tela.c['dialogConteudo'].set('<p>a</p>');
      tela.c['confirmarDialog']();
      const pergunta = () => tela.confirmar.mock.calls.at(-1)![0] as Confirmation;
      return { ...tela, resposta, agora, pergunta };
    }

    it('sair durante o envio fica na tela, sem oferecer descartar; se falhar, volta a perguntar', async () => {
      const { c, confirmar, resposta, agora, pergunta } = enviando();

      expect(c.podeSair()).toBe(false);
      expect(confirmar).not.toHaveBeenCalled();
      expect(c['dialogTitulo']()).toBe('Pista');

      resposta.error(new Error('500'));
      const sai = c.podeSair();
      expect(pergunta().message).toBe('Descartar o que você escreveu?');
      pergunta().accept!();
      expect(await sai).toBe(true);
      agora.mockRestore();
    });

    it('envio demorado nao prende: pergunta avisando que a anotacao ainda pode ser salva', async () => {
      const { c, agora, pergunta } = enviando();
      agora.mockReturnValue(21_000);

      const fica = c.podeSair();
      expect(pergunta().message).toContain('ainda pode ser salva');
      pergunta().reject!();
      expect(await fica).toBe(false);
      expect(c['dialogTitulo']()).toBe('Pista');

      const sai = c.podeSair();
      pergunta().accept!();
      expect(await sai).toBe(true);
      agora.mockRestore();
    });

    it('recarregar ou fechar a aba do navegador so pergunta com texto nao salvo', () => {
      const { c } = montar();
      const sair = () => {
        const evento = new Event('beforeunload', { cancelable: true });
        window.dispatchEvent(evento);
        return evento.defaultPrevented;
      };
      c['abrirDialogCriar']();
      expect(sair()).toBe(false);
      c['dialogTitulo'].set('Carta');
      expect(sair()).toBe(true);
    });

    it('(FE-110) na recarga por troca de conta, o navegador nao pergunta', () => {
      const { c } = montar();
      c['abrirDialogCriar']();
      c['dialogTitulo'].set('Carta');
      TestBed.inject(RecargaDeConta).emCurso = true;
      const evento = new Event('beforeunload', { cancelable: true });

      window.dispatchEvent(evento);

      expect(evento.defaultPrevented).toBe(false);
    });

    it('fechar com texto digitado pergunta antes; sem mudanca fecha direto', () => {
      const { c, confirmar } = montar();
      c['abrirDialogCriar']();
      c['pedirFechar']();
      expect(confirmar).not.toHaveBeenCalled();
      expect(c['dialogVisivel']()).toBe(false);

      c['abrirDialogCriar']();
      c['dialogTitulo'].set('rascunho');
      c['pedirFechar']();
      expect(c['dialogVisivel']()).toBe(true);
      const pergunta = confirmar.mock.calls[0][0] as Confirmation;
      expect(pergunta.message).toContain('Descartar o que você escreveu?');
      pergunta.accept!();
      expect(c['dialogVisivel']()).toBe(false);
    });

    it('resposta atrasada nao fecha o dialogo aberto depois', () => {
      const resposta = new Subject<Anotacao>();
      service['criarAnotacao'].mockReturnValue(resposta);
      const { c } = montar();
      c['abrirDialogCriar']();
      c['dialogTitulo'].set('a');
      c['dialogConteudo'].set('<p>a</p>');
      c['confirmarDialog']();
      c['fecharDialog']();
      c['abrirDialogCriar']();
      resposta.next({ ...nota, id: 9, titulo: 'a' });

      expect(c['dialogVisivel']()).toBe(true);
      expect(c['salvando']()).toBe(false);
      expect(c['anotacoes']().map((a) => a.id)).toContain(9);
    });

    it('erro ao salvar mantem o dialogo com o texto', () => {
      const resposta = new Subject<Anotacao>();
      service['criarAnotacao'].mockReturnValue(resposta);
      const { c } = montar();
      c['abrirDialogCriar']();
      c['dialogTitulo'].set('a');
      c['dialogConteudo'].set('<p>a</p>');
      c['confirmarDialog']();
      resposta.error(new Error('500'));

      expect(c['dialogVisivel']()).toBe(true);
      expect(c['dialogConteudo']()).toBe('<p>a</p>');
      expect(c['salvando']()).toBe(false);
    });
  });

  describe('excluir', () => {
    it('so exclui depois de confirmar, com o titulo na pergunta', () => {
      const { c, confirmar } = montar();
      c['deletarAnotacao'](1);
      expect(service['deletarAnotacao']).not.toHaveBeenCalled();
      const pergunta = confirmar.mock.calls[0][0] as Confirmation;
      expect(pergunta.message).toBe("Excluir a anotação 'Dívida com o ferreiro'? Não dá para desfazer.");

      pergunta.accept!();

      expect(service['deletarAnotacao']).toHaveBeenCalledWith(10, 1);
      expect(c['anotacoes']()).toEqual([]);
    });
  });

  describe('pastas', () => {
    beforeEach(() => service['listarPastas'].mockReturnValue(of([pasta(1, 'A', [pasta(2, 'B', [pasta(3, 'C')])])])));

    const rotulos = (c: FichaAnotacoesTabComponent) =>
      c['acoesDePasta']().filter((i) => !i.separator).map((i) => i.label);

    it('sem pasta escolhida so cria; com pasta, renomeia e exclui', () => {
      const { c } = montar();
      expect(rotulos(c)).toEqual(['Nova pasta']);

      c['selecionarPasta'](1);

      expect(rotulos(c)).toEqual(['Nova pasta dentro desta', 'Renomear pasta', 'Excluir pasta']);
    });

    it('no terceiro nivel nao deixa criar dentro', () => {
      const { c } = montar();
      c['selecionarPasta'](3);

      expect(c['acoesDePasta']()[0].disabled).toBe(true);
      expect(c['acoesDePasta']()[0].label).toContain('limite de 3 níveis');
    });

    it('cria dentro da pasta escolhida', () => {
      const { c } = montar();
      c['selecionarPasta'](2);
      c['acoesDePasta']()[0].command!({} as never);
      c['nomePasta'].set(' Cartas ');
      c['salvarPasta']();

      expect(service['criarPasta']).toHaveBeenCalledWith(10, { nome: 'Cartas', pastaPaiId: 2 });
    });

    it('excluir pasta confirma, diz que nada e apagado e volta para todas', () => {
      const { c, confirmar } = montar();
      c['selecionarPasta'](2);
      c['acoesDePasta']().find((i) => i.label === 'Excluir pasta')!.command!({} as never);
      const pergunta = confirmar.mock.calls[0][0] as Confirmation;
      expect(pergunta.message).toContain('Nada é apagado');

      pergunta.accept!();

      expect(service['deletarPasta']).toHaveBeenCalledWith(10, 2);
      expect(c['pastaSelecionadaId']()).toBe(0);
    });
  });

  it('a busca so aparece com mais de 8 anotacoes e filtra por titulo e texto', () => {
    const muitas = Array.from({ length: 9 }, (_, i) => ({ ...nota, id: i + 1, titulo: `Nota ${i + 1}`, conteudo: '<p>x</p>' }));
    muitas[3].conteudo = '<p>dragão</p>';
    service['listarAnotacoes'].mockReturnValue(of(muitas));
    const { c } = montar();
    expect(c['mostrarBusca']()).toBe(true);

    c['busca'].set('dragão');

    expect(c['anotacoesVisiveis']().map((a) => a.id)).toEqual([4]);
  });

  it('vindo da busca, abre a anotação pedida ou a descrição da ficha, uma vez', () => {
    const { c } = montar('MESTRE');
    const atendida = vi.fn();
    c.pedidaAtendida.subscribe(atendida);

    setSignalInput(c, 'pedida', 1);
    c.reler();
    expect(c['lendo']()?.titulo).toBe('Dívida com o ferreiro');

    setSignalInput(c, 'pedida', 'descricao');
    c.reler();
    expect(c['descricaoAberta']()).toBe(true);
    expect(atendida).toHaveBeenCalledTimes(2);
  });
});

