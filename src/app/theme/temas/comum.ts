import { definePreset } from '@openng/optimus-ui-themes';
import Aura from '@openng/optimus-ui-themes/aura';

/** O que os três temas repetem. Cada tema traz só as cores, o canto e as fontes. */
export interface CoresDoTema {
  primitive?: Record<string, unknown>;
  primary: Record<number, string>;
  claro: Esquema;
  escuro: Esquema;
  css: string;
}

interface Esquema {
  surface: Record<number, string>;
  primary: Record<string, string>;
  /** Vermelho de perigo do tema. */
  perigo: string;
  /** Borda de campo e chave desligada: 3:1 sobre o cartão e sobre o fundo. */
  borda: string;
  bordaAoPassar: string;
  /** Lupa e outros ícones de campo, quando o tom do Aura não se lê. */
  icone?: string;
  /**
   * Cor do foco e do controle marcado, quando a cor da ação é clara demais para se ver
   * sobre o cartão (3:1). Sem isto, é a própria cor da ação.
   */
  marca?: string;
}

const cheio = (cor: string) => {
  const fundo = `{${cor}.700}`;
  const emCima = `{${cor}.800}`;
  return {
    background: fundo, borderColor: fundo,
    hoverBackground: emCima, hoverBorderColor: emCima,
    activeBackground: emCima, activeBorderColor: emCima,
  };
};

const par = (background: string, color: string) => ({ background, color });

/**
 * Etiqueta e selo têm quatro cores, pelo sentido: neutro (papel, nível, categoria; "info" cai aqui),
 * pendente, positivo e negativo. Sem azul, e a cor da ação fica só na ação.
 * O neutro vem dos cinzas do tema; os outros três são os mesmos em todos.
 */
const porSentido = (neutro: [string, string], warn: [string, string], success: [string, string], danger: [string, string]) => ({
  secondary: par(...neutro), info: par(...neutro), warn: par(...warn), success: par(...success), danger: par(...danger),
});

/** Aviso "info" é neutro: texto comum (o fundo vem do app.html). */
const TOAST_INFO = { color: '{text.color}', borderColor: '{content.border.color}', closeButton: { hoverBackground: '{content.hover.background}', focusRing: { color: '{primary.color}' } } };

/** Trilho da chave desligada, com as mesmas cores da borda de campo. */
const chave = (background: string, hoverBackground: string) => ({ background, hoverBackground });

const ligada = (cor: string) => ({ checkedBackground: cor, checkedHoverBackground: cor });

/** Token nosso, por modo: o tipo do PrimeNG só conhece os dele. */
const foco = (color: string): object => ({ foco: { color } });

const RODA = { colorOne: '{primary.color}', colorTwo: '{primary.color}', colorThree: '{primary.color}', colorFour: '{primary.color}' };

const perigoCheio = (cor: string) => ({ background: cor, borderColor: cor, hoverBackground: cor, hoverBorderColor: cor });

const campo = ({ borda, bordaAoPassar, icone, perigo }: Esquema) => ({
  borderColor: borda, hoverBorderColor: bordaAoPassar, invalidBorderColor: perigo,
  ...(icone ? { iconColor: icone } : {}),
});

/** Texto de aviso sem caixa preenchida: fica direto no fundo da tela e precisa de 4,5:1 ali. */
const solto = (color: string) => ({ simple: { color }, outlined: { color, borderColor: color } });
const aviso = (color: string) => ({ color, ...solto(color) });

/** Chave, caixa e opção marcadas na cor de marca, com o sinal em branco. */
const marcado = (cor: string) => ({
  checkedBackground: cor, checkedBorderColor: cor, checkedHoverBackground: cor, checkedHoverBorderColor: cor,
});

const passoAtivo = {
  stepTitle: { activeColor: '{text.color}' },
  stepNumber: { activeBackground: '{primary.color}', activeBorderColor: '{primary.color}', activeColor: '{primary.contrast.color}' },
};

