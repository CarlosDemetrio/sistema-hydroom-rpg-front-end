import { TestBed, ComponentFixture } from '@angular/core/testing';
import { Component, EventEmitter, Input, Output, signal, ɵSIGNAL as SIGNAL_SYM } from '@angular/core';
import { Observable, Subject, of } from 'rxjs';
import { Confirmation, ConfirmationService } from 'primeng/api';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import { FichaGaleriaTabComponent } from './ficha-galeria-tab.component';
import { ImagemCardComponent } from '../imagem-card/imagem-card.component';
import { BarraAcoesComponent } from '@shared/components/barra-acoes/barra-acoes.component';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { FichaBusinessService } from '@core/services/business/ficha-business.service';
import { ToastService } from '@services/toast.service';
import { EmptyStateComponent } from '@shared/components/empty-state.component';
import { FichaImagem } from '@core/models/ficha-imagem.model';
import { PREPARAR_IMAGEM } from '@shared/imagem/preparar-imagem';
import { leituraCalada } from '@core/services/tempo-real/leitura-calada';

@Component({ selector: 'app-imagem-card', standalone: true, template: '<span class="cartao">{{ imagem.id }}</span>' })
class CartaoDuble {
  @Input() imagem!: FichaImagem;
  @Output() expandir = new EventEmitter<FichaImagem>();
}

