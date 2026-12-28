import { ChangeDetectionStrategy, Component, Injector, computed, inject, input } from '@angular/core';
import { Router } from '@angular/router';
import { ButtonModule } from 'primeng/button';

import { FichaBusinessService } from '@core/services/business/ficha-business.service';
import { VoltarFechaService } from '@shared/voltar-fecha/voltar-fecha.service';

/** No detalhe de algo que vem do cadastro: o caminho do Mestre até ele */
@Component({
  selector: 'app-editar-no-cadastro',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonModule],
  template: `
    @if (visivel()) {
      <div class="flex flex-column gap-1 mt-3">
        <p-button label="Editar no cadastro" icon="pi pi-pencil" severity="secondary" [outlined]="true" [fluid]="true"
          (onClick)="abrir()" />
        <small class="text-color-secondary">A mudança vale para todos os personagens.</small>
      </div>
    }
  `,
  styles: `:host ::ng-deep .p-button { min-height: 44px; }`,
})
export class EditarNoCadastroComponent {
  private readonly injector = inject(Injector);

  readonly jogoId = input<number | null>(null);
  readonly tela = input<'vantagens' | 'itens' | 'habilidades'>('vantagens');
  /** Nulo para o que só existe nesta ficha */
  readonly nome = input<string | null>(null);

  protected readonly visivel = computed(() => {
    const jogoId = this.jogoId();
    // O serviço só é buscado quando há o que mostrar
    return !!jogoId && !!this.nome() && this.injector.get(FichaBusinessService).ligaNaConfiguracao(jogoId);
  });

  /** O detalhe fecha antes: a tela nova não pode abrir por baixo dele */
  protected abrir(): void {
    const voltar = this.injector.get(VoltarFechaService);
    const router = this.injector.get(Router);
    const destino = ['/mestre/config', this.tela()];
    const busca = this.nome();
    voltar.fecharTudo();
    voltar.depois(() => void router.navigate(destino, { queryParams: { busca } }));
  }
}
