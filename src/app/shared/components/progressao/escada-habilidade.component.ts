import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { HabilidadeConfig } from '@core/models/habilidade-config.model';

/** A habilidade de um degrau ao outro, com o que cada um faz */
@Component({
  selector: 'app-escada-habilidade',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ol class="list-none m-0 p-0">
      @for (d of degraus(); track d.id) {
        <li class="py-2 border-bottom-1 surface-border quebra" [attr.aria-current]="d.id === atualId() ? 'step' : null">
          <span class="block" [class.font-bold]="d.id === atualId()">
            @if (d.nivelMinimo) { Nível {{ d.nivelMinimo }} · }{{ d.nome }}
            @if (comEssencia() && d.custoEssencia) { · {{ d.custoEssencia }} de essência }
          </span>
          @if (d.id === atualId()) {
            <span class="block text-sm text-color-secondary">você está aqui</span>
          }
          @if (d.danoEfeito) {
            <span class="block">{{ d.danoEfeito }}</span>
          }
          @if (d.descricao) {
            <span class="block text-sm text-color-secondary descricao">{{ d.descricao }}</span>
          }
        </li>
      }
    </ol>
  `,
  styles: `
    .quebra { overflow-wrap: anywhere; }
    .descricao { white-space: pre-line; }
  `,
})
export class EscadaHabilidadeComponent {
  degraus = input.required<HabilidadeConfig[]>();
  atualId = input<number | null>(null);
  comEssencia = input(true);
}
