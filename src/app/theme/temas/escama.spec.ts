import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { TEMA_PADRAO } from '.';

/* eslint-disable @typescript-eslint/no-explicit-any */
const preset = TEMA_PADRAO.preset as any;
const css: string = preset.css();
const cor = (bloco: string, nome: string) => {
  const corpo = css.slice(css.indexOf(`${bloco} {`)).split('}')[0];
  return new RegExp(`${nome}:\\s*(#[0-9A-Fa-f]{6})`).exec(corpo)![1];
};
const luz = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contraste = (a: string, b: string) => {
  const [x, y] = [luz(a), luz(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
};

describe('Tema Escama', () => {
  it('é o padrão e traz as próprias fontes e cores, claro e escuro', () => {
    expect(TEMA_PADRAO.id).toBe('escama');
    expect(css).toContain("font-family: 'Almendra'");
    expect(css).toContain("--app-fonte: 'Source Sans 3'");
    expect(css).toContain('html.app-dark');
    for (const arquivo of css.match(/\/fontes\/[^']+/g)!) {
      expect(() => readFileSync(resolve(process.cwd(), 'public' + arquivo))).not.toThrow();
    }
  });

  it('o texto passa de 4,5:1 na ação, na faixa e no apoio', () => {
    const { light, dark } = preset.semantic.colorScheme;
    expect(contraste(preset.semantic.primary[500], '#FFFFFF')).toBeGreaterThanOrEqual(4.5);
    expect(contraste(preset.semantic.primary[400], preset.semantic.primary[950])).toBeGreaterThanOrEqual(4.5);
    expect(contraste(light.surface[500], light.surface[0])).toBeGreaterThanOrEqual(4.5);
    expect(contraste(light.surface[500], light.surface[100])).toBeGreaterThanOrEqual(4.5);
    expect(contraste(dark.surface[400], dark.surface[900])).toBeGreaterThanOrEqual(4.5);
    for (const bloco of [':root', 'html.app-dark']) {
      expect(contraste(cor(bloco, '--app-faixa'), cor(bloco, '--app-faixa-apoio'))).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('etiqueta e selo: mesma cor por sentido, texto a 4,5:1 nos dois modos, e "info" é o neutro', () => {
    const { tag, badge } = preset.components;
    for (const esquema of ['light', 'dark']) {
      const modo = tag.colorScheme[esquema];
      expect(modo.info).toEqual(modo.secondary);
      // primary e contrast ficam com o Aura; as cinco da paleta valem igual para etiqueta e selo
      for (const sentido of ['secondary', 'info', 'warn', 'success', 'danger']) {
        expect(badge.colorScheme[esquema][sentido]).toEqual(modo[sentido]);
        expect(contraste(modo[sentido].background, modo[sentido].color)).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it('perigo só em texto e aviso "info" se leem nos dois modos', () => {
    const { button, message } = preset.components;
    const { light, dark } = preset.semantic.colorScheme;
    for (const fundo of [light.surface[0], light.surface[100]]) {
      expect(contraste(button.colorScheme.light.text.danger.color, fundo)).toBeGreaterThanOrEqual(4.5);
    }
    expect(contraste(button.colorScheme.dark.text.danger.color, dark.surface[900])).toBeGreaterThanOrEqual(4.5);
    for (const modo of ['light', 'dark']) {
      const { background, color } = message.colorScheme[modo].info;
      expect(contraste(background, color)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('borda de campo e chave desligada passam de 3:1; lupa, aviso e botão secundário se leem', () => {
    const { light, dark } = preset.semantic.colorScheme;
    const { toast, toggleswitch, button } = preset.components;
    for (const fundo of [light.surface[0], light.surface[100]]) {
      expect(contraste(light.formField.borderColor, fundo)).toBeGreaterThanOrEqual(3);
      expect(contraste(toggleswitch.colorScheme.light.root.background, fundo)).toBeGreaterThanOrEqual(3);
    }
    for (const fundo of [dark.surface[900], dark.surface[950]]) {
      expect(contraste(dark.formField.borderColor, fundo)).toBeGreaterThanOrEqual(3);
      expect(contraste(toggleswitch.colorScheme.dark.root.background, fundo)).toBeGreaterThanOrEqual(3);
    }
    expect(toggleswitch.colorScheme.dark.handle.background).toBe('{surface.950}');
    expect(contraste(light.formField.iconColor, light.surface[0])).toBeGreaterThanOrEqual(4.5);
    expect(contraste(toast.colorScheme.light.warn.color, light.surface[0])).toBeGreaterThanOrEqual(4.5);
    for (const modo of ['light', 'dark']) {
      expect(toast.colorScheme[modo].info.color).toBe('{text.color}');
    }
    for (const variante of ['outlined', 'text']) {
      const tom = /surface\.(\d+)/.exec(button.colorScheme.dark[variante].secondary.color)![1];
      expect(contraste(dark.surface[tom], dark.surface[700])).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('a roda de carregando é de uma cor só', () => {
    for (const modo of ['light', 'dark']) {
      expect(new Set(Object.values(preset.components.progressspinner.colorScheme[modo].root))).toEqual(new Set(['{primary.color}']));
    }
  });

  it('a raiz é de 16 px e o styles.css não repete cor do tema', () => {
    const styles = readFileSync(resolve(process.cwd(), 'src/styles.css'), 'utf8');
    expect(styles).toContain('font-size: 16px;');
    expect(styles).not.toContain('@font-face');
    expect(styles).not.toMatch(/--app-(fundo|vida|essencia|perda):/);
  });
});
