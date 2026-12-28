import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { MenuItem } from 'primeng/api';
import { ButtonDirective } from 'primeng/button';
import { Menu } from 'primeng/menu';
import { Skeleton } from 'primeng/skeleton';
import { Observable } from 'rxjs';

import type { Chamada } from '@core/models/mesa.model';
import { MesaApiService } from '@core/services/api/mesa-api.service';
import { AjudaComponent } from '@shared/ajuda/ajuda.component';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { EmptyStateComponent } from '@shared/components/empty-state.component';
import { LinhaDaJogadaComponent } from '@shared/components/mesa/linha-da-jogada.component';
import { MesaStore } from '@shared/components/mesa/mesa.store';
import { PessoasDaMesaComponent } from '@shared/components/mesa/pessoas-da-mesa.component';
import { GAVETA } from '@shared/gaveta/gaveta';
import { comSinal } from '@shared/components/parcelas/parcelas.component';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';

/** A mesa inteira, por cima da ficha, que continua montada atrás. Fechar não é sair da mesa. */
@Component({
  selector: 'app-tela-da-mesa',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    VOLTAR_FECHA, GAVETA, ButtonDirective, Menu, Skeleton, AjudaComponent, EmptyStateComponent,
    LinhaDaJogadaComponent, PessoasDaMesaComponent,
  ],
  styles: `
    button { min-height: 44px; }
  `,
  template: `
    <p-drawer
      [position]="telaCelular.celular() ? 'bottom' : 'right'"
      [style]="telaCelular.celular() ? { height: '100dvh' } : { width: '448px' }"
      ariaCloseLabel="Fechar"
      appendTo="body"
      [modal]="true"
      [blockScroll]="true"
      [visible]="true"
      (visibleChange)="$event || fechar.emit()"
    >
      <ng-template #header>
        <div class="flex align-items-center gap-2 flex-1">
          <h2 class="m-0 text-2xl font-semibold">Mesa</h2>
          <app-ajuda chave="mesa.online" />
          @if (!store.encerrou()) {
            <button pButton type="button" severity="secondary" [text]="true" class="ml-auto gap-2"
              aria-label="Mais opções da mesa" (click)="menu.toggle($event)">
              <i class="pi pi-ellipsis-v" aria-hidden="true"></i><span>Mais</span>
            </button>
          }
        </div>
        <p-menu #menu [popup]="true" appendTo="body" [model]="itens" />
      </ng-template>

      <ng-template #content>
        <div class="flex flex-column gap-3">
          @if (store.encerrou()) {
            <p class="m-0 font-semibold" role="status">O Mestre encerrou a mesa.</p>
          }
          @if (store.estado()?.pessoas?.length) {
            <app-pessoas-da-mesa [pessoas]="store.estado()!.pessoas!" />
          }
          @if (chamadas().length) {
            <ul class="list-none m-0 p-0">
              @for (c of chamadas(); track c.id) {
                <li class="flex align-items-center gap-2 py-2 border-bottom-1 surface-border">
                  <span class="flex-1" style="min-width: 0; overflow-wrap: anywhere">
                    <strong>O Mestre chamou: {{ c.titulo }}</strong>
                    @if (c.ajuste) {
                      <span class="block text-sm text-color-secondary">ajuste {{ sinal(c.ajuste) }}</span>
                    }
                  </span>
                  <!-- o da primeira sem resposta é o principal, no rodapé; a deixada para depois diz o que rola -->
                  @if (c !== principal()) {
                    <button pButton type="button" severity="secondary" [outlined]="true"
                      [attr.aria-label]="'Rolar ' + c.titulo" (click)="rolar.emit(c)">
                      {{ adiada(c) ? 'Rolar ' + c.titulo : 'Rolar' }}
                    </button>
                  }
                </li>
              }
            </ul>
          }

          @if (!store.estado() && store.erro()) {
            <div role="alert">
              <app-empty-state icon="pi pi-exclamation-circle" message="Não foi possível ler a mesa"
                actionLabel="Tentar de novo" (action)="store.reler()" />
            </div>
          } @else if (!store.estado()) {
            <div class="flex flex-column gap-3" aria-busy="true">
              @for (i of [1, 2, 3]; track i) {
                <p-skeleton height="4rem" />
              }
            </div>
          } @else if (!store.jogadas().length) {
            <app-empty-state icon="pi pi-comments" message="Nenhuma jogada ainda" description="O Mestre chama quem rola." />
          } @else {
            <div>
              @for (j of store.jogadas(); track j.id) {
                <app-linha-da-jogada [jogada]="j" />
              }
            </div>
            @if (store.temMais()) {
              <button pButton type="button" severity="secondary" [text]="true" (click)="store.verMais()">Ver mais antigas</button>
            }
          }
        </div>
      </ng-template>

      <ng-template #footer>
        @if (store.estado()?.aberta) {
          <div class="flex flex-column gap-2">
            @if (recusa(); as texto) {
              <p class="m-0 text-sm" role="alert">{{ texto }}</p>
            }
            @if (principal(); as c) {
              <button pButton type="button" class="w-full justify-content-center" (click)="rolar.emit(c)">
                Rolar {{ c.titulo }}
              </button>
            } @else if (store.estado()!.rolagemLivre) {
              <button pButton type="button" class="w-full justify-content-center" (click)="rolar.emit(null)">Rolar</button>
            } @else if (store.estado()!.queroRolar) {
              <div class="flex align-items-center gap-2">
                <span class="flex-1" role="status">Você pediu para rolar</span>
                <button pButton type="button" severity="secondary" [text]="true" (click)="queroRolar(false)">Cancelar</button>
              </div>
            } @else {
              <button pButton type="button" class="w-full justify-content-center" (click)="queroRolar(true)">Quero rolar</button>
            }
          </div>
        }
      </ng-template>
    </p-drawer>
  `,
})
export class TelaDaMesaComponent {
  readonly jogoId = input.required<number>();
  readonly fichaId = input.required<number>();
  /** "Agora não" desta visita, para valer antes de a mesa ser relida */
  readonly adiadas = input<ReadonlySet<string>>(new Set());
  readonly fechar = output<void>();
  /** Quem abre a janela de rolar é a linha da ficha; nulo é rolagem sem chamada */
  readonly rolar = output<Chamada | null>();

