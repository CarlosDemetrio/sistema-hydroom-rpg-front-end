import { AptidaoConfig } from '@core/models/aptidao-config.model';
import { AtributoConfig } from '@core/models/atributo-config.model';
import { BonusConfig, MembroCorpoConfig } from '@core/models/config.models';
import { PosicaoNoCorpo } from '@core/models/ficha.model';
import { MoedaConfig } from '@core/models/moeda-config.model';
import { Parte } from '@core/services/regras/partes-jogo.service';

/** Os nomes que a ficha vazia traz impressos. Valor nenhum: quem preenche é a caneta. */
export interface FichaEmBranco {
  atributos: { nome: string; sigla: string }[];
  bonus: { nome: string; formula?: string | null }[];
  partesDoCorpo: { nome: string; posicao?: PosicaoNoCorpo }[];
  moedas: string[];
  /** Com nome impresso, por tipo; nulo, o jogo não usa aptidões */
  aptidoes: { tipo: string; nomes: string[] }[] | null;
  /** Linhas sem nome depois delas, para as inventadas */
  aptidoesLivres: number;
  comEssencia: boolean;
  comHabilidades: boolean;
  comPeso: boolean;
}

/** O sistema padrão, o mesmo com que um jogo novo nasce */
export const MODELO: FichaEmBranco = {
  atributos: [
    { nome: 'Força', sigla: 'FOR' },
    { nome: 'Agilidade', sigla: 'AGI' },
    { nome: 'Vigor', sigla: 'VIG' },
    { nome: 'Sabedoria', sigla: 'SAB' },
    { nome: 'Intuição', sigla: 'INTU' },
    { nome: 'Inteligência', sigla: 'INT' },
    { nome: 'Astúcia', sigla: 'AST' },
  ],
  bonus: ['B.B.A', 'B.B.M', 'Defesa', 'Esquiva', 'Iniciativa', 'Percepção', 'Raciocínio', 'Bloqueio', 'Reflexo'].map((nome) => ({ nome })),
  partesDoCorpo: [
    { nome: 'Cabeça', posicao: 'CABECA' },
    { nome: 'Tronco', posicao: 'TRONCO' },
    { nome: 'Braço direito', posicao: 'BRACO_DIREITO' },
    { nome: 'Braço esquerdo', posicao: 'BRACO_ESQUERDO' },
    { nome: 'Perna direita', posicao: 'PERNA_DIREITA' },
    { nome: 'Perna esquerda', posicao: 'PERNA_ESQUERDA' },
    { nome: 'Sangue', posicao: 'FORA' },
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
};

export interface ConfigDoJogo {
  atributos: AtributoConfig[];
  bonus: BonusConfig[];
  membros: MembroCorpoConfig[];
  aptidoes: AptidaoConfig[];
  moedas: MoedaConfig[];
}

/** Os nomes que o jogo cadastrou, na ordem dele; parte desligada não aparece. */
export function emBrancoDoJogo(c: ConfigDoJogo, ligada: (parte: Parte) => boolean): FichaEmBranco {
  const naOrdem = <T extends { ordemExibicao: number }>(lista: T[]) => [...lista].sort((a, b) => a.ordemExibicao - b.ordemExibicao);
  const porTipo = new Map<string, string[]>();
  // Na ordem em que o servidor manda, que já é por tipo
  for (const a of c.aptidoes) porTipo.set(a.tipoAptidaoNome, [...(porTipo.get(a.tipoAptidaoNome) ?? []), a.nome]);
  return {
    atributos: naOrdem(c.atributos).map((a) => ({ nome: a.nome, sigla: a.abreviacao })),
    bonus: naOrdem(c.bonus).map((b) => ({ nome: b.nome, formula: b.formulaBase })),
    partesDoCorpo: ligada('DANO_MEMBRO') ? naOrdem(c.membros).map((m) => ({ nome: m.nome, posicao: m.posicao })) : [],
    moedas: naOrdem(c.moedas).map((m) => m.nome),
    aptidoes: ligada('APTIDOES') ? [...porTipo].map(([tipo, nomes]) => ({ tipo, nomes })) : null,
    // Jogo que usa aptidões e ainda não cadastrou nenhuma: tudo para escrever
    aptidoesLivres: porTipo.size ? 0 : 30,
    comEssencia: ligada('ESSENCIA'),
    comHabilidades: ligada('HABILIDADES'),
    comPeso: ligada('PESO_CARGA'),
  };
}
