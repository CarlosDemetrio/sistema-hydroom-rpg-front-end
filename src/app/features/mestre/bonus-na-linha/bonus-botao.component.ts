import { ChangeDetectionStrategy, Component, Input, inject } from '@angular/core';
import { ButtonDirective } from 'primeng/button';

import { BonusNaLinhaService } from './bonus-na-linha.service';

/** O "Bônus" da linha nas telas que ainda não leram o resumo. */
@Component({
  selector: 'app-bonus-botao',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonDirective],
  template: `
    <button pButton type="button" severity="secondary" [text]="true" class="gap-2" style="min-height: 44px"
      [attr.aria-label]="'Bônus de ' + ficha.nome" [attr.aria-expanded]="bonus.abertas().has(ficha.id)"
      [attr.aria-controls]="'painel-bonus-' + ficha.id" (click)="bonus.alternarLendo(jogoId, ficha.id)">
      <span>Bônus</span>
      <i class="pi" [class.pi-chevron-down]="!bonus.abertas().has(ficha.id)"
        [class.pi-chevron-up]="bonus.abertas().has(ficha.id)" aria-hidden="true"></i>
    </button>
  `,
})
export class BonusBotaoComponent {
  // Decorators: o Vitest compila em JIT e não liga input() pelo template
  @Input({ required: true }) ficha!: { id: number; nome: string };
  @Input({ required: true }) jogoId!: number;

  protected readonly bonus = inject(BonusNaLinhaService);
}
