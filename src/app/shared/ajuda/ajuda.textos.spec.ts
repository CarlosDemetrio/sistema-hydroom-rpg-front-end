import { describe, expect, it } from 'vitest';

import { preencher } from './ajuda.component';
import { AJUDA, AjudaTexto } from './ajuda.textos';

const itens = Object.entries(AJUDA) as [string, AjudaTexto][];

// Cópia das chaves do AJUDA.md (repositório do back): o CI do front não o enxerga
const CHAVES_DO_AJUDA_MD = [
  'anotacoes.busca',
  'carga.penalidade',
  'config.aptidao.requisitos',
  'config.aptidao.tela',
  'config.atributo.faixa',
  'config.atributo.formulaImpeto',
  'config.atributo.tela',
  'config.atributo.unidadeImpeto',
  'config.badalar.tela',
  'config.bonus.formulaBase',
  'config.bonus.tela',
  'config.categoriaVantagem.tela',
  'config.classe.aptidoes',
  'config.classe.bonus',
  'config.classe.equipamento',
  'config.classe.pontos',
  'config.classe.tela',
  'config.classe.vantagens',
  'config.companheiroModelo.tela',
  'config.condicao.tela',
  'config.genero.tela',
  'config.habilidade.tela',
  'config.indole.tela',
  'config.item.durabilidade',
  'config.item.efeitos',
  'config.item.nivelMinimo',
  'config.item.peso',
  'config.item.tela',
  'config.kit.forca',
  'config.kit.tela',
  'config.membro.porcentagem',
  'config.membro.posicao',
  'config.membro.tela',
  'config.moeda.tela',
  'config.nivel.limitador',
  'config.nivel.numero',
  'config.nivel.pontosAptidao',
  'config.nivel.pontosAtributo',
  'config.nivel.renascimento',
  'config.nivel.tela',
  'config.nivel.xp',
  'config.npcDificuldade.foco',
  'config.npcDificuldade.tabela',
  'config.npcDificuldade.tela',
  'config.ordemExibicao',
  'config.pontosVantagem.pontos',
  'config.pontosVantagem.tela',
  'config.presenca.tela',
  'config.prospeccao.faces',
  'config.prospeccao.tela',
  'config.raca.aparencia',
  'config.raca.bonusAtributo',
  'config.raca.classesPermitidas',
  'config.raca.pontos',
  'config.raca.tela',
  'config.raca.vantagens',
  'config.raridade.faixas',
  'config.raridade.jogadorPode',
  'config.raridade.tela',
  'config.regras.atributoEssencia',
  'config.regras.atributoVida',
  'config.regras.carga',
  'config.regras.carga.penalidade',
  'config.regras.curaTudo',
  'config.regras.danoAfetaVida',
  'config.regras.danoMembro',
  'config.regras.entradaComAprovacao',
  'config.regras.escada',
  'config.regras.itensDoMestre',
  'config.regras.jogadoresPassamItens',
  'config.regras.modoCusto',
  'config.regras.modoPegarItem',
  'config.regras.redistribuiPontos',
  'config.regras.renascidoCumpreNivelDoItem',
  'config.regras.somaDinheiro',
  'config.regras.sorteTravada',
  'config.regras.tela',
  'config.sigla',
  'config.tipoAptidao.tela',
  'config.tipoItem.duasMaos',
  'config.tipoItem.tela',
  'config.vantagem.custoBase',
  'config.vantagem.dadoUp',
  'config.vantagem.desvantagem',
  'config.vantagem.efeitos',
  'config.vantagem.formulaCusto',
  'config.vantagem.formulaCusto.porNivel',
  'config.vantagem.formulaCustomizada',
  'config.vantagem.insolitus',
  'config.vantagem.nivelMaximo',
  'config.vantagem.preRequisitos',
  'config.vantagem.quemPode',
  'config.vantagem.tela',
  'config.vantagem.tipoEfeito',
  'config.vantagens.requisitoBonus',
  'conflito.regras',
  'conflito.tela',
  'criacao.aparencia',
  'criacao.aptidoes',
  'criacao.atributos',
  'criacao.desvantagens',
  'criacao.equipamentos',
  'criacao.npc',
  'criacao.quemE',
  'criacao.revisao',
  'criacao.saldo',
  'criacao.vantagens',
  'diario.visibilidade',
  'ficha.ameaca',
  'ficha.aptidoes',
  'ficha.atributos',
  'ficha.atributosComImpeto',
  'ficha.bonus',
  'ficha.carteira',
  'ficha.essencia',
  'ficha.gloria',
  'ficha.habilidades',
  'ficha.impeto',
  'ficha.item.comprei',
  'ficha.nivel',
  'ficha.numeroSorte',
  'ficha.pontos',
  'ficha.sorte',
  'ficha.status',
  'ficha.titulos',
  'ficha.vida',
  'ficha.visibilidade',
  'ficha.xpHistorico',
  'formula.ajuda',
  'influencia.tela',
  'jogador.jogos',
  'jogo.avisos',
  'jogo.participantes',
  'mesa.online',
  'mochila.carga',
  'mochila.durabilidade',
  'mochila.equipado',
  'mochila.passar',
  'mochila.raridade',
  'mochila.registro',
  'mural.tela',
  'npc.aMais',
  'npc.dificuldade',
  'npc.grupos',
  'npc.semLimite',
  'npc.tela',
  'npc.visivel',
  'painel.cena',
  'painel.cenas',
  'painel.dano',
  'painel.encerrarSessao',
  'painel.rodada',
  'painel.xp',
  'sessao.combate',
  'sessao.condicoes',
  'sessao.essencia',
  'sessao.favoritas',
  'sessao.membros',
  'sessao.prospeccao',
  'sessao.vida',
  'subirNivel.tela',
  'vantagens.custo',
  'vantagens.custoPorNivel',
  'vantagens.insolitus',
  'vantagens.origem',
  'vantagens.saldo',
];

