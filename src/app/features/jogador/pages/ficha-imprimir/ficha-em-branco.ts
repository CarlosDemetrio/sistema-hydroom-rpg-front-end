import { AptidaoConfig } from '@core/models/aptidao-config.model';
import { AtributoConfig } from '@core/models/atributo-config.model';
import { BonusConfig, MembroCorpoConfig } from '@core/models/config.models';
import { PosicaoNoCorpo } from '@core/models/ficha.model';
import { MoedaConfig } from '@core/models/moeda-config.model';
import { Parte, RegrasDoJogo } from '@core/services/regras/partes-jogo.service';

/** Os nomes que a ficha vazia traz impressos. Valor nenhum: quem preenche é a caneta. */
export interface FichaEmBranco {
  atributos: { nome: string; sigla: string; impeto?: string | null }[];
  /** `formula` sai nas duas folhas; `conta`, só na Completa */
  bonus: { nome: string; formula?: string | null; conta?: string | null }[];
  partesDoCorpo: { nome: string; posicao?: PosicaoNoCorpo; porcentagem?: number }[];
  /** Os atributos que dão vida e essência, por extenso */
  daVida?: string;
  daEssencia?: string;
  moedas: string[];
  /** Com nome impresso, por tipo; nulo, o jogo não usa aptidões */
  aptidoes: { tipo: string; nomes: string[] }[] | null;
  /** Linhas sem nome depois delas, para as inventadas */
  aptidoesLivres: number;
  comEssencia: boolean;
  comHabilidades: boolean;
  comPeso: boolean;
}

/** Como o servidor escreve a origem da essência */
export function contaDaEssencia(vida: string, essencia: string): string {
  return `(${vida} + ${essencia}) / 2`;
}

/** O sistema padrão, o mesmo com que um jogo novo nasce */
export const MODELO: FichaEmBranco = {
  atributos: [
    { nome: 'Força', sigla: 'FOR', impeto: 'total * 8' },
    { nome: 'Agilidade', sigla: 'AGI', impeto: 'total / 3' },
    { nome: 'Vigor', sigla: 'VIG', impeto: 'total / 10' },
    { nome: 'Sabedoria', sigla: 'SAB', impeto: 'total / 10' },
    { nome: 'Intuição', sigla: 'INTU', impeto: 'min(total / 20, 3)' },
    { nome: 'Inteligência', sigla: 'INT', impeto: 'total / 20' },
    { nome: 'Astúcia', sigla: 'AST', impeto: 'total / 10' },
  ],
  bonus: [
    { nome: 'B.B.A', conta: '(FOR + AGI) / 3' },
    { nome: 'B.B.M', conta: '(SAB + INT) / 3' },
    { nome: 'Defesa', conta: 'VIG / 5' },
    { nome: 'Esquiva', conta: 'AGI / 5' },
    { nome: 'Iniciativa', conta: 'INTU / 5' },
    { nome: 'Percepção', conta: 'INTU / 3' },
    { nome: 'Raciocínio', conta: 'INT / 3' },
    { nome: 'Bloqueio', conta: 'VIG / 3' },
    { nome: 'Reflexo', conta: 'AGI / 3' },
  ],
  partesDoCorpo: [
    { nome: 'Cabeça', posicao: 'CABECA', porcentagem: 0.75 },
    { nome: 'Tronco', posicao: 'TRONCO', porcentagem: 0.35 },
    { nome: 'Braço direito', posicao: 'BRACO_DIREITO', porcentagem: 0.1 },
    { nome: 'Braço esquerdo', posicao: 'BRACO_ESQUERDO', porcentagem: 0.1 },
    { nome: 'Perna direita', posicao: 'PERNA_DIREITA', porcentagem: 0.1 },
    { nome: 'Perna esquerda', posicao: 'PERNA_ESQUERDA', porcentagem: 0.1 },
    { nome: 'Sangue', posicao: 'FORA', porcentagem: 1 },
  ],
  moedas: ['Bronze', 'Prata', 'Ouro', 'Joia'],
  aptidoes: [
    {
      tipo: 'Físicas',
      nomes: [
        'Acrobacia', 'Guarda', 'Aparar', 'Atletismo', 'Resvalar', 'Resistência', 'Perseguição', 'Natação', 'Furtividade',
        'Prestidigitação', 'Conduzir', 'Arte da Fuga',
      ],
    },
    {
      tipo: 'Mentais',
      nomes: [
        'Idiomas', 'Observação', 'Falsificar', 'Prontidão', 'Auto Controle', 'Sentir Motivação', 'Sobrevivência', 'Investigar',
        'Blefar', 'Atuação', 'Diplomacia', 'Operação de Mecanismos',
      ],
    },
  ],
  aptidoesLivres: 6,
  comEssencia: true,
  comHabilidades: true,
  comPeso: true,
  daVida: 'Vigor',
  daEssencia: contaDaEssencia('Vigor', 'Sabedoria'),
};

export interface ConfigDoJogo {
  atributos: AtributoConfig[];
  bonus: BonusConfig[];
  membros: MembroCorpoConfig[];
  aptidoes: AptidaoConfig[];
  moedas: MoedaConfig[];
}

/** Os nomes que o jogo cadastrou, na ordem dele; parte desligada não aparece. */
export function emBrancoDoJogo(
  c: ConfigDoJogo,
  ligada: (parte: Parte) => boolean,
  regras: Pick<RegrasDoJogo, 'atributoVidaId' | 'atributoEssenciaId'> = {},
): FichaEmBranco {
  const nomeDo = (id: number | null | undefined) => c.atributos.find((a) => a.id === id)?.nome;
  const vida = nomeDo(regras.atributoVidaId);
  const essencia = nomeDo(regras.atributoEssenciaId);
  const naOrdem = <T extends { ordemExibicao: number }>(lista: T[]) => [...lista].sort((a, b) => a.ordemExibicao - b.ordemExibicao);
  const porTipo = new Map<string, string[]>();
  // Na ordem em que o servidor manda, que já é por tipo
  for (const a of c.aptidoes) porTipo.set(a.tipoAptidaoNome, [...(porTipo.get(a.tipoAptidaoNome) ?? []), a.nome]);
  return {
    atributos: naOrdem(c.atributos).map((a) => ({ nome: a.nome, sigla: a.abreviacao, impeto: a.formulaImpeto })),
    bonus: naOrdem(c.bonus).map((b) => ({ nome: b.nome, formula: b.formulaBase, conta: b.formulaBase })),
    partesDoCorpo: ligada('DANO_MEMBRO') ? naOrdem(c.membros).map((m) => ({ nome: m.nome, posicao: m.posicao, porcentagem: m.porcentagemVida })) : [],
    moedas: naOrdem(c.moedas).map((m) => m.nome),
    aptidoes: ligada('APTIDOES') ? [...porTipo].map(([tipo, nomes]) => ({ tipo, nomes })) : null,
    // Jogo que usa aptidões e ainda não cadastrou nenhuma: tudo para escrever
    aptidoesLivres: porTipo.size ? 0 : 30,
    comEssencia: ligada('ESSENCIA'),
    comHabilidades: ligada('HABILIDADES'),
    comPeso: ligada('PESO_CARGA'),
    daVida: vida,
    daEssencia: vida && essencia ? contaDaEssencia(vida, essencia) : undefined,
  };
}
