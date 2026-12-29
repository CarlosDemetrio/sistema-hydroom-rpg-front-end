/**
 * Reparte a ficha em folhas A4 medindo o que cabe em cada uma. O navegador não sabe repetir o título
 * da seção nem numerar as folhas em todo aparelho; montando aqui, a prévia é igual ao papel.
 *
 * No molde, cada filho é um bloco:
 *   data-nova-folha  sai da primeira folha, que é a de jogar; se ela já transbordou, segue na mesma
 *   data-inteiro     não se parte se couber numa folha só: vai todo para a próxima
 *                    ("metade": só muda de folha se menos da metade couber nesta)
 *   data-cresce      (nas linhas em branco) repete a última até o pé da folha, em vez de deixar vazio
 *   data-linhas      (dentro do bloco) os filhos podem ir para a folha seguinte; o resto do bloco se repete
 *   data-uma-vez     não se repete na continuação
 *   data-prende      subtítulo: não fica sozinho no pé da folha e se repete na continuação
 *   data-parte-se    linha de texto que pode continuar na outra folha; data-nome se repete nela
 *   data-preenche    linhas de anotar até o fim da folha, se sobrar espaço; "primeira", só na primeira folha;
 *                    "sempre" abre outra folha quando não sobra
 */
const LINHA_DE_ANOTAR = 34;
const MINIMO_DE_LINHAS = 4;
/** Texto menor que isto da folha vai inteiro para a próxima */
const PARTE_A_PARTIR_DE = 0.22;
/** Sobra pequena demais para começar um texto */
const SOBRA_MINIMA = 70;
/** O respiro no alto da folha, que o bloco não ocupa */
const FOLGA_DO_TOPO = 16;

const corpoDe = (folha: HTMLElement) => folha.querySelector<HTMLElement>('[data-corpo]')!;
const passou = (corpo: HTMLElement) => corpo.scrollHeight > corpo.clientHeight + 1;
const copiar = (no: HTMLElement) => no.cloneNode(true) as HTMLElement;

export function paginar(molde: HTMLElement, bancada: HTMLElement, abrirFolha: (primeira: boolean) => HTMLElement): HTMLElement[] {
  const folhas: HTMLElement[] = [];
  let corpo!: HTMLElement;
  const nova = () => {
    const folha = abrirFolha(folhas.length === 0);
    folhas.push(folha);
    bancada.append(folha);
    corpo = corpoDe(folha);
  };
  nova();

  for (const bloco of Array.from(molde.children) as HTMLElement[]) {
    if ('preenche' in bloco.dataset) {
      const quando = bloco.dataset['preenche'];
      if (quando === 'primeira' && folhas.length > 1) continue;
      if (!preencher(bloco, corpo) && quando === 'sempre') {
        nova();
        preencher(bloco, corpo, true);
      }
      continue;
    }
    if ('novaFolha' in bloco.dataset && folhas.length === 1) nova();

    let parte = copiar(bloco);
    corpo.append(parte);
    if (!passou(corpo)) continue;

    if ('inteiro' in bloco.dataset && corpo.childElementCount > 1 && parte.offsetHeight <= corpo.clientHeight - FOLGA_DO_TOPO
      && (bloco.dataset['inteiro'] !== 'metade' || corpo.scrollHeight - corpo.clientHeight > parte.offsetHeight / 2)) {
      nova();
      corpo.append(parte);
      continue;
    }

    const linhas = Array.from(parte.querySelector('[data-linhas]')?.children ?? []) as HTMLElement[];
    if (!linhas.length) {
      if (corpo.childElementCount > 1) {
        nova();
        corpo.append(parte);
      }
      continue;
    }

    let lugar = esvaziar(parte);
    for (let i = 0; i < linhas.length; ) {
      const linha = linhas[i];
      lugar.append(linha);
      if (!passou(corpo)) {
        i++;
        continue;
      }
      const antes = (Array.from(lugar.children) as HTMLElement[]).slice(0, -1);
      const sozinha = corpo.childElementCount === 1 && antes.every((l) => 'prende' in l.dataset);
      if ('parteSe' in linha.dataset && (sozinha || valePartir(linha, corpo))) {
        const comeco = partir(linha, corpo.getBoundingClientRect().bottom);
        if (comeco) lugar.insertBefore(comeco, linha);
        else if (sozinha) i++; // não há onde partir: fica como está
        if (comeco) linha.remove();
      } else if (sozinha) {
        i++;
      } else {
        linha.remove();
      }
      if (i >= linhas.length) break;

      // O subtítulo acompanha a linha que não coube
      while (lugar.lastElementChild && 'prende' in (lugar.lastElementChild as HTMLElement).dataset) {
        lugar.lastElementChild.remove();
        i--;
      }
      const comecou = lugar.childElementCount > 0;
      const subtitulo = (Array.from(lugar.children) as HTMLElement[]).filter((l) => 'prende' in l.dataset).pop();
      if (!comecou) parte.remove();
      nova();
      parte = copiar(bloco);
      if (comecou) continuar(parte);
      lugar = esvaziar(parte);
      if (subtitulo && !('prende' in linhas[i].dataset)) lugar.append(copiar(subtitulo));
      corpo.append(parte);
    }
  }

  folhas.forEach((folha) => crescer(corpoDe(folha)));
  folhas.forEach((folha, i) => {
    const numero = folha.querySelector('[data-numero]');
    if (numero) numero.textContent = `Folha ${i + 1} de ${folhas.length}`;
  });
  return folhas;
}

