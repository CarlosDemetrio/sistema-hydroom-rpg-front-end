import { CustomPreset } from './custom-preset';

type Botao = Record<string, Record<string, Record<string, string>>>;
const botao = (CustomPreset.components as never as { button: { colorScheme: { light: Botao } } }).button.colorScheme.light;

describe('CustomPreset', () => {
  it('aponta para os papéis de cor, sem cor própria fora a rampa de neutros', () => {
    const esquema = CustomPreset.semantic!.colorScheme as never as Record<'light' | 'dark', { primary: Record<string, string> }>;
    for (const tema of ['light', 'dark'] as const) {
      expect(esquema[tema].primary['color']).toBe('var(--app-acao)');
      expect(esquema[tema].primary['contrastColor']).toBe('var(--app-sobre-acao)');
    }
  });

  it('botão vazado, só texto e link nunca usam o latão', () => {
    expect(botao['outlined']['primary']['color']).toBe('var(--app-texto)');
    expect(botao['text']['primary']['color']).toBe('var(--app-texto)');
    expect(botao['link']['color'] as unknown).toBe('var(--app-texto)');
  });

  it('excluir usa a cor de dano', () => {
    expect(botao['root']['danger']['background']).toBe('var(--app-dano)');
  });
});
