/** Papel é sempre claro: no tema escuro valem as cores do par claro dele. */
const DO_TEMA: Record<string, string> = {
  '--papel-texto': '--p-text-color',
  '--papel-apoio': '--p-text-muted-color',
  '--papel-linha': '--p-content-border-color',
  '--papel-faixa': '--app-faixa',
  '--papel-faixa-texto': '--app-faixa-texto',
  '--papel-faixa-apoio': '--app-faixa-apoio',
  '--papel-traco': '--app-traco',
  '--papel-emblema': '--app-emblema',
  '--papel-emblema-texto': '--app-faixa-texto',
  '--papel-vida': '--app-vida',
  '--papel-essencia': '--app-essencia',
  // Os desenhos do tema leem este direto
  '--app-ornamento': '--app-ornamento',
};

const PRETO_NO_BRANCO: Record<string, string> = {
  '--papel-texto': '#000',
  '--papel-apoio': '#333',
  '--papel-linha': '#999',
  '--papel-faixa': '#fff',
  '--papel-faixa-texto': '#000',
  '--papel-faixa-apoio': '#333',
  '--papel-traco': '#fff',
  '--papel-emblema': '#fff',
  '--papel-emblema-texto': '#000',
  '--papel-vida': '#000',
  '--papel-essencia': '#000',
  '--papel-contorno': '#000',
};

export function coresDoPapel(tinta: boolean): Record<string, string> {
  if (tinta) return PRETO_NO_BRANCO;
  const raiz = document.documentElement;
  const escuro = raiz.classList.contains('app-dark');
  // Tira e devolve no mesmo passo: o navegador não chega a pintar a tela clara
  raiz.classList.remove('app-dark');
  try {
    const estilo = getComputedStyle(raiz);
    const cores = Object.entries(DO_TEMA).map(([papel, tema]) => [papel, estilo.getPropertyValue(tema).trim()]);
    return { ...Object.fromEntries(cores), '--papel-contorno': 'transparent' };
  } finally {
    raiz.classList.toggle('app-dark', escuro);
  }
}
