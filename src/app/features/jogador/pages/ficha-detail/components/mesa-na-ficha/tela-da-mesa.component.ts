import { NgTemplateOutlet } from '@angular/common';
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
import { DadoDaMesaComponent } from '@shared/components/mesa/dado-da-mesa.component';
import { LinhaDaJogadaComponent } from '@shared/components/mesa/linha-da-jogada.component';
import { MesaStore } from '@shared/components/mesa/mesa.store';
import { MesaDesenhadaComponent } from '@shared/components/mesa/mesa-desenhada.component';
import { GAVETA } from '@shared/gaveta/gaveta';
import { comSinal } from '@shared/components/parcelas/parcelas.component';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';

/** A mesa inteira, por cima da ficha, que continua montada atrás. Fechar não é sair da mesa. */
@Component({
  selector: 'app-tela-da-mesa',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    NgTemplateOutlet, VOLTAR_FECHA, GAVETA, ButtonDirective, Menu, Skeleton, AjudaComponent, EmptyStateComponent,
    LinhaDaJogadaComponent, MesaDesenhadaComponent, DadoDaMesaComponent,
  ],
  styles: `
    :host { display: contents; }
    button { min-height: 44px; }

    .coluna {
      position: sticky; top: 0;
      height: calc(100dvh - 74px); /* o cabeçalho do aplicativo, que rola com a página */
      display: flex; flex-direction: column;
      background: var(--app-cartao);
      border-left: 1px solid var(--app-linha);
    }
    .cabeca { display: flex; align-items: center; padding: 6px 6px 4px 14px; }
    .meio { flex: 1; min-height: 0; overflow-y: auto; padding: 0 14px 10px; }
    .pe { padding: 10px 14px; border-top: 1px solid var(--app-linha); }

    /* sem as utilitárias .flex no modelo: são !important e desmanchariam a grade */
    .corpo { display: flex; flex-direction: column; gap: 1rem; }

    /* deitado: topo e rodapé baixos, para a mesa aparecer */
    @media (pointer: coarse) and (max-height: 500px) {
      ::ng-deep .gaveta-da-mesa .p-drawer-header { padding-block: 4px; }
      ::ng-deep .gaveta-da-mesa .p-drawer-footer { padding-block: 6px; }
    }

    /* computador: mesa à esquerda, chamadas e jogadas à direita */
    .corpo.lado {
      display: grid;
      grid-template-columns: minmax(0, 1fr) 22rem;
      column-gap: 28px;
      align-items: start;
    }
    .lado .da-mesa { position: sticky; top: 0; }
    /* sem a mesa (carregando ou encerrada), o resto fica com a largura toda */
    .lado .do-lado:only-child { grid-column: 1 / -1; }
    .rodape.lado { width: 22rem; margin-left: auto; }
  `,
  template: `
    <!-- o mesmo cabeçalho, conteúdo e rodapé na coluna e na gaveta -->
    <ng-template #topo>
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
      <p-menu #menu [popup]="true" appendTo="body" [model]="itens()" />
    </ng-template>

    <ng-template #miolo>
      <div class="flex flex-column gap-3">
        @if (store.encerrou()) {
          <p class="m-0 font-semibold" role="status">O Mestre encerrou a mesa.</p>
        }
        <div class="corpo" [class.lado]="lado()">
        @if (store.estado()?.pessoas?.length) {
          <app-mesa-desenhada class="da-mesa" [pessoas]="store.estado()!.pessoas!" [minhaVez]="principal() !== null">
            <app-dado-da-mesa lugar="centro" [coberta]="coberta()" />
          </app-mesa-desenhada>
        }
        <div class="do-lado flex flex-column gap-3" style="min-width: 0">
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
        } @else if (store.jogadas().length) {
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
        </div>
      </div>
    </ng-template>

    <ng-template #acoes>
      @if (store.estado()?.aberta) {
        <div class="rodape flex flex-column gap-2" [class.lado]="lado()">
          @if (recusa(); as texto) {
            <p class="m-0 text-sm" role="alert">{{ texto }}</p>
          }
          @if (principal(); as c) {
            <div class="flex align-items-center gap-2">
              <button pButton type="button" severity="secondary" [text]="true" class="flex-none" (click)="agoraNao(c)">Agora não</button>
              <button pButton type="button" class="w-full justify-content-center" (click)="rolar.emit(c)">
                Rolar {{ c.titulo }}
              </button>
            </div>
          } @else if (store.estado()!.entrei === false) {
            <!-- o Mestre reabriu a mesa com esta tela aberta: pedir para rolar seria recusado -->
            <button pButton type="button" class="w-full justify-content-center" (click)="entrar()">Entrar</button>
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

    @if (emColuna()) {
      <aside class="coluna" aria-label="Mesa online">
        <div class="cabeca">
          <ng-container *ngTemplateOutlet="topo" />
          <button pButton type="button" severity="secondary" [text]="true" [rounded]="true" aria-label="Fechar"
            style="min-width: 44px" (click)="fechar.emit()"><i class="pi pi-times" aria-hidden="true"></i></button>
        </div>
        <div class="meio"><ng-container *ngTemplateOutlet="miolo" /></div>
        @if (store.estado()?.aberta) {
          <div class="pe"><ng-container *ngTemplateOutlet="acoes" /></div>
        }
      </aside>
    } @else {
      <p-drawer
        [position]="telaCelular.celular() ? 'bottom' : 'right'"
        [style]="telaCelular.celular()
          ? { height: altura, bottom: 'var(--barra-abas-altura, 0px)' }
          : { width: lado() ? 'min(1120px, calc(100vw - 64px))' : '448px' }"
        [maskStyle]="telaCelular.celular() ? { height: altura } : null"
        [motionOptions]="{ disabled: telaCelular.celular() }"
        ariaCloseLabel="Fechar"
        styleClass="gaveta-da-mesa"
        appendTo="body"
        [modal]="true"
        [blockScroll]="true"
        [visible]="true"
        (visibleChange)="$event || fechar.emit()"
      >
        <ng-template #header><ng-container *ngTemplateOutlet="topo" /></ng-template>
        <ng-template #content><ng-container *ngTemplateOutlet="miolo" /></ng-template>
        <ng-template #footer><ng-container *ngTemplateOutlet="acoes" /></ng-template>
      </p-drawer>
    }
  `,
})
export class TelaDaMesaComponent {
  readonly jogoId = input.required<number>();
  readonly fichaId = input.required<number>();
  /** "Agora não" desta visita, para valer antes de a mesa ser relida */
  readonly adiadas = input<ReadonlySet<string>>(new Set());
  /** Há uma janela por cima desta tela: o dado cai por cima dela */
  readonly coberta = input(false);
  readonly fechar = output<void>();
  /** Ao lado da ficha, sem gaveta nem fundo */
  readonly emColuna = input(false);
  /** Da coluna para a mesa grande */
  readonly ampliar = output<void>();
  /** Quem abre a janela de rolar é a linha da ficha; nulo é rolagem sem chamada */
  readonly rolar = output<Chamada | null>();
  /** A chamada deixada para depois: a faixa também a tira */
  readonly adiou = output<string>();

