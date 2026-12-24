import { definePreset } from '@primeng/themes';
import Aura from '@primeng/themes/aura';

/**
 * Liga o PrimeNG aos papéis de cor do styles.css (--app-*). Nenhuma cor mora aqui,
 * fora a rampa de neutros, que o PrimeNG exige em hexadecimal.
 */
const papel = (nome: string) => `var(--app-${nome})`;

const texto = papel('texto');
const apagado = papel('apagado');
const cartao = papel('cartao');
const apoio = papel('apoio');
const linha = papel('linha');
const campoBorda = papel('campo-borda');
const perda = papel('perda');

const solto = { background: cartao, borderColor: linha, color: texto };
const itemDeLista = {
  focusBackground: apoio,
  color: texto,
  focusColor: texto,
  icon: { color: apagado, focusColor: texto },
};

/** Vale para claro e escuro: quem muda é a variável. */
const semantico = {
  primary: {
    color: papel('acao'),
    contrastColor: papel('sobre-acao'),
    hoverColor: papel('acao-hover'),
    activeColor: papel('acao-ativa'),
  },
  highlight: { background: apoio, focusBackground: linha, color: texto, focusColor: texto },
  mask: { background: papel('mascara'), color: '#ffffff' },
  text: { color: texto, hoverColor: texto, mutedColor: apagado, hoverMutedColor: texto },
  content: { background: cartao, hoverBackground: apoio, borderColor: linha, color: texto, hoverColor: texto },
  formField: {
    background: papel('campo'),
    disabledBackground: apoio,
    filledBackground: apoio,
    filledHoverBackground: apoio,
    filledFocusBackground: apoio,
    borderColor: campoBorda,
    hoverBorderColor: texto,
    focusBorderColor: texto,
    invalidBorderColor: perda,
    color: texto,
    disabledColor: apagado,
    placeholderColor: apagado,
    invalidPlaceholderColor: perda,
    floatLabelColor: apagado,
    floatLabelFocusColor: texto,
    floatLabelActiveColor: apagado,
    iconColor: apagado,
    shadow: 'none',
  },
  overlay: { select: solto, popover: solto, modal: solto },
  list: {
    option: {
      ...itemDeLista,
      selectedBackground: apoio,
      selectedFocusBackground: linha,
      selectedColor: texto,
      selectedFocusColor: texto,
    },
    optionGroup: { background: 'transparent', color: apagado },
  },
  navigation: {
    item: { ...itemDeLista, activeBackground: apoio, activeColor: texto, icon: { ...itemDeLista.icon, activeColor: texto } },
    submenuLabel: { background: 'transparent', color: apagado },
    submenuIcon: { color: apagado, focusColor: texto, activeColor: texto },
  },
};

const solido = (fundo: string, hover: string, cor: string) => ({
  background: fundo, hoverBackground: hover, activeBackground: hover,
  borderColor: fundo, hoverBorderColor: hover, activeBorderColor: hover,
  color: cor, hoverColor: cor, activeColor: cor,
  focusRing: { color: texto, shadow: 'none' },
});
const vazado = (cor: string, borda: string) => ({ hoverBackground: apoio, activeBackground: linha, borderColor: borda, color: cor });
const soTexto = (cor: string) => ({ hoverBackground: apoio, activeBackground: linha, color: cor });

const neutro = solido(apoio, linha, texto);

const botao = {
  root: {
    // Sem papel próprio: ficam neutros até cada tela seguir o PADROES-UI
    info: neutro, success: neutro, warn: neutro,
    primary: solido(papel('acao'), papel('acao-hover'), papel('sobre-acao')),
    secondary: neutro,
    danger: solido(papel('dano'), papel('dano-hover'), papel('sobre-dano')),
  },
  // Latão nunca é cor de texto: vazado e só texto usam a cor do texto
  outlined: {
    primary: vazado(texto, campoBorda), secondary: vazado(texto, campoBorda),
    info: vazado(texto, campoBorda), success: vazado(texto, campoBorda), warn: vazado(texto, campoBorda), danger: vazado(perda, perda) },
  text: {
    primary: soTexto(texto), secondary: soTexto(apagado),
    info: soTexto(texto), success: soTexto(texto), warn: soTexto(texto), danger: soTexto(perda) },
  link: { color: texto, hoverColor: texto, activeColor: texto },
};

const etiqueta = {
  primary: { background: apoio, color: texto },
  secondary: { background: apoio, color: texto },
  info: { background: apoio, color: texto },
  success: { background: papel('fundo-sucesso'), color: papel('sucesso') },
  warn: { background: papel('fundo-aviso'), color: papel('aviso') },
  danger: { background: papel('dano'), color: papel('sobre-dano') },
};

const contador = {
  primary: { background: texto, color: cartao },
  secondary: { background: apoio, color: texto },
  info: { background: apoio, color: texto },
  success: etiqueta.success,
  warn: etiqueta.warn,
  danger: etiqueta.danger,
};

