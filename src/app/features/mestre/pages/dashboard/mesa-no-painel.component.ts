import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy, Component, computed, DestroyRef, effect, inject, input, linkedSignal, output, signal, untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ConfirmationService, MenuItem } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { DrawerModule } from 'primeng/drawer';
import { InputTextModule } from 'primeng/inputtext';
import { MenuModule } from 'primeng/menu';
import { Popover, PopoverModule } from 'primeng/popover';
import { SkeletonModule } from 'primeng/skeleton';
import { TextareaModule } from 'primeng/textarea';
import { ToggleSwitchModule } from 'primeng/toggleswitch';

import type { Ficha, FichaResumo } from '@core/models/ficha.model';
import type {
  Chamada, Jogada, JogadaAVista, MesaAnterior, Pedido, PessoaDaMesa, VisibilidadeJogada,
} from '@core/models/mesa.model';
import { MesaApiService } from '@core/services/api/mesa-api.service';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { JanelaDaCarteiraComponent } from '@features/jogador/pages/ficha-detail/components/carteira/janela-da-carteira.component';
import { ToastService } from '@services/toast.service';
import { AjudaComponent } from '@shared/ajuda/ajuda.component';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { DadoDaMesaComponent } from '@shared/components/mesa/dado-da-mesa.component';
import { LinhaDaJogadaComponent } from '@shared/components/mesa/linha-da-jogada.component';
import { MesaDesenhadaComponent } from '@shared/components/mesa/mesa-desenhada.component';
import { MesaStore } from '@shared/components/mesa/mesa.store';
import { RolarNaMesaComponent } from '@shared/components/mesa/rolar-na-mesa.component';
import { GAVETA } from '@shared/gaveta/gaveta';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';
import { ChamarNaMesaComponent } from './chamar-na-mesa.component';
import { DanoDaMesaComponent } from './dano-da-mesa.component';
import { DanoFeitoComponent } from './dano-feito.component';
import { PainelLeituraService } from './painel-leitura.service';

/** Acima disto a lista de quem rola ganha busca */
const COM_BUSCA = 8;

const semAcento = (texto: string) => texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const quando = (data: string) => new Date(data)
  .toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

/** Uma mesa já encerrada, só para ler */
interface Anteriores {
  mesas: MesaAnterior[] | null;
  escolhida: MesaAnterior | null;
  jogadas: Jogada[] | null;
  temMais: boolean;
  erro?: boolean;
}