  protected readonly store = inject(MesaStore);
  protected readonly telaCelular = inject(TelaCelular);
  private readonly api = inject(MesaApiService);
  protected readonly sinal = comSinal;
  /** No celular a gaveta para na faixa e nas abas, que seguem à mão */
  protected readonly altura = 'calc(100dvh - var(--barra-abas-altura, 0px))';

  protected readonly recusa = signal<string | null>(null);
  /** Computador largo: a gaveta abre em duas colunas. De 768 a 1279 px ela tem 448 px */
  protected readonly lado = computed(() => !this.emColuna() && !this.telaCelular.celular() && this.telaCelular.duasListas());
  protected readonly chamadas = computed(() =>
    (this.store.estado()?.chamadas ?? []).filter((c) => c.fichaId === this.fichaId()));
  /** A primeira ainda sem resposta */
  protected readonly principal = computed(() => this.chamadas().find((c) => !this.adiada(c)) ?? null);
  protected readonly itens = computed<MenuItem[]>(() => [
    ...(this.emColuna()
      ? [{ label: 'Ver a mesa grande', icon: 'pi pi-window-maximize', command: () => this.ampliar.emit() }] : []),
    { label: 'Sair da mesa', icon: 'pi pi-sign-out', command: () => this.sair() },
  ]);

  protected adiada(c: Chamada): boolean {
    return c.situacao === 'AGORA_NAO' || this.adiadas().has(c.id);
  }

  protected agoraNao(c: Chamada): void {
    this.pedir(this.api.agoraNao(this.jogoId(), c.id, this.fichaId()), () => this.adiou.emit(c.id));
  }

  protected entrar(): void {
    this.pedir(this.api.entrar(this.jogoId(), this.fichaId()), () => this.store.reler());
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
