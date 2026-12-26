export interface Pedaco {
  texto: string;
  achado: boolean;
}

/** Sem acento e sem caixa, letra a letra, para a posição voltar ao texto original */
const semAcento = (letra: string) => letra.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** Parte o trecho nos pontos em que alguma palavra procurada aparece */
export function realcar(trecho: string, procurado: string): Pedaco[] {
  const letras = [...trecho];
  let plano = '';
  const origem: number[] = [];
  letras.forEach((letra, i) => {
    for (const c of semAcento(letra)) {
      plano += c;
      origem.push(i);
    }
  });

  const marcada = new Array<boolean>(letras.length).fill(false);
  for (const palavra of procurado.split(/\s+/).map(semAcento).filter(Boolean)) {
    for (let de = plano.indexOf(palavra); de >= 0; de = plano.indexOf(palavra, de + palavra.length)) {
      for (let i = origem[de]; i <= origem[de + palavra.length - 1]; i++) marcada[i] = true;
    }
  }

  const pedacos: Pedaco[] = [];
  letras.forEach((letra, i) => {
    const ultimo = pedacos[pedacos.length - 1];
    if (ultimo && ultimo.achado === marcada[i]) ultimo.texto += letra;
    else pedacos.push({ texto: letra, achado: marcada[i] });
  });
  return pedacos;
}
