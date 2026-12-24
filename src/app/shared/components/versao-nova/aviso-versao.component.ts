import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { VersaoNovaService } from '@core/services/versao-nova.service';

/** A tela pedida não abriu por falta de um pedaço do app: diz e oferece tentar de novo. */
@Component({
  selector: 'app-aviso-versao',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonModule, MessageModule],
  template: `
    @if (versao.erro(); as erro) {
      <div class="sticky top-0 p-3 surface-ground" style="z-index: 1200">
        <p-message severity="warn" icon="pi pi-exclamation-triangle">
          <div class="flex flex-column md:flex-row align-items-start md:align-items-center gap-3">
            <span>
              {{ erro === 'gravacao' ? 'O que está na tela ainda não foi gravado.' : 'Não foi possível abrir a tela.' }}
              Confira a conexão e tente de novo.
            </span>
            <p-button label="Tentar novamente" [style]="{ minHeight: '44px' }" (onClick)="versao.tentarNovamente()" />
          </div>
        </p-message>
      </div>
    }
  `,
})
export class AvisoVersaoComponent {
  protected readonly versao = inject(VersaoNovaService);
}
