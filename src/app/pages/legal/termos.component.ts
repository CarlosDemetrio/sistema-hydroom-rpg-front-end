import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CONTATO } from './contato';

@Component({
  selector: 'app-termos',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  template: `
    <main class="surface-ground p-4 text-color" style="min-height: 100dvh">
      <article class="mx-auto line-height-3" style="max-width: 40rem; overflow-wrap: anywhere">
        <p class="m-0 text-color-secondary">Ficha Controlador RPG</p>
        <h1 class="text-3xl font-semibold mt-1 mb-4">Termos de uso</h1>
        <p>
          O Ficha Controlador RPG é um app de fichas de RPG de mesa, para uso casual entre quem joga. Ao
          entrar, você concorda com estes termos.
        </p>

        <h2 class="text-xl font-semibold mt-4 mb-2">Acesso</h2>
        <p>
          A entrada é feita com a conta do Google. Uma conta nova só usa o app depois que o administrador
          aprova, e o administrador pode bloquear o acesso.
        </p>

        <h2 class="text-xl font-semibold mt-4 mb-2">O que você envia</h2>
        <p>
          Você é responsável pelos textos e imagens que coloca no app. Envie apenas o que você tem o
          direito de usar e nada que seja ilegal ou ofensivo.
        </p>

        <h2 class="text-xl font-semibold mt-4 mb-2">Disponibilidade</h2>
        <p>
          Não há garantia de que o app esteja sempre no ar ou de que os dados nunca se percam. Guarde com
          você o que for importante.
        </p>

        <h2 class="text-xl font-semibold mt-4 mb-2">Contato</h2>
        <p>Dúvidas e pedidos: <strong>{{ contato }}</strong>.</p>
        <nav class="flex flex-wrap column-gap-4 mt-5" aria-label="Outras páginas">
          <a class="text-primary py-3" routerLink="/">Início</a>
          <a class="text-primary py-3" routerLink="/privacidade">Política de privacidade</a>
        </nav>
      </article>
    </main>
  `,
})
export class TermosComponent {
  protected readonly contato = CONTATO;
}
