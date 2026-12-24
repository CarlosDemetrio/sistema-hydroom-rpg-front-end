import { TestBed, ComponentFixture } from '@angular/core/testing';
import { Component, EventEmitter, Input, Output, signal, ɵSIGNAL as SIGNAL_SYM } from '@angular/core';
import { Subject, of } from 'rxjs';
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
  urlCloudinary: `https://res.cloudinary.com/demo/image/upload/${id}.jpg`,
  publicId: `p${id}`,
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

  beforeEach(() => {
    celular = signal(false);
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

  it('arquivo acima de 10 MB mostra o aviso e nao envia', () => {
    const { fixture, c } = montar();
    c['abrirAdicionar']();
    c['onArquivoSelecionado']({ files: [arquivo(10 * 1024 * 1024 + 1)] });
    fixture.detectChanges();

    expect(el(fixture).textContent).toContain('A imagem passa de 10 MB. Escolha outra.');
    c['salvarImagem']();
    expect(service['adicionarImagem']).not.toHaveBeenCalled();
  });

  it('mostra a previa antes de enviar', () => {
    const { fixture, c } = montar();
    c['abrirAdicionar']();
    c['onArquivoSelecionado']({ files: [arquivo(1000)] });
    fixture.detectChanges();

    expect(el(fixture).querySelector('img.previa')!.getAttribute('src')).toBe('blob:previa');
  });

  it('falha no envio mantem o dialogo e o arquivo, com "Tentar novamente"', () => {
    const resposta = new Subject<FichaImagem>();
    service['adicionarImagem'].mockReturnValue(resposta);
    const { fixture, c } = montar();
    c['abrirAdicionar']();
    c['onArquivoSelecionado']({ files: [arquivo(1000)] });
    c['salvarImagem']();
    resposta.error({ status: 500 });
    fixture.detectChanges();

    expect(c['adicionando']()).toBe(true);
    expect(c['arquivoSelecionado']()).not.toBeNull();
    expect(botao(fixture, 'Tentar novamente')).toBeTruthy();
  });

  it('novo avatar rebaixa o anterior; resposta atrasada entra na lista sem fechar o dialogo novo', () => {
    const resposta = new Subject<FichaImagem>();
    service['adicionarImagem'].mockReturnValue(resposta);
    const { c } = montar();
    c['abrirAdicionar']();
    c['onArquivoSelecionado']({ files: [arquivo(1000)] });
    c['salvarImagem']();
    c['fecharAdicionar']();
    c['abrirAdicionar']();
    resposta.next(imagem(3, { tipoImagem: 'AVATAR' }));

    expect(c['adicionando']()).toBe(true);
    expect(c['avatar']()!.id).toBe(3);
    expect(c['galeria']().map((i) => i.id)).toEqual([1, 2]);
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
});
