import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, output, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { catchError, filter, map, of, switchMap, tap } from 'rxjs';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { DialogModule } from 'primeng/dialog';

import { EscadaApiService, RequisitoDoTexto } from '@core/services/api/escada-api.service';
import { CurrentGameService } from '@core/services/current-game.service';
import { ToastService } from '@services/toast.service';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';

/**
 * Jogo criado antes: passa a exigir o requisito que a descrição de fábrica já diz.
 * Sem nada a exigir, ou no servidor que não tem a rota, não mostra nada. Abrir não grava.
 */
@Component({
  selector: 'app-requisitos-do-texto',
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
      <p-button class="block mb-3" [label]="'Requisitos que estão só no texto (' + faltam().length + ')'"
        severity="secondary" [outlined]="true" [style]="{ minHeight: '44px' }" (onClick)="abrir()" />

      <p-dialog header="Requisitos que estão só no texto" [visible]="aberto()" (visibleChange)="aberto.set($event)"
        [modal]="true" [draggable]="false" [resizable]="false" appendTo="body" [style]="{ width: 'min(32rem, 95vw)' }"
        [position]="tela.celular() ? 'bottom' : 'center'">
        <ul class="list-none p-0 m-0">
          @for (v of faltam(); track v.id) {
            <li class="linha flex align-items-center gap-3 border-bottom-1 surface-border">
              <p-checkbox [inputId]="'requisito-' + v.id" [binary]="true" [ngModel]="!desmarcadas().has(v.id)"
                (ngModelChange)="marcar(v.id, $event)" />
              <label [for]="'requisito-' + v.id" class="texto flex-1 flex flex-column py-2 cursor-pointer">
                <span class="font-semibold">{{ v.nome }}</span>
                <span class="text-sm text-color-secondary">{{ hoje(v) }}</span>
                <span class="text-sm">Depois: {{ v.depois }}</span>
                <span class="text-sm text-color-secondary">{{ quem(v) }}</span>
              </label>
            </li>
          }
        </ul>

        <ng-template #footer>
          <div class="flex flex-column w-full gap-2 text-left">
            <p class="m-0 text-sm">
              Quem já tem a vantagem continua com ela. Quem não cumpre só não sobe o nível dela até cumprir.
            </p>
            @if (!marcadas().length) {
              <small class="text-sm text-color-secondary" role="status">Marque ao menos uma.</small>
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
export class RequisitosDoTextoComponent {
  private readonly api = inject(EscadaApiService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly tela = inject(TelaCelular);

  private readonly jogoId = inject(CurrentGameService).currentGameId;
  /** Gravou: a lista de vantagens precisa ser relida */
  readonly aplicados = output<void>();

  protected readonly faltam = signal<RequisitoDoTexto[]>([]);
  protected readonly desmarcadas = signal<ReadonlySet<number>>(new Set());
  protected readonly aberto = signal(false);
  protected readonly gravando = signal(false);
  private readonly releitura = signal(0);

  protected readonly marcadas = computed(() => this.faltam().filter((v) => !this.desmarcadas().has(v.id)));
  protected readonly rotulo = computed(() => {
    const n = this.marcadas().length;
    return n === 1 ? 'Exigir na vantagem' : n ? `Exigir nas ${n} vantagens` : 'Exigir nas vantagens';
  });

  constructor() {
    // Só mostra. Falhou (servidor antigo, sem rede): o botão não aparece
    toObservable(computed(() => ({ jogoId: this.jogoId(), vez: this.releitura() })))
      .pipe(
        // Trocou de jogo: a lista e a janela do anterior não ficam
        tap(() => { this.faltam.set([]); this.aberto.set(false); }),
        map(({ jogoId }) => jogoId),
        filter((jogoId) => jogoId != null),
        switchMap((jogoId) =>
          this.api.requisitosDoTexto(jogoId, { simular: true }).pipe(catchError(() => of([])))),
        takeUntilDestroyed(),
      )
      .subscribe((faltam) => this.faltam.set(Array.isArray(faltam) ? faltam : []));
  }

  protected hoje({ antes }: RequisitoDoTexto): string {
    return `Hoje: ${antes.replace(/^Só no texto: /, 'só no texto, ')}`;
  }

  protected quem({ personagensQueTem: tem, personagensQueNaoCumprem: nao }: RequisitoDoTexto): string {
    if (!tem) return 'Nenhum personagem tem';
    const ja = tem === 1 ? '1 personagem já tem' : `${tem} personagens já têm`;
    if (!nao) return `${ja}, ${tem === 1 ? 'e cumpre' : 'todos cumprem'}`;
    return `${ja}, ${nao} ${nao === 1 ? 'não cumpre' : 'não cumprem'}`;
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
    this.api.requisitosDoTexto(this.jogoId()!, { simular: false, vantagemIds: ids })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (gravadas) => {
          this.gravando.set(false);
          this.aberto.set(false);
          const n = gravadas.length;
          this.toast.success(n === 1
            ? '1 vantagem agora exige o que o texto diz.'
            : n ? `${n} vantagens agora exigem o que o texto diz.` : 'As vantagens já exigiam isso.');
          this.aplicados.emit();
          this.releitura.update((v) => v + 1);
        },
        error: (erro: HttpErrorResponse) => {
          this.gravando.set(false);
          this.toast.error(erro.error?.message ?? 'Não foi possível gravar. Confira a conexão.');
        },
      });
  }
}
