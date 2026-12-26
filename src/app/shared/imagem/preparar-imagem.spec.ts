import { describe, it, expect, vi } from 'vitest';
import { Desenhista, prepararFoto, prepararImagem } from './preparar-imagem';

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

/** O File do jsdom não tem text() */
const lerTexto = (arquivo: File) =>
  new Promise<string>((ok) => {
    const leitor = new FileReader();
    leitor.onload = () => ok(String(leitor.result));
    leitor.readAsText(arquivo);
  });

describe('prepararFoto', () => {
  const recortes = (d: ReturnType<typeof desenhista>['d']) =>
    (d.desenhar.mock.calls as unknown[][]).map((c) => c[4]);

  it('corta o quadrado do centro: a foto com até 800 px e a miniatura com 480', async () => {
    const { d, fechar } = desenhista(3000, 4000);

    const pronta = await prepararFoto(foto(), d);

    expect(medidas(d)).toEqual(['800x800 image/jpeg', '480x480 image/jpeg']);
    expect(recortes(d)).toEqual([{ x: 0, y: 500, lado: 3000 }, { x: 0, y: 500, lado: 3000 }]);
    expect(pronta.arquivo.name).toBe('foto.jpg');
    expect(pronta.miniatura).toBeDefined();
    expect(fechar).toHaveBeenCalled();
  });

  it('foto já quadrada e pequena também é redesenhada', async () => {
    const { d } = desenhista(600, 600);
    const original = foto('image/png', 'eu.png');

    const pronta = await prepararFoto(original, d);

    expect(pronta.arquivo).not.toBe(original);
    expect(medidas(d)).toEqual(['600x600 image/webp', '480x480 image/webp']);
  });

  it('JPEG com EXIF entra e o que sai é o desenho, sem EXIF', async () => {
    const { d } = desenhista(400, 400);
    const comExif = new File(
      [new Uint8Array([0xff, 0xd8, 0xff, 0xe1, 0x00, 0x08]), 'Exif\0\0', new Uint8Array([0xff, 0xd9])],
      'gps.jpg',
      { type: 'image/jpeg' },
    );

    const pronta = await prepararFoto(comExif, d);

    for (const arquivo of [pronta.arquivo, pronta.miniatura!]) {
      expect(await lerTexto(arquivo)).not.toContain('Exif');
    }
  });

  it('GIF e formato da câmera saem em quadrado redesenhado', async () => {
    for (const tipo of ['image/gif', 'image/heic']) {
      const { d } = desenhista(300, 300);
      const pronta = await prepararFoto(foto(tipo, 'x'), d);
      expect(pronta.arquivo.type).toBe('image/webp');
    }
  });

  it('o que não abre é recusado, nunca devolvido como veio', async () => {
    const { d } = desenhista(10, 10);
    d.abrir.mockRejectedValue(new Error('não abre'));

    await expect(prepararFoto(foto('image/heic'), d)).rejects.toThrow();
  });

  it('se o desenho falhar, também é recusado', async () => {
    const { d, fechar } = desenhista(600, 600);
    d.desenhar.mockResolvedValue(null);

    await expect(prepararFoto(foto(), d)).rejects.toThrow();
    expect(fechar).toHaveBeenCalled();
  });
});
