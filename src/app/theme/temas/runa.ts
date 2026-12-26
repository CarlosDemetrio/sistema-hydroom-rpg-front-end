import type { Desenhos } from '@shared/components/tema/desenhos';
import { criarPreset } from './comum';

/** Tema Runa. Baixado só quando escolhido: preset, fontes e desenhos. */
const CSS = `
@font-face { font-family: 'Grenze'; font-weight: 700; font-display: swap; src: url('/fontes/grenze-latin-700-normal.389cf92f.woff2') format('woff2'); }
@font-face { font-family: 'Fira Sans'; font-weight: 400 500; font-display: swap; src: url('/fontes/fira-sans-latin-400-normal.3e38d8c0.woff2') format('woff2'); }
@font-face { font-family: 'Fira Sans'; font-weight: 600 900; font-display: swap; src: url('/fontes/fira-sans-latin-600-normal.55e09735.woff2') format('woff2'); }
@font-face { font-family: 'Noto Sans Runic'; font-weight: 400; font-display: swap; src: url('/fontes/noto-sans-runic-runic-400-normal.1df38d3d.woff2') format('woff2'); }
:root {
  --app-fonte-titulo: 'Grenze', 'Noto Sans Runic', Georgia, serif; --app-peso-titulo: 700; --app-fonte: 'Fira Sans', system-ui, sans-serif;
  --app-faixa: #23261F; --app-faixa-texto: #F4F5F0; --app-faixa-apoio: #B7BCAB; --app-traco: #CBD546;
  --app-ja-veio: #33372E; --app-pontos: #848F1B; --app-perda: #A8321F; --app-vida: #A8321F; --app-essencia: #6A4BA8;
  --app-emblema: #23261F; --app-ornamento: #B3B7A9; --app-fundo: #E9EBE4;
}
html.app-dark {
  --app-faixa: #23261F; --app-faixa-texto: #F4F5F0; --app-faixa-apoio: #B7BCAB; --app-traco: #CBD546;
  --app-ja-veio: #7E8472; --app-pontos: #E6EC8B; --app-perda: #FF9A86; --app-vida: #FF9A86; --app-essencia: #C6B0F7;
  --app-emblema: #43473B; --app-ornamento: #7E8472; --app-fundo: #151712;
}
`;

const RUNAS: Record<string, string> = { a: 'ᚨ', b: 'ᛒ', c: 'ᚲ', d: 'ᛞ', e: 'ᛖ', f: 'ᚠ', g: 'ᚷ', h: 'ᚺ', i: 'ᛁ', j: 'ᛃ', k: 'ᚲ', l: 'ᛚ', m: 'ᛗ', n: 'ᚾ', o: 'ᛟ', p: 'ᛈ', q: 'ᚲ', r: 'ᚱ', s: 'ᛊ', t: 'ᛏ', u: 'ᚢ', v: 'ᚢ', w: 'ᚹ', x: 'ᛉ', y: 'ᛇ', z: 'ᛉ' };
const runas = (texto: string) => [...texto.normalize('NFD').toLowerCase()].map((c) => RUNAS[c] ?? '').join('');

/** Regra das runas: a primeira letra do nome que ainda não foi usada por outro nome. */
const usadas = new Map<string, string>();
function runaDe(nome: string): string {
  const chave = nome.trim().toLowerCase();
  if (!usadas.has(chave)) {
    const livre = [...runas(chave)].find((r) => ![...usadas.values()].includes(r));
    usadas.set(chave, livre ?? runas(chave).charAt(0));
  }
  return usadas.get(chave)!;
}

const INSCRICAO = `${runas('dravok')}᛫${runas('karzarcryer')}᛫${runas('guerreiro')}᛫`.repeat(7);

export const DESENHOS_RUNA: Desenhos = {
  forma: 'M10 2h44l8 8v44l-8 8H10l-8-8V10z',
  beira: {
    altura: 22,
    svg: () => '<rect width="100%" height="22" style="fill:var(--app-faixa)"/>'
      + `<text x="16" y="17" style="font:16px 'Noto Sans Runic';letter-spacing:7px;fill:var(--app-traco);fill-opacity:.75">${INSCRICAO}</text>`,
  },
  traco: { largura: 4000, svg: '<path d="M0 7h4000M8 2v10M16 2v10M24 2v10" style="stroke:var(--app-ornamento);stroke-width:2px"/>' },
  medidor: { altura: 16, marca: (i) => `M${i * 20 + 3} 0h15l-3 16h-15z` },
  letra: runaDe,
};

export const RUNA_PRESET = criarPreset({
  primitive: { borderRadius: {none: '0', xs: '2px', sm: '2px', md: '3px', lg: '4px', xl: '6px'} },
  primary: {50: '#FAFBE3', 100: '#F2F5BF', 200: '#E6EC8B', 300: '#D9E15F', 400: '#CBD546', 500: '#BBC634', 600: '#A1AB22', 700: '#5B6312', 800: '#474D10', 900: '#33380D', 950: '#171A06'},
  claro: {
    surface: {0: '#FFFFFF', 50: '#F5F6F2', 100: '#E9EBE4', 200: '#D3D6CB', 300: '#B3B7A9', 400: '#868B7C', 500: '#5C6153', 600: '#464A3F', 700: '#33372E', 800: '#25281F', 900: '#1A1C16', 950: '#11130F'},
    primary: { color: '{primary.400}', contrastColor: '{primary.950}', hoverColor: '{primary.500}', activeColor: '{primary.500}' },
    marca: '{primary.700}',
    perigo: '#A8321F', borda: '#5C6153', bordaAoPassar: '{surface.600}', icone: '#5C6153',
  },
  escuro: {
    surface: {0: '#FFFFFF', 50: '#F4F5F0', 100: '#E4E7DD', 200: '#CED2C4', 300: '#B7BCAB', 400: '#A0A693', 500: '#7E8472', 600: '#5E6354', 700: '#43473B', 800: '#33372D', 900: '#22251D', 950: '#151712'},
    primary: { color: '{primary.400}', contrastColor: '{primary.950}', hoverColor: '{primary.300}', activeColor: '{primary.300}' },
    perigo: '#FF9A86', borda: '#7E8472', bordaAoPassar: '{surface.300}',
  },
  css: CSS,
});
