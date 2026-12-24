import Aura from '@primeng/themes/aura';
import { CustomPreset } from './custom-preset';

type Esquema = { primary: Record<'color' | 'contrastColor' | 'hoverColor' | 'activeColor', string> };

const primitivos = Aura.primitive as unknown as Record<string, Record<string, string>>;
const esquemas = CustomPreset.semantic!.colorScheme as unknown as { light: Esquema; dark: Esquema };

/** "{sky.700}" vira o hexadecimal da paleta */
function hex(valor: string): string {
  const referencia = /^\{(\w+)\.(\d+)\}$/.exec(valor);
  return referencia ? primitivos[referencia[1]][referencia[2]] : valor;
}

function luminancia(cor: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex(cor).slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contraste(a: string, b: string): number {
  const [claro, escuro] = [luminancia(a), luminancia(b)].sort((x, y) => y - x);
  return (claro + 0.05) / (escuro + 0.05);
}

describe('CustomPreset', () => {
  it.each(['color', 'hoverColor', 'activeColor'] as const)(
    'QA-95: primary.%s tem 4,5:1 como texto e como fundo de botão no claro',
    (estado) => {
      const { primary } = esquemas.light;
      // branco (cartões), zinc-100 (faixas) e sky-50 (destaque)
      for (const fundo of ['#ffffff', '{zinc.100}', '{sky.50}', primary.contrastColor]) {
        expect(contraste(primary[estado], fundo)).toBeGreaterThanOrEqual(4.5);
      }
    },
  );

  it('o tema escuro continua âmbar', () => {
    expect(esquemas.dark.primary.color).toBe('{amber.400}');
  });
});