const base = (fundo: string, cor: string) => ({
  background: fundo, borderColor: cor, color: cor, shadow: 'none',
  closeButton: { hoverBackground: apoio, focusRing: { color: texto, shadow: 'none' } },
});
const aviso = (fundo: string, cor: string) => ({ ...base(fundo, cor), detailColor: texto });
const mensagem = (fundo: string, cor: string) => ({
  ...base(fundo, cor), outlined: { color: cor, borderColor: cor }, simple: { color: cor },
});
const niveis = <T>(cria: (fundo: string, cor: string) => T) => ({
  info: cria(apoio, texto),
  secondary: cria(apoio, texto),
  success: cria(papel('fundo-sucesso'), papel('sucesso')),
  warn: cria(papel('fundo-aviso'), papel('aviso')),
  error: cria(papel('fundo-perda'), perda),
});

/** Marcado = cor do texto. Latão sobre branco daria 1,8:1. */
const marcado = {
  checkedBackground: texto, checkedHoverBackground: texto,
  checkedBorderColor: texto, checkedHoverBorderColor: texto, checkedFocusBorderColor: texto,
};
const chave = {
  root: {
    background: campoBorda, hoverBackground: apagado, disabledBackground: apoio,
    checkedBackground: texto, checkedHoverBackground: texto,
  },
  handle: {
    background: cartao, hoverBackground: cartao, checkedBackground: cartao, checkedHoverBackground: cartao,
    disabledBackground: apagado, color: apagado, hoverColor: texto, checkedColor: texto, checkedHoverColor: texto,
  },
};
const alternador = {
  root: {
    background: apoio, hoverBackground: apoio, checkedBackground: apoio, borderColor: apoio, checkedBorderColor: apoio,
    color: apagado, hoverColor: texto, checkedColor: texto,
  },
  content: { checkedBackground: cartao },
  icon: { color: apagado, hoverColor: texto, checkedColor: texto },
};
const alca = { handle: { content: { background: cartao } } };

const nosDois = <T>(esquema: T) => ({ colorScheme: { light: esquema, dark: esquema } });
const rampa = {
  latao: {
    50: '#FEF8E9', 100: '#FDEDC6', 200: '#FAD583', 300: '#F7C65A', 400: '#F4BD42', 500: '#F2B52C',
    600: '#CC9212', 700: '#8F6400', 800: '#6B4B00', 900: '#4A3400', 950: '#221508',
  },
  claro: {
    0: '#FFFFFF', 50: '#F8F5F5', 100: '#F0ECEC', 200: '#D6CFCF', 300: '#B9ACAE', 400: '#8A7A7D',
    500: '#665659', 600: '#4F4245', 700: '#3A2D30', 800: '#2C2023', 900: '#221719', 950: '#181314',
  },
  escuro: {
    0: '#FFFFFF', 50: '#F8F2F2', 100: '#E9DFE0', 200: '#D8CBCD', 300: '#C4B4B7', 400: '#A89699',
    500: '#8A777B', 600: '#6B595D', 700: '#483B3E', 800: '#3A2F31', 900: '#251D1F', 950: '#181314',
  },
};

export const CustomPreset = definePreset(Aura, {
  semantic: {
    primary: rampa.latao,
    transitionDuration: '0.2s',
    focusRing: { width: '2px', style: 'solid', color: texto, offset: '2px', shadow: 'none' },
    formField: { borderRadius: '8px' },
    content: { borderRadius: '10px' },
    overlay: {
      select: { borderRadius: '10px', shadow: papel('sombra-solta') },
      popover: { borderRadius: '10px', shadow: papel('sombra-solta') },
      modal: { borderRadius: '10px', shadow: papel('sombra-solta') },
      navigation: { shadow: papel('sombra-solta') },
    },
    colorScheme: {
      light: { surface: rampa.claro, ...semantico },
      dark: { surface: rampa.escuro, ...semantico },
    },
  },
  components: {
    button: { root: { label: { fontWeight: '600' } }, ...nosDois(botao) },
    badge: nosDois(contador),
    card: { root: { borderRadius: '10px', shadow: 'none' } },
    tag: { root: { borderRadius: '5px' }, ...nosDois(etiqueta) },
    message: nosDois(niveis(mensagem)),
    toast: nosDois(niveis(aviso)),
    tabs: {
      tab: { activeColor: texto, activeBorderColor: texto },
      activeBar: { background: texto, height: '3px' },
    },
    checkbox: { root: marcado, icon: { checkedColor: cartao, checkedHoverColor: cartao } },
    radiobutton: { root: marcado, icon: { checkedColor: cartao, checkedHoverColor: cartao } },
    toggleswitch: nosDois(chave),
    togglebutton: nosDois(alternador),
    slider: { track: { background: papel('trilho') }, range: { background: texto }, handle: { background: texto, hoverBackground: texto }, ...nosDois(alca) },
    progressspinner: nosDois({ root: { colorOne: texto, colorTwo: texto, colorThree: texto, colorFour: texto } }),
    progressbar: { root: { background: papel('trilho') }, value: { background: texto }, label: { color: cartao } },
    datatable: { headerCell: { color: apagado, hoverColor: texto, selectedColor: texto }, sortIcon: { color: apagado, hoverColor: texto } },
  },
});
