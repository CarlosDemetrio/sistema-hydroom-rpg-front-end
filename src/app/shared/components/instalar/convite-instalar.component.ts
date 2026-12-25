import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ButtonModule } from '@openng/optimus-ui/button';
import { InstalarService } from '@core/services/instalar.service';
import { urlAtual } from './url-atual';

/** Só em telas de lista: nunca na ficha (aba Sessão) nem na criação de personagem. */
const TELAS = ['/dashboard', '/jogador/fichas', '/jogador/jogos', '/mestre/jogos', '/mestre/dashboard'];

/** Convite no fluxo da página, para nunca cobrir as ações fixas. */
@Component({
  selector: 'app-convite-instalar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonModule],
  template: `
    @if (instalar.convidar() && telas.includes(url())) {
      <section class="surface-card border-bottom-1 surface-border p-3" aria-label="Instalar no celular">
        <p class="m-0 mb-2 text-color">Instale para abrir pelo ícone, em tela cheia.</p>
        <div class="flex flex-wrap gap-2">
          <p-button label="Instalar no celular" icon="pi pi-download" [style]="alvo" (onClick)="instalar.instalar()" />
          <p-button label="Agora não" severity="secondary" [text]="true" [style]="alvo" (onClick)="instalar.dispensar()" />
        </div>
      </section>
    }
  `,
})
export class ConviteInstalarComponent {
  protected readonly instalar = inject(InstalarService);
  protected readonly url = urlAtual();
  protected readonly telas = TELAS;
  protected readonly alvo = { minHeight: '44px' };
}
