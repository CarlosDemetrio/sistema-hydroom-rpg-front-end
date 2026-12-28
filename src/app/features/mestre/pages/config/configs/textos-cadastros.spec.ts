/** Textos dos cadastros (ONDE-EDITA C13, I9, I10). */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { AJUDA } from '@shared/ajuda/ajuda.textos';

const app = resolve(__dirname, '../../../../../..');

describe('Textos dos cadastros', () => {
  it('"Requer duas mãos" diz que só informa', () => {
    expect(AJUDA['config.tipoItem.duasMaos'].texto).toContain('Só informa: não impede equipar');
    const tipos = readFileSync(resolve(app, 'app/features/mestre/pages/config/configs/tipos-item-config/tipos-item-config.component.ts'), 'utf8');
    expect(tipos).toContain('chave="config.tipoItem.duasMaos"');
  });

  it('a ajuda de Vantagens diz quando o jogador ainda desfaz', () => {
    const textos = Object.values(AJUDA).map((a) => a.texto).join(' ');
    expect(textos).not.toContain('Depois de comprada, o jogador não desfaz');
    expect(textos).toContain('Depois de finalizar, só o Mestre desfaz');
  });

  it('o número da página das listas tem 14 px', () => {
    expect(readFileSync(resolve(app, 'styles.css'), 'utf8')).toMatch(/\.p-paginator-page[^{]*\{[^}]*font-size:\s*14px/);
  });
});
