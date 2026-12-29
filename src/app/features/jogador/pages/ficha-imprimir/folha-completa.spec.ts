import { OrigemValor } from '@core/models/ficha.model';
import { Parte } from '@core/services/regras/partes-jogo.service';
import { completar, completarEmBranco, formulaNoPapel } from './folha-completa';
import { MODELO } from './ficha-em-branco';
import { Leituras, montarFolha } from './folha';

const o = (origem: OrigemValor['origem'], nome: string, valor: number): OrigemValor =>
  ({ origem, nome, valor, insolitus: false, formula: origem === 'FORMULA' ? 'FOR * 2' : null, atributos: null });

const leituras = () => ({
  ficha: { nome: 'Brisa', jogadorId: 1, jogoId: 1 },
  aparencia: {}, tipos: [{ id: 7, tipoAptidaoNome: 'Físicas' }], configs: [], vantagens: [], habilidades: [], titulos: [], anotacoes: [], prospeccao: [],
  carteira: { moedas: [] }, inventario: { equipados: [], inventario: [], pesoTotal: 0, capacidadeCarga: 0 },
  atributos: [
    { atributoConfigId: 1, atributoNome: 'Força', atributoAbreviacao: 'FOR', base: 10, nivel: 4, outros: 5, total: 20, impeto: 2 },
    { atributoConfigId: 2, atributoNome: 'Vigor', atributoAbreviacao: 'VIG', base: 6, nivel: 0, outros: 0, total: 9, impeto: null },
  ],
  aptidoes: [{ aptidaoConfigId: 7, aptidaoNome: 'Escalar', base: 3, sorte: 2, classe: 1, total: 9 }],
  bonus: [{ nome: 'Defesa', formulaBase: 'VIG * 2' }],
  membros: [{ id: 1, porcentagemVida: 0.75 }],
  estado: { condicoes: [], membros: [{ membroCorpoConfigId: 1, nome: 'Cabeça', vida: 24 }] },
  resumo: {
    nivel: 9, xp: 0, vidaTotal: 28, essenciaTotal: 0, ameacaTotal: 0, bonusTotais: { Defesa: 12, Esquiva: -3 },
    origens: {
      atributos: [{ configId: 1, nome: 'Força', total: 20, origens: [
        o('PONTOS', 'Pontos', 10), o('NIVEL', 'Nível', 4), o('RACA', 'Anão', 2), o('VANTAGEM', 'Forte', 1), o('ITEM', 'Luva', 3),
        o('ITEM', 'Anel', 1), o('AJUSTE', 'Bênção', 2), o('CONDICAO', 'Fraco', -4), o('GLORIA', 'Feito', 1),
      ] }],
      bonus: [{ nome: 'Defesa', total: 12, origens: [o('FORMULA', 'Fórmula', 5), o('CLASSE', 'Guerreiro', 4), o('GLORIA', 'Glória', 2), o('OUTROS', 'Outros', 1)] }],
      vida: { total: 28, origens: [
        o('FORMULA', 'Vigor', 9), o('NIVEL', 'Nível', 9), o('OUTROS', 'Renascimentos', 5), o('OUTROS', 'Ascensões', 2), o('OUTROS', 'Outros', 3),
      ] },
      essencia: { total: 0, origens: [o('FORMULA', '(Vigor + Sabedoria) / 2', 4), o('CONDICAO', 'Exausto', -9), o('OUTROS', 'Mínimo zero', 5)] },
    },
  },
}) as unknown as Leituras;

const tudo = () => true;
const sem = (...partes: string[]) => (p: Parte) => !partes.includes(p);
const montar = (ligada: (p: Parte) => boolean = tudo, l = leituras()) => completar(l, montarFolha(l, 'Mesa', ligada), ligada);
const numero = (v: string) => (v === '—' ? 0 : Number(v.replace('−', '-')));
const soma = (valores: string[]) => valores.reduce((s, v) => s + numero(v), 0);

