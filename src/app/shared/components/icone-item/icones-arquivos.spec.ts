import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { ICONES_DISPONIVEIS } from './icones-disponiveis';

const pasta = join(process.cwd(), 'public/itens-icones');
const arquivos = (readdirSync(pasta, { recursive: true }) as string[]).filter((f) => f.endsWith('.svg'));
const conteudo = arquivos.map((f) => readFileSync(join(pasta, f), 'utf8'));

describe('arquivos dos ícones dos itens', () => {
  it('são os 156, os mesmos de ICONES_DISPONIVEIS', () => {
    expect(arquivos).toHaveLength(156);
    expect(arquivos.map((f) => f.slice(0, -4)).sort()).toEqual([...ICONES_DISPONIVEIS].sort());
  });

  it('só têm o desenho: sem script, link externo, on* ou fundo', () => {
    // Formato fechado: svg com viewBox e caminhos, cada um só com o traçado
    const limpo =
      /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 512 512">(<path d="[MmZzLlHhVvCcSsQqTtAaeE0-9 ,.+-]+"\/>)+<\/svg>\n$/;
    conteudo.forEach((svg, i) => {
      expect(svg, arquivos[i]).toMatch(limpo);
      expect(svg, arquivos[i]).not.toContain('M0 0h512v512H0z');
    });
  });

  it('somam menos de 300 kB', () => {
    expect(conteudo.reduce((soma, svg) => soma + new TextEncoder().encode(svg).length, 0)).toBeLessThan(300_000);
  });

  it('a licença acompanha e o _headers manda guardar', () => {
    const licenca = readFileSync(join(pasta, 'LICENCA-game-icons.txt'), 'utf8');
    for (const autor of new Set(arquivos.map((f) => f.split('/')[0]))) expect(licenca).toContain(`${autor}:`);
    expect(licenca).toContain('fundo removido e cor alterada');
    expect(readFileSync(join(process.cwd(), 'public/_headers'), 'utf8')).toContain(
      '/itens-icones/*\n  Cache-Control: public, max-age=2592000',
    );
  });
});
