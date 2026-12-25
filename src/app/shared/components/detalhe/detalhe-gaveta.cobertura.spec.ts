/** Quem mostra o detalhe tem de avisar quando edita, senão o painel ao lado fica velho. */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const raiz = join(process.cwd(), 'src/app');

describe('app-detalhe-gaveta nas telas', () => {
  it('toda tela com o detalhe liga [editando] ao diálogo de edição', () => {
    const telas = (readdirSync(raiz, { recursive: true }) as string[])
      .filter((f) => f.endsWith('.component.ts'))
      .flatMap((f) => readFileSync(join(raiz, f), 'utf8').match(/<app-detalhe-gaveta[\s\S]*?\/>/g) ?? []);
    expect(telas.length).toBe(22);
    for (const tela of telas) expect(tela).toMatch(/\[editando\]="(drawer|dialog)Visible\(\)"/);
  });
});