  protected readonly store = inject(MesaStore);
  protected readonly telaCelular = inject(TelaCelular);
  private readonly api = inject(MesaApiService);
  protected readonly sinal = comSinal;

  protected readonly recusa = signal<string | null>(null);
  protected readonly chamadas = computed(() =>
    (this.store.estado()?.chamadas ?? []).filter((c) => c.fichaId === this.fichaId()));
  /** A primeira ainda sem resposta */
  protected readonly principal = computed(() => this.chamadas().find((c) => !this.adiada(c)) ?? null);
  protected readonly itens: MenuItem[] = [{ label: 'Sair da mesa', icon: 'pi pi-sign-out', command: () => this.sair() }];

  protected adiada(c: Chamada): boolean {
    return c.situacao === 'AGORA_NAO' || this.adiadas().has(c.id);
  }

  protected queroRolar(quer: boolean): void {
    this.pedir(this.api.queroRolar(this.jogoId(), quer), () => this.store.reler());
  }

  private sair(): void {
    this.pedir(this.api.sair(this.jogoId()), () => {
      this.store.reler();
      this.fechar.emit();
    });
  }

  private pedir(pedido: Observable<unknown>, deuCerto: () => void): void {
    this.recusa.set(null);
    pedido.subscribe({
      next: deuCerto,
      error: (erro) => this.recusa.set(erro?.error?.message ?? 'Sem resposta do servidor.'),
    });
  }
}
