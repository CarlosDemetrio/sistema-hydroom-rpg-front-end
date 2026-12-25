import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
} from '@angular/core';
import { Location } from '@angular/common';
import { Router } from '@angular/router';
import { ButtonModule } from '@openng/optimus-ui/button';
import { TooltipModule } from '@openng/optimus-ui/tooltip';
import { AjudaComponent } from '../../ajuda/ajuda.component';
import { AjudaChave, AjudaValores } from '../../ajuda/ajuda.textos';
import { FaixaComponent } from '../tema/faixa.component';

/**
 * PageHeaderComponent (DUMB)
 *
 * Cabeçalho de página reutilizável com botão voltar e título.
 *
 * Usage:
 * ```html
 * <app-page-header title="Meus Jogos" />
 * <app-page-header title="Detalhes" backRoute="/mestre/jogos" />
 * <app-page-header title="Jogos" subtitle="Suas mesas">
 *   <p-button acoes label="Novo jogo" />
 * </app-page-header>
 * ```
 *
 * - Se backRoute for null ou omitido: usa location.back()
 * - Se backRoute for string: navega para a rota fornecida
 */
import { VoltarDaTelaDirective } from '@shared/components/instalar/voltar-da-tela';
@Component({
  selector: 'app-page-header',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [VoltarDaTelaDirective, AjudaComponent, ButtonModule, TooltipModule, FaixaComponent],
  template: `
    <app-faixa>
      <p-button
        antes
        appVoltarDaTela
        icon="pi pi-arrow-left"
        [text]="true"
        severity="secondary"
        [rounded]="true"
        (onClick)="voltar()"
        ariaLabel="Voltar"
        pTooltip="Voltar"
        tooltipPosition="right"
      />
      <div titulo>
        <div class="flex align-items-center gap-1">
          <h1>{{ title() }}</h1>
          @if (ajuda(); as chave) {
            <app-ajuda [chave]="chave" [valores]="ajudaValores()" />
          }
        </div>
        @if (subtitle()) {
          <p class="resumo">{{ subtitle() }}</p>
        }
      </div>
      <div acoes class="acoes flex flex-column md:flex-row flex-wrap gap-2 w-full md:w-auto">
        <ng-content select="[acoes]" />
      </div>
    </app-faixa>
  `,
  styles: [`
    :host { display: block; }
    .acoes:empty { display: none !important; }
  `],
})
export class PageHeaderComponent {
  title = input.required<string>();
  subtitle = input<string>('');
  backRoute = input<string | null>(null);
  /** Chave do "?" ao lado do título */
  ajuda = input<AjudaChave | null>(null);
  ajudaValores = input<AjudaValores>({});

  private location = inject(Location);
  private router = inject(Router);

  voltar(): void {
    const route = this.backRoute();
    if (route) {
      this.router.navigate([route]);
    } else {
      this.location.back();
    }
  }
}
