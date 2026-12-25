import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CONTATO } from './contato';

/** Só afirma o que o código comprova: mudou o que se guarda ou quem vê, mude o texto. */
@Component({
  selector: 'app-privacidade',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  template: `
    <main class="surface-ground p-4 text-color" style="min-height: 100dvh">
      <article class="mx-auto line-height-3" style="max-width: 40rem; overflow-wrap: anywhere">
        <p class="m-0 text-color-secondary">Ficha Controlador RPG</p>
        <h1 class="text-3xl font-semibold mt-1 mb-4">Política de privacidade</h1>
        <p>
          O Ficha Controlador RPG guarda fichas de RPG de mesa. O Mestre configura o jogo e os jogadores
          usam as fichas. Esta página diz o que o app guarda, para quê e quem vê.
        </p>

        <h2 class="text-xl font-semibold mt-4 mb-2">O que recebemos do Google</h2>
        <p>
          Você entra com a sua conta do Google. Recebemos o nome, o e-mail, a foto do perfil e o
          identificador da conta. A senha do Google não chega até nós.
        </p>

        <h2 class="text-xl font-semibold mt-4 mb-2">O que você cria no app</h2>
        <p>
          Os jogos e a sua participação neles, as fichas, as anotações, os avisos e as imagens que você
          envia, inclusive a foto de perfil, se você trocar a do Google por outra.
        </p>

        <h2 class="text-xl font-semibold mt-4 mb-2">Cookies e o que fica no seu aparelho</h2>
        <p>
          Um cookie de sessão mantém você conectado por até 30 dias. O navegador também guarda no
          aparelho a aparência escolhida, cópias de fichas e regras, mudanças ainda não enviadas e as
          imagens já abertas. O botão Sair apaga as cópias e as mudanças da sua conta; as imagens
          continuam no cache do navegador até você limpar os dados dele. Se a sessão apenas vencer,
          nada disso é apagado. O app não usa ferramentas de anúncio nem de análise de visitas.
        </p>
        <p class="mt-2">
          Para proteger o serviço, o servidor usa o endereço de internet (IP) para limitar o excesso de
          pedidos e pode anotá-lo nos registros de funcionamento.
        </p>

        <h2 class="text-xl font-semibold mt-4 mb-2">Para que usamos</h2>
        <p>
          Para você entrar, para liberar o seu acesso, para identificar você na mesa e para mostrar e
          calcular as fichas.
        </p>

        <h2 class="text-xl font-semibold mt-4 mb-2">Quem vê</h2>
        <ul class="pl-3 m-0">
          <li>Quem participa do mesmo jogo que você vê o seu nome e a sua foto.</li>
          <li>
            Se você é Mestre, qualquer conta liberada vê o seu nome na lista de jogos para pedir
            entrada. Se você pede para entrar em um jogo, o Mestre vê o seu nome.
          </li>
          <li>O Mestre do jogo vê as fichas, as anotações e as imagens dos jogadores daquele jogo.</li>
          <li>Outro jogador não abre a sua ficha.</li>
          <li>
            O administrador do sistema vê o nome, o e-mail e a foto das contas e pode acessar jogos e
            fichas.
          </li>
        </ul>

        <h2 class="text-xl font-semibold mt-4 mb-2">Onde fica</h2>
        <p>
          O aplicativo e o banco de dados ficam em um servidor próprio. As telas são entregues pela
          Cloudflare, por onde também passa a comunicação com o servidor, e as imagens enviadas ficam
          guardadas na Cloudflare. A entrada é feita pelo Google, e a foto do perfil é carregada direto do
          Google.
        </p>
        <p class="mt-2">
          O banco de dados que está no ar tem uma cópia de segurança diária, guardada na Cloudflare
          (R2). As cópias antigas não são apagadas automaticamente.
        </p>

        <h2 class="text-xl font-semibold mt-4 mb-2">Como pedir a exclusão</h2>
        <p>
          Para pedir a exclusão da sua conta e dos seus dados, fale com: <strong>{{ contato }}</strong>.
        </p>
        <p class="mt-2">
          Apagar algo dentro do app pode apenas esconder o registro, que continua no banco de dados. Se
          você quer a remoção completa, diga isso no pedido.
        </p>
        <p class="mt-2">Dados apagados podem continuar nas cópias de segurança antigas.</p>
        <nav class="flex flex-wrap column-gap-4 mt-5" aria-label="Outras páginas">
          <a class="text-primary py-3" routerLink="/">Início</a>
          <a class="text-primary py-3" routerLink="/termos">Termos de uso</a>
        </nav>
      </article>
    </main>
  `,
})
export class PrivacidadeComponent {
  protected readonly contato = CONTATO;
}
