import type { Desenhos } from '@shared/components/tema/desenhos';
import { criarPreset } from './comum';

/** Tema Animus. Baixado só quando escolhido: preset, fontes e desenhos. */
const CSS = `
@font-face { font-family: 'Macondo Swash Caps'; font-weight: 400; font-display: swap; src: url('/fontes/macondo-swash-caps-latin-400-normal.e46c905c.woff2') format('woff2'); }
@font-face { font-family: 'Nunito Sans'; font-weight: 400 500; font-display: swap; src: url('/fontes/nunito-sans-latin-400-normal.d9976dd1.woff2') format('woff2'); }
@font-face { font-family: 'Nunito Sans'; font-weight: 600 900; font-display: swap; src: url('/fontes/nunito-sans-latin-600-normal.e03e312b.woff2') format('woff2'); }
:root {
  --app-fonte-titulo: 'Macondo Swash Caps', Georgia, serif; --app-peso-titulo: 400; --app-fonte: 'Nunito Sans', system-ui, sans-serif;
  --app-faixa: #38184F; --app-faixa-texto: #F9F2FC; --app-faixa-apoio: #D6BFE3; --app-traco: #F0C987;
  --app-ja-veio: #3A2D43; --app-pontos: #A8702A; --app-perda: #B3261E; --app-vida: #B3261E; --app-essencia: #7B3FA0;
  --app-emblema: #38184F; --app-ornamento: #BAABC2; --app-fundo: #ECE6EF;
}
html.app-dark {
  --app-faixa: #38184F; --app-faixa-texto: #F9F2FC; --app-faixa-apoio: #D6BFE3; --app-traco: #F0C987;
  --app-ja-veio: #826E8C; --app-pontos: #FBE3BA; --app-perda: #FF9E94; --app-vida: #FF9E94; --app-essencia: #D3A2F0;
  --app-emblema: #4B3A56; --app-ornamento: #897593; --app-fundo: #170E1D;
}
`;

export const DESENHOS_ANIMUS: Desenhos = {
  forma: 'M32 2a30 30 0 1 1 0 60a30 30 0 1 1 0-60z',
  beira: {
    altura: 16,
    svg: (id) => `<pattern id="${id}" width="48" height="16" patternUnits="userSpaceOnUse">`
      + '<path d="M0 8h14M34 8h14" style="stroke:var(--app-traco);stroke-opacity:.7;stroke-width:1.5px;stroke-dasharray:1.5 5;stroke-linecap:round"/>'
      + '<circle cx="24" cy="8" r="4.5" style="fill:none;stroke:var(--app-traco);stroke-width:1.5px"/>'
      + '<circle cx="24" cy="8" r="1.5" style="fill:var(--app-traco)"/></pattern>'
      + `<rect width="100%" height="16" style="fill:var(--app-faixa)"/><rect width="100%" height="16" fill="url(#${id})"/>`,
  },
  traco: {
    largura: 4000,
    svg: '<circle cx="6" cy="7" r="4.5" style="fill:none;stroke:var(--app-ornamento);stroke-width:1.5px"/>'
      + '<circle cx="6" cy="7" r="1.5" style="fill:var(--app-ornamento)"/>'
      + '<path d="M18 7h4000" style="stroke:var(--app-ornamento);stroke-width:2px;stroke-dasharray:1 8;stroke-linecap:round"/>',
  },
  medidor: { altura: 16 },
};

export const ANIMUS_PRESET = criarPreset({
  primitive: { borderRadius: {none: '0', xs: '2px', sm: '6px', md: '10px', lg: '12px', xl: '18px'} },
  primary: {50: '#FEF9EF', 100: '#FCEFD6', 200: '#F8E1B4', 300: '#F4D59D', 400: '#F0C987', 500: '#E3B566', 600: '#C99743', 700: '#7A4A00', 800: '#613B00', 900: '#452A00', 950: '#241500'},
  claro: {
    surface: {0: '#FFFFFF', 50: '#F8F5F9', 100: '#ECE6EF', 200: '#D8CEDD', 300: '#BAABC2', 400: '#8E7C98', 500: '#65546F', 600: '#4F4058', 700: '#3A2D43', 800: '#2A1F32', 900: '#1E1525', 950: '#140D19'},
    primary: { color: '{primary.400}', contrastColor: '{primary.950}', hoverColor: '{primary.500}', activeColor: '{primary.500}' },
    marca: '{primary.700}',
    perigo: '#B3261E', borda: '#8E7C98', bordaAoPassar: '{surface.500}', icone: '#65546F',
  },
  escuro: {
    surface: {0: '#FFFFFF', 50: '#F7F2F9', 100: '#EADFEE', 200: '#D9CADF', 300: '#C6B4CE', 400: '#B09DB9', 500: '#897593', 600: '#65526F', 700: '#4B3A56', 800: '#3A2B45', 900: '#271A30', 950: '#170E1D'},
    primary: { color: '{primary.400}', contrastColor: '{primary.950}', hoverColor: '{primary.300}', activeColor: '{primary.300}' },
    perigo: '#FF9E94', borda: '#897593', bordaAoPassar: '{surface.300}',
  },
  css: CSS,
});
