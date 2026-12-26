import {
  ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal, untracked,
} from '@angular/core';
import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { ButtonDirective, ButtonIcon, ButtonLabel } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { MovimentoDeItem } from '@core/models/ficha-item.model';
import { FichaItemService } from '@core/services/api/ficha-item.service';
import { AjudaComponent } from '@shared/ajuda/ajuda.component';

function frase(m: MovimentoDeItem): string {
  const item = `${m.quantidade} ${m.itemNome}`;
  if (m.tipo === 'GASTOU') return `Gastou ${item}`;
  const outra = m.outraFichaNome ?? 'alguém';
  return m.tipo === 'PASSOU' ? `Passou ${item} para ${outra}` : `Recebeu ${item} de ${outra}`;
}

/** O que foi passado, recebido e gasto; fechado até alguém pedir. */
@Component({
  selector: 'app-registro-itens',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe, FormsModule, ButtonDirective, ButtonIcon, ButtonLabel, InputTextModule, MessageModule, AjudaComponent,
  ],
  styles: `
    button[pButton], input {
      min-height: 44px;
    }
  `,
  template: `
    <section class="flex flex-column gap-2 mt-3" aria-label="Registro de itens">
      <div class="flex align-items-center gap-1">
        <button pButton type="button" severity="secondary" [text]="true" [attr.aria-expanded]="aberto()"
          (click)="aberto.set(!aberto())">
          <i pButtonIcon class="pi pi-history" aria-hidden="true"></i>
          <span pButtonLabel>Registro de itens</span>
        </button>
        <app-ajuda chave="mochila.registro" />
      </div>
      @if (aberto()) {
        @if (erro()) {
          <p-message severity="error">{{ erro() }}</p-message>
        }
        @if (movimentos(); as todos) {
          @if (todos.length === 0) {
            <p class="m-0 text-color-secondary">Nada passado nem gasto ainda.</p>
          } @else {
            <input pInputText type="search" class="w-full" aria-label="Buscar no registro" placeholder="Buscar"
              [ngModel]="busca()" (ngModelChange)="busca.set($event)" />
            <ul class="list-none p-0 m-0">
              @for (m of filtrados(); track m.id) {
                <li class="flex align-items-center gap-2 py-2 border-bottom-1 surface-border">
                  <span class="flex-1 min-w-0" style="overflow-wrap: anywhere">
                    <span class="block" [class.line-through]="m.desfeito">{{ m.texto }}</span>
                    <span class="block text-sm text-color-secondary">
                      {{ m.quando | date: 'dd/MM HH:mm' }}
                      @if (m.quem) { · por {{ m.quem }} }
                      @if (m.desfeito) { · desfeito }
                    </span>
                  </span>
                  @if (podeDesfazer() && m.tipo === 'GASTOU' && !m.desfeito) {
                    <button pButton type="button" severity="secondary" [outlined]="true" [disabled]="enviando()"
                      [attr.aria-label]="'Desfazer: ' + m.texto" (click)="desfazer(m.id)">
                      <span pButtonLabel>Desfazer</span>
                    </button>
                  }
                </li>
              } @empty {
                <li class="py-2 text-color-secondary">Nada com esse texto.</li>
              }
            </ul>
          }
        }
      }
    </section>
  `,
})
export class RegistroItensComponent {
  fichaId = input.required<number>();
  podeDesfazer = input(false);
  /** Qualquer mudança aqui relê o registro aberto */
  versao = input<unknown>(null);
  desfeito = output<void>();

  private readonly service = inject(FichaItemService);

  protected readonly aberto = signal(false);
  protected readonly movimentos = signal<(MovimentoDeItem & { texto: string })[] | null>(null);
  protected readonly busca = signal('');
  protected readonly erro = signal<string | null>(null);
  protected readonly enviando = signal(false);
  protected readonly filtrados = computed(() => {
    const termo = this.busca().trim().toLocaleLowerCase();
    return (this.movimentos() ?? []).filter((m) => `${m.texto} ${m.quem}`.toLocaleLowerCase().includes(termo));
  });

  constructor() {
    effect(() => {
      this.versao();
      if (this.aberto()) untracked(() => this.ler());
    });
  }

  protected desfazer(movimentoId: number): void {
    if (this.enviando()) return;
    this.enviando.set(true);
    this.service.desfazerGasto(this.fichaId(), movimentoId).subscribe({
      next: () => {
        this.enviando.set(false);
        this.desfeito.emit();
      },
      error: (e: HttpErrorResponse) => {
        this.enviando.set(false);
        this.erro.set(e.error?.message ?? 'Não foi possível desfazer. Confira a conexão.');
      },
    });
  }

  private ler(): void {
    this.service.movimentos(this.fichaId()).subscribe({
      next: (lista) => {
        this.erro.set(null);
        this.movimentos.set(lista.map((m) => ({ ...m, texto: frase(m) })));
      },
      error: () => this.erro.set('Não foi possível carregar o registro. Confira a conexão.'),
    });
  }
}
