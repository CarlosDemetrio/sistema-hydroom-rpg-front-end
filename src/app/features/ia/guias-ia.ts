/**
 * Textos dos guias de conexão. Tudo o que muda quando uma IA muda está aqui.
 *
 * Antes de publicar, conferir o nome dos menus em cada IA e trocar `conferidoEm`.
 * `testado` só vira true depois do teste de aceite com a IA de verdade.
 */
export interface DadosConexao {
  endereco: string;
  chave: string;
}

export interface PassoGuia {
  texto: string;
  /** O que a pessoa copia neste passo. */
  copiar?: (dados: DadosConexao) => string;
  /** Nome do que é copiado, para o botão e o leitor de tela. */
  rotulo?: string;
}

export interface CaminhoGuia {
  nome: string;
  /** Funciona com login, sem chave: o jogo e o nível são escolhidos na tela de autorização. */
  exigeLogin?: boolean;
  passos: PassoGuia[];
}

export interface GuiaIa {
  id: string;
  nome: string;
  /** Uma linha na escolha: por onde se conecta hoje. */
  resumo: string;
  /** O que a pessoa precisa saber antes de começar. */
  aviso?: string;
  caminhos: CaminhoGuia[];
  conferidoEm: string;
  testado: boolean;
}

/** Depende da conexão por login no servidor (BE-72). */
export const LOGIN_DISPONIVEL = true;

const CONFERIDO = '25/12/2026';
const ENDERECO = (d: DadosConexao) => d.endereco;
const CABECALHO = (d: DadosConexao) => `Bearer ${d.chave}`;

