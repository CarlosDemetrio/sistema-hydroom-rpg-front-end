import { ChangeDetectionStrategy, Component, computed, effect, input, output, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from '@openng/optimus-ui/button';
import { InputNumberModule } from '@openng/optimus-ui/inputnumber';
import { MessageModule } from '@openng/optimus-ui/message';
import { SkeletonModule } from '@openng/optimus-ui/skeleton';

/** Pontos de um nível: o formato é o mesmo em classe e em raça */
export interface PontosDoNivel {
  id: number;
  nivel: number;
  pontosAtributo: number;
  pontosVantagem: number;
}

export interface SalvarPontosDoNivel {
  /** null = nível novo */
  id: number | null;
  dto: Omit<PontosDoNivel, 'id'>;
}

@Component({
  selector: 'app-pontos-nivel',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, ButtonModule, InputNumberModule, MessageModule, SkeletonModule],
  styles: `
    /* Campo em que se digita não leva setas; a altura é a do toque */
    :host ::ng-deep .p-inputnumber-input {
      min-height: 44px;
    }
  `,
  template: `
    <div class="flex flex-column gap-3">
      <small class="text-color-secondary">
        Quantos pontos o personagem ganha em cada nível. Sem nível configurado, não ganha nada a mais.
      </small>

      @if (erro()) {
        <p-message severity="error">
          <div class="flex flex-wrap align-items-center gap-3">
            <span>Não foi possível carregar os pontos por nível.</span>
            <p-button label="Tentar novamente" icon="pi pi-refresh" size="small" severity="secondary"
              [outlined]="true" (onClick)="tentarNovamente.emit()" />
          </div>
        </p-message>
      } @else if (carregando()) {
        <p-skeleton height="4rem" />
      } @else {
        @for (p of ordenados(); track p.id) {
          <div class="flex align-items-center gap-2 p-3 surface-100 border-round" [attr.data-nivel]="p.nivel">
            <div class="flex flex-column gap-1 flex-1">
              <span class="font-semibold">Nível {{ p.nivel }}</span>
              <span class="text-sm text-color-secondary">
                {{ p.pontosAtributo }} de atributo · {{ p.pontosVantagem }} de vantagem
              </span>
            </div>
            <p-button icon="pi pi-pencil" [rounded]="true" [text]="true" severity="secondary"
              [ariaLabel]="'Editar nível ' + p.nivel" (onClick)="editar(p)" />
            <p-button icon="pi pi-trash" [rounded]="true" [text]="true" severity="danger"
              [ariaLabel]="'Remover nível ' + p.nivel" (onClick)="remover.emit(p.id)" />
          </div>
        } @empty {
          <div class="text-center p-3 text-color-secondary surface-50 border-round">
            Nenhum nível configurado
          </div>
        }

        <div class="grid border-top-1 surface-border pt-3 m-0">
          <div class="col-12 font-semibold">
            {{ editando() === null ? 'Adicionar nível' : 'Editar nível' }}
          </div>
          <div class="col-12 md:col-4 flex flex-column gap-1">
            <label for="pontos-nivel" class="text-sm font-semibold">Nível</label>
            <p-inputnumber inputId="pontos-nivel" [(ngModel)]="nivel" [min]="1"
              styleClass="w-full" inputStyleClass="w-full" />
          </div>
          <div class="col-12 md:col-4 flex flex-column gap-1">
            <label for="pontos-atributo" class="text-sm font-semibold">Pontos de atributo</label>
            <p-inputnumber inputId="pontos-atributo" [(ngModel)]="atributo" [min]="0"
              styleClass="w-full" inputStyleClass="w-full" />
          </div>
          <div class="col-12 md:col-4 flex flex-column gap-1">
            <label for="pontos-vantagem" class="text-sm font-semibold">Pontos de vantagem</label>
            <p-inputnumber inputId="pontos-vantagem" [(ngModel)]="vantagem" [min]="0"
              styleClass="w-full" inputStyleClass="w-full" />
          </div>
          <div class="col-12 flex flex-column-reverse sm:flex-row justify-content-end gap-2">
            @if (editando() !== null) {
              <p-button label="Cancelar edição" severity="secondary" [outlined]="true" (onClick)="limpar()" />
            }
            <p-button [label]="editando() === null ? 'Adicionar' : 'Salvar nível'" icon="pi pi-check"
              [disabled]="!(nivel() >= 1)" (onClick)="enviar()" />
          </div>
        </div>
      }
    </div>
  `,
})
export class PontosNivelComponent {
  readonly pontos = input<PontosDoNivel[]>([]);
  readonly carregando = input(false);
  readonly erro = input(false);

  readonly salvar = output<SalvarPontosDoNivel>();
  readonly remover = output<number>();
  readonly tentarNovamente = output<void>();

  protected readonly editando = signal<number | null>(null);
  protected readonly nivel = signal(1);
  protected readonly atributo = signal(0);
  protected readonly vantagem = signal(0);

  protected readonly ordenados = computed(() => [...this.pontos()].sort((a, b) => a.nivel - b.nivel));

  constructor() {
    // Lista nova = gravou (ou trocou de registro): o formulário volta ao início.
    // Se o servidor recusar, a lista não muda e o que foi digitado fica.
    effect(() => {
      this.pontos();
      untracked(() => this.limpar());
    });
  }

  /** Há algo digitado que ainda não foi adicionado nem salvo? */
  temPendencia(): boolean {
    const id = this.editando();
    const base = this.pontos().find((p) => p.id === id) ?? { nivel: 1, pontosAtributo: 0, pontosVantagem: 0 };
    return (
      (this.nivel() ?? base.nivel) !== base.nivel ||
      (this.atributo() ?? 0) !== base.pontosAtributo ||
      (this.vantagem() ?? 0) !== base.pontosVantagem
    );
  }

  protected editar(p: PontosDoNivel): void {
    this.editando.set(p.id);
    this.nivel.set(p.nivel);
    this.atributo.set(p.pontosAtributo);
    this.vantagem.set(p.pontosVantagem);
  }

  protected limpar(): void {
    this.editando.set(null);
    this.nivel.set(1);
    this.atributo.set(0);
    this.vantagem.set(0);
  }

  protected enviar(): void {
    if (!(this.nivel() >= 1)) return;
    this.salvar.emit({
      id: this.editando(),
      dto: {
        nivel: this.nivel(),
        pontosAtributo: this.atributo() ?? 0,
        pontosVantagem: this.vantagem() ?? 0,
      },
    });
  }
}
