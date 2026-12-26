import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const publica = join(process.cwd(), 'public/fontes');
const arquivos = readdirSync(publica).filter((f) => f.endsWith('.woff2'));
const fonte = (caminho: string) => readFileSync(join(process.cwd(), 'src/app', caminho), 'utf8');

describe('fontes guardadas por um ano', () => {
  it('o nome leva o começo do SHA-256 do conteúdo', () => {
    expect(arquivos.length).toBeGreaterThan(0);
    for (const arquivo of arquivos) {
      const marca = createHash('sha256').update(readFileSync(join(publica, arquivo))).digest('hex').slice(0, 8);
      expect(arquivo.split('.')[1], arquivo).toBe(marca);
    }
  });

  it('todo endereço citado nos temas e no dado existe', () => {
    const temas = ['escama', 'runa', 'animus'].flatMap((t) => fonte(`theme/temas/${t}.ts`).match(/\/fontes\/[^']+\.woff2/g)!);
    const dado = fonte('shared/components/dado/desenho-dados.ts').match(/(?<=(escama|runa|animus): ')[\w.-]+-normal\.\w{8}/g)!;
    expect(dado).toHaveLength(3);
    for (const endereco of [...temas, ...dado.map((n) => `/fontes/${n}.woff2`)]) {
      expect(existsSync(join(process.cwd(), 'public', endereco)), endereco).toBe(true);
    }
  });

  it('o _headers manda guardar', () => {
    const cabecalhos = readFileSync(join(process.cwd(), 'public/_headers'), 'utf8');
    expect(cabecalhos).toContain('/fontes/*.woff2\n  Cache-Control: public, max-age=31536000, immutable');
  });
});
