// Textos de docs/tracking/revisao-geral-2026-12/achados/AJUDA.md.
// {nome} é trocado pelo valor do jogo; {nome|reserva} usa a reserva se o valor não vier.

export interface AjudaTexto {
  titulo: string;
  texto: string;
  exemplo?: string;
}

export type AjudaValores = Record<string, string | number | null | undefined>;

export const AJUDA = {
  'config.atributo.tela': {
    titulo: 'Atributos',
    texto: 'São as características base de cada personagem, como força ou agilidade. Os bônus e outros cálculos partem deles.',
    exemplo: 'com Força 15 e Agilidade 12, um bônus "(FOR + AGI) / 3" vale 9.',
  },
  'config.tipoAptidao.tela': {
    titulo: 'Tipos de aptidão',
    texto: 'São os grupos que organizam as aptidões na ficha. Cadastre os tipos antes das aptidões.',
    exemplo: '"Físicas" com 12 aptidões e "Mentais" com outras 12.',
  },
  'config.aptidao.tela': {
    titulo: 'Aptidões',
    texto: 'São as perícias usadas em testes específicos, como escalar ou mentir. Elas recebem pontos próprios, separados dos pontos de atributo.',
    exemplo: 'o jogador põe 2 pontos em Furtividade e o total dela sobe 2.',
  },
  'config.aptidao.requisitos': {
    titulo: 'O que exige',
    texto: 'Quem não cumpre não põe pontos nesta aptidão. Conta só os pontos distribuídos: raça, vantagens e itens não somam. Você pode passar por cima na ficha.',
    exemplo: 'Mãos Leves e também Agilidade 10.',
  },
  'config.bonus.tela': {
    titulo: 'Bônus',
    texto: 'São valores que o sistema calcula sozinho a partir dos atributos, para somar nas jogadas. O jogador não distribui pontos neles.',
    exemplo: '"(FOR + AGI) / 3" com 15 e 12 dá 9.',
  },
  'config.membro.tela': {
    titulo: 'Membros do corpo',
    texto: 'Permitem anotar o dano em uma parte específica. Cada parte aguenta uma porcentagem da vida total. O golpe tira no máximo o que resta na parte; fogo, queda e veneno vão em Corpo todo.',
    exemplo: 'vida 40 e braço com 25% dão 10 ao braço.',
  },
  'config.genero.tela': {
    titulo: 'Gêneros',
    texto: 'São as opções que aparecem na criação do personagem. Sem nenhuma, a ficha não pode ser concluída.',
  },
  'config.indole.tela': {
    titulo: 'Índoles',
    texto: 'É a inclinação moral do personagem, entre o bem e o mal. Serve para guiar a interpretação.',
    exemplo: '3 opções: Bom, Mau e Neutro.',
  },
  'config.presenca.tela': {
    titulo: 'Presenças',
    texto: 'É o jeito como o personagem lida com regras e ordem. Serve para guiar a interpretação.',
    exemplo: '4 opções: Bom, Leal, Caótico e Neutro.',
  },
  'config.classe.tela': {
    titulo: 'Classes',
    texto: 'É o papel do personagem, como guerreiro ou mago. A classe pode dar bônus, pontos, vantagens e itens iniciais.',
    exemplo: 'uma classe com +1 por nível em um bônus dá +5 no nível 5.',
  },
  'config.raca.tela': {
    titulo: 'Raças',
    texto: 'É o povo do personagem. A raça pode somar ou tirar atributos e limitar as classes.',
    exemplo: '+2 em Agilidade e −1 em Vigor transformam 5 e 5 em 7 e 4.',
  },
  'config.nivel.tela': {
    titulo: 'Níveis',
    texto: 'É a tabela de progressão: quanto XP pede cada nível e o que o personagem ganha. O sistema sobe o nível sozinho quando o XP chega.',
    exemplo: 'se o nível 2 pede 3000 XP, quem tem 3500 está no nível 2.',
  },
  'config.pontosVantagem.tela': {
    titulo: 'Pontos de vantagem',
    texto: 'Define quantos pontos para comprar vantagens o personagem ganha em cada nível. Os pontos se acumulam.',
    exemplo: '6 no nível 1 e 3 no nível 5 somam 9 no nível 5.',
  },
  'config.categoriaVantagem.tela': {
    titulo: 'Categorias de vantagem',
    texto: 'Agrupam as vantagens para facilitar a busca. Não mudam nenhum cálculo.',
    exemplo: '64 vantagens em 8 categorias, como "Ação" e "Reação".',
  },
  'config.vantagem.tela': {
    titulo: 'Vantagens',
    texto: 'São poderes e talentos comprados com pontos de vantagem. Depois de finalizar, só o Mestre desfaz. A marcada "Só por item" não se compra: chega por item ou pelo Mestre.',
    exemplo: 'uma vantagem de 4 pontos deixa 2 para quem tinha 6.',
  },
  'config.prospeccao.tela': {
    titulo: 'Dados de prospecção',
    texto: 'São dados extras e raros que você entrega ao jogador para uma jogada importante. Cadastre aqui os tipos; a entrega é feita na ficha.',
    exemplo: 'um d6 soma de 1 a 6 na jogada.',
  },
  'config.habilidade.tela': {
    titulo: 'Habilidades',
    texto: 'É a lista de habilidades do jogo. Diga de que classe é, em que nível chega e de qual evolui; sem nível, ela fica fora da progressão.',
    exemplo: '"Golpe giratório", dano "2d6".',
  },
  'config.badalar.tela': {
    titulo: 'Badalares',
    texto: 'Badalar não é habilidade: é um fundamento, um ingrediente para criar um poder. Na tela de Habilidades, "Montar com Badalares" soma os custos e junta os efeitos.',
    exemplo: 'um Badalar de ataque com um de movimento viram um golpe em investida.',
  },
  'config.raridade.tela': {
    titulo: 'Raridades',
    texto: 'Classificam os itens e decidem quais o jogador pode pegar sozinho. Cadastre antes dos itens.',
    exemplo: '"Comum" liberada para o jogador e "Lendário" só para o Mestre.',
  },
  'config.tipoItem.tela': {
    titulo: 'Tipos de item',
    texto: 'Organizam os itens em armas, armaduras, acessórios e outros grupos. Cadastre antes dos itens.',
    exemplo: '"Espada longa" na categoria Arma.',
  },
  'config.item.tela': {
    titulo: 'Itens',
    texto: 'É o catálogo que alimenta a mochila dos personagens. Um item equipado pode somar em valores da ficha.',
    exemplo: 'um anel de +1 em Força leva Força de 10 para 11.',
  },
  'config.kit.tela': {
    titulo: 'Kits de aventureiro',
    texto: 'Um kit põe várias coisas na mochila de uma vez, cada uma como item separado. O preço é a soma das peças e serve de referência: nada sai da carteira.',
    exemplo: 'corda, cantil e 2 tochas entram como itens soltos, que dá para gastar um a um.',
  },
  'config.kit.forca': {
    titulo: 'Quem consegue carregar',
    texto: 'É o menor valor do atributo de carga que aguenta o peso do kit com a mochila vazia. O que o personagem já leva conta à parte.',
    exemplo: 'com 8 kg por ponto de Força, um kit de 15 kg cabe em quem tem Força 2.',
  },
  'config.moeda.tela': {
    titulo: 'Moedas',
    texto: 'São o dinheiro dos personagens e a medida do preço dos itens. Cada moeda vale uma quantidade da anterior na lista.',
    exemplo: 'com 100 Bronze por Prata, 250 Bronze são 2 Prata e 50 Bronze.',
  },
  'config.companheiroModelo.tela': {
    titulo: 'Modelos de companheiro',
    texto: 'Cadastre um animal ou capanga uma vez e crie quantos quiser. Mudar o modelo vale para os próximos.',
    exemplo: '"Lobo" com Força 6 e 2 por nível nasce com Força 10 para um dono no nível 3.',
  },
  'config.npcDificuldade.tela': {
    titulo: 'Dificuldades de NPC',
    texto: 'São modelos para criar NPCs depressa. Cada um segue a tabela por nível e etapa, numa porcentagem, ou tem valores fixos. Os campos são preenchidos e você ainda pode mudar.',
    exemplo: '"Médio", com 100%, dá a um NPC de nível 20 os pontos de um personagem de nível 20.',
  },
  'config.npcDificuldade.tabela': {
    titulo: 'Tabela por nível e etapa',
    texto: 'Quantos pontos tem um personagem de cada nível e etapa. A dificuldade usa uma porcentagem disso.',
    exemplo: 'Nível 20 tem 60 pontos. O Chefe, com 200%, recebe 120.',
  },
  'config.ordemExibicao': {
    titulo: 'Ordem de exibição',
    texto: 'Define a posição na lista e na ficha. Números menores aparecem primeiro.',
    exemplo: '1 aparece antes de 2.',
  },
  'config.sigla': {
    titulo: 'Sigla',
    texto: 'É o apelido curto que você usa dentro das fórmulas. Não pode repetir no mesmo jogo, nem entre tipos diferentes.',
    exemplo: 'com "FOR" para Força, "FOR / 2" vale 6 quando Força é 12.',
  },
  'config.atributo.formulaImpeto': {
    titulo: 'Fórmula de ímpeto',
    texto: 'Transforma o total do atributo em um efeito prático. Use a palavra "total".',
    exemplo: '"total * 3" com total 15 dá 45.',
  },
  'config.atributo.unidadeImpeto': {
    titulo: 'Unidade do ímpeto',
    texto: 'Diz o que o número do ímpeto representa. Aparece ao lado do valor na ficha.',
    exemplo: '120 com a unidade "kg" vira "120 kg".',
  },
  'config.atributo.faixa': {
    titulo: 'Mínimo e máximo',
    texto: 'São os limites deste atributo. O nível do personagem pode impor um teto menor.',
    exemplo: 'máximo 120 e teto de 10 no nível 1: valem 10.',
  },
  'config.bonus.formulaBase': {
    titulo: 'Fórmula do bônus',
    texto: 'Calcula o bônus usando as siglas dos atributos do jogo. O resultado é arredondado para o número inteiro mais próximo.',
    exemplo: '"(FOR + AGI) / 3" com 15 e 13 dá 9.',
  },
  'config.membro.posicao': {
    titulo: 'Onde fica no corpo',
    texto: 'Diz em que lugar do corpo desenhado a parte aparece. Fora do desenho, ela fica só na lista.',
    exemplo: 'sangue fica fora do desenho; braço esquerdo, no desenho.',
  },
  'config.membro.porcentagem': {
    titulo: 'Porcentagem da vida',
    texto: 'É quanto da vida total este membro aguenta, arredondado para baixo.',
    exemplo: 'vida 35 e 25% dão 8.',
  },
  'config.classe.bonus': {
    titulo: 'Bônus da classe',
    texto: 'O valor é multiplicado pelo nível do personagem.',
    exemplo: '0,5 por nível dá +3 no nível 6.',
  },
  'config.classe.aptidoes': {
    titulo: 'Aptidões da classe',
    texto: 'Soma um valor fixo nas aptidões escolhidas. Não cresce com o nível.',
    exemplo: '+2 em Furtividade: total 1 vira 3.',
  },
  'config.classe.pontos': {
    titulo: 'Pontos extras por nível',
    texto: 'São pontos de atributo ou de vantagem além dos da tabela de níveis.{aptidao| Aptidão não entra.}',
    exemplo: '+1 de vantagem no nível 1 transforma 6 em 7.',
  },
  'config.raca.aparencia': {
    titulo: 'Aparência',
    texto: 'Faixas de altura, idade e peso e cores que a raça aceita. O jogador vê isso ao criar o personagem.',
    exemplo: 'altura de 1,00 a 1,40 m e olhos só violeta ou dourados.',
  },
  'config.raca.pontos': {
    titulo: 'Pontos extras por nível',
    texto: 'São pontos de atributo ou de vantagem além dos da tabela de níveis.{aptidao| Aptidão não entra.}',
    exemplo: '+1 de vantagem no nível 1 transforma 6 em 7.',
  },
  'config.classe.vantagens': {
    titulo: 'Vantagens iniciais',
    texto: 'O personagem recebe estas vantagens sem gastar pontos.',
    exemplo: 'uma vantagem inicial e 6 pontos: os 6 continuam livres.',
  },
  'config.raca.vantagens': {
    titulo: 'Vantagens iniciais',
    texto: 'O personagem recebe estas vantagens sem gastar pontos.',
    exemplo: 'uma vantagem inicial e 6 pontos: os 6 continuam livres.',
  },
  'config.classe.equipamento': {
    titulo: 'Equipamento inicial',
    texto: 'São os itens que a classe entrega. Itens no mesmo grupo de escolha são alternativas.',
    exemplo: 'grupo 1 com espada ou arco: o personagem leva 1.',
  },
  'config.raca.bonusAtributo': {
    titulo: 'Bônus da raça',
    texto: 'Soma no atributo sem gastar pontos. Valor negativo tira.',
    exemplo: '−2 em um atributo 5 deixa 3.',
  },
  'config.raca.classesPermitidas': {
    titulo: 'Classes permitidas',
    texto: 'Se você marcar classes, a raça só pode usar essas. Sem nenhuma marcada, vale qualquer uma.',
    exemplo: 'marcar 3 de 12 deixa 3 na lista do jogador.',
  },
  'config.nivel.numero': {
    titulo: 'Nível',
    texto: 'É o degrau da progressão. Deixe a sequência sem buracos.',
    exemplo: '0, 1, 2, 3.',
  },
  'config.nivel.xp': {
    titulo: 'XP necessária',
    texto: 'É o total acumulado para chegar ao nível, não o que falta desde o anterior.',
    exemplo: 'nível 1 com 1000 e nível 2 com 3000: são 2000 entre eles.',
  },
  'config.nivel.pontosAtributo': {
    titulo: 'Pontos de atributo',
    texto: 'Quantos pontos este nível dá para distribuir nos atributos.',
    exemplo: '3 pontos podem virar +2 em Força e +1 em Agilidade.',
  },
  'config.nivel.pontosAptidao': {
    titulo: 'Pontos de aptidão',
    texto: 'Quantos pontos este nível dá para as aptidões. Só a tabela de níveis dá esses pontos.',
    exemplo: '3 pontos permitem +3 em uma aptidão.',
  },
  'config.nivel.limitador': {
    titulo: 'Limitador de atributo',
    texto: 'É o teto de cada atributo neste nível, contando os pontos distribuídos. Raça, vantagem e item ficam fora da conta.',
    exemplo: 'teto 10 com 9 distribuídos permite só mais 1.',
  },
  'config.nivel.renascimento': {
    titulo: 'Permite renascimento',
    texto: 'Marca os níveis em que o Mestre pode fazer o personagem renascer ou ascender. Quantas vezes, em Regras do jogo.',
    exemplo: 'marcado só no 31 ao 35.',
  },
  'config.pontosVantagem.pontos': {
    titulo: 'Pontos ganhos',
    texto: 'Quantos pontos de vantagem o personagem recebe ao chegar neste nível. Zero é válido.',
    exemplo: '3 no nível 5.',
  },
  'config.vantagem.nivelMaximo': {
    titulo: 'Nível máximo',
    texto: 'Quantas vezes a mesma vantagem pode ser melhorada.',
    exemplo: 'máximo 5 permite ir do 1 ao 5.',
  },
  'config.vantagem.formulaCusto': {
    titulo: 'Fórmula de custo',
    texto: 'Calcula quantos pontos custa ter a vantagem naquele nível. "nivel_vantagem" é o nível dela.',
    exemplo: '"nivel_vantagem * 2" custa 4 no nível 2.',
  },
  'config.vantagem.formulaCusto.porNivel': {
    titulo: 'Fórmula de custo',
    texto: 'Calcula quanto custa cada nível: o jogador paga um de cada vez, e eles somam. "nivel_vantagem" é o nível que está sendo pago.',
    exemplo: '"nivel_vantagem * 2" custa 2, depois 4: 6 no total até o nível 2.',
  },
  'config.vantagem.custoBase': {
    titulo: 'Custo base',
    texto: 'Um número fixo que a fórmula de custo pode usar como "custo_base".',
    exemplo: 'custo base 4 e "custo_base * 2" dão 8.',
  },
  'config.vantagem.efeitos': {
    titulo: 'Efeitos',
    texto: 'É o que a vantagem muda na ficha. Cada efeito pode ter um valor fixo, um valor por nível, ou os dois.',
    exemplo: 'fixo 1 e 2 por nível dão +7 no nível 3.',
  },
  'config.vantagem.tipoEfeito': {
    titulo: 'Tipo do efeito',
    texto: 'Escolhe o que muda: {alvos|atributo, aptidão, bônus, vida, essência, um membro ou o dado}.',
    exemplo: '"vida" com 5 por nível dá +10 no nível 2.',
  },
  'config.vantagem.dadoUp': {
    titulo: 'Evolução de dado',
    texto: 'A cada nível da vantagem, o dado sobe um degrau: nas faces do efeito ou, sem elas, nos dados do jogo.',
    exemplo: 'com d3, d4, d6 cadastrados, o nível 3 usa d6.',
  },
  'config.vantagem.formulaCustomizada': {
    titulo: 'Fórmula própria',
    texto: 'Com fórmula e alvo, o valor é calculado e somado. Sem um dos dois, é só descrição e não altera a ficha.',
    exemplo: '"nivel * 2" num bônus soma 4 no nível 2.',
  },
  'config.vantagem.preRequisitos': {
    titulo: 'Pré-requisitos',
    texto: 'O que o personagem precisa ter para comprar. Itens do mesmo tipo: basta um; tipos diferentes: precisa de todos.',
    exemplo: 'Força 5 e nível 3 pede os dois.',
  },
  'config.vantagem.quemPode': {
    titulo: 'Quem pode ter',
    texto: 'Limita a vantagem a raças, classes ou às duas juntas. Sem marcar, todos podem.',
    exemplo: '1 raça e 1 classe marcadas: precisa ser as 2.',
  },
  'config.vantagem.desvantagem': {
    titulo: 'Desvantagem',
    texto: 'É uma fraqueza: não custa pontos, pode devolver alguns e os efeitos costumam ser negativos.',
    exemplo: '"Manco", -1 em Agilidade, devolve 2 pontos.',
  },
  'config.vantagem.insolitus': {
    titulo: 'Insólitus',
    texto: 'É um traço especial que só o Mestre concede, sem custo de pontos. O Mestre também pode tirar.',
    exemplo: '"Visão no escuro" concedida com 0 ponto.',
  },
  'config.prospeccao.faces': {
    titulo: 'Número de faces',
    texto: 'É o maior resultado do dado. A lista, do menor para o maior, também serve à evolução de dado.',
    exemplo: '6 faces é um d6.',
  },
  'config.raridade.jogadorPode': {
    titulo: 'Jogador pode adicionar',
    texto: 'Ligado, o jogador põe itens desta raridade na própria mochila. Desligado, só o Mestre.',
    exemplo: '2 de 5 raridades liberadas.',
  },
  'config.raridade.faixas': {
    titulo: 'Faixas de bônus',
    texto: 'Indicam quanto um item desta raridade costuma dar.',
    exemplo: 'atributo de 1 a 2.',
  },
  'config.tipoItem.duasMaos': {
    titulo: 'Requer duas mãos',
    texto: 'Marca armas que ocupam as duas mãos. Só informa: não impede equipar escudo ou outra arma junto.',
    exemplo: 'arco longo marcado, adaga não.',
  },
  'config.item.peso': {
    titulo: 'Peso',
    texto: 'Conta na carga do personagem, multiplicado pela quantidade.',
    exemplo: '3 unidades de 2 kg pesam 6 kg.',
  },
  'config.item.durabilidade': {
    titulo: 'Durabilidade',
    texto: 'Quanto o item aguenta antes de quebrar; vazio é indestrutível. Item quebrado não dá bônus.',
    exemplo: 'com 0 de 10, o +1 deixa de somar.',
  },
  'config.item.nivelMinimo': {
    titulo: 'Nível mínimo',
    texto: 'Nível pedido para usar o item.',
    exemplo: 'mínimo 5 e personagem no 3 não atende.',
  },
  'config.item.efeitos': {
    titulo: 'Efeitos do item',
    texto: 'Só valem com o item equipado e inteiro. Podem mudar um número ou emprestar vantagem, condição ou habilidade, sem gastar pontos. Ao tirar o item, sai.',
    exemplo: '+2 em um bônus 9 mostra 11; um anel pode dar uma vantagem no nível 2.',
  },
  'npc.dificuldade': {
    titulo: 'Dificuldade',
    texto: 'Preenche os valores conforme o nível e a etapa escolhidos, e liga "Sem limite de pontos". Você pode mudar cada um antes de criar.',
    exemplo: '"Chefe" no nível 20 vem mais forte que "Chefe" no nível 10.',
  },
  'config.npcDificuldade.foco': {
    titulo: 'Foco',
    texto: 'Diz se o modelo é mais físico ou mágico, para achar mais rápido.',
    exemplo: '2 modelos "Médio", um de cada foco.',
  },
  'npc.semLimite': {
    titulo: 'Sem limite de pontos',
    texto: 'Desligado, vale o mesmo total de pontos de um jogador. Ligado, dá para passar do total, e o placar só informa. Só o Mestre vê e muda.',
    exemplo: 'um chefe de nível 5 com 80 pontos de atributo.',
  },
  'npc.aMais': {
    titulo: 'Quanto tem a mais',
    texto: 'Compara com um jogador do mesmo nível, raça, classe e renascimentos. O que passa vem dos valores da dificuldade ou do que você pôs à mão. Só o Mestre vê.',
    exemplo: '353 pontos contra 300 de um jogador: 53 a mais.',
  },
  'npc.tela': {
    titulo: 'NPCs',
    texto: 'São os personagens que o Mestre controla: vilões, aliados e monstros. Cada um tem ficha própria, igual à de um jogador.',
    exemplo: '1 chefe e 3 guardas prontos antes da sessão.',
  },
  'anotacoes.busca': {
    titulo: 'Buscar anotações',
    texto: 'Procura nas anotações e nas descrições de todas as fichas do jogo, sem ligar para acento ou maiúscula. Só o Mestre tem esta busca.',
    exemplo: '"cemiterio espada" acha a nota que tem as duas palavras.',
  },
  'npc.visivel': {
    titulo: 'Visível para os jogadores',
    texto: 'Desligado, só você vê os detalhes. Ligado, os jogadores veem o resumo do NPC.',
    exemplo: 'revelar 1 vilão sem mostrar os outros 5.',
  },
  'mural.tela': {
    titulo: 'Mural do grupo',
    texto: 'Avisos do Mestre para todos da mesa. Suas anotações continuam só suas e do Mestre, no Diário.',
    exemplo: 'Próxima sessão sábado, 19h.',
  },
  'ficha.visibilidade': {
    titulo: 'Quem vê este NPC',
    texto: 'Escolha quem vê o nome e as imagens dele. Os números são só seus.',
    exemplo: '2 de 4 jogadores marcados.',
  },
  'config.regras.tela': {
    titulo: 'Regras do jogo',
    texto: 'Define como o seu jogo calcula vida, essência, carga e custo de vantagem. Já vem preenchida; só mude se quiser.',
    exemplo: 'trocar o atributo da vida muda a vida e a essência de todas as fichas.',
  },
  'config.regras.renascidoCumpreNivelDoItem': {
    titulo: 'Renascido e nível do item',
    texto: 'Quem renasce volta ao nível 1. Ligado, o item que pede nível olha o maior nível que ele já alcançou.',
    exemplo: 'quem foi ao nível 35 usa um item de nível 20 mesmo no nível 3.',
  },
  'config.regras.entradaComAprovacao': {
    titulo: 'Aprovar quem entra',
    texto: 'Ligado, cada pessoa pede para entrar e você aprova. Desligado, qualquer conta liberada pelo administrador entra direto.',
    exemplo: 'desligado, quem tocar em "Entrar no jogo" já aparece nos participantes.',
  },
  'config.regras.jogadoresPassamItens': {
    titulo: 'Jogadores passam itens',
    texto: 'Ligado, cada jogador passa o que é seu para personagem ou companheiro do jogo, sem aprovação. Desligado, só o Mestre passa.',
    exemplo: 'ligado, quem tem 10 flechas passa 3 para o arqueiro.',
  },
  'config.regras.redistribuiPontos': {
    titulo: 'Redistribuir pontos',
    texto: 'Ligado, o jogador tira ponto de um atributo ou aptidão para pôr em outro. Desligado, depois de finalizar ele só sobe, e você continua podendo mudar tudo.',
    exemplo: 'desligado, quem pôs 3 em Força não passa 1 para Agilidade.',
  },
  'config.regras.modoPegarItem': {
    titulo: 'Como pegar item',
    texto: 'Livre, o jogador diz se ganhou ou comprou. Pagando, ele só compra, e o valor sai do dinheiro dele. Só o Mestre, ele não adiciona item.',
    exemplo: 'pagando, uma Adaga de 60 deixa quem tinha 100 com 40.',
  },
  'config.regras.somaDinheiro': {
    titulo: 'Somar dinheiro',
    texto: 'Ligado, o jogador anota o dinheiro que recebeu. Desligado, ele só gasta e troca, e quem põe é você.',
    exemplo: 'desligado, o saque do baú entra pela sua mão.',
  },
  'config.regras.curaTudo': {
    titulo: 'Curar tudo',
    texto: 'Ligado, o jogador enche tudo num toque na Sessão. Desligado, ele ainda cura um valor por vez.',
    exemplo: 'desligado, depois da poção ele soma 8 de vida.',
  },
  'config.regras.itensDoMestre': {
    titulo: 'Itens que só o Mestre dá',
    texto: 'Ligado, o jogador vê esses itens no catálogo, trancados. Desligado, eles somem para ele, menos os que ele já tem e os do equipamento inicial.',
    exemplo: 'desligado, a espada lendária só aparece para quem a recebeu.',
  },
  'config.regras.sorteTravada': {
    titulo: 'Travar o número da sorte',
    texto: 'Ligado, depois da primeira escolha e fora do rascunho, só você muda o número.',
    exemplo: 'ligado, quem escolheu o 8 não troca para o 12 depois da criação.',
  },
  'config.regras.atributoVida': {
    titulo: 'Atributo da vida',
    texto: 'O total dele entra na vida de cada personagem. Também entra na essência, na média com o atributo da essência.',
    exemplo: '{atributoVida|o atributo} 18 no nível 5 dá 23 de vida, sem outros bônus.',
  },
  'config.regras.atributoEssencia': {
    titulo: 'Atributo da essência',
    texto: 'Entra na essência junto com o atributo da vida.',
    exemplo: '(10 + 12) / 2 = 11, mais o nível.',
  },
  'config.regras.carga': {
    titulo: 'Carga',
    texto: 'O limite de peso sai do total do atributo, pela fórmula de ímpeto dele. Sem fórmula, não há limite.',
    exemplo: 'com a fórmula "total * 8", 15 dá 120 kg.',
  },
  'config.regras.carga.penalidade': {
    titulo: 'Excesso de peso',
    texto: 'Quem passa do limite de carga perde os números da faixa mais alta que alcançou; as faixas não somam. Carregar exatamente o limite não tira nada.',
    exemplo: 'com limite de 32 kg, a faixa de 150% vale acima de 48 kg.',
  },
  'config.regras.escada': {
    titulo: 'Renascimento e ascensão',
    texto: 'Cada renascimento troca o dado de prospecção por um maior. Depois do último vêm as ascensões, que só avançam com a Glória do ciclo. Quem já pôs na tabela de níveis os pontos de vantagem do renascimento recebe em dobro.',
    exemplo: '2º renascimento: até 6 prospecções de d6 por sessão.',
  },
  'config.regras.modoCusto': {
    titulo: 'Custo de vantagem',
    texto: '"Por nível" é o padrão: cada nível é pago à parte e somado. "Total": a fórmula dá o custo de chegar ao nível. Nos dois, cada nível de vantagem comum custa pelo menos 1.',
    exemplo: '"nivel * 2" até o nível 3 custa 12 por nível, ou 6 no total.',
  },
  'config.regras.danoMembro': {
    titulo: 'Usar dano por membro',
    texto: 'Ligado, dá para anotar dano em cada parte do corpo. Desligado, só existe a vida total e nada é apagado.',
    exemplo: 'religar traz os 7 membros de volta.',
  },
  'config.regras.danoAfetaVida': {
    titulo: 'Dano no membro tira da vida',
    texto: 'Ligado, o mesmo dano sai do membro e da vida total.',
    exemplo: '5 no braço tiram 5 do braço e 5 da vida.',
  },
  'formula.ajuda': {
    titulo: 'Fórmulas',
    texto: 'São contas com números, siglas e + − * /.',
    exemplo: '"total / 3" com total 12 dá 4.',
  },
  'jogo.participantes': {
    titulo: 'Participantes',
    texto: 'Quem pede para entrar fica esperando sua aprovação. Banir impede novo pedido; remover, não.',
    exemplo: '1 pedido pendente aparece no topo.',
  },
  'jogo.avisos': {
    titulo: 'Avisos do jogo',
    texto: 'Mostram o que falta ou não bate na configuração. "Resolver" leva à tela certa.',
    exemplo: '2 itens impedem criar fichas.',
  },
  'painel.xp': {
    titulo: 'Experiência',
    texto: 'O XP soma ao que o personagem já tem e o nível sobe sozinho. Os pontos novos ficam esperando o jogador distribuir.',
    exemplo: '2500 + 500 = 3000 XP.',
  },
  'config.condicao.tela': {
    titulo: 'Condições',
    texto: 'São estados passageiros, como caído ou envenenado, que mudam os números do personagem. Aplique na Sessão de cada um ou no painel, para vários de uma vez.',
    exemplo: '"Envenenado": Vigor −5 e 1 de dano por rodada, durante 3 rodadas.',
  },
  'influencia.tela': {
    titulo: 'Influência',
    texto: 'Mede como o mundo trata cada personagem, de 1 a 10, e não muda ficha, XP nem preço. No fim do jogo, feche a sessão e marque o que cada um fez.',
    exemplo: 'quem começa no 5 e soma +3 passa ao 6.',
  },
  'conflito.tela': {
    titulo: 'Conflitos',
    texto: 'Dois grupos de NPCs lutam sozinhos e você vê quem venceu, sem usar habilidade, condição nem parte do corpo. A essência só limita as magias de grande porte e não é gasta. Nada muda nas fichas até você aplicar.',
    exemplo: 'goblins contra guardas, para saber quem ainda está de pé quando os personagens chegarem.',
  },
  'conflito.regras': {
    titulo: 'Regras da luta',
    texto: 'Cada um age na ordem da iniciativa; acerta quem tem o ataque maior que a defesa, e o dano é o dado da arma mais metade da diferença entre as duas somas, sem a fração, menos a redução de quem defende, no mínimo 1. Com 20 o dano sai em dobro; com 1, quem tirou toma três vezes o dado da arma do outro mais metade da diferença. Quem ataca melhor com magia prepara por 1 rodada e, se conseguir soltar, acerta todos do outro lado, mas pode perder a magia se sofrer dano antes, por isso guerreiros na frente ajudam; a essência cheia dá até 3 por luta.',
    exemplo: '21 contra 12, diferença 9: entram 4 no dano. Um mago de nível 17 solta 9D10 em cada inimigo.',
  },
  'painel.encerrarSessao': {
    titulo: 'Encerrar sessão',
    texto: 'Toque aqui quando o jogo do dia acabar. As prospecções ganhas com o 20 valem só até lá.',
  },
  'painel.cena': {
    titulo: 'NPCs em cena',
    texto: 'Só os NPCs em cena aparecem no painel. Tirar de cena não apaga nem muda a ficha.',
    exemplo: '3 guardas em cena; os outros 20 continuam na lista de NPCs.',
  },
  'painel.cenas': {
    titulo: 'Cenas',
    texto: 'Quando o grupo se separa, cada cena mostra quem está nela. Um personagem ou NPC fica numa cena por vez; quem não está em nenhuma aparece em "Todos". Só o Mestre vê as cenas.',
    exemplo: 'Dois na torre e três no porão: duas cenas, e o painel troca entre elas.',
  },
  'npc.grupos': {
    titulo: 'Grupos de NPC',
    texto: 'Junta NPCs para achar e agir em todos de uma vez. O mesmo NPC pode estar em mais de um grupo. As tags continuam servindo para busca.',
    exemplo: 'Guardas: 3 NPCs que entram em cena num toque.',
  },
  'painel.rodada': {
    titulo: 'Avançar rodada',
    texto: 'Cada condição contada em rodadas perde uma, e a que chega a zero sai. O dano por rodada só é avisado: você confirma antes de tirar a vida.',
    exemplo: 'faltavam 2 rodadas, passa a faltar 1.',
  },
  'sessao.condicoes': {
    titulo: 'Condições',
    texto: 'É o que o personagem está sofrendo ou recebendo agora. Os números da ficha já contam esses efeitos, e eles voltam quando a condição sai. A que vem de um item equipado diz o nome dele e sai quando o item é desequipado.',
    exemplo: 'Vigor 15 com "Vigor −5" fica 10.',
  },
  'painel.dano': {
    titulo: 'Dano e cura',
    texto: 'Altera a vida{essencia| ou a essência} atual, sem abrir a ficha.',
    exemplo: '14 de vida com 5 de dano fica 9.',
  },
  'jogador.jogos': {
    titulo: 'Entrar em um jogo',
    texto: 'Toque em entrar. Alguns jogos pedem a aprovação do Mestre; nos outros, você entra na hora. Depois, crie o personagem.',
  },
  'criacao.quemE': {
    titulo: 'Quem é',
    texto: 'Escolha nome, raça, classe e o jeito do personagem. Raça e classe mudam os valores, e abaixo de cada uma aparece o que ela dá.',
    exemplo: 'uma raça com +1 em Força leva 3 para 4.',
  },
  'criacao.aparencia': {
    titulo: 'Aparência e origem',
    texto: 'Como o personagem é e de onde veio. A raça pode limitar altura, idade, peso e cores. Altura, idade, olhos e cabelo são pedidos para finalizar.',
    exemplo: '1,72 m, 25 anos, olhos verdes e cabelo preto.',
  },
  'criacao.atributos': {
    titulo: 'Atributos',
    texto: 'Distribua os pontos entre as características. Cada uma tem um teto pelo nível.',
    exemplo: 'cada atributo pode receber até {teto} neste nível.',
  },
  'criacao.aptidoes': {
    titulo: 'Aptidões',
    texto: 'São as perícias para testes específicos. Têm pontos próprios, separados dos atributos. Algumas pedem algo antes, escrito embaixo do nome.',
    exemplo: '3 pontos: 2 em Furtividade e 1 em Atletismo.',
  },
  'criacao.desvantagens': {
    titulo: 'Desvantagens',
    texto: 'São fraquezas do personagem. Assumir uma devolve pontos de vantagem; enquanto a ficha é rascunho, dá para retirar.',
    exemplo: 'com "Manco" você perde 1 em Agilidade e ganha 2 pontos.',
  },
  'criacao.vantagens': {
    titulo: 'Vantagens',
    texto: 'Compre poderes com os pontos de vantagem. Até finalizar o personagem, dá para baixar o nível ou retirar. Depois, só o Mestre desfaz.',
    exemplo: 'com 6 pontos, uma de 4 deixa 2.',
  },
  'criacao.equipamentos': {
    titulo: 'Equipamentos',
    texto: 'O que a classe e a raça dão para começar. Escolha um item de cada grupo e marque o que começa equipado.',
    exemplo: 'Uma espada equipada já conta nos seus números; na mochila, só pesa.',
  },
  'criacao.revisao': {
    titulo: 'Revisão',
    texto: 'Confira tudo antes de finalizar. O personagem sai do rascunho e fica pronto para jogar.',
    exemplo: '2 pontos sobrando não impedem finalizar.',
  },
  'criacao.saldo': {
    titulo: 'Seus pontos',
    texto: 'Mostra quanto você gastou, de quanto, e quanto sobra. Eles vêm do nível e, em atributos e vantagens, também da raça e da classe. Quem passou do total pode tirar pontos, mas não pôr.',
    exemplo: '"Gastos 44 de 60 · Sobram 16".',
  },
  'criacao.npc': {
    titulo: 'NPC',
    texto: 'É um personagem do Mestre, sem jogador. Tem o mesmo total de pontos que um jogador, até o Mestre ligar "Sem limite de pontos".',
    exemplo: 'ligado, um chefe pode ter 80 pontos no nível 1.',
  },
  'ficha.habilidades': {
    titulo: 'Habilidades',
    texto: 'Habilidade é o que o personagem faz na vez dele; pode gastar essência. Novas chegam com o nível, sem gastar pontos, e a que evolui entra no lugar da anterior. A que vem de um item só vale com ele equipado.',
    exemplo: '"Golpe giratório", dano "2D6+FOR".',
  },
  'ficha.titulos': {
    titulo: 'Títulos',
    texto: 'Apelidos que o Mestre dá ao personagem pelo que ele fez. Você escolhe qual aparece junto do nome.',
    exemplo: 'Aldric, o Matador de Dragões.',
  },
  'ficha.nivel': {
    titulo: 'Nível e XP',
    texto: 'O Mestre dá XP, e o nível sobe quando você alcança o valor da tabela do jogo.',
    exemplo: 'você tem {xp|3500} XP; o próximo nível pede {xpProximo|6000}.',
  },
  'ficha.xpHistorico': {
    titulo: 'Histórico de XP',
    texto: 'Mostra quando, quanto e por que o XP mudou. O Mestre conserta um erro com uma correção, e o lançamento antigo continua na lista.',
    exemplo: 'deu 1000 em vez de 100: a correção é -900.',
  },
  'ficha.atributos': {
    titulo: 'De onde vem o total',
    texto: 'Toque no número para ver a conta.',
  },
  'ficha.atributosComImpeto': {
    titulo: 'Total e ímpeto',
    texto: 'Toque no número para ver a conta. O ímpeto é o efeito prático do atributo, calculado do total pela fórmula do Mestre.',
    exemplo: 'Ímpeto: "total * 3" com 15 dá 45.',
  },
  'ficha.impeto': {
    titulo: 'Ímpeto',
    texto: 'É o efeito prático do atributo, calculado do total pela fórmula do Mestre.',
    exemplo: '"total * 3" com 15 dá 45.',
  },
  'ficha.bonus': {
    titulo: 'De onde vem o bônus',
    texto: 'Parte de uma fórmula com seus atributos e soma classe, vantagens, itens, glória e outros.',
    exemplo: '9 + 1 + 2 = 12.',
  },
  'ficha.gloria': {
    titulo: 'Glória',
    texto: 'Bônus por feitos do personagem, à escolha do Mestre. Cada ciclo dá até um máximo; o que você não ganhar fica para trás ao renascer, e o que ganhou continua.',
    exemplo: '+2 por um feito marcante.',
  },
  'ficha.aptidoes': {
    titulo: 'De onde vem a aptidão',
    texto: 'Toque no número para ver a conta.',
  },
  'ficha.sorte': {
    titulo: 'Sorte',
    texto: 'É um bônus de talento ou favor anotado na aptidão.',
    exemplo: '+1 em Furtividade.',
  },
  'ficha.item.comprei': {
    titulo: 'Comprei ou ganhei',
    texto: 'Comprei tira o preço do seu dinheiro e anota no extrato. Ganhei põe o item na mochila sem descontar nada.',
    exemplo: 'comprar uma Adaga de 60 com 100 deixa 40.',
  },
  'ficha.numeroSorte': {
    titulo: 'Número da sorte',
    texto: 'Quando ele sai no d20, acontece um milagre. O Mestre conta qual. O Mestre pode travar a troca.',
    exemplo: 'Com o 8 escolhido, tirar 8 no d20.',
  },
  'ficha.vida': {
    titulo: 'De onde vem a vida',
    texto: 'Soma {atributoVida|o atributo de vida}, o nível, vantagens, itens, renascimentos e outros.',
    exemplo: '18 + 5 + 10 = 33.',
  },
  'ficha.essencia': {
    titulo: 'Essência',
    texto: 'É a energia para magias e poderes. Vem da média entre {atributoVida|o atributo da vida} e {atributoEssencia|o da essência}, arredondada para baixo, mais nível, vantagens, itens e outros.',
    exemplo: '10 e 13 dão 11; no nível 2, total 13.',
  },
  'ficha.ameaca': {
    titulo: 'Ameaça',
    texto: 'Mostra o quanto o personagem representa de perigo. Soma nível, itens, títulos, renascimentos e outros.',
    exemplo: '10 + 3 + 2 + 1 = 16.',
  },
  'ficha.pontos': {
    titulo: 'Pontos a distribuir',
    texto: 'Chegam quando você sobe de nível e ficam guardados até você usar.',
    exemplo: '{pontos|3 de atributo, 3 de aptidão e 2 de vantagem}.',
  },
  'ficha.status': {
    titulo: 'Rascunho',
    texto: 'O personagem ainda não foi concluído. Toque em "Continuar" para terminar.',
    exemplo: 'faltando 1 de 5 passos.',
  },
  'sessao.vida': {
    titulo: 'Vida',
    texto: 'Toque em −1 ou −5 quando levar dano e em +1 ou +5 ao se curar. O total vem de {atributoVida|um atributo}, do nível e de bônus.',
    exemplo: '14 − 5 = 9.',
  },
  'sessao.essencia': {
    titulo: 'Essência',
    texto: 'Gaste ao usar magia ou poder. Em zero, não dá para usar mais.',
    exemplo: '4 − 1 = 3.',
  },
  'sessao.membros': {
    titulo: 'Membros do corpo',
    texto: 'Toque na parte atingida para anotar o dano. Com dano igual ou maior que a vida dela, o membro fica perdido. O golpe tira no máximo o que resta na parte; fogo, queda e veneno vão em Corpo todo.',
    exemplo: 'braço com 9 e 9 de dano: perdido.',
  },
  'sessao.favoritas': {
    titulo: 'Aptidões favoritas',
    texto: 'Marque a estrela para a aptidão ficar à mão na Sessão. São até 4 por personagem.',
    exemplo: 'com Furtividade marcada, ela aparece no topo em qualquer aparelho.',
  },
  'config.vantagens.requisitoBonus': {
    titulo: 'Requisito de bônus',
    texto: 'A vantagem só é comprada com o bônus no valor mínimo. Itens equipados e efeitos passageiros não contam.',
    exemplo: 'com Raciocínio 3 e mais 2 de um anel, o requisito 5 não passa.',
  },
  'sessao.prospeccao': {
    titulo: 'Dados de prospecção',
    texto: 'São dados extras e raros que o Mestre entrega. Ao usar um, some o resultado à jogada e o Mestre confirma. Quem renasceu toca em "Tirei 20" quando tirar 20 no dado da mesa (o do aplicativo não conta) e ganha uma, que pode se perder no fim da sessão.',
    exemplo: 'você tem 2 d6; usando 1, sobra 1.',
  },
  'sessao.combate': {
    titulo: 'Para rolar',
    texto: 'Toque num bônus para ver o total de cada número do dado.',
    exemplo: 'bônus 6 com 12 no dado dá 18.',
  },
  'vantagens.saldo': {
    titulo: 'Pontos de vantagem',
    texto: 'Vêm dos níveis e, às vezes, da raça e da classe. Vantagem dada pelo Mestre ou pela classe não gasta ponto.',
    exemplo: '"Gastos 4 de 9 · Sobram 5".',
  },
  'vantagens.custo': {
    titulo: 'Custo',
    texto: 'Segue a fórmula que o Mestre definiu para esta vantagem. Ao subir, você paga a diferença, e nunca menos que 1.',
    exemplo: 'se o nível 1 custou 2 e o nível 2 custa 4, você paga 2.',
  },
  'vantagens.custoPorNivel': {
    titulo: 'Custo',
    texto: 'Cada nível é pago à parte, pela fórmula do Mestre, e custa pelo menos 1.',
    exemplo: 'se o nível 2 custa 4, você paga 4.',
  },
  'vantagens.origem': {
    titulo: 'De onde veio',
    texto: 'Comprada, dada pela classe ou raça, concedida pelo Mestre ou emprestada por um item equipado. As dadas e as de item não gastam pontos. A de item sai quando ele é desequipado.',
    exemplo: 'uma vantagem dada pela classe diz "não gastou ponto".',
  },
  'vantagens.insolitus': {
    titulo: 'Insólitus',
    texto: 'São traços especiais que o Mestre concede sem custo. Só ele tira.',
    exemplo: '1 traço, 0 pontos.',
  },
  'carga.penalidade': {
    titulo: 'Excesso de peso',
    texto: 'Passar do limite de carga pode baixar números da ficha, conforme o Mestre definiu. Eles voltam sozinhos quando o peso diminui.',
    exemplo: 'com limite de 32 kg, 42 kg passam 10 do limite.',
  },
  'ficha.carteira': {
    titulo: 'Dinheiro',
    texto: 'O que o personagem tem em cada moeda. Toque em + ao ganhar e em − ao gastar. O saldo não fica negativo.',
    exemplo: 'com 10 de Prata, gastar 3 deixa 7.',
  },
  'mesa.online': {
    titulo: 'Mesa online',
    texto: 'Para jogar à distância. O Mestre chama quem rola, e o resultado aparece para todos. Nada muda na ficha sozinho; a voz continua no Discord.',
    exemplo: 'Cuidado: se o Mestre compartilhar a tela, os segredos do Painel aparecem.',
  },
  'mochila.carga': {
    titulo: 'Carga',
    texto: 'É o peso que você leva contra o seu limite. O limite sai de {atributoCarga|o atributo de carga}, pela fórmula que o Mestre deu a ele.',
    exemplo: 'com a fórmula "total * 8", 15 dá 120 kg.',
  },
  'mochila.equipado': {
    titulo: 'Equipados',
    texto: 'Só itens equipados dão bônus.',
    exemplo: 'espada guardada soma 0; equipada com +1 soma 1.',
  },
  'mochila.passar': {
    titulo: 'Passar item',
    texto: 'O item vai para a outra ficha desequipado, com o desgaste, as notas e os efeitos dele.',
    exemplo: 'passar 3 de 10 flechas deixa 7 com você.',
  },
  'mochila.registro': {
    titulo: 'Registro de itens',
    texto: 'O que foi passado, recebido e gasto nesta ficha. O gasto pode ser desfeito.',
    exemplo: 'gastou uma poção por engano: toque em Desfazer.',
  },
  'mochila.durabilidade': {
    titulo: 'Durabilidade',
    texto: 'Quanto o item ainda aguenta; em zero ele quebra e para de dar bônus. O Mestre ajusta.',
    exemplo: '3 de 10.',
  },
  'mochila.raridade': {
    titulo: 'Itens disponíveis',
    texto: 'Algumas raridades só o Mestre entrega.',
    exemplo: 'você pode pegar "Comum", não "Lendário".',
  },
  'subirNivel.tela': {
    titulo: 'Você subiu de nível',
    texto: 'Distribua os pontos novos. O máximo de {maximos|vida e de essência} já subiu; {atual|os pontos atuais continuam como estavam}. Pode deixar para depois.',
    exemplo: '{pontos|3 de atributo, 3 de aptidão, 2 de vantagem}.',
  },
  'diario.visibilidade': {
    titulo: 'Quem vê',
    texto: 'Define se a anotação é só sua ou também de outros.',
    exemplo: '1 nota secreta e 1 compartilhada.',
  },
} as const satisfies Record<string, AjudaTexto>;

export type AjudaChave = keyof typeof AJUDA;