/** A mesa online no Painel: coluna no computador, uma linha que abre a gaveta no celular. */
@Component({
  selector: 'app-mesa-no-painel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [MesaStore],
  imports: [
    GAVETA, VOLTAR_FECHA, NgTemplateOutlet, FormsModule, ButtonModule, DrawerModule, InputTextModule, MenuModule,
    PopoverModule, SkeletonModule, TextareaModule, ToggleSwitchModule, AjudaComponent, MesaDesenhadaComponent,
    LinhaDaJogadaComponent, RolarNaMesaComponent, DadoDaMesaComponent, JanelaDaCarteiraComponent,
    ChamarNaMesaComponent, DanoDaMesaComponent, DanoFeitoComponent,
  ],
  styles: `
    :host {
      display: block;
    }

    .alvo,
    .jogada {
      cursor: pointer;
    }

    /* A coluna é o fundo da página: o contorno das figuras usa a cor dele. Na gaveta vale o cartão */
    section {
      --app-halo: var(--app-fundo);
    }

    @media (min-width: 992px) {
      /* A mesa ocupa o alto da coluna */
      .rolavel {
        max-height: max(20rem, calc(100dvh - 44rem));
        overflow-y: auto;
      }
    }
  `,
  template: `
    <app-dado-da-mesa />

    @if (tela.celular()) {
      <button pButton type="button" severity="secondary" [outlined]="true" class="w-full justify-content-between gap-2"
        style="min-height: 44px" aria-haspopup="dialog" (click)="gaveta.set(true)">
        <span class="text-left" style="overflow-wrap: anywhere">{{ linha() }}</span>
        <i class="pi pi-chevron-right" aria-hidden="true"></i>
      </button>

      <p-drawer position="bottom" appendTo="body" ariaCloseLabel="Fechar" [visible]="gaveta()"
        (visibleChange)="gaveta.set($event)" [style]="{ height: '100dvh' }">
        <ng-template #header>
          <ng-container *ngTemplateOutlet="cabecalho" />
        </ng-template>
        @if (gaveta()) {
          <ng-container *ngTemplateOutlet="conteudo" />
        }
      </p-drawer>
    } @else {
      <section aria-label="Mesa online" class="flex flex-column gap-3">
        <div class="flex align-items-center gap-2" style="min-height: 44px">
          <ng-container *ngTemplateOutlet="cabecalho" />
        </div>
        <ng-container *ngTemplateOutlet="conteudo" />
      </section>
    }

    <ng-template #cabecalho>
      <h2 class="text-2xl font-semibold m-0">Mesa online</h2>
      <app-ajuda chave="mesa.online" />
      <p-button class="ml-auto mr-2" label="Mais" icon="pi pi-ellipsis-v" severity="secondary" [text]="true"
        ariaLabel="Mais da mesa" [style]="{ 'min-height': '44px' }" (onClick)="mais.toggle($event)" />
    </ng-template>

    <ng-template #conteudo>
      @if (store.estado(); as estado) {
        <div class="flex flex-column gap-3">
          <app-mesa-desenhada [pessoas]="estado.pessoas ?? []" [esperando]="esperando()" [tocavel]="true"
            (tocar)="abrirMenuDaPessoa($event.evento, $event.pessoa, menu)">
            <app-dado-da-mesa lugar="centro" [coberta]="coberta()" />
          </app-mesa-desenhada>
          <div class="flex gap-2">
            <p-button label="Chamar" icon="pi pi-megaphone" class="flex-1" styleClass="w-full"
              [style]="{ 'min-height': '44px' }" (onClick)="abrirChamar(marcados())" />
            <p-button label="Rolar" icon="pi pi-box" severity="secondary" [outlined]="true" class="flex-1"
              styleClass="w-full" [style]="{ 'min-height': '44px' }" (onClick)="abrirQuemRola()" />
          </div>
          @for (pessoa of querem(); track $index) {
            <div class="flex align-items-center gap-2">
              <p class="m-0 flex-1 font-semibold" role="status" style="min-width: 0; overflow-wrap: anywhere">
                {{ pessoa.nome }} quer rolar
              </p>
              <p-button label="Chamar" severity="secondary" [outlined]="true" [ariaLabel]="'Chamar ' + pessoa.nome"
                [style]="{ 'min-height': '44px' }" (onClick)="abrirChamar([pessoa.fichaId!])" />
            </div>
          }
          @if (store.erro(); as erro) {
            <p class="m-0" role="alert">{{ erro }}</p>
          }
          <div class="rolavel">
            @if (chamadas().length) {
              <ul class="list-none p-0 m-0" aria-label="Chamadas">
                @for (c of chamadas(); track c.id) {
                  <li class="flex align-items-center gap-2 py-2 border-bottom-1 surface-border">
                    <div class="flex-1" style="min-width: 0; overflow-wrap: anywhere">
                      <span class="block font-semibold">{{ c.titulo }}</span>
                      <span class="block text-sm">{{ c.respostas }}</span>
                    </div>
                    <button pButton type="button" severity="secondary" [text]="true" class="flex-shrink-0"
                      style="min-width: 44px; min-height: 44px" aria-haspopup="menu"
                      [attr.aria-label]="'Opções da chamada ' + c.nome" (click)="abrirMenuDaChamada($event, c.id, menu)">
                      <i class="pi pi-ellipsis-v" aria-hidden="true"></i>
                    </button>
                  </li>
                }
              </ul>
            }
            @if (estado.danosSemJogada?.length) {
              <ul class="list-none p-0 m-0" aria-label="Danos sem jogada">
                @for (dano of estado.danosSemJogada; track dano.acaoId) {
                  <li class="py-2 border-bottom-1 surface-border">
                    <app-dano-feito [jogoId]="jogoId()" [dano]="dano" (danoGravado)="danoGravado.emit($event)" />
                  </li>
                }
              </ul>
            }
            @if (store.jogadas().length) {
              <ul class="list-none p-0 m-0">
                @for (jogada of store.jogadas(); track jogada.id) {
                  <li>
                    @if (temAcoes(jogada)) {
                      <div class="jogada" role="button" tabindex="0" aria-haspopup="menu"
                        (click)="abrirMenu($event, jogada, menu)" (keydown.enter)="abrirMenu($event, jogada, menu)"
                        (keydown.space)="$event.preventDefault(); abrirMenu($event, jogada, menu)">
                        <app-linha-da-jogada [jogada]="jogada" [mestre]="true" />
                      </div>
                    } @else {
                      <app-linha-da-jogada [jogada]="jogada" [mestre]="true" />
                    }
                    @if (!jogada.soTotal) {
                      @for (dano of jogada.danos; track dano.acaoId) {
                        <app-dano-feito [jogoId]="jogoId()" [dano]="dano" (danoGravado)="danoGravado.emit($event)" />
                      }
                    }
                  </li>
                }
              </ul>
              @if (store.temMais()) {
                <p-button label="Ver mais antigas" severity="secondary" [text]="true" [style]="{ 'min-height': '44px' }"
                  (onClick)="store.verMais()" />
              }
            }
          </div>
        </div>
      } @else if (store.erro()) {
        <div role="alert" class="flex flex-wrap align-items-center gap-2">
          <span>Não foi possível ler a mesa</span>
          <p-button label="Tentar de novo" severity="secondary" [outlined]="true" [style]="{ 'min-height': '44px' }"
            (onClick)="store.reler()" />
        </div>
      } @else {
        <div class="flex flex-column gap-3" aria-busy="true">
          @for (i of [1, 2, 3]; track i) {
            <p-skeleton height="4rem" />
          }
        </div>
      }
    </ng-template>

    <p-menu #menu [popup]="true" appendTo="body" [model]="itens()" />

    <p-popover #mais appendTo="body">
      <div class="flex flex-column gap-3" style="max-width: 18rem">
        <div class="flex flex-column gap-2">
          <label for="mesa-livre" class="alvo flex align-items-center gap-3" style="min-height: 44px">
            <span class="flex-1 font-semibold">Jogadores rolam quando quiserem</span>
            <p-toggleswitch inputId="mesa-livre" ariaLabel="Jogadores rolam quando quiserem" [disabled]="!store.estado()"
              [ngModel]="livre()" (ngModelChange)="mudarRolagemLivre($event)" />
          </label>
          <small class="text-color-secondary">Desligado, rola só quem você chamar.</small>
        </div>
        <p-button label="Aplicar dano" severity="secondary" [outlined]="true" styleClass="w-full"
          [style]="{ 'min-height': '44px' }" [disabled]="!store.estado()" (onClick)="mais.hide(); abrirDano(null)" />
        <p-button label="Jogadas de mesas anteriores" severity="secondary" [outlined]="true" styleClass="w-full"
          [style]="{ 'min-height': '44px' }" (onClick)="abrirAnteriores(mais)" />
        <p-button label="Encerrar mesa" severity="secondary" [outlined]="true" styleClass="w-full"
          [style]="{ 'min-height': '44px' }" (onClick)="encerrar(mais)" />
      </div>
    </p-popover>

    @if (quemRola()) {
      <app-janela-da-carteira titulo="Quem rola" (fechar)="quemRola.set(false)">
        <div class="flex flex-column gap-2">
          <button pButton type="button" class="flex-shrink-0" style="min-height: 44px" (click)="rolarPor(null)">Mestre</button>
          @if (emJogo().length > comBusca) {
            <input pInputText type="search" class="w-full" aria-label="Buscar personagem" placeholder="Buscar personagem"
              autocomplete="off" style="min-height: 44px; font-size: 16px" [value]="busca()"
              (input)="busca.set($any($event.target).value)" />
          }
          @for (f of achados(); track f.id) {
            <button pButton type="button" severity="secondary" [outlined]="true"
              class="flex-shrink-0 justify-content-between gap-2" style="min-height: 44px"
              [attr.aria-label]="f.isNpc ? f.nome + ' NPC' : f.nome" (click)="rolarPor(f)">
              <span class="text-left" style="overflow-wrap: anywhere">{{ f.nome }}</span>
              @if (f.isNpc) {
                <span class="text-sm">NPC</span>
              }
            </button>
          } @empty {
            @if (busca()) {
              <p class="m-0 text-color-secondary" role="status">Nada com "{{ busca() }}"</p>
            }
          }
        </div>
      </app-janela-da-carteira>
    }

    @if (alvo(); as quem) {
      <app-rolar-na-mesa [jogoId]="jogoId()" [resumo]="quem.resumo" [fichaId]="quem.fichaId" [mestre]="true"
        [chamada]="quem.chamada ?? null" [comecarNoFisico]="!!quem.chamada" (rolou)="quem.chamada && store.reler()"
        (fechar)="alvo.set(null)" />
    }

    @if (chamando(); as c) {
      <app-chamar-na-mesa [jogoId]="jogoId()" [personagens]="emJogo()" [marcados]="c.marcados" [querRolar]="quemPediu()"
        (fechar)="chamando.set(null)" />
    }

    @if (dando(); as d) {
      <app-dano-da-mesa [jogoId]="jogoId()" [alvos]="alvosDoDano()" [jogada]="d.jogada" [alvo]="d.alvo ?? null"
        (danoGravado)="danoGravado.emit($event)" (fechar)="dando.set(null)" />
    }

    @if (anulando(); as jogada) {
      <app-janela-da-carteira titulo="Anular jogada" [travada]="enviando()" (fechar)="anulando.set(null)">
        <label class="flex flex-column gap-2">
          <span class="font-semibold">Por quê?</span>
          <textarea pTextarea class="w-full" rows="3" maxlength="200" aria-label="Por quê?" style="font-size: 16px"
            [value]="motivo()" (input)="motivo.set($any($event.target).value)"></textarea>
          @if (jogada.visibilidade !== 'ESCONDIDA') {
            <small class="text-color-secondary">Os jogadores leem o motivo.</small>
          }
        </label>
        <div rodape class="flex justify-content-end flex-wrap gap-2">
          <p-button label="Cancelar" severity="secondary" [text]="true" [disabled]="enviando()"
            [style]="{ 'min-height': '44px' }" (onClick)="anulando.set(null)" />
          <p-button label="Anular jogada" [loading]="enviando()" [disabled]="!motivo().trim()"
            [style]="{ 'min-height': '44px' }" (onClick)="anular(jogada)" />
        </div>
      </app-janela-da-carteira>
    }

    @if (anteriores(); as a) {
      <app-janela-da-carteira [titulo]="a.escolhida ? 'Mesa de ' + data(a.escolhida.abertaEm) : 'Mesas anteriores'"
        (fechar)="anteriores.set(null)">
        @if (a.erro) {
          <p class="m-0" role="alert">Não foi possível ler. Feche e tente de novo.</p>
        } @else if (a.escolhida ? !a.jogadas : !a.mesas) {
          <p-skeleton height="4rem" />
        } @else if (a.escolhida) {
          @for (jogada of a.jogadas; track jogada.id) {
            <app-linha-da-jogada [jogada]="jogada" [mestre]="true" />
          } @empty {
            <p class="m-0 text-color-secondary">Nenhuma jogada nesta mesa.</p>
          }
          @if (a.temMais) {
            <p-button label="Ver mais antigas" severity="secondary" [text]="true" [style]="{ 'min-height': '44px' }"
              (onClick)="lerAntiga(a.escolhida)" />
          }
        } @else {
          <div class="flex flex-column gap-2">
            @for (m of a.mesas; track m.codigo) {
              <button pButton type="button" severity="secondary" [outlined]="true" class="flex-shrink-0"
                style="min-height: 44px" (click)="lerAntiga(m)">{{ data(m.abertaEm) }}</button>
            } @empty {
              <p class="m-0 text-color-secondary">Nenhuma mesa encerrada ainda.</p>
            }
          </div>
        }
        <div rodape class="flex justify-content-end flex-wrap gap-2">
          @if (a.escolhida) {
            <p-button label="Voltar" severity="secondary" [text]="true" [style]="{ 'min-height': '44px' }"
              (onClick)="voltarAsMesas()" />
          }
          <p-button label="Fechar" severity="secondary" [outlined]="true" [style]="{ 'min-height': '44px' }"
            (onClick)="anteriores.set(null)" />
        </div>
      </app-janela-da-carteira>
    }
  `,
})
export class MesaNoPainelComponent {
  readonly jogoId = input.required<number>();
  /** Personagens, NPCs e companheiros do Painel */
  readonly fichas = input.required<Ficha[]>();
  /** Os selecionados no Painel: já vêm marcados para chamar */
  readonly marcados = input<readonly number[]>([]);
  /** A ficha que perdeu ou recuperou vida: o Painel relê a linha dela */
  readonly danoGravado = output<number>();

