import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { DialogModule } from 'primeng/dialog';

import { EscadaApiService, VantagemComRenascimento } from '@core/services/api/escada-api.service';
import { CurrentGameService } from '@core/services/current-game.service';
import { ToastService } from '@services/toast.service';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';

/**
 * Jogo criado antes do requisito: passa a exigir o "Requer 1 Renascimento" que as descrições já dizem.
 * Sem nada a exigir, ou no servidor que não tem a rota, não mostra nada.
 */
@Component({
  selector: 'app-exigir-renascimento',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [VOLTAR_FECHA, FormsModule, ButtonModule, CheckboxModule, DialogModule],
  styles: `
    :host { display: contents; }
    .linha { min-height: 44px; }
    .texto { min-width: 0; overflow-wrap: anywhere; }
  `,
  template: `
    @if (faltam().length) {
      <p-button class="align-self-start" label="Exigir o que a descrição já diz" severity="secondary"
        [outlined]="true" [style]="{ minHeight: '44px' }" (onClick)="abrir()" />

      <p-dialog header="Vantagens que pedem renascimento" [visible]="aberto()" (visibleChange)="aberto.set($event)"
        [modal]="true" [draggable]="false" [resizable]="false" appendTo="body" [style]="{ width: 'min(32rem, 95vw)' }"
        [position]="tela.celular() ? 'bottom' : 'center'">
        <ul class="list-none p-0 m-0">
          @for (v of faltam(); track v.id) {
            <li class="linha flex align-items-center gap-3 border-bottom-1 surface-border">
              <p-checkbox [inputId]="'exigir-' + v.id" [binary]="true" [ngModel]="!desmarcadas().has(v.id)"
                (ngModelChange)="marcar(v.id, $event)" />
              <label [for]="'exigir-' + v.id" class="texto flex-1 py-2 cursor-pointer">
                <span class="block font-semibold">{{ v.nome }}</span>
                <small class="text-color-secondary">{{ resumo(v) }}</small>
              </label>
            </li>
          }
        </ul>

        <ng-template #footer>
          <div class="flex flex-column w-full gap-2 text-left">
            <p class="m-0 text-sm">
              Quem já tem a vantagem e não renasceu continua com ela, mas aparece como irregular e não sobe o
              nível dela até cumprir.
            </p>
            @if (!marcadas().length) {
              <small class="text-color-secondary" role="status">Marque ao menos uma.</small>
            }
            <div class="flex flex-column-reverse sm:flex-row sm:justify-content-end gap-2">
              <p-button label="Cancelar" severity="secondary" [outlined]="true" styleClass="w-full"
                [style]="{ minHeight: '44px' }" (onClick)="aberto.set(false)" />
              <p-button [label]="rotulo()" styleClass="w-full" [style]="{ minHeight: '44px' }"
                [disabled]="!marcadas().length || gravando()" [loading]="gravando()" (onClick)="gravar()" />
            </div>
          </div>
        </ng-template>
      </p-dialog>
    }
  `,
})
export class ExigirRenascimentoComponent {
  private readonly api = inject(EscadaApiService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly tela = inject(TelaCelular);
  private readonly jogoId = inject(CurrentGameService).currentGameId()!;

  protected readonly faltam = signal<VantagemComRenascimento[]>([]);
  protected readonly desmarcadas = signal<ReadonlySet<number>>(new Set());
  protected readonly aberto = signal(false);
  protected readonly gravando = signal(false);

  protected readonly marcadas = computed(() => this.faltam().filter((v) => !this.desmarcadas().has(v.id)));
  protected readonly rotulo = computed(() => {
    const n = this.marcadas().length;
    return n === 1 ? 'Exigir na vantagem' : n ? `Exigir nas ${n} vantagens` : 'Exigir nas vantagens';
  });

  constructor() {
    this.conferir();
  }

  protected resumo({ exige, personagensQueTem: tem }: VantagemComRenascimento): string {
    if (!tem) return `exige ${exige}`;
    return `exige ${exige} · ${tem === 1 ? '1 personagem já tem' : `${tem} personagens já têm`}`;
  }

  protected abrir(): void {
    this.desmarcadas.set(new Set());
    this.aberto.set(true);
  }

  protected marcar(id: number, marcada: boolean): void {
    this.desmarcadas.update((atual) => {
      const novo = new Set(atual);
      if (marcada) novo.delete(id);
      else novo.add(id);
      return novo;
    });
  }

  protected gravar(): void {
    const ids = this.marcadas().map((v) => v.id);
    if (!ids.length || this.gravando()) return;
    this.gravando.set(true);
    this.api.exigirRenascimento(this.jogoId, { simular: false, vantagemIds: ids })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (gravadas) => {
          this.gravando.set(false);
          this.aberto.set(false);
          const n = gravadas.length;
          this.toast.success(n === 1
            ? '1 vantagem agora exige renascimento.'
            : n ? `${n} vantagens agora exigem renascimento.` : 'As vantagens já exigiam renascimento.');
          this.conferir();
        },
        error: (erro: HttpErrorResponse) => {
          this.gravando.set(false);
          this.toast.error(erro.error?.message ?? 'Não foi possível gravar. Confira a conexão.');
        },
      });
  }

  /** Só mostra. Falhou (servidor antigo, sem rede): o botão não aparece */
  private conferir(): void {
    this.api.exigirRenascimento(this.jogoId, { simular: true })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (faltam) => this.faltam.set(Array.isArray(faltam) ? faltam : []),
        error: () => this.faltam.set([]),
      });
  }
}
