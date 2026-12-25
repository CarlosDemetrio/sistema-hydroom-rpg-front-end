import { TEMAS } from '.';

/* eslint-disable @typescript-eslint/no-explicit-any */
const luz = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contraste = (a: string, b: string) => {
  const [x, y] = [luz(a), luz(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
};

describe.each(TEMAS.map((t) => [t.nome, t] as const))('Tema %s', (_nome, tema) => {
  let preset: any;
  let hex: (ref: string, modo: 'light' | 'dark') => string;
  let app: (nome: string, modo: 'light' | 'dark') => string;

  beforeAll(async () => {
    preset = (await tema.carregar()).preset;
    const { colorScheme, primary } = preset.semantic;
    hex = (ref, modo) => {
      if (ref.startsWith('#')) return ref;
      if (ref === '{primary.color}') return hex(colorScheme[modo].primary.color, modo);
      const [, grupo, tom] = /\{(primary|surface)\.(\d+)\}/.exec(ref)!;
      return grupo === 'primary' ? primary[tom] : colorScheme[modo].surface[tom];
    };
    app = (nome, modo) => {
      const css: string = preset.css();
      const bloco = css.slice(css.indexOf(`${modo === 'light' ? ':root' : 'html.app-dark'} {`)).split('}')[0];
      return new RegExp(`${nome}:\\s*(#[0-9A-Fa-f]{6})`).exec(bloco)![1];
    };
  });

  it('a cor da barra do navegador é a da faixa', () => {
    expect([app('--app-faixa', 'light'), app('--app-faixa', 'dark')]).toEqual([tema.barra, tema.barra]);
  });

  it('o emblema com runa não depende da fonte do aparelho', () => {
    const titulo = /--app-fonte-titulo:([^;]+);/.exec(preset.css())?.[1] ?? '';
    expect(titulo.includes('Noto Sans Runic')).toBe(tema.id === 'runa');
  });

  it.each(['light', 'dark'] as const)('%s: texto a 4,5:1 na faixa, na ação, nas etiquetas e nas barras', (modo) => {
    const { primary } = preset.semantic.colorScheme[modo];
    const cartao = modo === 'light' ? '#FFFFFF' : preset.semantic.colorScheme.dark.surface[900];
    expect(contraste(app('--app-faixa', modo), app('--app-faixa-texto', modo))).toBeGreaterThanOrEqual(4.5);
    expect(contraste(app('--app-faixa', modo), app('--app-faixa-apoio', modo))).toBeGreaterThanOrEqual(4.5);
    expect(contraste(hex(primary.color, modo), hex(primary.contrastColor, modo))).toBeGreaterThanOrEqual(4.5);
    for (const sentido of ['secondary', 'warn', 'success', 'danger']) {
      const { background, color } = preset.components.tag.colorScheme[modo][sentido];
      expect(contraste(background, color)).toBeGreaterThanOrEqual(4.5);
    }
    for (const nome of ['--app-vida', '--app-essencia', '--app-perda']) {
      expect(contraste(app(nome, modo), cartao)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it.each(['light', 'dark'] as const)('%s: borda, foco e controle marcado passam de 3:1 no cartão e no fundo', (modo) => {
    const esquema = preset.semantic.colorScheme[modo];
    const fundos = [modo === 'light' ? '#FFFFFF' : esquema.surface[900], app('--app-fundo', modo)];
    const ligada = preset.components.toggleswitch.colorScheme[modo].root.checkedBackground;
    for (const cor of [esquema.formField.borderColor, esquema.foco.color, ligada]) {
      for (const fundo of fundos) expect(contraste(hex(cor, modo), fundo)).toBeGreaterThanOrEqual(3);
    }
  });

  it.each(['light', 'dark'] as const)('%s: o título de cada tipo de aviso passa de 4,5:1 no fundo dele', (modo) => {
    // fundos do app.html: 16% da cor do Aura sobre o cartão; o "info" é o apoio
    const esquema = preset.semantic.colorScheme[modo];
    const cartao = modo === 'light' ? '#FFFFFF' : esquema.surface[900];
    const misto = (cor: string) => '#' + [1, 3, 5].map((i) => Math.round(
      parseInt(cor.slice(i, i + 2), 16) * 0.16 + parseInt(cartao.slice(i, i + 2), 16) * 0.84,
    ).toString(16).padStart(2, '0')).join('');
    const AURA: Record<string, string> = {
      '{green.500}': '#22c55e', '{green.800}': '#166534', '{yellow.500}': '#eab308', '{red.300}': '#fca5a5', '{red.800}': '#991b1b',
    };
    const toast = preset.components.toast.colorScheme[modo];
    for (const [tipo, base] of [['success', '#22c55e'], ['warn', '#eab308'], ['error', '#ef4444']]) {
      const cor = toast[tipo]?.color ?? { success: '{green.500}', warn: '{yellow.500}' }[tipo];
      expect(contraste(AURA[cor] ?? cor, misto(base))).toBeGreaterThanOrEqual(4.5);
    }
    const apoio = esquema.surface[modo === 'light' ? 100 : 800];
    const texto = modo === 'light' ? esquema.surface[700] : '#FFFFFF';
    expect(contraste(texto, apoio)).toBeGreaterThanOrEqual(4.5);
  });

  /** `{red.700}`, `{surface.500}` ou a cor direta. */
  const cor = (ref: string, modo: 'light' | 'dark'): string => {
    const [, grupo, tom] = /^\{(\w+)\.(\d+)\}$/.exec(ref) ?? [];
    if (!grupo) return hex(ref, modo);
    return grupo === 'primary' || grupo === 'surface' ? hex(ref, modo) : preset.primitive[grupo][tom];
  };
  const fundosDa = (modo: 'light' | 'dark') => [
    modo === 'light' ? '#FFFFFF' : preset.semantic.colorScheme.dark.surface[900], app('--app-fundo', modo),
  ];

  it.each(['light', 'dark'] as const)('%s: o texto de aviso solto passa de 4,5:1 no cartão e no fundo', (modo) => {
    for (const sentido of ['info', 'success', 'warn', 'error', 'secondary']) {
      const aviso = preset.components.message.colorScheme[modo][sentido];
      for (const fundo of fundosDa(modo)) {
        for (const variante of ['simple', 'outlined']) {
          expect(contraste(cor(aviso[variante].color, modo), fundo), `${sentido} ${variante} em ${fundo}`)
            .toBeGreaterThanOrEqual(4.5);
        }
      }
    }
  });

  it.each(['light', 'dark'] as const)('%s: o campo com erro muda a borda para a cor de perigo, a 3:1', (modo) => {
    const campo = preset.semantic.colorScheme[modo].formField;
    expect(campo.invalidBorderColor).not.toBe(campo.borderColor);
    for (const fundo of fundosDa(modo)) {
      expect(contraste(cor(campo.invalidBorderColor, modo), fundo)).toBeGreaterThanOrEqual(3);
    }
  });
});
