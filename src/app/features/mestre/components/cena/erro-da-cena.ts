export const erroDaCena = (falha: unknown): string =>
  (falha as { error?: { message?: string } })?.error?.message ?? 'Não foi possível salvar. Confira a conexão e tente de novo.';

export const semAcento = (texto: string) => texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