export const GUIAS: GuiaIa[] = [
  {
    id: 'claude',
    nome: 'Claude',
    resumo: 'Pelo aplicativo, com login ou chave, ou pelo Claude Code',
    aviso: 'No plano grátis do Claude cabe um conector só.',
    conferidoEm: CONFERIDO,
    testado: false,
    caminhos: [
      {
        nome: 'Aplicativo com login',
        exigeLogin: true,
        passos: [
          { texto: 'No site do Claude, abra Conectores (claude.ai/customize/connectors). Escolha “Add” e depois “Add custom connector”.' },
          { texto: 'Cole este endereço e continue. Se aparecer “Sign-in method”, deixe em “OAuth”.', copiar: ENDERECO, rotulo: 'endereço' },
          { texto: 'Toque em “Connect” e entre com a sua conta.' },
        ],
      },
      {
        nome: 'Aplicativo',
        passos: [
          { texto: 'No site do Claude, abra Conectores (claude.ai/customize/connectors). Escolha “Add” e depois “Add custom connector”.' },
          { texto: 'Cole este endereço e continue.', copiar: ENDERECO, rotulo: 'endereço' },
          { texto: 'Em “Sign-in method”, escolha “API key” e cole a chave acima. Em “Send as”, escolha “Authorization: Bearer”.' },
          { texto: 'Se aparecer “Request headers” no lugar disso, escolha “authorization” e cole este valor.', copiar: CABECALHO, rotulo: 'valor do cabeçalho' },
        ],
      },
      {
        nome: 'Claude Code',
        passos: [
          {
            texto: 'Rode este comando no terminal.',
            copiar: (d) => `claude mcp add --transport http klayrah ${d.endereco} --header "Authorization: Bearer ${d.chave}"`,
            rotulo: 'comando',
          },
        ],
      },
    ],
  },
  {
    id: 'chatgpt',
    nome: 'ChatGPT',
    resumo: 'Pelo site, com login, ou pelo Codex',
    aviso: 'O aplicativo do ChatGPT não aceita chave, e a OpenAI só confirma este tipo de conexão nos planos Business, Enterprise e Edu, no site. Com chave, use o Codex.',
    conferidoEm: CONFERIDO,
    testado: false,
    caminhos: [
      {
        nome: 'ChatGPT',
        exigeLogin: true,
        passos: [
          { texto: 'No site do ChatGPT, abra Plugins, toque em + e escolha “Add custom MCP server”.' },
          { texto: 'Cole este endereço e entre com a sua conta quando ele pedir.', copiar: ENDERECO, rotulo: 'endereço' },
        ],
      },
      {
        nome: 'Codex',
        passos: [
          {
            texto: 'Abra o arquivo ~/.codex/config.toml e cole isto no fim.',
            copiar: (d) => `[mcp_servers.klayrah]\nurl = "${d.endereco}"\nhttp_headers = { "Authorization" = "Bearer ${d.chave}" }`,
            rotulo: 'configuração',
          },
          { texto: 'Salve e abra o Codex de novo.' },
        ],
      },
    ],
  },
  {
    id: 'gemini',
    nome: 'Gemini',
    resumo: 'Pelo Gemini CLI ou, nos Estados Unidos, pelo site',
    aviso: 'O aplicativo do Gemini só aceita este tipo de conexão nos Estados Unidos e em inglês. No Brasil, use o Gemini CLI.',
    conferidoEm: CONFERIDO,
    testado: false,
    caminhos: [
      {
        nome: 'Gemini',
        exigeLogin: true,
        passos: [
          { texto: 'No site do Gemini, adicione um aplicativo personalizado com este endereço e entre com a sua conta.', copiar: ENDERECO, rotulo: 'endereço' },
        ],
      },
      {
        nome: 'Gemini CLI',
        passos: [
          {
            texto: 'Rode este comando no terminal.',
            copiar: (d) => `gemini mcp add --transport http --header "Authorization: Bearer ${d.chave}" klayrah ${d.endereco}`,
            rotulo: 'comando',
          },
        ],
      },
    ],
  },
  {
    id: 'muse',
    nome: 'Muse',
    resumo: 'Pelo aplicativo, com login, ou pelo Muse Code',
    aviso: 'A Meta não confirma que o aplicativo do Muse aceita este tipo de conexão. Com chave, use o Muse Code.',
    conferidoEm: CONFERIDO,
    testado: false,
    caminhos: [
      {
        nome: 'Muse',
        exigeLogin: true,
        passos: [
          {
            texto: 'Mande esta mensagem para o Muse.',
            copiar: (d) => `Crie um conector personalizado para o servidor MCP neste endereço: ${d.endereco}. Ele pede login: me mostre a tela para eu entrar com a minha conta.`,
            rotulo: 'mensagem',
          },
        ],
      },
      {
        nome: 'Muse Code',
        passos: [
          {
            texto: 'Abra o arquivo ~/.config/muse/settings.json e cole isto. Se ele já tiver conteúdo, acrescente só o bloco “klayrah” em “mcp_servers”.',
            copiar: (d) => JSON.stringify({
              schema_version: 1,
              mcp_servers: {
                klayrah: { transport: 'streamable_http', url: d.endereco, headers: { Authorization: `Bearer ${d.chave}` } },
              },
            }, null, 2),
            rotulo: 'configuração',
          },
          { texto: 'Salve e abra o Muse Code de novo.' },
        ],
      },
    ],
  },
  {
    id: 'outra',
    nome: 'Outra IA',
    resumo: 'Qualquer uma que aceite servidor MCP com chave',
    conferidoEm: CONFERIDO,
    testado: false,
    caminhos: [
      {
        nome: 'Outra IA',
        passos: [
          { texto: 'Procure onde ela adiciona um servidor MCP remoto (HTTP) e cole este endereço.', copiar: ENDERECO, rotulo: 'endereço' },
          { texto: 'No cabeçalho “Authorization”, cole este valor.', copiar: CABECALHO, rotulo: 'valor do cabeçalho' },
        ],
      },
    ],
  },
];

export const caminhoPorLogin = (guia: GuiaIa): CaminhoGuia | undefined =>
  caminhosDe(guia).find((c) => c.exigeLogin);

export const caminhosDe = (guia: GuiaIa, comLogin = LOGIN_DISPONIVEL): CaminhoGuia[] =>
  guia.caminhos.filter((c) => comLogin || !c.exigeLogin);
