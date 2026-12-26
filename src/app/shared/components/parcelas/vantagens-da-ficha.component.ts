import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { ButtonDirective } from 'primeng/button';
import { InputText } from 'primeng/inputtext';

export interface VantagemDaLinha {
  id: number;
  nome: string;
  nivel: number;
  nivelMaximo: number;
  tipo: 'VANTAGEM' | 'INSOLITUS' | 'DESVANTAGEM';
  descricao: string | null;
}

const A_VISTA = 8;
const TIPO = { VANTAGEM: null, INSOLITUS: 'Insólitus', DESVANTAGEM: 'Desvantagem' };
const semAcento = (texto: string) => texto.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim();

/** As vantagens de uma ficha: o nome à vista, o que faz a um toque. */
@Component({
  selector: 'app-vantagens-da-ficha',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonDirective, InputText],
  template: `
    <div class="flex flex-column gap-3">
      @if (lista().length > 8) {
        <input pInputText type="search" class="w-full" style="max-width: 320px" aria-label="Buscar vantagem"
          placeholder="Buscar vantagem" autocomplete="off" [value]="busca()" (input)="busca.set($any($event.target).value)" />
      }
      @if (itens().length) {
        <ul class="list-none p-0 m-0">
          @for (v of itens(); track v.id) {
            <li class="min-w-0">
              @if (v.descricao) {
                <button pButton type="button" severity="secondary" [text]="true"
                  class="w-full flex-column align-items-start text-left px-2" style="min-height: 44px"
                  [attr.aria-expanded]="abertas().has(v.id)" (click)="alternar(v.id)">
                  <span class="text-base font-semibold nome" style="color: var(--p-text-color)">{{ v.nome }}</span>
                  @if (resumo(v, abertas().has(v.id)); as linha) {
                    <span class="block w-full text-sm text-color-secondary white-space-nowrap overflow-hidden text-overflow-ellipsis">{{ linha }}</span>
                  }
                </button>
                @if (abertas().has(v.id)) {
                  <p class="m-0 px-2 pb-2 nome" style="white-space: pre-line">{{ v.descricao }}</p>
                }
              } @else {
                <div class="flex flex-column justify-content-center px-2" style="min-height: 44px">
                  <span class="text-base font-semibold nome">{{ v.nome }}</span>
                  @if (resumo(v); as linha) {
                    <span class="text-sm text-color-secondary">{{ linha }}</span>
                  }
                </div>
              }
            </li>
          }
        </ul>
      } @else {
        <p class="m-0 text-sm text-color-secondary">Nenhuma vantagem com “{{ busca().trim() }}”</p>
      }
      @if (!busca().trim() && lista().length > 8) {
        <button pButton type="button" severity="secondary" [text]="true" class="align-self-start" style="min-height: 44px"
          [attr.aria-expanded]="todas()" (click)="todas.set(!todas())">
          {{ todas() ? 'Mostrar menos' : 'Ver as ' + lista().length + ' vantagens' }}
        </button>
      }
    </div>
  `,
  styles: `
    ul { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 280px), 1fr)); gap: 4px 14px; align-items: start; }
    .nome { overflow-wrap: anywhere; }
  `,
})
export class VantagensDaFichaComponent {
  readonly lista = input.required<VantagemDaLinha[]>();

  protected readonly busca = signal('');
  protected readonly todas = signal(false);
  protected readonly abertas = signal<ReadonlySet<number>>(new Set());

  protected readonly itens = computed(() => {
    // Com 8 ou menos o campo some: o que ficou digitado não pode continuar filtrando
    const termo = this.lista().length > A_VISTA ? semAcento(this.busca()) : '';
    if (termo) return this.lista().filter((v) => semAcento(v.nome).includes(termo));
    return this.todas() ? this.lista() : this.lista().slice(0, A_VISTA);
  });

  protected resumo({ nivel, nivelMaximo, tipo, descricao }: VantagemDaLinha, aberta = false): string {
    // Aberta, a descrição aparece inteira embaixo
    return [nivelMaximo > 1 ? `Nível ${nivel} de ${nivelMaximo}` : null, TIPO[tipo], aberta ? null : descricao]
      .filter(Boolean)
      .join(' · ');
  }

  protected alternar(id: number): void {
    this.abertas.update((antes) => {
      const depois = new Set(antes);
      if (!depois.delete(id)) depois.add(id);
      return depois;
    });
  }
}
