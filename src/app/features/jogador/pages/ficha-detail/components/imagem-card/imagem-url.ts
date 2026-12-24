/** Pede ao Cloudinary a imagem no tamanho certo. URL de outro lugar fica como está. */
function transformar(url: string, transformacao: string): string {
  return url.startsWith('https://res.cloudinary.com/')
    ? url.replace('/upload/', `/upload/${transformacao}/`)
    : url;
}

export const urlMiniatura = (url: string): string => transformar(url, 'f_auto,q_auto,c_fill,w_400,h_400');
export const urlAmpliada = (url: string): string => transformar(url, 'f_auto,q_auto,w_1200');
