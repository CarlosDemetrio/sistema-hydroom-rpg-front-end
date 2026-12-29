import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';

import { FichasApiService } from '@core/services/api/fichas-api.service';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { AjudaComponent } from '@shared/ajuda';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';

/** A linha "Número da sorte" da ficha; só aparece para o dono e o Mestre. */
@Component({
  selector: 'app-ficha-numero-sorte',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [VOLTAR_FECHA, FormsModule, ButtonModule, DialogModule, InputNumberModule, AjudaComponent],
  template: `
    @if (faces(); as maximo) {
      <div class="flex align-items-center gap-3" style="min-height: 44px">
        <div class="flex-1 min-w-0">
          <div class="flex align-items-center gap-1">
            <span class="text-sm text-color-secondary">Número da sorte</span>
            <app-ajuda chave="ficha.numeroSorte" />
          </div>
          <span class="block text-xl font-semibold">{{ numero() ?? 'Ainda não definido' }}</span>
          @if (travado() && !encerrada()) {
            <span class="block text-sm text-color-secondary">Só o Mestre muda.</span>
          }
        </div>
        @if (!encerrada() && !travado()) {
          <p-button [label]="numero() === null ? 'Definir' : 'Mudar'" severity="secondary" [outlined]="true" (onClick)="abrir()" />
        }
      </div>

      <p-dialog header="Número da sorte" [visible]="aberto()" (visibleChange)="aberto.set($event)" [modal]="true"
        [draggable]="false" [resizable]="false" [style]="{ width: '30rem', maxWidth: '95vw' }" appendTo="body">
        @if (aberto()) {
          <div class="flex flex-column gap-2">
            <label for="numero-da-sorte" class="font-semibold">Número de 1 a {{ maximo }}</label>
            <p-inputnumber inputId="numero-da-sorte" inputmode="numeric" [min]="1" [max]="maximo"
              [ngModel]="valor()" (ngModelChange)="valor.set($event)" />
            <small class="text-color-secondary">Quando ele sai no d20, acontece um milagre. O Mestre conta qual.</small>
            @if (trava() && numero() === null) {
              <small class="font-semibold">Depois de salvar, só o Mestre muda.</small>
            }
            @if (erro()) {
              <p class="m-0" role="alert" style="color: var(--app-perda)">{{ erro() }}</p>
            }
          </div>
        }
        <ng-template #footer>
          @if (numero() !== null) {
            <p-button label="Tirar" severity="secondary" [text]="true" [disabled]="salvando()" (onClick)="salvar(null)" />
          }
          <p-button label="Salvar" [loading]="salvando()" [disabled]="!valor() || salvando()" (onClick)="salvar(valor())" />
        </ng-template>
      </p-dialog>
    }
  `,
  styles: `
    :host { display: block; }
    :host:empty { display: none; }
  `,
})
export class FichaNumeroSorteComponent {
  private readonly api = inject(FichasApiService);
  private readonly partes = inject(PartesJogoService);
  private readonly destroyRef = inject(DestroyRef);

  readonly fichaId = input.required<number>();
  readonly jogoId = input.required<number>();
  readonly numero = input<number | null>(null);
  readonly encerrada = input(false);
  /** Jogador com a ficha fora do rascunho: a regra do jogo pode travar o número */
  readonly podeTravar = input(false);
  readonly mudou = output<void>();

  /** Nulo com o dado nos testes desligado */
  protected readonly faces = computed(() => this.partes.dadoDosTestes(this.jogoId()));
  protected readonly trava = computed(() => this.podeTravar() && this.partes.numeroSorteTravado(this.jogoId()));
  protected readonly travado = computed(() => this.numero() !== null && this.trava());
  protected readonly aberto = signal(false);
  protected readonly valor = signal<number | null>(null);
  protected readonly salvando = signal(false);
  protected readonly erro = signal('');

  protected abrir(): void {
    this.valor.set(this.numero());
    this.erro.set('');
    this.aberto.set(true);
  }

  protected salvar(numero: number | null): void {
    this.salvando.set(true);
    this.erro.set('');
    this.api.definirNumeroSorte(this.fichaId(), numero).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.salvando.set(false);
        this.aberto.set(false);
        this.mudou.emit();
      },
      error: (e) => {
        this.salvando.set(false);
        this.erro.set(e?.error?.message ?? 'Não foi possível salvar. Tente de novo.');
      },
    });
  }
}
