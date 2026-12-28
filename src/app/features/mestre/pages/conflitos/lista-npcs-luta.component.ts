import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output, computed, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CheckboxModule } from 'primeng/checkbox';
import { IconFieldModule } from 'primeng/iconfield';
import { InputIconModule } from 'primeng/inputicon';
import { InputTextModule } from 'primeng/inputtext';

import { comparavel } from '@core/calculo/aparencia';
import { Ficha } from '@core/models/ficha.model';
import { achaPorTag } from '@shared/tags/tags';

/** NPCs do jogo com caixa de seleção e busca por nome ou tag. */
@Component({
  selector: 'app-lista-npcs-luta',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, CheckboxModule, IconFieldModule, InputIconModule, InputTextModule],
  template: `
    <p-iconfield class="block">
      <p-inputicon class="pi pi-search" />
      <input pInputText class="w-full" style="min-height: 44px" placeholder="Nome ou tag"
        [attr.aria-label]="'Buscar NPC para o ' + lado" [ngModel]="busca()" (ngModelChange)="busca.set($event)" />
    </p-iconfield>
    <ul class="list-none p-0 m-0 overflow-y-auto" style="max-height: 40vh">
      @for (npc of achados(); track npc.id) {
        <li class="border-bottom-1 surface-border">
          <label class="flex align-items-center gap-3 cursor-pointer py-2" style="min-height: 56px"
            [for]="lado + '-' + npc.id">
            <p-checkbox [binary]="true" [inputId]="lado + '-' + npc.id" [ngModel]="marcados.includes(npc.id)"
              [disabled]="npc.status === 'RASCUNHO'" (ngModelChange)="trocar(npc.id, $event)" />
            <span class="flex-1 min-w-0" style="overflow-wrap: anywhere">
              <span class="block font-semibold">{{ npc.nome }}</span>
              <span class="block text-sm text-color-secondary">
                @if (npc.status === 'RASCUNHO') { Falta finalizar · }
                Nível {{ npc.nivel }}@if (npc.tags?.length) { · {{ npc.tags!.join(', ') }} }
              </span>
            </span>
          </label>
        </li>
      } @empty {
        <li class="py-2 text-color-secondary">{{ lista().length ? 'Nenhum NPC com “' + busca() + '”' : 'Este jogo não tem NPC.' }}</li>
      }
    </ul>
  `,
})
export class ListaNpcsLutaComponent {
  // Decorator: o Vitest compila em JIT e não liga input() pelo template
  @Input({ required: true }) set npcs(npcs: Ficha[]) {
    this.lista.set(npcs);
  }
  @Input({ required: true }) marcados!: number[];
  /** "Lado A" ou "Lado B": separa os ids do DOM e os nomes para o leitor de tela */
  @Input({ required: true }) lado!: string;
  @Output() readonly mudou = new EventEmitter<number[]>();

  protected readonly lista = signal<Ficha[]>([]);

  protected readonly busca = signal('');
  protected readonly achados = computed(() => {
    const termo = comparavel(this.busca());
    if (!termo) return this.lista();
    return this.lista().filter((n) => comparavel(n.nome).includes(termo) || achaPorTag(n, this.busca()));
  });

  protected trocar(id: number, marcado: boolean): void {
    const outros = this.marcados.filter((i) => i !== id);
    this.mudou.emit(marcado ? [...outros, id] : outros);
  }
}