  protected readonly store = inject(MesaStore);
  protected readonly tela = inject(TelaCelular);
  private readonly api = inject(MesaApiService);
  private readonly leitura = inject(PainelLeituraService);
  private readonly partes = inject(PartesJogoService);
  private readonly confirmacao = inject(ConfirmationService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly data = quando;
  protected readonly comBusca = COM_BUSCA;

  protected readonly gaveta = signal(false);
  protected readonly linha = computed(() => {
    const [primeiro, ...outros] = this.querem();
    if (primeiro) {
      return outros.length
        ? `Mesa online · ${primeiro.nome} e mais ${outros.length} querem rolar`
        : `Mesa online · ${primeiro.nome} quer rolar`;
    }
    const ultima = this.store.jogadas().find((j) => !j.anulada);
    if (!ultima) return 'Mesa online';
    return this.store.rolando().has(ultima.id)
      ? `Mesa online · ${ultima.quem} está rolando…`
      : `Mesa online · ${ultima.quem} tirou ${ultima.total}`;
  });

  protected readonly querem = computed(() => (this.store.estado()?.pessoas ?? []).filter((p) => p.querRolar));

  protected readonly quemPediu = computed(() => this.querem().flatMap((p) => (p.fichaId ? [p.fichaId] : [])));

  /** O que cada chamado fez. O sistema não diz quem passou. */
  protected readonly chamadas = computed(() => {
    const jogadas = new Map(this.store.jogadas().map((j) => [j.id, j]));
    const rolando = this.store.rolando();
    const fez = (r: Pedido['respostas'][number]): string => {
      if (r.situacao !== 'ROLOU') return r.situacao === 'AGORA_NAO' ? 'agora não' : 'esperando';
      // O número só aparece com o dado parado, como na lista
      if (r.jogadaId && rolando.has(r.jogadaId)) return 'está rolando…';
      const jogada = jogadas.get(r.jogadaId ?? '');
      if (!jogada) return 'rolou';
      return jogada.anulada ? 'anulada' : String(jogada.total);
    };
    return (this.store.estado()?.pedidos ?? []).map((p) => ({
      id: p.id,
      nome: p.titulo,
      titulo: p.dificuldade ? `${p.titulo} · Dificuldade ${p.dificuldade}` : p.titulo,
      respostas: p.respostas.map((r) => `${r.nome} ${fez(r)}`).join(' · '),
    }));
  });

  protected readonly livre = linkedSignal(() => !!this.store.estado()?.rolagemLivre);
  protected readonly itens = signal<MenuItem[]>([]);

  protected readonly quemRola = signal(false);
  protected readonly busca = signal('');
  protected readonly emJogo = computed(() => this.fichas().filter((f) => f.status === 'ATIVA'));
  protected readonly achados = computed(() => {
    const termo = this.emJogo().length > COM_BUSCA ? semAcento(this.busca().trim()) : '';
    return this.emJogo().filter((f) => semAcento(f.nome).includes(termo));
  });
  protected readonly alvo = signal<{ fichaId: number | null; resumo: FichaResumo | null; chamada?: Chamada } | null>(null);
  protected readonly chamando = signal<{ marcados: readonly number[] } | null>(null);
  protected readonly dando = signal<{ jogada: JogadaAVista | null; alvo?: number } | null>(null);
  protected readonly alvosDoDano = computed(() => this.emJogo().map(({ id, nome }) => ({ id, nome })));

  protected readonly anulando = signal<JogadaAVista | null>(null);
  protected readonly motivo = signal('');
  protected readonly enviando = signal(false);

  protected readonly anteriores = signal<Anteriores | null>(null);

  /** Os chamados que ainda não responderam: na mesa, ganham "esperando" */
  protected readonly esperando = computed<ReadonlySet<number>>(() => new Set((this.store.estado()?.pedidos ?? [])
    .flatMap((p) => p.respostas.filter((r) => r.situacao === 'ESPERANDO').map((r) => r.fichaId))));
  /** Com uma janela por cima da mesa, o dado cai por cima da tela */
  protected readonly coberta = computed(() => this.quemRola() || !!this.alvo() || !!this.chamando()
    || !!this.dando() || !!this.anulando() || !!this.anteriores());

  constructor() {
    effect(() => {
      const jogoId = this.jogoId();
      untracked(() => this.store.ligar(jogoId, { vigiarPresenca: true }));
    });
  }

  protected temAcoes(jogada: Jogada): boolean {
    return !jogada.soTotal && !jogada.anulada && !this.store.rolando().has(jogada.id);
  }

  protected abrirMenu(evento: Event, jogada: Jogada, menu: { toggle: (e: Event) => void }): void {
    if (jogada.soTotal) return;
    const escondida = jogada.visibilidade === 'ESCONDIDA';
    this.itens.set([
      { label: 'Aplicar dano', icon: 'pi pi-heart', command: () => this.abrirDano(jogada) },
      ...(escondida || jogada.visibilidade === 'SO_TOTAL'
        ? [{ label: 'Mostrar a todos', icon: 'pi pi-eye', command: () => this.mostrarATodos(jogada) }]
        : []),
      ...(escondida
        ? [{ label: 'Mostrar só o total', icon: 'pi pi-hashtag', command: () => this.mostrar(jogada, 'SO_TOTAL') }]
        : []),
      { label: 'Anular', icon: 'pi pi-ban', command: () => this.abrirAnular(jogada) },
    ]);
    menu.toggle(evento);
  }

  /** Tocar numa pessoa da mesa. Fora de jogo, só a ficha */
  protected abrirMenuDaPessoa(evento: Event, pessoa: PessoaDaMesa, menu: { toggle: (e: Event) => void }): void {
    const fichaId = pessoa.fichaId!;
    this.itens.set([
      ...(this.emJogo().some((f) => f.id === fichaId)
        ? [
          { label: 'Chamar', icon: 'pi pi-megaphone', command: () => this.abrirChamar([fichaId]) },
          { label: 'Aplicar dano', icon: 'pi pi-heart', command: () => this.dando.set({ jogada: null, alvo: fichaId }) },
        ]
        : []),
      { label: 'Abrir ficha', icon: 'pi pi-user', routerLink: ['/mestre/fichas', fichaId] },
    ]);
    menu.toggle(evento);
  }

  protected abrirMenuDaChamada(evento: Event, id: string, menu: { toggle: (e: Event) => void }): void {
    const pedido = this.store.estado()?.pedidos?.find((p) => p.id === id);
    const { tipo } = pedido ?? {};
    // Sem o tipo (servidor antigo) não há como saber que dados pedir
    const faltam = tipo ? pedido!.respostas.filter((r) => r.situacao !== 'ROLOU') : [];
    this.itens.set([
      ...faltam.map((r) => ({
        label: `Digitar por ${r.nome}`,
        icon: 'pi pi-pencil',
        command: () => this.lerERolar(r.fichaId, r.nome, {
          id, fichaId: r.fichaId, titulo: pedido!.titulo, tipo: tipo!, configId: pedido!.configId,
          ajuste: pedido!.ajuste, livre: pedido!.livre,
        }),
      })),
      { label: 'Cancelar chamada', icon: 'pi pi-times', command: () => this.cancelarChamada(id) },
    ]);
    menu.toggle(evento);
  }

  protected abrirChamar(marcados: readonly number[]): void {
    this.chamando.set({ marcados });
  }

  protected abrirDano(jogada: JogadaAVista | null): void {
    this.dando.set({ jogada });
  }

  private cancelarChamada(id: string): void {
    this.api.cancelarPedido(this.jogoId(), id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: () => this.store.reler(), error: (e) => this.recusou(e) });
  }