describe('AJUDA', () => {
  it('tem exatamente as chaves do AJUDA.md', () => {
    expect(Object.keys(AJUDA).sort()).toEqual(CHAVES_DO_AJUDA_MD);
  });

  it('cada texto tem no máximo 3 frases', () => {
    const longos = itens.filter(([, item]) => item.texto.split(/[.!?](?=\s|$)/).filter(Boolean).length > 3);

    expect(longos.map(([chave]) => chave)).toEqual([]);
  });

  it('sem nenhum valor do jogo, título e texto continuam inteiros', () => {
    const furados = itens.filter(([, item]) =>
      [item.titulo, item.texto].some((modelo) => /\{(?!\w+\|)/.test(modelo)),
    );

    expect(furados.map(([chave]) => chave)).toEqual([]);
    for (const [, item] of itens) {
      expect(preencher(item.texto, {})).not.toMatch(/[{}]|undefined|null|[⚠⏳]/);
    }
  });

  it('com a parte desligada, o texto preenchido não cita o que sumiu', () => {
    const casos = [
      ['ficha.pontos', { pontos: '3 de atributo e 2 de vantagem' }],
      ['subirNivel.tela', { maximos: 'vida', pontos: '3 de atributo, 2 de vantagem' }],
      ['painel.dano', { essencia: ' ' }],
      ['config.classe.pontos', { aptidao: ' ' }],
      ['config.raca.pontos', { aptidao: ' ' }],
      ['config.vantagem.tipoEfeito', { alvos: 'atributo, bônus, vida ou o dado' }],
    ] as const;
    for (const [chave, valores] of casos) {
      const { texto, exemplo } = AJUDA[chave] as AjudaTexto;
      const tudo = `${preencher(texto, valores)} ${preencher(exemplo ?? '', valores)}`;
      expect(tudo, chave).not.toMatch(/[Aa]ptid|[Ee]ssência|membro|[{}]/);
    }
  });

  it('(FE-192) as duas ajudas do corpo dizem até onde o golpe tira', () => {
    for (const chave of ['config.membro.tela', 'sessao.membros'] as const) {
      expect((AJUDA[chave] as AjudaTexto).texto).toContain('tira no máximo o que resta na parte');
    }
  });

  it('(FE-238) o número da sorte avisa que o Mestre pode travar', () => {
    expect((AJUDA['ficha.numeroSorte'] as AjudaTexto).texto).toContain('O Mestre pode travar');
  });
});
