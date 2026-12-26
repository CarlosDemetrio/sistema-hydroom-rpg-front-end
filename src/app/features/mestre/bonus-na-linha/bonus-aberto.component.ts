import { ChangeDetectionStrategy, Component, Input, inject } from '@angular/core';
import { ButtonModule } from 'primeng/button';
import { SkeletonModule } from 'primeng/skeleton';

import { FichaResumo } from '@core/models/ficha.model';
import { BonusDaFichaComponent } from '@shared/components/parcelas/bonus-da-ficha.component';
import { BonusNaLinhaService } from './bonus-na-linha.service';

/** O que abre embaixo da linha: os bônus, ou a espera e a falha da leitura deles. */
@Component({
  selector: 'app-bonus-aberto',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [BonusDaFichaComponent, ButtonModule, SkeletonModule],
  template: `
    @if (resumo) {
      <app-bonus-da-ficha [resumo]="resumo" [jogoId]="jogoId" [vantagens]="bonus.vantagens()[ficha.id] ?? null"
        (abrir)="bonus.abrirConta(jogoId, ficha, $event)" (lerVantagens)="bonus.lerVantagens(jogoId, ficha.id)" />
    } @else if (falhou) {
      <div class="flex flex-wrap align-items-center gap-2">
        <span class="text-sm text-color-secondary" role="alert">Não carregou</span>
        <p-button label="Tentar de novo" severity="secondary" [text]="true" [style]="{ 'min-height': '44px' }"
          [ariaLabel]="'Tentar de novo ' + ficha.nome" (onClick)="bonus.lerResumo(ficha.id)" />
      </div>
    } @else {
      <p-skeleton height="4rem" />
    }
  `,
})
export class BonusAbertoComponent {
  // Decorators: o Vitest compila em JIT e não liga input() pelo template
  @Input({ required: true }) ficha!: { id: number; nome: string };
  @Input({ required: true }) jogoId!: number;
  @Input() resumo?: FichaResumo;
  @Input() falhou = false;

  protected readonly bonus = inject(BonusNaLinhaService);
}
