import { describe, it, expect, vi } from 'vitest';
import { Desenhista, prepararImagem } from './preparar-imagem';

const foto = (tipo = 'image/jpeg', nome = 'foto.jpg') =>
  new File(['original'], nome, { type: tipo });

function desenhista(largura: number, altura: number) {
  const fechar = vi.fn();
  const d = {
    abrir: vi.fn().mockResolvedValue({ fonte: {} as CanvasImageSource, largura, altura, fechar }),
    desenhar: vi.fn((_f: CanvasImageSource, l: number, a: number, tipo: string) =>
      Promise.resolve<Blob | null>(new Blob([`${l}x${a}`], { type: tipo })),
    ),
  } satisfies Desenhista;
  return { d, fechar };
}

const medidas = (d: ReturnType<typeof desenhista>['d']) =>
  d.desenhar.mock.calls.map(([, l, a, tipo]) => `${l}x${a} ${tipo}`);

describe('prepararImagem', () => {
  it('foto em pé reduz a 1600 no lado maior; a miniatura tem 480 no lado menor', async () => {
    const { d, fechar } = desenhista(3000, 4000);

    const pronta = await prepararImagem(foto(), d);

    expect(medidas(d)).toEqual(['1200x1600 image/jpeg', '480x640 image/jpeg']);
    expect(pronta.arquivo.name).toBe('foto.jpg');
    expect(pronta.arquivo.type).toBe('image/jpeg');
    expect(pronta.miniatura!.type).toBe('image/jpeg');
    expect(fechar).toHaveBeenCalled();
  });

  it('imagem que já cabe em 1600 vai como está, só com a miniatura', async () => {
    const { d } = desenhista(1600, 900);
    const original = foto();

    const pronta = await prepararImagem(original, d);

    expect(pronta.arquivo).toBe(original);
    expect(medidas(d)).toEqual(['853x480 image/jpeg']);
  });

  it('PNG mantém a transparência: sai em WebP, com o nome trocado', async () => {
    const { d } = desenhista(2000, 1000);

    const pronta = await prepararImagem(foto('image/png', 'mapa.png'), d);

    expect(medidas(d)).toEqual(['1600x800 image/webp', '960x480 image/webp']);
    expect(pronta.arquivo.name).toBe('mapa.webp');
  });

  it('GIF vai como está, com miniatura do primeiro quadro', async () => {
    const { d } = desenhista(2400, 2400);
    const original = foto('image/gif', 'danca.gif');

    const pronta = await prepararImagem(original, d);

    expect(pronta.arquivo).toBe(original);
    expect(pronta.miniatura!.type).toBe('image/webp');
    expect(medidas(d)).toEqual(['480x480 image/webp']);
  });

  it('a miniatura não aumenta imagem pequena', async () => {
    const { d } = desenhista(600, 200);

    await prepararImagem(foto(), d);

    expect(medidas(d)).toEqual(['600x200 image/jpeg']);
  });

  it('em imagem muito comprida a miniatura não passa de 1600', async () => {
    const { d } = desenhista(10000, 1000);

    await prepararImagem(foto(), d);

    expect(medidas(d)).toEqual(['1600x160 image/jpeg', '1600x160 image/jpeg']);
  });

  it('sem conseguir abrir ou desenhar, envia o original', async () => {
    const original = foto();
    const semAbrir = desenhista(4000, 3000).d;
    semAbrir.abrir.mockRejectedValue(new Error('formato'));
    const semDesenhar = desenhista(4000, 3000);
    semDesenhar.d.desenhar.mockRejectedValue(new Error('memória'));

    expect(await prepararImagem(original, semAbrir)).toEqual({ arquivo: original });
    expect(await prepararImagem(original, semDesenhar.d)).toEqual({ arquivo: original });
    expect(semDesenhar.fechar).toHaveBeenCalled();
  });
});
