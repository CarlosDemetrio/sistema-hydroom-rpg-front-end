import { definePreset } from '@primeng/themes';
import Aura from '@primeng/themes/aura';

/**
 * Tema Escama: tudo dele (cores, --app-* e fontes) sai deste arquivo, pelo preset.
 * Trocar o preset em uso troca o tema inteiro, e só a fonte do tema ativo é baixada.
 */
const cheio = (cor: string) => {
  const fundo = `{${cor}.700}`;
  const emCima = `{${cor}.800}`;
  return {
    background: fundo, borderColor: fundo,
    hoverBackground: emCima, hoverBorderColor: emCima,
    activeBackground: emCima, activeBorderColor: emCima,
  };
};

/**
 * Etiqueta e selo têm quatro cores, pelo sentido: neutro (papel, nível, categoria; "info" cai aqui),
 * pendente, positivo e negativo. Sem azul, e o cobre fica só na ação.
 */
const par = (background: string, color: string) => ({ background, color });
const porSentido = (neutro: [string, string], warn: [string, string], success: [string, string], danger: [string, string]) => ({
  secondary: par(...neutro), info: par(...neutro), warn: par(...warn), success: par(...success), danger: par(...danger),
});
const ETIQUETAS = {
  light: porSentido(['#CBD8D0', '#1D2D26'], ['#F7E0A8', '#5E3B00'], ['#BFE3CD', '#0F4030'], ['#F8D7DD', '#8E1530']),
  dark: porSentido(['#315043', '#F1F7F3'], ['#4A370B', '#F6D27A'], ['#1B5A41', '#C4F0D8'], ['#5A1B29', '#FFC2CB']),
};

/** Aviso "info" é neutro: texto comum (o fundo vem do app.html). */
const TOAST_INFO = { color: '{text.color}', borderColor: '{content.border.color}', closeButton: { hoverBackground: '{content.hover.background}', focusRing: { color: '{primary.color}' } } };

/** Trilho da chave desligada, com as mesmas cores da borda de campo. */
const chave = (background: string, hoverBackground: string) => ({ background, hoverBackground });

const RODA = { colorOne: '{primary.color}', colorTwo: '{primary.color}', colorThree: '{primary.color}', colorFour: '{primary.color}' };

const CSS = `
@font-face { font-family: 'Almendra'; font-weight: 700; font-display: swap; src: url('/fontes/almendra-latin-700-normal.woff2') format('woff2'); }
@font-face { font-family: 'Source Sans 3'; font-weight: 400 500; font-display: swap; src: url('/fontes/source-sans-3-latin-400-normal.woff2') format('woff2'); }
@font-face { font-family: 'Source Sans 3'; font-weight: 600 900; font-display: swap; src: url('/fontes/source-sans-3-latin-600-normal.woff2') format('woff2'); }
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

export const ESCAMA_PRESET = definePreset(Aura, {
  semantic: {
    primary: {50: '#FDF4EE', 100: '#FAE3D4', 200: '#F6C8AB', 300: '#F3AE82', 400: '#F19B64', 500: '#B4521E', 600: '#9A4416', 700: '#8A3C12', 800: '#6D2F0E', 900: '#4D220B', 950: '#2A1206'},
    colorScheme: {
      light: { surface: {0: '#FFFFFF', 50: '#F4F8F5', 100: '#E4ECE7', 200: '#CBD8D0', 300: '#A9BBB1', 400: '#7A9085', 500: '#52675D', 600: '#3D5047', 700: '#2B3C34', 800: '#1D2D26', 900: '#14221C', 950: '#0C1713'}, primary: { color: '{primary.500}', contrastColor: '#FFFFFF', hoverColor: '{primary.600}', activeColor: '{primary.600}' }, formField: { borderColor: '#6B8277', hoverBorderColor: '{surface.500}', iconColor: '#52675D' } },
      dark: { surface: {0: '#FFFFFF', 50: '#F1F7F3', 100: '#DDE9E2', 200: '#C5D6CC', 300: '#ABC0B4', 400: '#93AB9E', 500: '#6F887B', 600: '#4C6458', 700: '#315043', 800: '#234035', 900: '#152C23', 950: '#0B1914'}, primary: { color: '{primary.400}', contrastColor: '{primary.950}', hoverColor: '{primary.300}', activeColor: '{primary.300}' }, formField: { borderColor: '#7F988B', hoverBorderColor: '{surface.300}' } },
    },
  },
  components: {
    toast: { colorScheme: { light: { info: TOAST_INFO, warn: { color: '#5E3B00' }, error: { color: '{red.800}' } }, dark: { info: TOAST_INFO, error: { color: '{red.300}' } } } },
    toggleswitch: { colorScheme: { light: { root: chave('#6B8277', '{surface.500}') }, dark: { root: chave('#7F988B', '{surface.300}'), handle: { background: '{surface.950}', hoverBackground: '{surface.950}' } } } },
    // a roda não pisca vermelho e azul: é uma cor só, a da ação
    progressspinner: { colorScheme: { light: { root: RODA }, dark: { root: RODA } } },
    badge: { root: { fontSize: '.875rem' }, colorScheme: ETIQUETAS }, tag: { colorScheme: ETIQUETAS }, steps: { colorScheme: { light: { itemLabel: { activeColor: '{primary.700}' } }, dark: { itemLabel: { activeColor: '{primary.400}' } } } }, message: { colorScheme: { light: { info: { background: '#E4ECE7', borderColor: '#CBD8D0', color: '#1D2D26' }, warn: { color: '{yellow.800}' }, error: { color: '{red.700}' } }, dark: { info: { background: '#234035', borderColor: '#315043', color: '#F1F7F3' }, error: { color: '{red.300}' } } } },
    button: { colorScheme: { light: { root: { success: cheio('green'), info: cheio('sky'), warn: cheio('orange'), danger: { background: '#B01E3C', borderColor: '#B01E3C', hoverBackground: '#B01E3C', hoverBorderColor: '#B01E3C' } }, text: { primary: { color: '{primary.700}' }, danger: { color: '#B01E3C' } }, outlined: { primary: { color: '{primary.700}' }, danger: { color: '#B01E3C', borderColor: '#B01E3C' } }, link: { color: '{primary.700}' } }, dark: { text: { danger: { color: '#FF9CAB' }, secondary: { color: '{surface.200}' } }, root: { danger: { background: '#FF9CAB', borderColor: '#FF9CAB', hoverBackground: '#FF9CAB', hoverBorderColor: '#FF9CAB' } }, outlined: { danger: { color: '#FF9CAB', borderColor: '#FF9CAB' }, secondary: { color: '{surface.200}' } } } } },
    tabs: { colorScheme: { light: { tab: { activeColor: '{primary.700}' } }, dark: { tab: { activeColor: '{primary.400}' } } } },
    stepper: { colorScheme: { light: { stepTitle: { activeColor: '{text.color}' }, stepNumber: { activeBackground: '{primary.color}', activeBorderColor: '{primary.color}', activeColor: '{primary.contrast.color}' } }, dark: { stepTitle: { activeColor: '{text.color}' }, stepNumber: { activeBackground: '{primary.color}', activeBorderColor: '{primary.color}', activeColor: '{primary.contrast.color}' } } } },
  },
  css: () => CSS,
});
