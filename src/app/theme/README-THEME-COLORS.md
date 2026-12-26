# Mudar ou criar um tema

Cada tema é um arquivo em `temas/`: `escama.ts`, `runa.ts` e `animus.ts`. O que os três têm em comum está em `comum.ts`.

## Mudar uma cor

Abra o arquivo do tema. As cores estão em dois lugares:

- **No bloco `CSS`**, as cores que só este sistema tem. Existem duas vezes: em `:root`, para o claro, e em `html.app-dark`, para o escuro. Exemplo: `--app-vida` é a barra de vida, `--app-faixa` é o topo da tela.
- **Em `criarPreset`**, as cores que o PrimeNG usa: `primary` é a cor dos botões; `surface`, dentro de `claro` e `escuro`, são os cinzas do fundo ao texto.

Mudou `--app-faixa`? Mude junto o campo `barra` do tema em `temas/index.ts`: é a cor da barra do navegador no celular. Um teste cobra que as duas sejam iguais.

No componente, use sempre o nome (`var(--app-vida)`), nunca o código da cor.

## Criar um tema

1. Copie `runa.ts` com outro nome e troque as cores, as letras e os desenhos.
2. Ponha os arquivos da letra em `public/fontes/`, com a licença ao lado (`LICENCA-nome.txt`). O nome é
   `<nome>.<8 primeiros do SHA-256>.woff2` (`shasum -a 256 arquivo`): o aparelho guarda por um ano.
3. Acrescente o tema à lista `TEMAS` e ao tipo `TemaId`, em `temas/index.ts`. Com isso ele já aparece em "Aparência".

## Conferir

```bash
npm run test:arquivo -- src/app/theme
```

Os testes passam por todos os temas da lista e cobram contraste de 4,5 para 1 nos textos e de 3 para 1 nas bordas de campo. Depois, abra a tela no claro e no escuro: o teste não vê se ficou bonito, nem se a letra carregou.