  private mostrarATodos(jogada: JogadaAVista): void {
    const npcEscondido = jogada.npc
      && !this.fichas().find((f) => f.id === jogada.fichaId)?.visivelGlobalmente;
    if (!npcEscondido) return this.mostrar(jogada, 'ABERTA');
    this.confirmacao.confirm({
      header: 'Mostrar a todos?',
      message: 'Os jogadores vão ver os dados e o bônus. O nome aparece como Mestre.',
      acceptButtonProps: { label: 'Mostrar a todos' },
      rejectButtonProps: { label: 'Cancelar', severity: 'secondary', outlined: true },
      accept: () => this.mostrar(jogada, 'ABERTA'),
    });
  }

  private mostrar(jogada: JogadaAVista, visibilidade: VisibilidadeJogada): void {
    this.api.mostrar(this.jogoId(), jogada.id, visibilidade)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: (nova) => this.store.receber(nova), error: (e) => this.recusou(e) });
  }

  private abrirAnular(jogada: JogadaAVista): void {
    this.motivo.set('');
    this.enviando.set(false);
    this.anulando.set(jogada);
  }

  protected anular(jogada: JogadaAVista): void {
    const motivo = this.motivo().trim();
    if (!motivo || this.enviando()) return;
    this.enviando.set(true);
    this.api.anular(this.jogoId(), jogada.id, motivo)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (nova) => {
          this.store.receber(nova);
          this.enviando.set(false);
          this.anulando.set(null);
        },
        // O motivo escrito fica
        error: (e) => {
          this.enviando.set(false);
          this.recusou(e);
        },
      });
  }

  protected abrirQuemRola(): void {
    this.busca.set('');
    this.quemRola.set(true);
  }

  /** Escolhida uma ficha, o resumo dela é lido uma vez: é dele que saem os testes */
  protected rolarPor(ficha: Ficha | null): void {
    this.quemRola.set(false);
    if (!ficha) return this.alvo.set({ fichaId: null, resumo: null });
    this.lerERolar(ficha.id, ficha.nome);
  }

  private lerERolar(fichaId: number, nome: string, chamada?: Chamada): void {
    this.leitura.getFichaResumo(fichaId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (resumo) => this.alvo.set({ fichaId, resumo, chamada }),
        error: () => this.toast.error(`Não foi possível ler ${nome}. Tente de novo.`),
      });
  }

  protected mudarRolagemLivre(livre: boolean): void {
    this.livre.set(livre);
    this.api.rolagemLivre(this.jogoId(), livre)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.store.reler(),
        error: (e) => {
          this.livre.set(!livre);
          this.recusou(e);
        },
      });
  }

  protected encerrar(mais: Popover): void {
    mais.hide();
    const jogoId = this.jogoId();
    this.confirmacao.confirm({
      header: 'Encerrar a mesa online?',
      message: 'As chamadas sem resposta são canceladas. As jogadas ficam guardadas. As prospecções não mudam.',
      acceptButtonProps: { label: 'Encerrar mesa' },
      rejectButtonProps: { label: 'Cancelar', severity: 'secondary', outlined: true },
      // Sem takeUntilDestroyed: a mesa encerrada tira esta peça da tela
      accept: () => this.api.encerrar(jogoId).subscribe({
        next: () => this.partes.mesaMudou(jogoId, false),
        error: (e) => this.recusou(e),
      }),
    });
  }

  protected abrirAnteriores(mais: Popover): void {
    mais.hide();
    this.anteriores.set({ mesas: null, escolhida: null, jogadas: null, temMais: false });
    this.api.anteriores(this.jogoId())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (mesas) => this.anteriores.update((a) => a && { ...a, mesas }),
        error: () => this.anteriores.update((a) => a && { ...a, erro: true }),
      });
  }

  protected voltarAsMesas(): void {
    this.anteriores.update((a) => a && { ...a, escolhida: null, jogadas: null, temMais: false, erro: false });
  }

  /** A primeira leitura da mesa escolhida, ou a página seguinte. Manda sempre o código dela. */
  protected lerAntiga(mesa: MesaAnterior): void {
    const antes = this.anteriores();
    if (!antes) return;
    const lidas = antes.escolhida?.codigo === mesa.codigo ? (antes.jogadas ?? []) : [];
    const antesDe = lidas.at(-1)?.id;
    this.anteriores.set({ ...antes, escolhida: mesa, jogadas: antesDe ? lidas : null, temMais: false });
    this.api.jogadas(this.jogoId(), antesDe ? { antesDe, mesa: mesa.codigo } : { mesa: mesa.codigo })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (pagina) => this.anteriores.update((a) => (a?.escolhida?.codigo === mesa.codigo
          ? { ...a, jogadas: [...lidas, ...pagina.jogadas], temMais: pagina.temMais }
          : a)),
        error: () => this.anteriores.update((a) => a && { ...a, erro: true }),
      });
  }

  private recusou(erro: { error?: { message?: string } }): void {
    this.toast.error(erro?.error?.message ?? 'Não foi possível concluir. Tente de novo.');
    this.store.reler();
  }
}
