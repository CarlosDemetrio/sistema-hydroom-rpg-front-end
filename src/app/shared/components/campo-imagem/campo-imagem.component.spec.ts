import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { Confirmation, ConfirmationService } from 'primeng/api';
import { Observable, Subject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { leituraCalada } from '@core/services/tempo-real/leitura-calada';
import { setInput } from '@shared/components/distribuidor-pontos/signal-inputs.testing';
import { ToastService } from '@services/toast.service';
import { PREPARAR_IMAGEM } from '@shared/imagem/preparar-imagem';
import { CampoImagemComponent } from './campo-imagem.component';

const nova = { url: '/img/nova', urlMiniatura: '/img/nova/mini' };
const foto = new File(['x'], 'foto.jpg', { type: 'image/jpeg' });
const miniatura = new File(['m'], 'mini.jpg', { type: 'image/jpeg' });

describe('CampoImagemComponent', () => {
  let api: { enviarImagem: ReturnType<typeof vi.fn>; tirarImagem: ReturnType<typeof vi.fn> };
  let confirmar: ReturnType<typeof vi.fn>;
  let preparar: ReturnType<typeof vi.fn>;
  let toast: { error: ReturnType<typeof vi.fn> };
  const assentar = () => new Promise((resolve) => setTimeout(resolve));

  beforeEach(() => {
    URL.createObjectURL = vi.fn(() => 'blob:previa');
    URL.revokeObjectURL = vi.fn();
    api = { enviarImagem: vi.fn(() => of(nova)), tirarImagem: vi.fn(() => of(undefined)) };
    confirmar = vi.fn();
    toast = { error: vi.fn() };
    preparar = vi.fn(async (arquivo: File) => ({ arquivo, miniatura }));
    TestBed.configureTestingModule({
      providers: [
        { provide: ConfigApiService, useValue: api },
        { provide: ConfirmationService, useValue: { confirm: confirmar } },
        { provide: PREPARAR_IMAGEM, useValue: preparar },
        { provide: ToastService, useValue: toast },
      ],
    });
  });

  afterEach(() => TestBed.resetTestingModule());

  function montar(imagem: unknown = null) {
    const fixture = TestBed.createComponent(CampoImagemComponent);
    const c = fixture.componentInstance;
    setInput(c, 'cadastro', 'racas');
    setInput(c, 'idDoCadastro', 5);
    setInput(c, 'nome', 'Elfo');
    setInput(c, 'imagem', imagem);
    const mudou = vi.fn();
    c.mudou.subscribe(mudou);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const atualizar = async () => {
      await assentar();
      fixture.detectChanges();
    };
    const botoes = () => [...el.querySelectorAll('button')].map((b) => b.textContent!.trim()).filter(Boolean);
    const botao = (rotulo: string) =>
      [...el.querySelectorAll('button')].find((b) => b.textContent!.trim() === rotulo)!;
    const escolher = async (arquivo = foto) => {
      (c as any).aoEscolher({ files: [arquivo] });
      await atualizar();
    };
    return { c, el, fixture, mudou, atualizar, botoes, botao, escolher };
  }

  it('sem imagem mostra o rótulo e só "Escolher imagem"', () => {
    const { el, botoes } = montar();
    expect(el.textContent).toContain('Imagem (opcional)');
    expect(botoes()).toEqual(['Escolher imagem']);
    expect(el.querySelector('img')).toBeNull();
  });

  it('com imagem mostra a imagem, "Trocar imagem" e "Tirar imagem"', () => {
    const { el, botoes } = montar(nova);
    expect(el.querySelector('img')!.getAttribute('src')).toBe('/img/nova');
    expect(botoes()).toEqual(['Trocar imagem', 'Tirar imagem']);
  });

  it('escolher envia arquivo e miniatura e emite a imagem', async () => {
    const resposta = new Subject<typeof nova>();
    api.enviarImagem.mockReturnValue(resposta);
    const { c, el, mudou, escolher } = montar();
    await escolher();
    expect(api.enviarImagem).toHaveBeenCalledWith('racas', 5, { arquivo: foto, miniatura });
    expect(el.textContent).toContain('Enviando imagem...');
    resposta.next(nova);
    expect(mudou).toHaveBeenCalledWith(nova);
    expect((c as any).enviando()).toBe(false);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:previa');
  });

  it('o pedido sai calado: quem mostra o erro é o campo', async () => {
    let calado: boolean | null = null;
    const { escolher } = montar();
    api.enviarImagem.mockReturnValue(
      new Observable((destino) => {
        calado = leituraCalada();
        destino.next(nova);
      }),
    );
    await escolher();
    expect(calado).toBe(true);
  });

  it('tirar pede confirmação, chama o DELETE e emite null', () => {
    const { mudou, botao } = montar(nova);
    botao('Tirar imagem').click();
    expect(api.tirarImagem).not.toHaveBeenCalled();
    const pedido = confirmar.mock.calls[0][0] as Confirmation;
    expect(pedido.message).toBe('Tirar a imagem de Elfo?');
    expect(pedido.acceptLabel).toBe('Tirar');
    expect(pedido.acceptButtonProps).toEqual({ severity: 'danger' });
    expect(pedido.rejectButtonProps).toEqual({ severity: 'secondary', outlined: true });
    pedido.accept!();
    expect(api.tirarImagem).toHaveBeenCalledWith('racas', 5);
    expect(mudou).toHaveBeenCalledWith(null);
  });

  it('falha mostra a mensagem e "Tentar de novo" reenvia a mesma foto', async () => {
    api.enviarImagem.mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 0 })));
    const { el, mudou, botao, escolher, atualizar } = montar();
    await escolher();
    expect(el.textContent).toContain('Sem conexão com o servidor.');
    expect(mudou).not.toHaveBeenCalled();
    botao('Tentar de novo').click();
    await atualizar();
    expect(api.enviarImagem).toHaveBeenCalledTimes(2);
    expect(api.enviarImagem.mock.calls[1][2]).toEqual({ arquivo: foto, miniatura });
    expect(mudou).toHaveBeenCalledWith(nova);
    expect(el.textContent).not.toContain('Sem conexão');
  });

  it('foto grande demais não é enviada', async () => {
    const enorme = new File(['x'], 'foto.jpg', { type: 'image/jpeg' });
    Object.defineProperty(enorme, 'size', { value: 41 * 1024 * 1024 });
    const { el, escolher } = montar();
    await escolher(enorme);
    expect(api.enviarImagem).not.toHaveBeenCalled();
    expect(el.textContent).toContain('A imagem passa de 40 MB. Escolha outra.');
  });

  it('trocar de cadastro durante o envio não emite no outro', async () => {
    const resposta = new Subject<typeof nova>();
    api.enviarImagem.mockReturnValue(resposta);
    const { c, el, mudou, escolher, atualizar } = montar();
    await escolher();
    setInput(c, 'idDoCadastro', 6);
    await atualizar();
    expect(el.textContent).not.toContain('Enviando imagem...');
    resposta.next(nova);
    expect(mudou).not.toHaveBeenCalled();
  });

  it('trocar de cadastro durante o preparo não envia nada', async () => {
    let soltar!: () => void;
    preparar.mockImplementation((arquivo: File) => new Promise((r) => (soltar = () => r({ arquivo }))));
    const { c, escolher, atualizar } = montar();
    await escolher();
    setInput(c, 'idDoCadastro', 6);
    await atualizar();
    soltar();
    await atualizar();
    expect(api.enviarImagem).not.toHaveBeenCalled();
  });

  it('a região de status existe antes do envio e só troca o texto', async () => {
    api.enviarImagem.mockReturnValue(new Subject<typeof nova>());
    const { el, escolher } = montar();
    const status = el.querySelector('[role="status"]')!;
    expect(status.textContent!.trim()).toBe('');
    await escolher();
    expect(el.querySelector('[role="status"]')).toBe(status);
    expect(status.textContent!.trim()).toBe('Enviando imagem...');
  });

  it('falha ao trocar mostra a imagem salva, a que "Tirar imagem" apaga', async () => {
    api.enviarImagem.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 0 })));
    const { el, escolher } = montar({ url: '/img/antiga', urlMiniatura: '/img/antiga/mini' });
    await escolher();
    expect([...el.querySelectorAll('img')].map((i) => i.getAttribute('src'))).toEqual(['/img/antiga']);
    expect(el.textContent).toContain('foto.jpg');
    expect(el.textContent).toContain('Tentar de novo');
  });

  describe('diálogo fechado com o envio no ar', () => {
    async function fecharNoMeio() {
      const resposta = new Subject<typeof nova>();
      api.enviarImagem.mockReturnValue(resposta);
      const t = montar();
      const entregar = vi.fn();
      setInput(t.c, 'entregarDepois', entregar);
      await t.escolher();
      t.fixture.destroy();
      return { ...t, resposta, entregar };
    }

    it('deu certo: entrega a imagem a quem hospeda, com o id do cadastro', async () => {
      const { resposta, entregar, mudou } = await fecharNoMeio();
      resposta.next(nova);
      expect(entregar).toHaveBeenCalledWith(5, nova);
      expect(mudou).not.toHaveBeenCalled();
      expect(toast.error).not.toHaveBeenCalled();
    });

    it('falhou: avisa por toast', async () => {
      const { resposta, entregar } = await fecharNoMeio();
      resposta.error(new HttpErrorResponse({ status: 0 }));
      expect(toast.error).toHaveBeenCalledWith('Elfo: Sem conexão com o servidor.');
      expect(entregar).not.toHaveBeenCalled();
    });

    it('sessão vencida: não repete o aviso', async () => {
      const { resposta } = await fecharNoMeio();
      resposta.error(new HttpErrorResponse({ status: 401 }));
      expect(toast.error).not.toHaveBeenCalled();
    });
  });

  it('fechar durante o preparo não perde a foto: ela é enviada e entregue', async () => {
    let soltar!: () => void;
    preparar.mockImplementation((arquivo: File) => new Promise((r) => (soltar = () => r({ arquivo }))));
    const { c, fixture, escolher } = montar();
    const entregar = vi.fn();
    setInput(c, 'entregarDepois', entregar);
    await escolher();
    fixture.destroy();
    soltar();
    await new Promise((r) => setTimeout(r));
    expect(api.enviarImagem).toHaveBeenCalledWith('racas', 5, { arquivo: foto });
    expect(entregar).toHaveBeenCalledWith(5, nova);
  });

  it('fechar com o "Tirar imagem" no ar ainda avisa quem hospeda', async () => {
    const resposta = new Subject<void>();
    api.tirarImagem.mockReturnValue(resposta);
    const { c, fixture } = montar({ url: '/img/1', urlMiniatura: '/img/1/mini' });
    const entregar = vi.fn();
    setInput(c, 'entregarDepois', entregar);
    (c as any).pedirTirar();
    (confirmar.mock.calls[0][0] as Confirmation).accept!();
    fixture.destroy();
    resposta.next();
    expect(entregar).toHaveBeenCalledWith(5, null);
  });
});
