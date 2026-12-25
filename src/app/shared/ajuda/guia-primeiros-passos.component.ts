import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { Router } from '@angular/router';
import { ButtonModule } from '@openng/optimus-ui/button';
import { DialogModule } from '@openng/optimus-ui/dialog';

import { GuiaService } from './guia.service';
import { GUIA } from './guia.textos';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';

/** Diálogo "primeiros passos": um host só, aberto pelo GuiaService */
@Component({
  selector: 'app-guia-primeiros-passos',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [VOLTAR_FECHA, ButtonModule, DialogModule],
  template: `
    <p-dialog
      [header]="guia().titulo"
      [visible]="servico.visivel()"
      (visibleChange)="aoMudar($event)"
      [modal]="true"
      [draggable]="false"
      [resizable]="false"
      [style]="{ width: 'min(32rem, 95vw)' }"
    >
      <ol class="flex flex-column gap-3 m-0 p-0 list-none">
        @for (passo of guia().passos; track passo.titulo; let i = $index) {
          <li class="guia-passo flex align-items-center gap-3">
            <span class="font-bold text-primary" aria-hidden="true">{{ i + 1 }}</span>
            <div class="flex-1 min-w-0">
              <p class="font-semibold m-0">{{ passo.titulo }}</p>
              <p class="text-color-secondary m-0">{{ passo.frase }}</p>
            </div>
            @if (passo.rota) {
              <p-button
                label="Ir"
                [ariaLabel]="'Ir: ' + passo.titulo"
                [outlined]="true"
                [style]="{ 'min-height': '44px' }"
                (onClick)="ir(passo.rota)"
              />
            }
          </li>
        }
      </ol>

      <ng-template #footer>
        <div class="flex flex-column gap-2 w-full">
          <p class="text-color-secondary text-sm m-0">
            Para rever, toque na sua foto e em Primeiros passos.
          </p>
          <p-button
            label="Fechar"
            ariaLabel="Fechar o guia"
            styleClass="w-full"
            [style]="{ 'min-height': '44px' }"
            (onClick)="servico.fechar()"
          />
        </div>
      </ng-template>
    </p-dialog>
  `,
})
export class GuiaPrimeirosPassosComponent {
  protected servico = inject(GuiaService);
  private router = inject(Router);

  protected guia = computed(() => GUIA[this.servico.papel()]);

  protected ir(rota: string): void {
    this.servico.fechar();
    this.router.navigateByUrl(rota);
  }

  protected aoMudar(visivel: boolean): void {
    if (!visivel) this.servico.fechar();
  }
}