export function criarPreset({ primitive, primary, claro, escuro, css }: CoresDoTema) {
  const etiquetas = {
    light: porSentido([claro.surface[200], claro.surface[800]], ['#F7E0A8', '#5E3B00'], ['#BFE3CD', '#0F4030'], ['#F8D7DD', '#8E1530']),
    dark: porSentido([escuro.surface[700], escuro.surface[50]], ['#4A370B', '#F6D27A'], ['#1B5A41', '#C4F0D8'], ['#5A1B29', '#FFC2CB']),
  };
  const acao = '{primary.color}';
  // a marca escura é só do claro: no escuro, caixa e opção seguem a cor da ação, como no Aura
  const noEscuro = { root: marcado(acao), icon: { checkedColor: '{primary.contrast.color}', checkedHoverColor: '{primary.contrast.color}' } };
  const comMarca = claro.marca ? {
    checkbox: { colorScheme: { light: { root: marcado(claro.marca), icon: { checkedColor: '{surface.0}', checkedHoverColor: '{surface.0}' } }, dark: noEscuro } },
    radiobutton: { colorScheme: { light: { root: marcado(claro.marca), icon: { checkedColor: '{surface.0}', checkedHoverColor: '{surface.0}' } }, dark: noEscuro } },
  } : {};
  return definePreset(Aura, {
    ...(primitive ? { primitive } : {}),
    semantic: {
      primary,
      focusRing: { color: '{foco.color}' },
      colorScheme: {
        light: {
          surface: claro.surface, primary: claro.primary, ...foco(claro.marca ?? acao),
          formField: { ...campo(claro), ...(claro.marca ? { focusBorderColor: claro.marca } : {}) },
        },
        dark: { surface: escuro.surface, primary: escuro.primary, ...foco(acao), formField: campo(escuro) },
      },
    },
    components: {
      ...comMarca,
      toast: { colorScheme: {
        light: { info: TOAST_INFO, success: { color: '{green.800}' }, warn: { color: '#5E3B00' }, error: { color: '{red.800}' } },
        dark: { info: TOAST_INFO, error: { color: '{red.300}' } },
      } },
      toggleswitch: { colorScheme: {
        light: { root: { ...chave(claro.borda, claro.bordaAoPassar), ...ligada(claro.marca ?? acao) } },
        dark: { root: { ...chave(escuro.borda, escuro.bordaAoPassar), ...ligada(acao) }, handle: { background: '{surface.950}', hoverBackground: '{surface.950}' } },
      } },
      // a roda não pisca vermelho e azul: é uma cor só, a da ação
      progressspinner: { colorScheme: { light: { root: RODA }, dark: { root: RODA } } },
      badge: { root: { fontSize: '.875rem' }, colorScheme: etiquetas },
      tag: { colorScheme: etiquetas },
      steps: { colorScheme: {
        light: { itemLabel: { activeColor: '{primary.700}' }, ...(claro.marca ? { itemNumber: { activeColor: claro.marca } } : {}) },
        dark: { itemLabel: { activeColor: '{primary.400}' }, itemNumber: { activeColor: acao } },
      } },
      message: { colorScheme: {
        light: {
          info: { background: claro.surface[100], borderColor: claro.surface[200], color: claro.surface[800], ...solto(claro.surface[700]) },
          success: solto('{green.800}'), warn: aviso('{yellow.800}'), error: aviso('{red.700}'), secondary: solto(claro.surface[600]),
        },
        dark: {
          info: { background: escuro.surface[800], borderColor: escuro.surface[700], color: escuro.surface[50], ...solto(escuro.surface[200]) },
          success: solto('{green.400}'), warn: solto('{yellow.400}'), error: aviso('{red.300}'), secondary: solto(escuro.surface[300]),
        },
      } },
      button: { colorScheme: {
        light: {
          root: {
            success: cheio('green'), info: cheio('sky'), warn: cheio('orange'), danger: perigoCheio(claro.perigo),
            ...(claro.marca ? { primary: { focusRing: { color: claro.marca } } } : {}),
          },
          text: { primary: { color: '{primary.700}' }, danger: { color: claro.perigo } },
          outlined: { primary: { color: '{primary.700}' }, danger: { color: claro.perigo, borderColor: claro.perigo } },
          link: { color: '{primary.700}' },
        },
        dark: {
          text: { danger: { color: escuro.perigo }, secondary: { color: '{surface.200}' } },
          root: { danger: perigoCheio(escuro.perigo) },
          outlined: { danger: { color: escuro.perigo, borderColor: escuro.perigo }, secondary: { color: '{surface.200}' } },
        },
      } },
      tabs: { colorScheme: { light: { tab: { activeColor: '{primary.700}' } }, dark: { tab: { activeColor: '{primary.400}' } } } },
      stepper: { colorScheme: { light: passoAtivo, dark: passoAtivo } },
    },
    css: () => css,
  });
}