@Component({
  selector: 'app-barra-acoes',
  standalone: true,
  template: `<button type="button" class="barra-principal" [disabled]="!!principal.desabilitada" (click)="principal.executar()">
    {{ principal.rotulo }}</button><p class="motivo">{{ principal.desabilitada }}</p>`,
})
class BarraDuble {
  @Input() principal!: { rotulo: string; executar: () => void; desabilitada?: string };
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

const imagem = (id: number, extra: Partial<FichaImagem> = {}): FichaImagem => ({
  id,
  fichaId: 42,
  url: `/api/v1/fichas/42/imagens/${id}/arquivo`,
  urlMiniatura: `/api/v1/fichas/42/imagens/${id}/arquivo?tamanho=miniatura`,
  titulo: null,
  tipoImagem: 'GALERIA',
  ordemExibicao: 0,
  dataCriacao: '',
  dataUltimaAtualizacao: '',
  ...extra,
});

const arquivo = (bytes: number) => {
  const f = new File(['x'], 'foto.jpg', { type: 'image/jpeg' });
  Object.defineProperty(f, 'size', { value: bytes });
  return f;
};

describe('FichaGaleriaTabComponent', () => {
  let service: Record<string, ReturnType<typeof vi.fn>>;
  let celular: ReturnType<typeof signal<boolean>>;
  let preparar: ReturnType<typeof vi.fn>;
  const assentar = () => new Promise((resolve) => setTimeout(resolve));

  beforeEach(() => {
    celular = signal(false);
    preparar = vi.fn((f: File) => Promise.resolve({ arquivo: f }));
    URL.createObjectURL = vi.fn(() => 'blob:previa');
    URL.revokeObjectURL = vi.fn();
    service = {
      loadImagens: vi.fn().mockReturnValue(of([imagem(1, { tipoImagem: 'AVATAR', titulo: 'Retrato' }), imagem(2)])),
      adicionarImagem: vi.fn().mockReturnValue(new Subject()),
      atualizarImagem: vi.fn().mockReturnValue(new Subject()),
      deletarImagem: vi.fn().mockReturnValue(of(undefined)),
    };
  });

  function montar(opcoes: { userRole?: 'MESTRE' | 'JOGADOR'; userId?: number } = {}) {
    TestBed.configureTestingModule({
      providers: [
        { provide: FichaBusinessService, useValue: service },
        { provide: PREPARAR_IMAGEM, useValue: preparar },
        { provide: ToastService, useValue: { success: vi.fn(), error: vi.fn() } },
        { provide: TelaCelular, useValue: { celular, deitado: signal(false) } },
      ],
    });
    TestBed.overrideComponent(FichaGaleriaTabComponent, {
      remove: { imports: [ImagemCardComponent, BarraAcoesComponent, EmptyStateComponent] },
      add: { imports: [CartaoDuble, BarraDuble, VazioDuble] },
    });
    const fixture = TestBed.createComponent(FichaGaleriaTabComponent);
    const c = fixture.componentInstance;
    setSignalInput(c, 'fichaId', 42);
    setSignalInput(c, 'userRole', opcoes.userRole ?? 'JOGADOR');
    setSignalInput(c, 'userId', opcoes.userId ?? 10);
    setSignalInput(c, 'fichaJogadorId', 10);
    fixture.detectChanges();
    const confirmar = vi.spyOn(fixture.debugElement.injector.get(ConfirmationService), 'confirm');
    return { fixture, c, confirmar };
  }

  const el = (f: ComponentFixture<unknown>) => f.nativeElement as HTMLElement;
  const botao = (f: ComponentFixture<unknown>, rotulo: string) =>
    Array.from(el(f).querySelectorAll('button')).find((b) => b.textContent!.trim() === rotulo);

  describe('só para o Mestre, em NPC', () => {
    const abrir = (npc: boolean, userRole: 'MESTRE' | 'JOGADOR') => {
      const tela = montar({ userRole, userId: userRole === 'MESTRE' ? 1 : 10 });
      setSignalInput(tela.c, 'npc', npc);
      tela.c['abrirImagem'](imagem(2));
      tela.fixture.detectChanges();
      return tela;
    };
    const chave = () => document.querySelector<HTMLInputElement>('#soDoMestre');

    it('o Mestre marca a imagem, e a marca é gravada', () => {
      service['atualizarImagem'].mockReturnValue(of(imagem(2, { soDoMestre: true })));
      const { fixture, c } = abrir(true, 'MESTRE');
      expect(document.body.textContent).toContain('Ligado, os jogadores não veem esta imagem.');

      chave()!.click();
      fixture.detectChanges();

      expect(service['atualizarImagem']).toHaveBeenCalledWith(42, 2, { soDoMestre: true });
      expect(c['imagemExpandida']()!.soDoMestre).toBe(true);
    });

    describe('no envio', () => {
      const chaveDoEnvio = () => document.querySelector<HTMLInputElement>('#enviarSoDoMestre');
      const abrirEnvio = (npc: boolean, userRole: 'MESTRE' | 'JOGADOR') => {
        const tela = montar({ userRole, userId: userRole === 'MESTRE' ? 1 : 10 });
        setSignalInput(tela.c, 'npc', npc);
        tela.c['abrirAdicionar']();
        tela.fixture.detectChanges();
        return tela;
      };
      const enviar = async (c: FichaGaleriaTabComponent) => {
        c['arquivoSelecionado'].set(arquivo(10));
        await c['salvarImagem']();
        return service['adicionarImagem'].mock.calls.at(-1)![1];
      };

      it('nasce desligado; ligado, o envio leva a marca, e o próximo envio nasce desligado', async () => {
        const { fixture, c } = abrirEnvio(true, 'MESTRE');
        expect(chaveDoEnvio()!.checked).toBe(false);
        expect(document.body.textContent).toContain('Ligado, os jogadores não veem esta imagem.');

        chaveDoEnvio()!.click();
        fixture.detectChanges();
        expect(await enviar(c)).toMatchObject({ soDoMestre: true });

        c['fecharAdicionar']();
        c['abrirAdicionar']();
        expect((await enviar(c)).soDoMestre).toBeUndefined();
      });

      it.each([[false, 'MESTRE'], [true, 'JOGADOR']] as const)('fora disso não aparece (npc %s, %s)', (npc, papel) => {
        abrirEnvio(npc, papel);
        expect(chaveDoEnvio()).toBeNull();
      });
    });

    it.each([[false, 'MESTRE'], [true, 'JOGADOR']] as const)('fora disso não há o controle (npc %s, %s)', (npc, papel) => {
      abrir(npc, papel);
      expect(chave()).toBeNull();
    });
  });

  it('mostra o contador, o avatar e a grade', () => {
    const { fixture } = montar();

    expect(el(fixture).textContent).toContain('2 de 20 imagens');
    expect(el(fixture).querySelectorAll('.cartao').length).toBe(2);
    expect(botao(fixture, 'Adicionar imagem')).toBeTruthy();
  });

  it('vazia convida a colocar o retrato; quem nao e dono nao adiciona', () => {
    service['loadImagens'].mockReturnValue(of([]));
    const { fixture } = montar({ userId: 99 });

    expect(el(fixture).textContent).toContain('Nenhuma imagem ainda');
    expect(botao(fixture, 'Adicionar imagem')).toBeUndefined();
  });

  it('com 20 imagens o botao fica desabilitado e a tela diz o motivo', () => {
    celular.set(true);
    service['loadImagens'].mockReturnValue(of(Array.from({ length: 20 }, (_, i) => imagem(i + 1))));
    const { fixture } = montar();

    expect(el(fixture).querySelector<HTMLButtonElement>('.barra-principal')!.disabled).toBe(true);
    expect(el(fixture).querySelector('.motivo')!.textContent).toContain('Limite de 20 imagens. Exclua uma para enviar outra.');
  });

  const MB = 1024 * 1024;

  it('arquivo acima de 40 MB e recusado na escolha', async () => {
    const { fixture, c } = montar();
    c['abrirAdicionar']();
    c['onArquivoSelecionado']({ files: [arquivo(40 * MB + 1)] });
    fixture.detectChanges();

    expect(el(fixture).textContent).toContain('A imagem passa de 40 MB. Escolha outra.');
    c['salvarImagem']();
    await assentar();
    expect(preparar).not.toHaveBeenCalled();
    expect(service['adicionarImagem']).not.toHaveBeenCalled();
  });

  it('foto grande que cabe depois da reducao e enviada', async () => {
    const reduzida = arquivo(MB);
    preparar.mockResolvedValue({ arquivo: reduzida });
    const { c } = montar();
    c['abrirAdicionar']();
    c['onArquivoSelecionado']({ files: [arquivo(25 * MB)] });
    c['salvarImagem']();
    await assentar();

    expect(service['adicionarImagem'].mock.calls[0][1].arquivo).toBe(reduzida);
  });

  it('o que continua acima de 10 MB depois da reducao nao sai, com aviso', async () => {
    const { fixture, c } = montar();
    c['abrirAdicionar']();
    c['onArquivoSelecionado']({ files: [arquivo(10 * MB + 1)] });
    c['salvarImagem']();
    await assentar();
    fixture.detectChanges();

    expect(service['adicionarImagem']).not.toHaveBeenCalled();
    expect(el(fixture).textContent).toContain('A imagem passa de 10 MB. Escolha outra.');
    expect(c['uploading']()).toBe(false);
    expect(c['arquivoSelecionado']()).toBeNull();
  });

  it('mostra a previa antes de enviar', () => {
    const { fixture, c } = montar();
    c['abrirAdicionar']();
    c['onArquivoSelecionado']({ files: [arquivo(1000)] });
    fixture.detectChanges();

    expect(el(fixture).querySelector('img.previa')!.getAttribute('src')).toBe('blob:previa');
  });

  it('falha no envio mantem o dialogo e o arquivo, com "Tentar de novo"', async () => {
    const resposta = new Subject<FichaImagem>();
    service['adicionarImagem'].mockReturnValue(resposta);
    const { fixture, c } = montar();
    c['abrirAdicionar']();
    c['onArquivoSelecionado']({ files: [arquivo(1000)] });
    c['salvarImagem']();
    await assentar();
    resposta.error({ status: 500 });
    fixture.detectChanges();

    expect(c['adicionando']()).toBe(true);
    expect(c['arquivoSelecionado']()).not.toBeNull();
    expect(botao(fixture, 'Tentar de novo')).toBeTruthy();
  });

  it('novo avatar rebaixa o anterior; resposta atrasada entra na lista sem fechar o dialogo novo', async () => {
    const resposta = new Subject<FichaImagem>();
    service['adicionarImagem'].mockReturnValue(resposta);
    const { c } = montar();
    c['abrirAdicionar']();
    c['onArquivoSelecionado']({ files: [arquivo(1000)] });
    c['salvarImagem']();
    await assentar();
    c['fecharAdicionar']();
    c['abrirAdicionar']();
    resposta.next(imagem(3, { tipoImagem: 'AVATAR' }));

    expect(c['adicionando']()).toBe(true);
    expect(c['avatar']()!.id).toBe(3);
    expect(c['galeria']().map((i) => i.id)).toEqual([1, 2]);
  });

  it('envia a imagem ja reduzida com a miniatura', async () => {
    const reduzida = new File(['r'], 'foto.jpg', { type: 'image/jpeg' });
    const miniatura = new File(['m'], 'mini.jpg', { type: 'image/jpeg' });
    preparar.mockResolvedValue({ arquivo: reduzida, miniatura });
    const { c } = montar();
    c['abrirAdicionar']();
    const original = arquivo(1000);
    c['onArquivoSelecionado']({ files: [original] });
    c['novoTitulo'].set(' Retrato ');
    c['salvarImagem']();
    c['salvarImagem']();
    await assentar();

    expect(preparar).toHaveBeenCalledTimes(1);
    expect(preparar).toHaveBeenCalledWith(original);
    expect(service['adicionarImagem']).toHaveBeenCalledTimes(1);
    expect(service['adicionarImagem']).toHaveBeenCalledWith(42, {
      arquivo: reduzida,
      miniatura,
      tipoImagem: 'GALERIA',
      titulo: 'Retrato',
    });
  });

  describe('outra foto escolhida durante a redução da primeira', () => {
    const emEspera = () => {
      const esperas: ((v: { arquivo: File }) => void)[] = [];
      preparar.mockImplementation(() => new Promise((ok) => esperas.push(ok)));
      return esperas;
    };

    it('vale a última: só ela é enviada', async () => {
      const esperas = emEspera();
      const { c } = montar();
      c['abrirAdicionar']();
      const [primeira, segunda] = [arquivo(1000), arquivo(2000)];
      c['onArquivoSelecionado']({ files: [primeira] });
      c['salvarImagem']();
      c['onArquivoSelecionado']({ files: [segunda] });
      esperas[0]({ arquivo: primeira });
      await assentar();

      expect(service['adicionarImagem']).not.toHaveBeenCalled();
      expect(preparar).toHaveBeenLastCalledWith(segunda);
      esperas[1]({ arquivo: segunda });
      await assentar();

      expect(service['adicionarImagem']).toHaveBeenCalledTimes(1);
      expect(service['adicionarImagem'].mock.calls[0][1].arquivo).toBe(segunda);
    });

    it('se a última não serve, nada sai e o aviso fica', async () => {
      const esperas = emEspera();
      const { c, fixture } = montar();
      c['abrirAdicionar']();
      c['onArquivoSelecionado']({ files: [arquivo(1000)] });
      c['salvarImagem']();
      c['onArquivoSelecionado']({ files: [arquivo(40 * MB + 1)] });
      esperas[0]({ arquivo: arquivo(1000) });
      await assentar();
      fixture.detectChanges();

      expect(service['adicionarImagem']).not.toHaveBeenCalled();
      expect(c['uploading']()).toBe(false);
      expect(el(fixture).textContent).toContain('A imagem passa de 40 MB. Escolha outra.');
    });
  });

  it('se o preparo falhar, envia o original', async () => {
    preparar.mockRejectedValue(new Error('sem canvas'));
    const { c } = montar();
    c['abrirAdicionar']();
    const original = arquivo(1000);
    c['onArquivoSelecionado']({ files: [original] });
    c['salvarImagem']();
    await assentar();

    expect(service['adicionarImagem'].mock.calls[0][1].arquivo).toBe(original);
  });

  it.each([
    [{ status: 503, error: { message: 'Envio de imagens ainda não configurado' } }, 'Envio de imagens ainda não configurado.'],
    [{ status: 422, error: { message: 'Limite de 20 imagens por ficha atingido' } }, 'Limite de 20 imagens por ficha atingido.'],
    [{ status: 413, error: '<html></html>' }, 'A imagem é grande demais. O limite é 10 MB.'],
    [{ status: 0, error: null }, 'Sem conexão com o servidor.'],
    [{ status: 500, error: null }, 'Não foi possível enviar.'],
  ])('mostra no dialogo o erro do servidor: %o', async (erro, mensagem) => {
    const resposta = new Subject<FichaImagem>();
    service['adicionarImagem'].mockReturnValue(resposta);
    const { fixture, c } = montar();
    c['abrirAdicionar']();
    c['onArquivoSelecionado']({ files: [arquivo(1000)] });
    c['salvarImagem']();
    await assentar();
    resposta.error(erro);
    fixture.detectChanges();

    expect(el(fixture).textContent).toContain(`${mensagem} A foto continua aqui.`);
    expect(c['uploading']()).toBe(false);
  });

  it('depois da falha, o nome do arquivo fica junto do botao, com "Trocar foto" e "Tentar de novo"', async () => {
    const resposta = new Subject<FichaImagem>();
    service['adicionarImagem'].mockReturnValue(resposta);
    const { fixture, c } = montar();
    c['abrirAdicionar']();
    fixture.detectChanges();
    c['onArquivoSelecionado']({ files: [arquivo(1000)] });
    c['salvarImagem']();
    await assentar();
    resposta.error({ status: 500, error: null });
    fixture.detectChanges();

    expect(el(fixture).querySelector('.nome-arquivo')!.textContent!.trim()).toBe('foto.jpg');
    const rotulos = Array.from(el(fixture).querySelectorAll('button')).map((b) => b.textContent!.trim());
    expect(rotulos).toContain('Trocar foto');
    expect(rotulos).toContain('Tentar de novo');
    // o texto do PrimeNG ("nenhum arquivo") contradizia o nome guardado
    const conteudo = el(fixture).querySelector('.p-fileupload-basic-content')!;
    const semBotao = conteudo.textContent!.replace('Trocar foto', '').trim();
    expect(semBotao).toBe('foto.jpg');
  });

  it('abrir mostra a original e avisa quando ela nao carrega', () => {
    const { fixture, c } = montar();
    c['abrirImagem'](c['imagens']()[0]);
    fixture.detectChanges();

    const ampliada = el(fixture).querySelector('img.ampliada')!;
    expect(ampliada.getAttribute('src')).toBe('/api/v1/fichas/42/imagens/1/arquivo');

    ampliada.dispatchEvent(new Event('error'));
    fixture.detectChanges();
    expect(el(fixture).textContent).toContain('Não foi possível abrir a imagem agora.');

    c['abrirImagem'](c['imagens']()[1]);
    fixture.detectChanges();
    expect(el(fixture).querySelector('img.ampliada')).toBeTruthy();
  });

  it('cancelar durante a reducao nao envia', async () => {
    const { c } = montar();
    c['abrirAdicionar']();
    c['onArquivoSelecionado']({ files: [arquivo(1000)] });
    c['salvarImagem']();
    c['fecharAdicionar']();
    await assentar();

    expect(service['adicionarImagem']).not.toHaveBeenCalled();
  });

  it('o envio sai sem o aviso global: o dialogo e o unico lugar do erro', async () => {
    let calado = false;
    service['adicionarImagem'].mockReturnValue(new Observable(() => void (calado = leituraCalada())));
    const { c } = montar();
    c['abrirAdicionar']();
    c['onArquivoSelecionado']({ files: [arquivo(1000)] });
    c['salvarImagem']();
    await assentar();

    expect(calado).toBe(true);
  });

  it.each([
    [503, 1],
    [401, 0],
  ])('com o dialogo ja fechado, erro %i vira %i aviso', async (status, avisos) => {
    const resposta = new Subject<FichaImagem>();
    service['adicionarImagem'].mockReturnValue(resposta);
    const { c } = montar();
    c['abrirAdicionar']();
    c['onArquivoSelecionado']({ files: [arquivo(1000)] });
    c['salvarImagem']();
    await assentar();
    c['fecharAdicionar']();
    resposta.error({ status, error: { message: 'Envio de imagens ainda não configurado' } });

    expect(TestBed.inject(ToastService).error).toHaveBeenCalledTimes(avisos);
  });

  it('excluir pede confirmacao', () => {
    const { c, confirmar } = montar();
    c['abrirImagem'](c['imagens']()[0]);
    c['pedirExcluir']();
    expect(service['deletarImagem']).not.toHaveBeenCalled();
    const pergunta = confirmar.mock.calls[0][0] as Confirmation;
    expect(pergunta.message).toBe("Excluir a imagem 'Retrato'? Não dá para desfazer.");

    pergunta.accept!();

    expect(service['deletarImagem']).toHaveBeenCalledWith(42, 1);
    expect(c['imagemExpandida']()).toBeNull();
    expect(c['imagens']().map((i) => i.id)).toEqual([2]);
  });

  it('edita o titulo dentro do mesmo dialogo', () => {
    service['atualizarImagem'].mockReturnValue(of(imagem(1, { tipoImagem: 'AVATAR', titulo: 'Novo' })));
    const { c } = montar();
    c['abrirImagem'](c['imagens']()[0]);
    c['editarTitulo']();
    expect(c['tituloEmEdicao']()).toBe('Retrato');
    c['tituloEmEdicao'].set(' Novo ');
    c['salvarTitulo']();

    expect(service['atualizarImagem']).toHaveBeenCalledWith(42, 1, { titulo: 'Novo' });
    expect(c['imagemExpandida']()!.titulo).toBe('Novo');
    expect(c['tituloEmEdicao']()).toBeNull();
  });

  describe('usar como retrato', () => {
    const abrir = (id: number, opcoes: { userId?: number; extra?: Partial<FichaImagem> } = {}) => {
      if (opcoes.extra) {
        service['loadImagens'].mockReturnValue(
          of([imagem(1, { tipoImagem: 'AVATAR' }), imagem(2, opcoes.extra)]),
        );
      }
      const tela = montar({ userId: opcoes.userId });
      tela.c['abrirImagem'](tela.c['imagens']().find((i) => i.id === id)!);
      tela.fixture.detectChanges();
      return tela;
    };
    const noDialogo = (rotulo: string) =>
      Array.from(document.body.querySelectorAll<HTMLButtonElement>('.p-dialog button'))
        .find((b) => b.textContent!.trim() === rotulo);
    afterEach(() => (document.body.innerHTML = ''));

    it('envia o tipo, e só ela fica como retrato', () => {
      service['atualizarImagem'].mockReturnValue(of(imagem(2, { tipoImagem: 'AVATAR' })));
      const { fixture, c } = abrir(2);

      noDialogo('Usar como retrato')!.click();
      fixture.detectChanges();

      expect(service['atualizarImagem']).toHaveBeenCalledWith(42, 2, { tipoImagem: 'AVATAR' });
      expect(c['imagens']().map((i) => [i.id, i.tipoImagem])).toEqual([[1, 'GALERIA'], [2, 'AVATAR']]);
      expect(TestBed.inject(ToastService).success).toHaveBeenCalledWith('Retrato trocado.');
      expect(document.body.textContent).toContain('É o retrato do personagem.');
      expect(noDialogo('Usar como retrato')).toBeUndefined();
    });

    it('servidor antigo devolve a imagem como estava: não diz que trocou', () => {
      service['atualizarImagem'].mockReturnValue(of(imagem(2)));
      const { c } = abrir(2);

      c['usarComoRetrato']();

      expect(c['imagens']().map((i) => i.tipoImagem)).toEqual(['AVATAR', 'GALERIA']);
      expect(TestBed.inject(ToastService).success).not.toHaveBeenCalled();
      expect(TestBed.inject(ToastService).error).toHaveBeenCalledWith('Não foi possível trocar o retrato.');
    });

    it('no retrato, diz que é o retrato e não há o botão', () => {
      abrir(1);
      expect(document.body.textContent).toContain('É o retrato do personagem.');
      expect(noDialogo('Usar como retrato')).toBeUndefined();
    });

    it('quem não edita não vê o botão', () => {
      abrir(2, { userId: 99 });
      expect(noDialogo('Usar como retrato')).toBeUndefined();
    });

    it('imagem só do Mestre: botão parado, com o motivo', () => {
      abrir(2, { extra: { soDoMestre: true } });
      expect(noDialogo('Usar como retrato')!.disabled).toBe(true);
      expect(document.body.textContent).toContain('Mostre aos jogadores antes.');
    });

    it('a seção e a escolha do envio dizem "Retrato"', () => {
      const { fixture, c } = montar();
      expect(el(fixture).querySelector('h3')!.textContent).toBe('Retrato');
      expect(c['tipoOptions']).toContainEqual({ label: 'Retrato', value: 'AVATAR' });
    });
  });
});
