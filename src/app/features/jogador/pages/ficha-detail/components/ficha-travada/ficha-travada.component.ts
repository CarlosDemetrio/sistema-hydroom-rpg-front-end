import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { ButtonModule } from '@openng/optimus-ui/button';
import { TagModule } from '@openng/optimus-ui/tag';

import { Ficha, miniaturaDoAvatar } from '@models/ficha.model';
import { VoltarDaTelaDirective } from '@shared/components/instalar/voltar-da-tela';
import { EmptyStateComponent } from '@shared/components/empty-state.component';
import { EmblemaComponent } from '@shared/components/tema/emblema.component';
import { FaixaComponent } from '@shared/components/tema/faixa.component';

/** FichaTravadaComponent — DUMB: NPC que o Jogador vê sem estatísticas, só nome e imagem. */
@Component({
  selector: 'app-ficha-travada',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [VoltarDaTelaDirective, FaixaComponent, EmblemaComponent, EmptyStateComponent, ButtonModule, TagModule],
  template: `
    <app-faixa>
      <p-button antes appVoltarDaTela icon="pi pi-arrow-left" severity="secondary" [text]="true" [rounded]="true"
        [style]="{ minWidth: '44px', minHeight: '44px' }" ariaLabel="Voltar" (onClick)="voltar.emit()" />
      <app-emblema emblema [nome]="ficha().nome" [foto]="foto()" />
      <div titulo>
        <h1>{{ ficha().nome }}@if (ficha().titulo; as titulo) {<span class="titulo-ficha">, {{ titulo }}</span>}</h1>
        <p-tag value="NPC" severity="secondary" />
      </div>
    </app-faixa>
    <app-empty-state icon="pi pi-lock" message="O Mestre ainda não liberou esta ficha"
      actionLabel="Voltar para as fichas" (action)="voltar.emit()" />
  `,
  styles: `.titulo-ficha { font-size: .65em; font-weight: 400; }`,
})
export class FichaTravadaComponent {
  ficha = input.required<Ficha>();
  voltar = output<void>();

  protected foto = computed(() => miniaturaDoAvatar(this.ficha()));
}
