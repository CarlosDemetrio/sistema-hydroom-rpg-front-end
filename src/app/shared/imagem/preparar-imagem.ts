import { InjectionToken } from '@angular/core';

const LADO_MAXIMO = 1600;
/** No lado menor: o cartão recorta em quadrado. */
const LADO_DA_MINIATURA = 480;
/** A foto do usuário só aparece em círculos pequenos. */
const LADO_DA_FOTO = 800;
const QUALIDADE = 0.85;

export interface ImagemPreparada {
  arquivo: File;
  miniatura?: File;
}

export interface ImagemAberta {
  fonte: CanvasImageSource;
  largura: number;
  altura: number;
  fechar(): void;
}

export interface Desenhista {
  abrir(arquivo: File): Promise<ImagemAberta>;
  desenhar(
    fonte: CanvasImageSource,
    largura: number,
    altura: number,
    tipo: string,
    recorte?: Recorte,
  ): Promise<Blob | null>;
}

/** Quadrado tirado da imagem original. */
export interface Recorte {
  x: number;
  y: number;
  lado: number;
}

/**
 * Usa um <img>: o navegador já entrega medidas e desenho na orientação da câmera, e a foto do
 * celular não sai deitada.
 */
const navegador: Desenhista = {
  async abrir(arquivo) {
    const url = URL.createObjectURL(arquivo);
    const img = new Image();
    img.src = url;
    try {
      await img.decode();
    } catch (erro) {
      URL.revokeObjectURL(url);
      throw erro;
    }
    return {
      fonte: img,
      largura: img.naturalWidth,
      altura: img.naturalHeight,
      fechar: () => URL.revokeObjectURL(url),
    };
  },
  desenhar(fonte, largura, altura, tipo, recorte) {
    const tela = document.createElement('canvas');
    tela.width = largura;
    tela.height = altura;
    const pincel = tela.getContext('2d');
    if (!pincel) return Promise.resolve(null);
    pincel.imageSmoothingQuality = 'high';
    if (recorte) {
      const { x, y, lado } = recorte;
      pincel.drawImage(fonte, x, y, lado, lado, 0, 0, largura, altura);
    } else {
      pincel.drawImage(fonte, 0, 0, largura, altura);
    }
    return new Promise((resolve) => tela.toBlob(resolve, tipo, QUALIDADE));
  },
};

// JPEG continua JPEG; o resto pode ter transparência (o Safari devolve PNG no lugar de WebP)
const tipoDeSaida = (arquivo: File) => (arquivo.type === 'image/jpeg' ? 'image/jpeg' : 'image/webp');

function arquivoDoDesenho(blob: Blob, original: File): File {
  const extensao = blob.type.split('/')[1]?.replace('jpeg', 'jpg') ?? 'jpg';
  return new File([blob], `${original.name.replace(/\.[^.]*$/, '')}.${extensao}`, { type: blob.type });
}

/**
 * Reduz a foto a 1600 px e faz a miniatura de 480 px no lado menor antes do envio. GIF vai como está, para não
 * perder a animação. O que não der para reduzir segue como o original.
 */
export async function prepararImagem(
  arquivo: File,
  desenhista = navegador,
): Promise<ImagemPreparada> {
  let aberta: ImagemAberta;
  try {
    aberta = await desenhista.abrir(arquivo);
  } catch {
    return { arquivo };
  }
  const maior = Math.max(aberta.largura, aberta.altura);
  const tipo = tipoDeSaida(arquivo);

  const reduzir = async (escala: number): Promise<File | null> => {
    const blob = await desenhista
      .desenhar(
        aberta.fonte,
        Math.max(1, Math.round(aberta.largura * escala)),
        Math.max(1, Math.round(aberta.altura * escala)),
        tipo,
      )
      .catch(() => null);
    return blob && arquivoDoDesenho(blob, arquivo);
  };

  try {
    const reduzida =
      arquivo.type !== 'image/gif' && maior > LADO_MAXIMO
        ? await reduzir(LADO_MAXIMO / maior)
        : null;
    const menor = Math.min(aberta.largura, aberta.altura);
    // Nunca aumenta; o teto no lado maior segura as imagens muito compridas
    const miniatura = await reduzir(Math.min(1, LADO_DA_MINIATURA / menor, LADO_MAXIMO / maior));
    return { arquivo: reduzida ?? arquivo, ...(miniatura && { miniatura }) };
  } finally {
    aberta.fechar();
  }
}

/**
 * Foto da pessoa: quadrado do centro, com miniatura. É SEMPRE redesenhada, mesmo já pequena e
 * quadrada: o original do celular leva no EXIF o lugar onde a foto foi tirada. O que não abrir
 * ou não desenhar é recusado, nunca enviado como veio. GIF perde a animação.
 */
export async function prepararFoto(arquivo: File, desenhista = navegador): Promise<ImagemPreparada> {
  const aberta = await desenhista.abrir(arquivo);
  const { fonte, largura, altura } = aberta;
  const lado = Math.min(largura, altura);
  const recorte = { x: Math.floor((largura - lado) / 2), y: Math.floor((altura - lado) / 2), lado };
  const quadrado = async (maximo: number): Promise<File | null> => {
    const saida = Math.min(maximo, lado);
    const blob = await desenhista
      .desenhar(fonte, saida, saida, tipoDeSaida(arquivo), recorte)
      .catch(() => null);
    return blob && arquivoDoDesenho(blob, arquivo);
  };

  try {
    const redesenhada = await quadrado(LADO_DA_FOTO);
    if (!redesenhada) throw new Error('A foto não pôde ser redesenhada');
    const miniatura = await quadrado(LADO_DA_MINIATURA);
    return { arquivo: redesenhada, ...(miniatura && { miniatura }) };
  } finally {
    aberta.fechar();
  }
}

export const PREPARAR_FOTO = new InjectionToken<(arquivo: File) => Promise<ImagemPreparada>>(
  'PREPARAR_FOTO',
  { providedIn: 'root', factory: () => (arquivo: File) => prepararFoto(arquivo) },
);

export const PREPARAR_IMAGEM = new InjectionToken<(arquivo: File) => Promise<ImagemPreparada>>(
  'PREPARAR_IMAGEM',
  { providedIn: 'root', factory: () => (arquivo: File) => prepararImagem(arquivo) },
);
