import { criarPreset } from './comum';

/**
 * Tema Escama: tudo dele (cores, --app-* e fontes) sai deste arquivo, pelo preset.
 * Trocar o preset em uso troca o tema inteiro, e só a fonte do tema ativo é baixada.
 */
const CSS = `
@font-face { font-family: 'Almendra'; font-weight: 700; font-display: swap; src: url('/fontes/almendra-latin-700-normal.2a702770.woff2') format('woff2'); }
@font-face { font-family: 'Source Sans 3'; font-weight: 400 500; font-display: swap; src: url('/fontes/source-sans-3-latin-400-normal.0f73f35e.woff2') format('woff2'); }
@font-face { font-family: 'Source Sans 3'; font-weight: 600 900; font-display: swap; src: url('/fontes/source-sans-3-latin-600-normal.14527d19.woff2') format('woff2'); }
:root {
  --app-fonte-titulo: 'Almendra', Georgia, serif; --app-peso-titulo: 700; --app-fonte: 'Source Sans 3', system-ui, sans-serif;
  --app-faixa: #114534; --app-faixa-texto: #F1F7F3; --app-faixa-apoio: #B9D3C6; --app-traco: #F19B64; --app-faixa-vida: #FF9CAB; --app-faixa-essencia: #D0B4F6;
  --app-ja-veio: #114534; --app-pontos: #D4722F; --app-perda: #B01E3C; --app-vida: #B01E3C; --app-essencia: #6B3FA0;
  --app-emblema: #114534; --app-ornamento: #A9BBB1; --app-fundo: #E4ECE7;
}
html.app-dark {
  --app-faixa: #114534; --app-faixa-texto: #F1F7F3; --app-faixa-apoio: #B9D3C6; --app-traco: #F19B64; --app-faixa-vida: #FF9CAB; --app-faixa-essencia: #D0B4F6;
  --app-ja-veio: #698275; --app-pontos: #FFE3CE; --app-perda: #FF9CAB; --app-vida: #FF9CAB; --app-essencia: #D0B4F6;
  --app-emblema: #315043; --app-ornamento: #6F887B; --app-fundo: #0B1914;
}
`;

export const ESCAMA_PRESET = criarPreset({
  primary: {50: '#FDF4EE', 100: '#FAE3D4', 200: '#F6C8AB', 300: '#F3AE82', 400: '#F19B64', 500: '#B4521E', 600: '#9A4416', 700: '#8A3C12', 800: '#6D2F0E', 900: '#4D220B', 950: '#2A1206'},
  claro: {
    surface: {0: '#FFFFFF', 50: '#F4F8F5', 100: '#E4ECE7', 200: '#CBD8D0', 300: '#A9BBB1', 400: '#7A9085', 500: '#52675D', 600: '#3D5047', 700: '#2B3C34', 800: '#1D2D26', 900: '#14221C', 950: '#0C1713'},
    primary: { color: '{primary.500}', contrastColor: '#FFFFFF', hoverColor: '{primary.600}', activeColor: '{primary.600}' },
    perigo: '#B01E3C', borda: '#6B8277', bordaAoPassar: '{surface.500}', icone: '#52675D',
  },
  escuro: {
    surface: {0: '#FFFFFF', 50: '#F1F7F3', 100: '#DDE9E2', 200: '#C5D6CC', 300: '#ABC0B4', 400: '#93AB9E', 500: '#6F887B', 600: '#4C6458', 700: '#315043', 800: '#234035', 900: '#152C23', 950: '#0B1914'},
    primary: { color: '{primary.400}', contrastColor: '{primary.950}', hoverColor: '{primary.300}', activeColor: '{primary.300}' },
    perigo: '#FF9CAB', borda: '#7F988B', bordaAoPassar: '{surface.300}',
  },
  css: CSS,
});