describe('(FE-249) a conta da folha completa', () => {
  it('atributo: cada origem na sua casa, zero com traço e o que não tem casa em Outros', () => {
    const { rotulos, grupos } = montar().atributos;
    expect(rotulos).toEqual(['Pontos', 'Nível', 'Raça', 'Vantagem', 'Equipamento', 'Ajuste do Mestre', 'Condição', 'Outros']);
    expect(grupos[0][0].valores).toEqual(['10', '+4', '+2', '+1', '+4', '+2', '−4', '+1']);
  });

  it('sem as origens do servidor, a conta ainda fecha com o total', () => {
    expect(montar().atributos.grupos[0][1].valores).toEqual(['—', '—', '—', '—', '—', '—', '—', '+9']);
  });

  it.each([['tudo ligado', tudo], ['sem glória nem condição', sem('RENASCIMENTO', 'CONDICOES')]])('toda linha soma o total: %s', (_, ligada) => {
    const c = montar(ligada);
    for (const a of c.atributos.grupos.flat()) expect(soma(a.valores), a.nome).toBe(numero(a.total));
    for (const b of [...c.bonus.linhas, ...c.aptidoes[0].linhas]) expect(soma(b.valores), b.nome).toBe(numero(b.total));
    for (const m of c.medidas) expect(soma(m.parcelas.map((p) => p.valor)), m.nome).toBe(numero(m.total));
  });

  it('bônus: a fórmula do jogo e as casas do bônus', () => {
    const { rotulos, linhas } = montar().bonus;
    expect(rotulos).toEqual(['Fórmula', 'Classe', 'Vantagem', 'Equipamento', 'Glória', 'Ajuste do Mestre', 'Condição', 'Outros']);
    expect(linhas[0]).toEqual({ nome: 'Defesa', formula: 'VIG × 2', total: '+12', valores: ['5', '+4', '—', '—', '+2', '—', '—', '+1'] });
  });

  it('vida: o atributo por extenso, e renascimento junto com ascensão', () => {
    const vida = montar().medidas[0].parcelas;
    expect(vida[0]).toEqual({ rotulo: 'Vigor', valor: '9' });
    expect(vida.find((p) => p.rotulo === 'Renascimentos')?.valor).toBe('+7');
  });

  it('vida e essência: parcela zero, que o servidor não manda, ainda diz de que atributo vem', () => {
    const l = leituras();
    Object.assign(l, { regras: { atributoVidaId: 2, atributoEssenciaId: 1 } });
    l.resumo.origens = undefined;
    const [vida, essencia] = montar(tudo, l).medidas;
    expect(vida.parcelas[0]).toEqual({ rotulo: 'Vigor', valor: '—' });
    expect(essencia.parcelas[0]).toEqual({ rotulo: '(Vigor + Força) / 2', valor: '—' });
  });

  it('aptidão: pontos, sorte, classe e outros', () => {
    expect(montar().aptidoes).toEqual([{ tipo: 'Físicas', linhas: [{ nome: 'Escalar', valores: ['3', '+2', '+1', '+3'], total: '9' }] }]);
  });

  it('parte do corpo: a porcentagem e a vida a mais que só ela tem', () => {
    expect(montar().partes).toEqual([{ nome: 'Cabeça', porcentagem: '75% +3', vida: '24' }]);
  });

  it('o que o jogo desligou não tem casa', () => {
    const c = montar(sem('RENASCIMENTO', 'CONDICOES', 'ESSENCIA', 'DANO_MEMBRO', 'APTIDOES'));
    expect(c.bonus.rotulos).not.toContain('Glória');
    expect(c.atributos.rotulos).not.toContain('Condição');
    expect(c.medidas.map((m) => m.nome)).toEqual(['Vida']);
    expect(c.medidas[0].parcelas.map((p) => p.rotulo)).not.toContain('Renascimentos');
    expect([c.partes, c.aptidoes]).toEqual([[], []]);
  });

  it('muitos atributos: filas de até sete, do mesmo tamanho', () => {
    const muitos = { ...MODELO, atributos: Array.from({ length: 10 }, (_, i) => ({ nome: `A${i}`, sigla: `S${i}` })) };
    expect(completarEmBranco(muitos, tudo).atributos.grupos.map((g) => g.length)).toEqual([5, 5]);
  });

  it('fórmula do papel usa os sinais de quem joga', () => {
    expect(formulaNoPapel('total * 8')).toBe('total × 8');
    expect(formulaNoPapel('min(total / 20, 3)')).toBe('total / 20, até 3');
    expect(formulaNoPapel('')).toBeUndefined();
  });
});
