import { Component, computed, input, output } from '@angular/core';
import { ButtonModule } from 'primeng/button';

import { DESENHOS } from './tema/desenhos';

/**
 * Vazio, busca sem resultado, erro ao abrir a tela e sem acesso: escudo com o ícone da tela,
 * título, uma frase e, se a pessoa pode agir, um botão.
 *
 * Usage:
 * ```html
 * <app-empty-state icon="pi pi-id-card" message="Nenhum personagem ainda"
 *   description="Crie o primeiro." actionLabel="Criar personagem" actionIcon="pi pi-plus" />
 * ```
 */
@Component({
  selector: 'app-empty-state',
  standalone: true,
  imports: [ButtonModule],
  template: `
    <div class="flex flex-column align-items-center justify-content-center gap-3 px-3 py-6 text-center">
      @if (icon()) {
        <span class="escudo" aria-hidden="true">
          <svg viewBox="0 0 64 64" width="64" height="64"><path [attr.d]="forma" /></svg>
          <i [class]="classeDoIcone()"></i>
        </span>
      }

      <div class="flex flex-column gap-2" style="max-width: 24rem">
        <h3 class="m-0 text-color">{{ message() }}</h3>

        @if (description()) {
          <p class="text-base text-color-secondary m-0">{{ description() }}</p>
        }
      </div>

      @if (actionLabel()) {
        <div class="w-full md:w-auto">
          <p-button
            [label]="actionLabel()"
            [icon]="actionIcon()"
            [severity]="discreto() ? 'secondary' : undefined"
            [outlined]="discreto()"
            [fluid]="true"
            (onClick)="action.emit()"
          />
        </div>
      }
      <!-- Quando há mais de um caminho, como "Cadastrar raridades" -->
      <ng-content />
    </div>
  `,
  styles: [`
    .escudo { position: relative; display: grid; place-items: center; width: 64px; height: 64px; }
    .escudo svg { position: absolute; inset: 0; fill: var(--app-faixa); }
    .escudo i { position: relative; font-size: 24px; color: var(--app-faixa-texto); }
    h3 { font: var(--app-peso-titulo, 700) 24px/1.25 var(--app-fonte-titulo, serif); overflow-wrap: anywhere; }
  `],
})
export class EmptyStateComponent {
  protected readonly forma = DESENHOS.forma;

  icon = input<string>('pi pi-inbox');
  message = input<string>('Nenhum item encontrado');
  description = input<string>('');
  /** Rótulo do botão que resolve o vazio; sem ele não há botão */
  actionLabel = input<string>('');
  actionIcon = input<string>('');
  /** Ação que só desfaz o que a pessoa fez, como limpar a busca */
  discreto = input(false);
  action = output<void>();

  /** Aceita "pi-book" e "pi pi-book" */
  protected classeDoIcone = computed(() => {
    const classes = this.icon().split(' ').filter((c) => c && c !== 'pi');
    return ['pi', ...classes].join(' ');
  });
}
