/** Quem mostra o detalhe tem de avisar quando edita, senão o painel ao lado fica velho. */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const raiz = join(process.cwd(), 'src/app');

describe('app-detalhe-gaveta nas telas', () => {
  it('toda tela com o detalhe liga [editando] ao diálogo de edição', () => {
    const telas = (readdirSync(raiz, { recursive: true }) as string[])
      .filter((f) => f.endsWith('.component.ts'))
      .flatMap((f) => readFileSync(join(raiz, f), 'utf8').match(/<app-detalhe-gaveta[\s\S]*?\/>/g) ?? []);
    // Fora das configurações é só leitura, por cima do que está aberto: não há edição a avisar
    const [soLeitura, comEdicao] = [true, false].map((s) => telas.filter((t) => t.includes('[sobreposta]="true"') === s));
    expect(comEdicao.length).toBe(24);
    for (const tela of comEdicao) expect(tela).toMatch(/\[editando\]="(drawer|dialog)Visible\(\)"/);
    expect(soLeitura.length).toBe(3);
    for (const tela of soLeitura) expect(tela).not.toContain('podeEditar');
  });
});
