# Ficha Controlador · telas

As telas das fichas de RPG de mesa em que o Mestre escolhe as regras.

O jogador usa no celular, na mesa; o Mestre conduz pelo computador ou pelo celular. É um aplicativo Angular com PrimeNG. Os dados e as contas que valem ficam no [servidor](https://github.com/CarlosDemetrio/sistema-hydroom-rpg-back-end).

![Tela Meus jogos no celular, nos três temas: Escama em verde, Runa em preto e Animus em roxo](docs/imagens/temas-celular.webp)
*A mesma tela em Escama, Runa e Animus. Mudam as cores, a letra dos títulos, os cantos e o desenho sob a faixa; o conteúdo fica no lugar.*

## Rodar na sua máquina

Comece pelo [README do servidor](https://github.com/CarlosDemetrio/sistema-hydroom-rpg-back-end#subir-na-sua-máquina): com Git e Docker, um comando sobe tudo, estas telas inclusive, em http://localhost:4201. O código de `src/` é lido da sua pasta: salve um arquivo e a página se atualiza.

Para rodar as telas fora do Docker, com Node 22 e o servidor já no ar, pare só as telas e suba as suas. O comentário diz em que pasta rodar:

```bash
docker compose -f compose.yaml -f compose.teste.yaml stop frontend   # na pasta do servidor
npm ci                                                               # na pasta das telas
npm run start:local
```

O endereço continua http://localhost:4201. Os pedidos de `/api` seguem para o servidor na porta 8081.

## Testar

```bash
export CASOS_CALCULO=../sistema-hydroom-rpg-back-end/src/test/resources/calculos/casos-calculo.json

npm run test:arquivo -- src/app/theme   # um arquivo ou uma pasta
npm run test:alterados                  # o que as suas mudanças afetam
npm test                                # tudo
npm run lint                            # só os arquivos alterados
npm run build                           # a versão de publicar
```

A primeira linha aponta para as contas de exemplo do servidor. A tela e o servidor fazem as mesmas contas, cada um no seu código, e os dois são testados com a mesma lista. Sem ela, um teste falha dizendo que não achou o arquivo.

## Mapa do código

Tudo em `src/app/`.

| Quero mexer em | Comece por |
|---|---|
| Uma tela do Mestre | `features/mestre/pages/` |
| Uma tela do jogador | `features/jogador/pages/` |
| Um cadastro do Mestre (raças, itens, condições) | `features/mestre/pages/config/configs/`; o que é comum está em `shared/components/config-dialogo/` |
| A conta que aparece antes de salvar | `core/calculo/calculo-ficha.ts` |
| Um pedido ao servidor | `core/services/api/` |
| O que se atualiza sozinho quando outra pessoa mexe | `core/services/tempo-real/` |
| Os textos do botão de ajuda | `shared/ajuda/ajuda.textos.ts` |
| Um tema | `theme/temas/` |

A conta feita aqui é para responder na hora. Enquanto o jogador distribui pontos, a tela já mostra a vida nova; ao salvar, fica o número que o servidor devolve.

## Padrão de telas

A regra é usar o PrimeNG como ele vem. Nosso é só a cor, a letra, os cantos e os desenhos do tema. Antes de criar um componente, veja se um destes resolve:

| Preciso de | Uso |
|---|---|
| Título da tela | `app-faixa`; com botão de voltar, `app-page-header` |
| Botão principal no celular | `app-barra-acoes`, presa embaixo; no computador, o botão fica na faixa |
| Saber se é celular | `TelaCelular.celular()`, nunca a largura medida na tela |
| Lista vazia ou erro ao carregar | `app-empty-state`, com o que fazer em seguida |
| Formulário de um cadastro | `app-rodape-dialogo` nos botões e `erroDoCampo` no aviso de cada campo |
| Explicar um termo do jogo | `app-ajuda` |

E o que conferir antes de dar uma tela por pronta:

- Em 390 px de largura primeiro, depois em 1440 px; no claro e no escuro.
- Uma ação principal por tela. O botão diz o que faz: "Criar jogo", não "Confirmar".
- Área de toque de pelo menos 44 px. Nada rola para o lado.
- Nenhuma cor escrita no componente. Vida é `var(--app-vida)`; cada tema dá o tom dela.

## Temas

São três: Escama (o padrão), Runa e Animus. Cada um tem claro e escuro, e a escolha fica guardada no aparelho.

![Meus jogos no computador, no tema Escama escuro](docs/imagens/meus-jogos-escuro.webp)
*O mesmo tema no escuro. A faixa do topo não muda de cor; o fundo, os cartões e o botão, sim.*

Um tema é um arquivo só, com cores, letras e desenhos. Os testes conferem o contraste de cada um. Os prints saem do [roteiro que fica no servidor](https://github.com/CarlosDemetrio/sistema-hydroom-rpg-back-end/tree/main/scripts/prints).

Próximo passo: [mudar ou criar um tema](src/app/theme/README-THEME-COLORS.md).

## Licença

Código sob a licença [MIT](LICENSE). As fontes em `public/fontes/` seguem a licença própria de cada uma, no arquivo `LICENCA-*.txt` ao lado delas.