/** Cada linha a mais é espaço para escrever que ficaria em branco no pé da folha */
function crescer(corpo: HTMLElement): void {
  const linha = Array.from(corpo.querySelectorAll<HTMLElement>('[data-cresce]')).pop()?.lastElementChild as HTMLElement | null | undefined;
  // Sem altura não há o que medir, e as cópias não teriam fim
  if (!linha?.offsetHeight) return;
  while (!passou(corpo)) linha.after(copiar(linha));
  linha.nextElementSibling?.remove();
}

function esvaziar(parte: HTMLElement): HTMLElement {
  const lugar = parte.querySelector<HTMLElement>('[data-linhas]')!;
  lugar.replaceChildren();
  return lugar;
}

function continuar(parte: HTMLElement): void {
  parte.querySelectorAll('[data-uma-vez]').forEach((no) => no.remove());
  const titulo = parte.querySelector('h2');
  if (!titulo) return;
  const aviso = document.createElement('small');
  aviso.textContent = ' continuação';
  titulo.append(aviso);
}

/** Devolve se coube */
function preencher(bloco: HTMLElement, corpo: HTMLElement, folhaNova = false): boolean {
  if (!corpo.childElementCount && !folhaNova) return false;
  const parte = copiar(bloco);
  corpo.append(parte);
  const sobra = corpo.getBoundingClientRect().bottom - parte.getBoundingClientRect().bottom;
  const quantas = Math.floor((sobra - LINHA_DE_ANOTAR / 3) / LINHA_DE_ANOTAR);
  if (quantas < MINIMO_DE_LINHAS) {
    parte.remove();
    return false;
  }
  for (let i = 0; i < quantas; i++) {
    const linha = document.createElement('div');
    linha.style.cssText = `height:${LINHA_DE_ANOTAR}px;border-bottom:1px solid var(--papel-linha)`;
    parte.append(linha);
  }
  return true;
}

function valePartir(linha: HTMLElement, corpo: HTMLElement): boolean {
  const caixa = linha.getBoundingClientRect();
  const folha = corpo.getBoundingClientRect();
  return caixa.height > folha.height * PARTE_A_PARTIR_DE && folha.bottom - caixa.top > SOBRA_MINIMA;
}

/** Tira de `linha` o texto que cabe até `limite` e o devolve numa cópia dela; nulo se nada cabe. */
export function partir(linha: HTMLElement, limite: number): HTMLElement | null {
  const alcance = document.createRange();
  const textos = document.createTreeWalker(linha, NodeFilter.SHOW_TEXT);
  const fim = (no: Node, ate: number) => {
    alcance.setStart(no, Math.max(0, ate - 1));
    alcance.setEnd(no, ate);
    return alcance.getBoundingClientRect().bottom;
  };
  let no = textos.nextNode() as Text | null;
  while (no && (!no.data.trim() || no.parentElement?.closest('[data-nome]') || fim(no, no.data.trimEnd().length) <= limite - 2)) {
    no = textos.nextNode() as Text | null;
  }
  if (!no) return null;

  let cabe = 0;
  let naoCabe = no.data.length;
  while (naoCabe - cabe > 1) {
    const meio = (cabe + naoCabe) >> 1;
    if (fim(no, meio) <= limite - 2) cabe = meio;
    else naoCabe = meio;
  }
  // Só corta entre palavras; sem espaço antes, o trecho inteiro desce
  const espaco = no.data.slice(0, cabe + 1).search(/\s\S*$/);
  const corte = document.createRange();
  corte.setStart(linha, 0);
  if (espaco > 0) corte.setEnd(no, espaco + 1);
  else corte.setEndBefore(no);

  const nome = linha.querySelector<HTMLElement>('[data-nome]');
  const repetido = nome && copiar(nome);
  const cabeca = corte.cloneContents();
  const semNome = cabeca.cloneNode(true) as DocumentFragment;
  semNome.querySelectorAll('[data-nome]').forEach((n) => n.remove());
  if (!semNome.textContent?.trim()) return null;

  const comeco = linha.cloneNode(false) as HTMLElement;
  corte.deleteContents();
  comeco.append(cabeca);
  if (repetido) linha.prepend(repetido);
  return comeco;
}
