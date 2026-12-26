import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { InputTextModule } from 'primeng/inputtext';

import { Ficha } from '@core/models/ficha.model';
import { textoDasTags } from '@shared/tags/tags';
import { semAcento } from './erro-da-cena';

/** NPCs com caixa de seleção e busca por nome ou tag */
@Component({
  selector: 'app-lista-npcs',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, ButtonModule, CheckboxModule, InputTextModule],
  template: `
    <div class="flex flex-column gap-2">
      <input pInputText type="search" class="w-full" aria-label="Buscar NPC por nome ou tag"
        placeholder="Buscar por nome ou tag" autocomplete="off" style="min-height: 44px"
        [value]="busca()" (input)="busca.set($any($event.target).value)" />
      @if (busca().trim() && achados().length) {
        <p-button class="align-self-start" label="Marcar os achados" severity="secondary" [outlined]="true"
          [style]="{ 'min-height': '44px' }" (onClick)="marcarAchados()" />
      }
      <ul class="list-none p-0 m-0">
        @for (npc of achados(); track npc.id) {
          <li class="border-bottom-1 surface-border">
            <label class="flex align-items-center gap-3 cursor-pointer" [for]="prefixo() + npc.id" style="min-height: 56px">
              <p-checkbox [inputId]="prefixo() + npc.id" [ariaLabel]="npc.nome" [binary]="true"
                [ngModel]="marcados().has(npc.id)" (ngModelChange)="alternar(npc.id, $event)" />
              <span class="flex-1 min-w-0" style="overflow-wrap: anywhere">
                <span class="block">{{ npc.nome }}</span>
                <span class="block text-sm text-color-secondary">Nível {{ npc.nivel }}@if (npc.tags?.length) { · {{ tags(npc.tags) }}}</span>
              </span>
            </label>
          </li>
        } @empty {
          <li class="py-2 text-color-secondary">{{ busca() ? 'Nenhum NPC com essa busca.' : 'Nenhum NPC no jogo.' }}</li>
        }
      </ul>
    </div>
  `,
})
export class ListaNpcsComponent {
  npcs = input.required<Ficha[]>();
  marcados = input.required<ReadonlySet<number>>();
  /** Para os ids não repetirem entre duas listas abertas */
  prefixo = input('lista-npc-');
  marcadosChange = output<ReadonlySet<number>>();

  readonly busca = signal('');
  protected readonly tags = textoDasTags;
  readonly achados = computed(() => {
    const termo = semAcento(this.busca().trim());
    return this.npcs().filter((n) => !termo
      || [n.nome, ...(n.tags ?? [])].some((t) => semAcento(t).includes(termo)));
  });

  alternar(id: number, marcado: boolean): void {
    const novo = new Set(this.marcados());
    if (marcado) novo.add(id);
    else novo.delete(id);
    this.marcadosChange.emit(novo);
  }

  marcarAchados(): void {
    this.marcadosChange.emit(new Set([...this.marcados(), ...this.achados().map((n) => n.id)]));
  }
}
