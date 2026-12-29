import { debounceTime } from 'rxjs';
import { TempoRealService } from '@core/services/tempo-real/tempo-real.service';
import { toObservable, takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, EMPTY, forkJoin, map, merge, of, switchMap } from 'rxjs';
import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  Injector,
  signal,
  untracked,
  ViewChild,
  viewChild,
} from '@angular/core';
import { FotoUsuarioComponent } from '@shared/components/foto-usuario/foto-usuario.component';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ConfirmationService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { Dialog, DialogModule } from 'primeng/dialog';
import { TextareaModule } from 'primeng/textarea';
import { IconFieldModule } from 'primeng/iconfield';
import { InputIconModule } from 'primeng/inputicon';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { ProgressBarModule } from 'primeng/progressbar';
import { SkeletonModule } from 'primeng/skeleton';
import { SelectModule } from 'primeng/select';
import { TagModule } from 'primeng/tag';
import { MenuItem } from 'primeng/api';
import { MenuModule } from 'primeng/menu';
import { Cena, CenaDoJogo, Cenas } from '@core/models/cena.model';
import { BarraDeCenasComponent } from '../../components/cena/barra-de-cenas.component';
import { CenaApiService } from '@core/services/api/cena-api.service';
import { EscolherNpcsComponent } from '../../components/cena/escolher-npcs.component';
import { GrupoNpcDialogComponent } from '../../components/cena/grupo-npc-dialog.component';
import { erroDaCena } from '../../components/cena/erro-da-cena';
import { PainelVidaGrupoComponent } from './painel-vida-grupo.component';
import { MesaNoPainelComponent } from './mesa-no-painel.component';
import { firstValueFrom, Observable } from 'rxjs';

import { Ficha, FichaEstadoCombate, FichaResumo, ProspeccaoUsoResponse, ehCompanheiro } from '@core/models/ficha.model';
import { Participante } from '@core/models/participante.model';
import { FichasApiService } from '@core/services/api/fichas-api.service';
import { JogosApiService } from '@core/services/api/jogos-api.service';
import { SessaoApiService } from '@core/services/api/sessao-api.service';
import { ProspeccaoApiService } from '@core/services/api/prospeccao.api.service';
import { CurrentGameService } from '@core/services/current-game.service';
import { ToastService } from '@services/toast.service';
import { AjudaComponent } from '@shared/ajuda/ajuda.component';
import { AcaoBarra, BarraAcoesComponent } from '@shared/components/barra-acoes/barra-acoes.component';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { EmptyStateComponent } from '@shared/components/empty-state.component';
import { LinhaVisivelDirective } from './linha-visivel.directive';
import { PainelLeituraService } from './painel-leitura.service';
import { GavetaDaContaComponent } from '@shared/components/parcelas/gaveta-da-conta.component';
import { NumeroDeTesteComponent } from '@shared/components/parcelas/numero-de-teste.component';
import { NumeroAberto } from '@shared/components/parcelas/bonus-da-ficha.component';
import { CORTE_DA_LISTA_ESTREITA, ListaEstreitaDirective } from './lista-estreita.directive';
import { BonusAbertoComponent } from '../../bonus-na-linha/bonus-aberto.component';
import { BonusNaLinhaService } from '../../bonus-na-linha/bonus-na-linha.service';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';
import { Moeda } from '@core/models/carteira.model';
import { CarteiraApiService } from '@core/services/api/carteira-api.service';
import { PainelDinheiroComponent } from './painel-dinheiro.component';
import { PainelSessaoComponent } from './painel-sessao.component';
import { InfluenciaNaMesaComponent } from '../influencia/influencia-na-mesa.component';
import { PainelCondicoesComponent } from './painel-condicoes.component';
import { PainelVidaComponent } from './painel-vida.component';
import { FichaCondicao, ateQuando } from '@core/models/condicao.model';
import { pelosItens, soDoItem } from '@shared/utils/pelos-itens';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { SESSAO_ACABOU } from '@features/jogador/pages/ficha-detail/components/prospeccao/prospeccao.textos';

/** Leitura do servidor enquanto não há o canal de tempo real */
const INTERVALO = 30_000;
/** Voltar o foco de novo antes disso não relê */
const ENTRE_FOCOS = 10_000;
const CHAVE_ULTIMO_XP = 'painel-ultimo-xp';

interface Membro {
  texto: string;
  perdido: boolean;
}

interface Linha {
  resumo?: FichaResumo;
  membros?: Membro[];
  falhou?: boolean;
}

interface Grupo {
  /** `grupo-<id>`, `npcs` ou `fora` */
  id: string;
  titulo: string;
  fichas: Ficha[];
  /** Companheiros sem o dono na lista: aparecem, mas não somam no título */
  soltos: Ficha[];
  /** Só nas faixas de grupo de NPC */
  grupoId?: number;
  cor?: string;
  foraDeCena?: number;
}

const semAcento = (texto: string) => texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/**
 * Painel da sessão do Mestre: pedidos esperando, o grupo com vida e essência e
 * XP para um ou vários sem abrir ficha.
 */
@Component({
  selector: 'app-dashboard-mestre',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [ConfirmationService, BonusNaLinhaService],
  imports: [
    VOLTAR_FECHA,
    FotoUsuarioComponent,
    PainelDinheiroComponent,
    PainelSessaoComponent,
    InfluenciaNaMesaComponent,
    PainelCondicoesComponent,
    PainelVidaComponent,
    PainelVidaGrupoComponent,
    EscolherNpcsComponent,
    GrupoNpcDialogComponent,
    BarraDeCenasComponent,
    MesaNoPainelComponent,
    MenuModule,
    NgTemplateOutlet,
    FormsModule,
    RouterLink,
    ButtonModule,
    CheckboxModule,
    ConfirmDialogModule,
    DialogModule,
    TextareaModule,
    IconFieldModule,
    InputIconModule,
    InputNumberModule,
    InputTextModule,
    ProgressBarModule,
    SkeletonModule,
    SelectModule,
    TagModule,
    BonusAbertoComponent,
    ListaEstreitaDirective,
    GavetaDaContaComponent,
    NumeroDeTesteComponent,
    AjudaComponent,
    BarraAcoesComponent,
    EmptyStateComponent,
    LinhaVisivelDirective,
  ],
  styles: `
    .alvo {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      min-width: 44px;
      min-height: 44px;
      cursor: pointer;
    }

    .nome {
      /* Sem lugar ao lado, a etiqueta do estado desce em vez de partir o nome */
      min-width: 6rem;
      display: flex;
      flex-direction: column;
      justify-content: center;
      min-height: 44px;
      overflow-wrap: anywhere;
    }

    .titulo {
      min-height: 44px;
    }

    /* A largura da caixa de seleção */
    .dele {
      margin: 0;
      padding: 0 0 0 44px;
    }

    .dele > li:last-child {
      border-bottom-width: 0 !important;
    }

    .quadrado {
      width: 12px;
      height: 12px;
      flex: none;
      border: 1px solid var(--p-text-color);
    }

    .medidores {
      display: flex;
      gap: 14px;
    }

    .medidor {
      flex: 1 1 8rem;
      min-width: 0;
    }

    /* Sem mesa aberta o lado não existe no desenho: os pedidos ficam onde sempre estiveram */
    .lado-solto {
      display: contents;
    }

    .colunas {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 37rem), 1fr));
      column-gap: 14px;
      align-items: start;
    }

    .lista {
      container: lista / inline-size;
      min-width: 0;
    }

    .grupo {
      display: flex;
      align-items: center;
      gap: 7px;
      min-height: 44px;
      padding: 0;
      border: 0;
      background: none;
      color: inherit;
      font: inherit;
      text-align: left;
      cursor: pointer;
    }

    .atalhos {
      display: flex;
      gap: 7px;
      overflow-x: auto;
      max-width: 100%;
    }

    .atalhos button {
      flex: none;
      min-height: 44px;
    }

    .faixa-npc {
      scroll-margin-top: var(--topo-altura, 0px);
    }

    @media (min-width: 992px) {
      .identidade {
        width: 14rem;
      }

      /* Desconta o recuo: as barras do companheiro começam onde as do dono começam */
      .dele .identidade {
        width: calc(14rem - 44px);
      }

      .pedidos {
        flex: none;
        width: 20rem;
      }

      .lado {
        flex: none;
        width: 22rem;
      }

      .lado .pedidos {
        width: auto;
      }

      /* Vida em cima de Essência, cada uma numa linha */
      .medidores {
        flex-direction: column;
        gap: 0;
      }

      .medidor {
        display: flex;
        flex: none;
        align-items: center;
        gap: 7px;
      }

      .rotulo {
        flex: none;
        min-width: 8.5rem;
        margin: 0 !important;
        white-space: nowrap;
      }

      .barra {
        flex: 1;
        min-width: 0;
      }
    }

    /* Lista estreita (duas ao lado dos pedidos): sobra barra */
    @container lista (max-width: ${CORTE_DA_LISTA_ESTREITA}px) {
      .identidade {
        width: 10rem;
      }

      .dele .identidade {
        width: calc(10rem - 44px);
      }

      .dele .nome {
        min-width: 0;
        overflow-wrap: anywhere;
      }

      /* Nome em duas linhas sem a linha passar de 74 px */
      .identidade .nome .text-xl {
        line-height: 1.1 !important;
      }

      .rotulo {
        line-height: 1.25;
      }

      /* Respiro entre a barra da Vida e o texto da Essência */
      .medidores {
        row-gap: 4px;
      }

      /* Com "Bônus" na linha, a barra só cabe embaixo do número */
      .medidor {
        display: flex;
        flex-direction: column;
        align-items: stretch;
        gap: 2px;
      }

      .barra {
        flex: none;
      }
    }

    @container lista (min-width: 1000px) {
      .medidores {
        flex-direction: row;
        gap: 28px;
      }

      .medidor:has(.barra) {
        flex: 1 1 0;
      }
    }
  `,
  template: `
    <div class="p-3 md:p-5" style="max-width: 1600px">
      <header class="flex flex-wrap align-items-center justify-content-end gap-2 md:gap-3 mb-3">
        <h1 class="min-w-0 text-3xl md:text-4xl font-semibold m-0" style="flex: 1 1 14rem; overflow-wrap: anywhere">
          Sessão @if (nomeDoJogo()) { · {{ nomeDoJogo() }} }
        </h1>
        @if (jogoId()) {
          <p-button
            icon="pi pi-refresh"
            severity="secondary"
            [text]="true"
            ariaLabel="Atualizar"
            [style]="{ 'min-width': '44px', 'min-height': '44px' }"
            [loading]="atualizando()"
            (onClick)="atualizar()"
          />
          <app-influencia-na-mesa [jogoId]="jogoId()!" />
          @if (!tela.celular() && pronto()) {
            @if (acaoMesa(); as mesa) {
              <p-button [label]="mesa.rotulo" [icon]="mesa.icone" severity="secondary" [text]="true"
                (onClick)="mesa.executar()" />
            }
            @if (acaoSessao(); as sessao) {
              <p-button [label]="sessao.rotulo" [icon]="sessao.icone" severity="secondary" [text]="true"
                (onClick)="sessao.executar()" />
            }
            @if (acaoAplicar(); as aplicar) {
              <p-button [label]="aplicar.rotulo" [icon]="aplicar.icone" severity="secondary" [outlined]="true"
                (onClick)="aplicar.executar()" />
            }
            @if (acaoRodada(); as rodada) {
              <p-button [label]="rodada.rotulo" [icon]="rodada.icone" severity="secondary" [outlined]="true"
                (onClick)="rodada.executar()" />
            }
            @if (acaoVidaGrupo(); as vida) {
              <p-button [label]="vida.rotulo" [icon]="vida.icone" severity="secondary" [outlined]="true"
                (onClick)="vida.executar()" />
            }
            @if (acaoDinheiro(); as dinheiro) {
              <p-button [label]="dinheiro.rotulo" icon="pi pi-wallet" severity="secondary" [outlined]="true"
                [disabled]="!!dinheiro.desabilitada" (onClick)="dinheiro.executar()" />
              @if (dinheiro.desabilitada) {
                <span class="text-sm text-color-secondary">{{ dinheiro.desabilitada }}</span>
              }
            }
            @if (soCompanheirosMarcados() && acaoXp().desabilitada) {
              <span class="text-sm text-color-secondary">{{ acaoXp().desabilitada }}</span>
            }
            <p-button
              [label]="acaoXp().rotulo"
              icon="pi pi-star"
              [disabled]="!!acaoXp().desabilitada"
              (onClick)="acaoXp().executar()"
            />
          }
        }
      </header>

      @if (semConexao() && ultimaLeitura()) {
        <p class="mt-0 mb-3" role="status" style="color: var(--app-perda, var(--p-red-500))">
          <i class="pi pi-wifi mr-2" aria-hidden="true"></i>Sem conexão, última leitura às {{ ultimaLeitura() }}
        </p>
      }

      @if (!jogoId()) {
        <app-empty-state
          icon="pi pi-book"
          message="Escolha um jogo."
          description="Use o seletor de jogo no topo da tela."
        />
      } @else if (carregando()) {
        <div class="flex flex-column gap-3" aria-busy="true">
          @for (i of [1, 2, 3]; track i) {
            <p-skeleton height="4rem" />
          }
        </div>
      } @else if (erro()) {
        <div role="alert">
          <app-empty-state
            icon="pi pi-exclamation-circle"
            message="Não foi possível carregar o painel"
            description="Confira a conexão e tente de novo."
            actionLabel="Tentar novamente"
            (action)="atualizar()"
          />
        </div>
      } @else {
        <div class="flex flex-column lg:flex-row gap-3">
          <div [class]="mesaAberta() ? 'lado flex flex-column gap-3 lg:flex-order-2' : 'lado-solto'">
          @if (temPedidos()) {
            <section class="pedidos lg:flex-order-2" aria-label="Esperando você">
              <div class="titulo flex align-items-center">
                <h2 class="text-2xl font-semibold m-0">Esperando você ({{ totalPedidos() }})</h2>
              </div>
              <ul class="list-none p-0 m-0">
                @for (pedido of entradas(); track pedido.id) {
                  <li class="flex flex-wrap align-items-center gap-2 py-2 border-bottom-1 surface-border">
                    <div class="flex-1 flex align-items-center gap-2" style="min-width: 10rem">
                      <app-foto-usuario class="flex-shrink-0" [nome]="pedido.nomeUsuario" [foto]="pedido.fotoUrl" />
                      <span class="flex-1 min-w-0 font-semibold" style="overflow-wrap: anywhere">{{ pedido.nomeUsuario }} quer entrar</span>
                    </div>
                    <p-button
                      label="Aprovar"
                      severity="secondary"
                      [outlined]="true"
                      [ariaLabel]="'Aprovar ' + pedido.nomeUsuario"
                      [style]="{ 'min-height': '44px' }"
                      [disabled]="resolvendo().has('p' + pedido.id)"
                      (onClick)="aprovar(pedido)"
                    />
                    <p-button
                      label="Recusar"
                      severity="secondary"
                      [text]="true"
                      [ariaLabel]="'Recusar ' + pedido.nomeUsuario"
                      [style]="{ 'min-height': '44px' }"
                      [disabled]="resolvendo().has('p' + pedido.id)"
                      (onClick)="recusar(pedido)"
                    />
                  </li>
                }
                @for (uso of usos(); track uso.usoId) {
                  <li class="flex flex-wrap align-items-center gap-2 py-2 border-bottom-1 surface-border">
                    <span class="flex-1 flex flex-column" style="min-width: 10rem; overflow-wrap: anywhere">
                      <span class="font-semibold">{{ uso.personagemNome }} usou {{ uso.dadoNome }}</span>
                      @if (uso.motivo) {
                        <span class="text-sm text-color-secondary">{{ uso.motivo }}</span>
                      }
                    </span>
                    @if (uso.devolve === false) {
                      <span class="w-full text-sm text-color-secondary">{{ sessaoAcabou }}</span>
                    }
                    <p-button
                      label="Confirmar"
                      severity="secondary"
                      [outlined]="true"
                      [ariaLabel]="'Confirmar ' + uso.dadoNome + ' de ' + uso.personagemNome"
                      [style]="{ 'min-height': '44px' }"
                      [disabled]="resolvendo().has('u' + uso.usoId)"
                      (onClick)="resolverUso(uso, 'confirmar')"
                    />
                    <p-button
                      label="Devolver"
                      severity="secondary"
                      [text]="true"
                      [ariaLabel]="'Devolver ' + uso.dadoNome + ' de ' + uso.personagemNome"
                      [style]="{ 'min-height': '44px' }"
                      [disabled]="resolvendo().has('u' + uso.usoId)"
                      (onClick)="resolverUso(uso, 'reverter')"
                    />
                  </li>
                }
              </ul>
            </section>
          }
          @if (mesaAberta()) {
            @defer (on immediate) {
              <app-mesa-no-painel class="lg:flex-order-2" [jogoId]="jogoId()!" [fichas]="todas()" [marcados]="marcados()"
                (danoGravado)="lerLinha($event)" />
            }
          }
          </div>

          <section class="flex-1 min-w-0 lg:flex-order-1" aria-label="Personagens">
            <app-barra-de-cenas [jogoId]="jogoId()!" [cenas]="cenas()" [ativa]="cenaAtiva()" [marcados]="marcados()"
              (escolher)="escolherCena($event)" (mudou)="aplicarCenas($event)" (mover)="mover($event.fichaIds, $event.cenaId)" />
            <div class="titulo flex align-items-center gap-3">
              <h2 class="flex-1 text-2xl font-semibold m-0">Personagens ({{ emJogoNaTela().length }})</h2>
              @if (bonus.abertas().size > 1) {
                <p-button [label]="'Fechar os ' + bonus.abertas().size + ' abertos'" severity="secondary" [text]="true"
                  [style]="{ 'min-height': '44px' }" (onClick)="bonus.fecharTodas()" />
              }
              @if (opcoesDeComparar().length) {
                <div class="hidden md:block">
                  <ng-container *ngTemplateOutlet="mostrarEmTodos" />
                </div>
              }
              @if (emJogoNaTela().length > 0) {
                <label class="alvo gap-2" for="painel-todos">
                  <p-checkbox
                    inputId="painel-todos"
                    ariaLabel="Selecionar todos"
                    [binary]="true"
                    [ngModel]="todosMarcados()"
                    (ngModelChange)="marcarTodos($event)"
                  />
                  <span>Todos</span>
                </label>
              }
            </div>

            @if (opcoesDeComparar().length && tela.celular()) {
              <ng-container *ngTemplateOutlet="mostrarEmTodos" />
            }

            @if (fichas().every((f) => f.isNpc)) {
              <app-empty-state
                icon="pi pi-users"
                message="Nenhum personagem ainda."
                description="Os jogadores entram pela lista de jogos e criam as fichas deles."
              />
            }

            @if (cenaAtiva() && !linhasDePersonagem().length) {
              <p class="m-0 text-color-secondary">Nenhum personagem nesta cena.</p>
            }

            <ng-container *ngTemplateOutlet="listas; context: { $implicit: linhasDePersonagem(), podeReceber: true, faixa: 'p' }" />

            @if (temNpcs()) {
              <div class="titulo flex flex-wrap align-items-center gap-2 mt-3">
                <h2 class="text-2xl font-semibold m-0">NPCs em cena ({{ emCena().size }})</h2>
                <app-ajuda chave="painel.cena" />
                <p-button class="ml-auto" label="Escolher NPCs" icon="pi pi-users" severity="secondary" [outlined]="true"
                  [disabled]="!cena()" [style]="{ 'min-height': '44px' }" (onClick)="escolhendo.set(true)" />
              </div>
              @if (!cena()) {
                <div class="flex flex-wrap align-items-center gap-2" role="alert">
                  <span>Não foi possível carregar a cena</span>
                  <p-button label="Tentar novamente" severity="secondary" [outlined]="true"
                    [style]="{ 'min-height': '44px' }" (onClick)="atualizar()" />
                </div>
              } @else if (!emCena().size) {
                <app-empty-state icon="pi pi-users" message="Nenhum NPC em cena"
                  description="O painel mostra só os que você escolher. Os outros continuam na lista de NPCs."
                  actionLabel="Escolher NPCs" (action)="escolhendo.set(true)" />
              }
              @if (faixasDeNpc().length > 1) {
                <nav class="atalhos my-2" aria-label="Ir para o grupo">
                  @for (g of faixasDeNpc(); track g.id) {
                    <button pButton type="button" severity="secondary" [outlined]="true" class="gap-2"
                      (click)="irPara(g)">
                      @if (g.cor) {
                        <span class="quadrado" [style.background-color]="g.cor" aria-hidden="true"></span>
                      }
                      <span>{{ g.titulo }} {{ somas()[g.id].dePe }}/{{ somas()[g.id].total }}</span>
                    </button>
                  }
                </nav>
              }
              @if (emCena().size > 8) {
                <p-iconfield class="block w-full md:w-20rem my-2">
                  <p-inputicon class="pi pi-search" />
                  <input pInputText type="search" class="w-full" aria-label="Buscar NPC" placeholder="Buscar NPC"
                    autocomplete="off" style="min-height: 44px" [value]="buscaNpc()"
                    (input)="buscaNpc.set($any($event.target).value)" />
                </p-iconfield>
              }
              @if (buscaSemAchado()) {
                <div class="flex flex-wrap align-items-center gap-2">
                  <span role="status">Nenhum NPC com “{{ buscaNpc() }}”</span>
                  <p-button label="Limpar busca" severity="secondary" [text]="true" [style]="{ 'min-height': '44px' }"
                    (onClick)="buscaNpc.set('')" />
                </div>
              }
            }

            @for (grupo of faixas(); track grupo.id) {
              <div class="faixa-npc flex flex-wrap align-items-center column-gap-3 mt-3">
                <button
                  type="button"
                  class="grupo"
                  [id]="'faixa-' + grupo.id"
                  [attr.aria-expanded]="abertos().has(grupo.id)"
                  (click)="alternar(grupo)"
                >
                  <i class="pi" [class.pi-chevron-right]="!abertos().has(grupo.id)" [class.pi-chevron-down]="abertos().has(grupo.id)" aria-hidden="true"></i>
                  @if (grupo.cor) {
                    <span class="quadrado" [style.background-color]="grupo.cor" aria-hidden="true"></span>
                    <span class="text-xl font-semibold" style="overflow-wrap: anywhere">{{ grupo.titulo }}</span>
                    <span class="text-sm text-color-secondary">{{ somas()[grupo.id].dePe }} de {{ somas()[grupo.id].total }} de pé · Vida {{ somas()[grupo.id].vida }}/{{ somas()[grupo.id].vidaTotal }}@if (grupo.foraDeCena) { · {{ grupo.foraDeCena }} fora de cena}</span>
                  } @else {
                    <span class="text-xl font-semibold">{{ grupo.titulo }} ({{ grupo.fichas.length }})</span>
                  }
                </button>
              </div>
              @if (abertos().has(grupo.id)) {
                @if (grupo.grupoId) {
                  <div class="flex align-items-center gap-2">
                    <label class="alvo gap-2" [for]="'painel-grupo-' + grupo.grupoId">
                      <p-checkbox [inputId]="'painel-grupo-' + grupo.grupoId" [ariaLabel]="'Marcar todos de ' + grupo.titulo"
                        [binary]="true" [ngModel]="marcacao()[grupo.id] === 'todos'"
                        [indeterminate]="marcacao()[grupo.id] === 'parte'"
                        (ngModelChange)="marcarGrupo(grupo, $event)" />
                      <span>Marcar todos</span>
                    </label>
                    <p-button class="ml-auto" icon="pi pi-ellipsis-v" severity="secondary" [text]="true"
                      [ariaLabel]="'Ações do grupo ' + grupo.titulo" [style]="{ 'min-width': '44px', 'min-height': '44px' }"
                      (onClick)="abrirMenuDoGrupo($event, grupo, menu)" />
                  </div>
                }
                <ng-container *ngTemplateOutlet="listas; context: {
                  $implicit: grupo.linhas, podeReceber: grupo.id !== 'fora', faixa: grupo.id }" />
              }
            }
          </section>
        </div>
      }
    </div>

    <ng-template #mostrarEmTodos>
      <p-select class="w-full md:w-16rem" [options]="opcoesDeComparar()" [group]="true" optionLabel="nome"
        optionValue="chave" placeholder="Mostrar em todos" ariaLabel="Mostrar em todos" [showClear]="true"
        appendTo="body" [ngModel]="comparado()" (ngModelChange)="comparado.set($event)" />
    </ng-template>

    <!-- Mais de 4: duas listas independentes, metade em cada; sem lugar para duas, uma continua a outra -->
    <p-menu #menu [popup]="true" appendTo="body" [model]="itensDoMenu()" />

    <ng-template #listas let-fichas let-podeReceber="podeReceber" let-faixa="faixa">
      <div class="colunas">
        @for (coluna of colunas(fichas); track $index) {
          <ul class="lista list-none p-0 m-0" appListaEstreita #medida="listaEstreita">
            @for (ficha of coluna; track ficha.id) {
              <ng-container *ngTemplateOutlet="linha; context: { $implicit: ficha, faixa: faixa, podeReceber: podeReceber && ficha.status === 'ATIVA', estreita: medida.estreita() }" />
            }
          </ul>
        }
      </div>
    </ng-template>

    <ng-template #linha let-ficha let-podeReceber="podeReceber" let-estreita="estreita" let-faixa="faixa">
      @let dele = ehCompanheiro(ficha);
      <li
        class="py-1 border-bottom-1 surface-border"
        [attr.aria-label]="ficha.nome"
        (appLinhaVisivel)="aVista(ficha.id, $event, faixa)"
      >
        <!-- O que abrir embaixo da linha entra depois deste bloco, dentro do li -->
        <div class="flex flex-wrap lg:flex-nowrap align-items-center row-gap-1 column-gap-2 lg:column-gap-3">
        <div class="identidade flex flex-wrap flex-1 lg:flex-none align-items-center column-gap-2 min-w-0">
          @if (podeReceber) {
            <label class="alvo" [for]="'painel-ficha-' + faixa + '-' + ficha.id">
              <p-checkbox
                [inputId]="'painel-ficha-' + faixa + '-' + ficha.id"
                [ariaLabel]="'Selecionar ' + ficha.nome"
                [binary]="true"
                [ngModel]="selecionados().has(ficha.id)"
                (ngModelChange)="marcar(ficha.id, $event)"
              />
            </label>
          }
          <a class="nome flex-1 no-underline text-color" [routerLink]="['/mestre/fichas', ficha.id]">
            <span class="font-semibold line-height-2" [class.text-xl]="!dele" [class.text-base]="dele">{{ ficha.nome }}</span>
            @if (ficha.titulo) {
              <span class="block text-sm text-color-secondary" style="overflow-wrap: anywhere">{{ ficha.titulo }}</span>
            }
            <span class="text-sm text-color-secondary line-height-2">
              @if (dele) {
                {{ ficha.tipoCompanheiro }}
                @if (nivelDe(ficha) !== nivelDoDono(ficha)) {
                  · Nv {{ nivelDe(ficha) }}
                }
                @if (!aninhados().has(ficha.id) && ficha.donoNome) {
                  · Companheiro de {{ ficha.donoNome }}
                }
              } @else {
                Nv {{ nivelDe(ficha) }}
                @if (jogadores().get(ficha.jogadorId); as jogador) {
                  · {{ jogador }}
                }
              }
              @if (caido(ficha)) {
                · <span class="font-semibold" style="color: var(--app-perda)">Caído</span>
              }
            </span>
          </a>
          @if (ficha.status === 'RASCUNHO') {
            <p-tag value="Rascunho" severity="warn" />
          } @else if (ficha.status === 'MORTA') {
            <p-tag [value]="rotuloDaMorte(ficha)" severity="danger" />
          } @else if (ficha.status === 'ABANDONADA') {
            <p-tag value="Abandonada" severity="secondary" />
          }
        </div>

        @if (comparadoDe(ficha); as numero) {
          <div class="flex-none text-center flex-order-1" style="width: 76px">
            <app-numero-de-teste [nome]="numero.nome" [valor]="numero.total" [dado]="dado()" [compacto]="true"
              (abrir)="bonus.abrirConta(jogoId()!, ficha, numero)" />
            <span class="block text-sm text-color-secondary white-space-nowrap overflow-hidden text-overflow-ellipsis">{{ numero.nome }}</span>
          </div>
        }

        <div class="w-full lg:w-auto lg:flex-1 min-w-0 flex-order-2 lg:flex-order-1">
          @if (linhas()[ficha.id]; as estado) {
            @if (estado.resumo; as resumo) {
              <div class="medidores">
                <div class="medidor">
                  <span class="rotulo block text-sm mb-1"><i class="pi pi-heart mr-1" aria-hidden="true"></i>Vida {{ resumo.vidaAtual }}/{{ resumo.vidaTotal }}</span>
                  @if (ficha.status !== 'MORTA') {
                    <p-progressbar
                      class="barra"
                      [value]="porcentagem(resumo.vidaAtual, resumo.vidaTotal)"
                      [showValue]="false"
                      color="var(--app-vida, var(--p-red-500))"
                      [style]="{ height: '7px' }"
                      [attr.aria-label]="'Vida de ' + ficha.nome"
                    />
                  }
                </div>
                @if (resumo.essenciaTotal !== null) {
                  <div class="medidor">
                    <span class="rotulo block text-sm mb-1"><i class="pi pi-bolt mr-1" aria-hidden="true"></i>Essência {{ resumo.essenciaAtual }}/{{ resumo.essenciaTotal }}</span>
                    @if (ficha.status !== 'MORTA') {
                      <p-progressbar
                        class="barra"
                        [value]="porcentagem(resumo.essenciaAtual!, resumo.essenciaTotal)"
                        [showValue]="false"
                        color="var(--app-essencia, var(--p-primary-color))"
                        [style]="{ height: '7px' }"
                        [attr.aria-label]="'Essência de ' + ficha.nome"
                      />
                    }
                  </div>
                }
              </div>
              @if (condicoesDe(ficha.id); as condicoes) {
                <ul class="flex flex-wrap column-gap-3 row-gap-1 list-none p-0 mt-2 mb-0"
                  [attr.aria-label]="'Condições de ' + ficha.nome">
                  @for (c of condicoes; track c.id) {
                    <li class="flex flex-wrap align-items-center gap-2">
                      <span class="quadrado" [style.background-color]="c.cor" aria-hidden="true"></span>
                      <span class="font-semibold" style="overflow-wrap: anywhere">{{ c.titulo }}</span>
                      @if (c.quando) {
                        <span class="text-sm text-color-secondary">{{ c.quando }}</span>
                      }
                      @if (c.origem) {
                        <span class="text-sm text-color-secondary">{{ c.origem }}</span>
                      }
                    </li>
                  }
                </ul>
              }
              @if (estado.membros?.length) {
                <div class="flex flex-wrap gap-2 mt-2">
                  @for (membro of estado.membros; track membro.texto) {
                    <p-tag [value]="membro.texto" [severity]="membro.perdido ? 'danger' : 'secondary'" />
                  }
                </div>
              }
            } @else if (estado.falhou) {
              <div class="flex align-items-center gap-2">
                <span class="text-sm text-color-secondary">Não carregou</span>
                <p-button
                  label="Tentar de novo"
                  severity="secondary"
                  [text]="true"
                  [ariaLabel]="'Tentar de novo ' + ficha.nome"
                  [style]="{ 'min-height': '44px' }"
                  (onClick)="tentarLinha(ficha.id)"
                />
              </div>
            }
          } @else {
            <p-skeleton height="2rem" />
          }
          @if (subiu()[ficha.id] || naoEnviados().has(ficha.id)) {
            <div class="flex flex-wrap gap-2 mt-2">
              @if (subiu()[ficha.id]; as nivel) {
                <p-tag [value]="'Subiu para o nível ' + nivel" severity="secondary" />
              }
              @if (naoEnviados().has(ficha.id)) {
                <p-tag value="XP não enviado" severity="warn" />
              }
            </div>
          }
        </div>

        <div class="acoes flex w-full lg:w-auto justify-content-end gap-2 flex-order-3">
          @if (!dele) {
          <button pButton type="button" severity="secondary" [text]="true" class="gap-2 mr-auto lg:mr-0"
            style="min-height: 44px" [disabled]="!linhas()[ficha.id]?.resumo"
            [attr.aria-label]="'Bônus de ' + ficha.nome" [attr.aria-expanded]="bonus.abertas().has(ficha.id)"
            [attr.aria-controls]="'painel-bonus-' + faixa + '-' + ficha.id" (click)="bonus.alternar(jogoId()!, ficha.id)">
            <span>Bônus</span>
            <i class="pi" [class.pi-chevron-down]="!bonus.abertas().has(ficha.id)"
              [class.pi-chevron-up]="bonus.abertas().has(ficha.id)" aria-hidden="true"></i>
          </button>
          } @else {
            <!-- Lugar vazio do botão que ele não tem: as barras terminam junto das do dono -->
            <span class="p-button p-component p-button-text gap-2 hidden lg:inline-flex" style="visibility: hidden" aria-hidden="true">
              <span>Bônus</span><i class="pi pi-chevron-down"></i>
            </span>
          }
          @if (podeReceber && !semXp().has(ficha.id)) {
            <p-button
              label="XP"
              [icon]="estreita ? '' : 'pi pi-plus'"
              severity="secondary"
              [text]="true"
              [ariaLabel]="'Dar XP a ' + ficha.nome"
              [style]="{ 'min-height': '44px' }"
              (onClick)="abrirXp([ficha.id])"
            />
          } @else if (podeReceber && dele) {
            <span class="p-button p-component p-button-text hidden lg:inline-flex" style="visibility: hidden" aria-hidden="true">
              @if (!estreita) {
                <i class="p-button-icon p-button-icon-left pi pi-plus"></i>
              }
              <span class="p-button-label">XP</span>
            </span>
          }
          @if (podeReceber) {
            <p-button
              label="Dano ou cura"
              [icon]="estreita ? '' : 'pi pi-heart'"
              [outlined]="true"
              [ariaLabel]="'Dano ou cura em ' + ficha.nome"
              [style]="{ 'min-height': '44px' }"
              (onClick)="abrirVida(ficha)"
            />
          }
          @if (separadas() || (ficha.isNpc && !dele)) {
            <p-button icon="pi pi-ellipsis-v" severity="secondary" [text]="true" [ariaLabel]="'Ações de ' + ficha.nome"
              [style]="{ 'min-width': '44px', 'min-height': '44px' }" (onClick)="abrirMenuDaFicha($event, ficha, menu)" />
          }
        </div>
        </div>
        <div [id]="'painel-bonus-' + faixa + '-' + ficha.id">
          @if (bonus.abertas().has(ficha.id) && linhas()[ficha.id]?.resumo; as resumo) {
            <div class="py-2">
              <app-bonus-aberto [ficha]="ficha" [jogoId]="jogoId()!" [resumo]="resumo" />
            </div>
          }
        </div>
        <!-- Dentro do li do dono: a grade não separa os dois -->
        @if (companheirosDe().get(ficha.id); as acompanham) {
          <ul class="dele list-none" [attr.aria-label]="'Companheiros de ' + ficha.nome">
            @for (c of acompanham; track c.id) {
              <ng-container *ngTemplateOutlet="linha; context: { $implicit: c, faixa: faixa, podeReceber: podeReceber, estreita: estreita }" />
            }
          </ul>
        }
      </li>
    </ng-template>

    <p-dialog
      #dialogoXp
      [visible]="dialogoAberto()"
      (visibleChange)="aoMudarVisivelXp($event)"
      [modal]="true"
      [draggable]="false"
      [resizable]="false"
      [closable]="!enviando()"
      [closeOnEscape]="!enviando()"
      [style]="{ width: '30rem' }"
    >
      <ng-template #header>
        <div class="flex align-items-center gap-1">
          <h2 class="text-2xl font-semibold m-0">Dar XP</h2>
          <app-ajuda chave="painel.xp" />
        </div>
      </ng-template>

      <form class="flex flex-column gap-3" (submit)="$event.preventDefault(); enviarXp()">
        <div class="flex flex-column gap-2">
          <label for="painel-xp" class="font-semibold">XP para cada um *</label>
          <div class="flex align-items-center gap-2">
          <p-inputnumber
            class="flex-1"
            inputId="painel-xp"
            inputmode="numeric"
            [min]="1"
            [useGrouping]="false"
            [fluid]="true"
            [disabled]="!!enviando() || houveFalha()"
            [ngModel]="valorXp()"
            [ngModelOptions]="{ standalone: true }"
            (ngModelChange)="valorXp.set($event)"
            (onInput)="valorXp.set(numero($event.value))"
          />
          @if (repetirXp(); as ultimo) {
            @if (!houveFalha()) {
              <button pButton type="button" [text]="true" style="min-height: 44px; white-space: nowrap"
                [disabled]="!!enviando()" (click)="valorXp.set(ultimo)">Repetir {{ ultimo.toLocaleString('pt-BR') }}</button>
            }
          }
          </div>
          @if (faltaValor()) {
            <small role="alert" style="color: var(--app-perda, var(--p-red-500))">Diga quanto de XP, a partir de 1.</small>
          }
        </div>

        <div class="flex flex-column gap-2">
          <label for="painel-xp-motivo" class="font-semibold">Motivo</label>
          <textarea id="painel-xp-motivo" pTextarea class="w-full" rows="2" maxlength="500"
            aria-describedby="painel-xp-motivo-ajuda" [disabled]="!!enviando() || houveFalha()"
            [ngModel]="motivoXp()" [ngModelOptions]="{ standalone: true }"
            (ngModelChange)="motivoXp.set($event)"></textarea>
          <small id="painel-xp-motivo-ajuda" class="text-color-secondary">{{
              soParaNpcs() ? 'Aparece no histórico de XP.' : 'Aparece no histórico do jogador.' }}</small>
        </div>

        <div>
          <span class="block text-sm text-color-secondary mb-1">Quem recebe ({{ destinatarios().length }})</span>
          <p class="m-0" style="overflow-wrap: anywhere">{{ nomes(destinatarios()) }}</p>
        </div>

        @if (recuperaAoSubir()) {
          <p class="m-0">Quem subir de nível recupera vida e essência.</p>
        }

        @if (!houveFalha() && avisoAnterior()) {
          <p class="m-0" role="status">{{ avisoAnterior() }}</p>
        }

        @if (enviando(); as progresso) {
          <p class="m-0" aria-live="polite">Enviando {{ progresso.atual }} de {{ progresso.total }}…</p>
        } @else if (houveFalha()) {
          <p class="m-0" role="alert" [style.color]="falhas().length > 0 ? 'var(--app-perda, var(--p-red-500))' : null">
            @if (entregues() > 0) { XP entregue a {{ contarFichas(entregues()) }}. }
            @if (falhas().length > 0) { Não foi para: {{ nomes(falhas()) }}. }
          </p>
        }
      </form>

      <ng-template #footer>
        <p-button
          [label]="houveFalha() ? 'Fechar' : 'Cancelar'"
          severity="secondary"
          [text]="true"
          [disabled]="!!enviando()"
          (onClick)="fecharXp()"
        />
        @if (!houveFalha() || falhas().length > 0 || enviando()) {
          <p-button
            [label]="houveFalha() ? 'Tentar de novo' : 'Dar XP'"
            [loading]="!!enviando()"
            [disabled]="conferindo()"
            (onClick)="enviarXp()"
          />
        }
      </ng-template>
    </p-dialog>

    <p-confirmDialog />

    @if (bonus.jaAbriu()) {
      <app-gaveta-da-conta [comLigacao]="bonus.comLigacao()" [conta]="bonus.conta()" [dado]="bonus.dado()" [de]="bonus.de()" [daFicha]="bonus.daFicha()" [jogoId]="bonus.jogoId()" (fechar)="bonus.fecharConta()" />
    }

    @if (alvosDoDinheiro(); as alvos) {
      <app-painel-dinheiro [moedas]="moedas()" [alvos]="alvos" (fechar)="alvosDoDinheiro.set(null)"
        (resultado)="aoDarDinheiro($event)" />
    }

    @if (condicoesLigadas() && jogoId()) {
      <app-painel-condicoes [jogoId]="jogoId()!" [fichas]="todas()" (mudou)="lerCondicoes()" (danoGravado)="lerLinha($event)"
        (aplicou)="aoAplicarCondicao($event)" />
    }

    @if (jogoId()) {
      <app-painel-vida [jogoId]="jogoId()!" [mestre]="true" (mudou)="lerLinha($event)" />
      <app-painel-vida-grupo (mudou)="lerLinha($event)" (resultado)="aoDarVidaEmGrupo($event)" />
    }

    @if (escolhendo() && cena()) {
      <app-escolher-npcs [jogoId]="jogoId()!" [npcs]="npcsDoJogo()" [cena]="cena()!" (mudou)="aoEscolherNpcs($event)"
        (fechar)="escolhendo.set(false)" />
    }
    @if (grupoEditado(); as alvo) {
      <app-grupo-npc-dialog [jogoId]="jogoId()!" [npcs]="npcsDoJogo()" [grupo]="alvo" [coresEmUso]="coresEmUso()"
        (mudou)="aplicarCena($event)" (fechar)="grupoEditado.set(null)" />
    }

    <!-- Preso só ao jogo: se a ação piscar numa releitura, o diálogo e o "Desfazer" ficam -->
    @if (jogoId()) {
      <app-painel-sessao [jogoId]="jogoId()!" />
    }

    @if (tela.celular() && jogoId() && pronto()) {
      <app-barra-acoes [principal]="principalNaBarra()" [secundaria]="secundaria()" [mais]="maisAcoes()" />
    }
  `,
})
export class DashboardMestreComponent {
  private readonly leitura = inject(PainelLeituraService);
  private readonly fichasApi = inject(FichasApiService);
  private readonly jogosApi = inject(JogosApiService);
  private readonly prospeccaoApi = inject(ProspeccaoApiService);
  private readonly jogoAtual = inject(CurrentGameService);
  private readonly confirmacao = inject(ConfirmationService);
  private readonly toast = inject(ToastService);
  protected readonly tela = inject(TelaCelular);
  protected readonly bonus = inject(BonusNaLinhaService);

  protected readonly jogoId = this.jogoAtual.currentGameId;
  protected readonly nomeDoJogo = computed(() => this.jogoAtual.currentGame()?.nome ?? '');

  protected readonly carregando = signal(false);
  protected readonly atualizando = signal(false);
  protected readonly erro = signal(false);
  protected readonly semConexao = signal(false);
  protected readonly ultimaLeitura = signal('');
  protected readonly pronto = computed(() => !this.carregando() && !this.erro());

  protected readonly fichas = signal<Ficha[]>([]);
  /** Fora de `fichas`: senão contariam no grupo e receberiam o XP dele */
  private readonly lidosCompanheiros = signal<Ficha[]>([]);
  /** Com a parte desligada somem da tela; continuam guardados no servidor */
  private readonly companheiros = computed(() => {
    const jogoId = this.jogoId();
    return jogoId && this.partes.ligada('COMPANHEIROS', jogoId) ? this.lidosCompanheiros() : [];
  });
  /** Quem não ganha XP por conta própria: com XP próprio nas regras, ninguém */
  protected readonly semXp = computed(() => {
    const jogoId = this.jogoId();
    const proprio = !!jogoId && this.partes.evolucaoCompanheiro(jogoId) === 'XP_PROPRIO';
    return new Set(proprio ? [] : this.companheiros().map((c) => c.id));
  });
  protected readonly todas = computed(() => [...this.fichas(), ...this.companheiros()]);
  protected readonly ehCompanheiro = ehCompanheiro;
  protected readonly linhas = signal<Record<number, Linha>>({});
  private readonly participantes = signal<Participante[]>([]);
  private readonly pendentes = signal<ProspeccaoUsoResponse[]>([]);
  /**
   * Pedidos já respondidos e o ciclo da resposta: leitura que saiu antes não os
   * traz de volta; a que começar depois vale, porque o back reaproveita o registro.
   */
  private readonly resolvidos = signal<ReadonlyMap<string, number>>(new Map());
  protected readonly resolvendo = signal<ReadonlySet<string>>(new Set());

  protected readonly entradas = computed(() =>
    this.participantes().filter((p) => p.status === 'PENDENTE' && !this.resolvidos().has('p' + p.id)),
  );
  protected readonly usos = computed(() => this.pendentes().filter((u) => !this.resolvidos().has('u' + u.usoId)));
  protected readonly totalPedidos = computed(() => this.entradas().length + this.usos().length);
  protected readonly temPedidos = computed(() => this.totalPedidos() > 0);
  protected readonly jogadores = computed(
    () => new Map<number | null, string>(this.participantes().map((p) => [p.usuarioId, p.nomeUsuario])),
  );

  /** O grupo todo: é quem recebe "ao grupo", em qualquer cena */
  protected readonly emJogo = computed(() => this.fichas().filter((f) => !f.isNpc && f.status === 'ATIVA'));
  protected readonly emJogoNaTela = computed(() => this.emJogo().filter((f) => this.naTela(f)));

  protected readonly cenas = signal<CenaDoJogo[]>([]);
  private cenasVersao = 0;
  private readonly cenaEscolhida = signal<number | null>(null);
  protected readonly separadas = computed(() => this.cenas().length > 1);
  /** Nula: "Todos" */
  protected readonly cenaAtiva = computed(
    () => (this.separadas() && this.cenas().find((c) => c.id === this.cenaEscolhida())) || null);
  private readonly cenaDaFicha = computed(
    () => new Map(this.cenas().flatMap((c) => c.fichaIds.map((id) => [id, c.id] as const))));

  /** Companheiro que não foi posto em cena nenhuma acompanha o dono */
  private cenaDe(ficha: Ficha): number | undefined {
    return this.cenaDaFicha().get(ficha.id) ?? this.cenaDaFicha().get(ficha.donoFichaId!);
  }

  private naTela(ficha: Ficha): boolean {
    const ativa = this.cenaAtiva();
    return !ativa || this.cenaDe(ficha) === ativa.id;
  }
  private readonly donosEmJogo = computed(
    () => new Set(this.fichas().filter((f) => f.status === 'ATIVA').map((f) => f.id)));
  private readonly companheirosAtivos = computed(() => this.companheiros()
    .filter((c) => c.status === 'ATIVA' && this.naTela(c))
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')));
  /** Só os de quem está em jogo: vêm embaixo da linha do dono */
  protected readonly companheirosDe = computed(() => {
    const porDono = new Map<number, Ficha[]>();
    for (const c of this.companheirosAtivos()) {
      const dono = c.donoFichaId!;
      // Em cena diferente da do dono, ganha linha própria
      if (this.donosEmJogo().has(dono) && this.donoNaTela(c)) porDono.set(dono, [...(porDono.get(dono) ?? []), c]);
    }
    return porDono;
  });
  protected readonly aninhados = computed(
    () => new Set([...this.companheirosDe().values()].flat().map((c) => c.id)));
  /** Dono fora de jogo ou fora da lista: o companheiro não some, ganha linha própria */
  private readonly soltos = computed(
    () => this.companheirosAtivos().filter((c) => !this.donosEmJogo().has(c.donoFichaId!) || !this.donoNaTela(c)));
  private donoNaTela(companheiro: Ficha): boolean {
    const dono = this.fichas().find((f) => f.id === companheiro.donoFichaId);
    return !!dono && this.naTela(dono);
  }
  protected readonly linhasDePersonagem = computed(
    () => [...this.emJogoNaTela(), ...this.soltos().filter((c) => !c.isNpc)]);

  // ===== Cena =====

  private readonly cenaApi = inject(CenaApiService);
  /** Nulo: ainda lendo ou a leitura falhou */
  protected readonly cena = signal<Cena | null>(null);
  /** Sobe a cada escrita: leitura que saiu antes não passa por cima */
  private cenaVersao = 0;
  protected readonly escolhendo = signal(false);
  protected readonly grupoEditado = signal<Cena['grupos'][number] | null>(null);
  protected readonly npcsDoJogo = computed(() => this.fichas().filter((f) => f.isNpc));
  protected readonly temNpcs = computed(() => this.npcsDoJogo().length > 0);
  protected readonly coresEmUso = computed(() => this.cena()?.grupos.map((g) => g.cor) ?? []);
  /** NPCs em cena que a tela mostra */
  protected readonly emCena = computed(() => {
    const ativa = this.cenaAtiva();
    return new Set((this.cena()?.npcs ?? []).map((n) => n.fichaId)
      .filter((id) => !ativa || ativa.fichaIds.includes(id)));
  });

  protected readonly grupos = computed<Grupo[]>(() => {
    const emCena = this.emCena();
    const porNome = (a: Ficha, b: Ficha) => a.nome.localeCompare(b.nome, 'pt-BR');
    const npcs = this.npcsDoJogo().filter((f) => emCena.has(f.id));
    const emGrupo = new Set<number>();
    const deGrupo: Grupo[] = [...(this.cena()?.grupos ?? [])]
      .filter((g) => g.emCena)
      .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
      .map((g) => {
        const fichas = npcs.filter((f) => g.fichaIds.includes(f.id));
        fichas.forEach((f) => emGrupo.add(f.id));
        return { id: `grupo-${g.id}`, grupoId: g.id, cor: g.cor, titulo: g.nome, fichas, soltos: [],
          foraDeCena: g.fichaIds.length - fichas.length };
      });
    // Companheiro de NPC acompanha o dono: fora de cena, os dois saem
    const dele = (c: Ficha) => this.naTela(c) && (!c.isNpc || emCena.has(c.donoFichaId!));
    const fora = [
      ...this.fichas().filter((f) => f.status !== 'ATIVA' && this.naTela(f) && (!f.isNpc || (emCena.has(f.id) && !emGrupo.has(f.id)))),
      ...this.companheiros().filter((c) => c.status !== 'ATIVA' && dele(c)),
    ].sort(porNome);
    const grupos: Grupo[] = [
      ...deGrupo,
      { id: 'npcs', titulo: deGrupo.length ? 'Sem grupo' : 'NPCs',
        fichas: npcs.filter((f) => f.status === 'ATIVA' && !emGrupo.has(f.id)),
        soltos: this.soltos().filter((c) => c.isNpc && dele(c)) },
      { id: 'fora', titulo: 'Fora de jogo', fichas: fora, soltos: [] },
    ];
    return grupos.filter((g) => g.fichas.length + g.soltos.length > 0);
  });
  protected readonly abertos = signal<ReadonlySet<Grupo['id']>>(new Set());
  protected readonly buscaNpc = signal('');
  /** Só muda o que se vê: a seleção e o XP continuam valendo para os escondidos */
  private readonly buscando = computed(() =>
    // Com 8 ou menos o campo some, e o que ficou escrito não pode esconder ninguém
    this.emCena().size > 8 ? semAcento(this.buscaNpc().trim()) : '');
  protected readonly faixas = computed(() => {
    const busca = this.buscando();
    // Achar o companheiro é achar o dono: ele vem embaixo da linha
    const acha = (f: Ficha) => !busca || [f, ...(this.companheirosDe().get(f.id) ?? [])]
      .some((x) => semAcento(x.nome).includes(busca));
    return this.grupos()
      .map((g) => ({
        ...g,
        linhas: g.id === 'fora' ? g.fichas : [...g.fichas.filter(acha), ...g.soltos.filter(acha)],
      }))
      .filter((g) => !busca || g.linhas.length > 0);
  });
  protected readonly buscaSemAchado = computed(
    () => !!this.buscando() && !this.faixas().some((g) => g.id !== 'fora'));
  protected readonly faixasDeNpc = computed(() => this.faixas().filter((g) => g.id !== 'fora'));
  /** De pé e vida somada: da linha já lida; sem ela, do que a cena trouxe */
  protected readonly somas = computed(() => {
    const linhas = this.linhas();
    const naCena = new Map(this.cena()?.npcs.map((n) => [n.fichaId, n]) ?? []);
    return Object.fromEntries(this.grupos().map((g) => {
      const soma = { dePe: 0, total: g.fichas.length, vida: 0, vidaTotal: 0 };
      for (const f of g.fichas) {
        const v = linhas[f.id]?.resumo ?? naCena.get(f.id);
        if (!v) continue;
        soma.vida += v.vidaAtual;
        soma.vidaTotal += v.vidaTotal;
        if (f.status === 'ATIVA' && v.vidaAtual > 0) soma.dePe++;
      }
      return [g.id, soma];
    }));
  });
  protected readonly marcacao = computed(() => {
    const marcados = this.selecionados();
    return Object.fromEntries(this.grupos().map((g) => {
      const ativos = g.fichas.filter((f) => f.status === 'ATIVA');
      const n = ativos.filter((f) => marcados.has(f.id)).length;
      return [g.id, n === 0 ? 'nenhum' : n === ativos.length ? 'todos' : 'parte'];
    }));
  });

  protected marcarGrupo(grupo: Grupo, marcado: boolean): void {
    grupo.fichas.filter((f) => f.status === 'ATIVA').forEach((f) => this.marcar(f.id, marcado));
  }

  protected irPara(grupo: Grupo): void {
    this.abertos.update((a) => new Set(a).add(grupo.id));
    const botao = document.getElementById(`faixa-${grupo.id}`);
    botao?.scrollIntoView?.({ block: 'start' });
    botao?.focus({ preventScroll: true });
  }

  protected readonly itensDoMenu = signal<MenuItem[]>([]);

  protected abrirMenuDaFicha(evento: Event, ficha: Ficha, menu: { toggle: (e: Event) => void }): void {
    const npc = ficha.isNpc && !ehCompanheiro(ficha);
    const atual = this.cenaDe(ficha);
    const moverPara = !this.separadas() ? [] : this.cenas().filter((c) => c.id !== atual).map((c) => ({
      label: `Mover para ${c.nome}`, icon: 'pi pi-arrow-right', command: () => this.mover([ficha.id], c.id),
    }));
    const tirar = npc
      ? [{ label: 'Tirar de cena', icon: 'pi pi-eye-slash', command: () => this.tirarDeCena(ficha.id) }]
      : this.cenaDaFicha().has(ficha.id)
        ? [{ label: 'Tirar de cena', icon: 'pi pi-eye-slash', command: () => this.mover([ficha.id], null) }]
        : [];
    this.itensDoMenu.set([...moverPara, ...tirar]);
    menu.toggle(evento);
  }

  protected abrirMenuDoGrupo(evento: Event, grupo: Grupo, menu: { toggle: (e: Event) => void }): void {
    this.itensDoMenu.set([
      { label: 'Editar grupo', icon: 'pi pi-pencil',
        command: () => this.grupoEditado.set(this.cena()?.grupos.find((g) => g.id === grupo.grupoId) ?? null) },
      { label: 'Tirar grupo de cena', icon: 'pi pi-eye-slash', command: () => this.tirarGrupo(grupo.grupoId!) },
    ]);
    menu.toggle(evento);
  }

  protected tirarDeCena(fichaId: number): void {
    this.escreverCena(this.cenaApi.porNpcs(this.jogoId()!, [fichaId], false));
  }

  protected tirarGrupo(grupoId: number): void {
    this.escreverCena(this.cenaApi.porGrupo(this.jogoId()!, grupoId, false));
  }

  private escreverCena(pedido: Observable<Cena>): void {
    const epoca = this.epoca;
    pedido.subscribe({
      next: (cena) => epoca === this.epoca && this.aplicarCena(cena),
      error: (falha) => epoca === this.epoca && this.toast.error(erroDaCena(falha)),
    });
  }

  /** Quem saiu de cena sai também da seleção, com o companheiro */
  protected aplicarCena(cena: Cena): void {
    this.cenaVersao++;
    this.cena.set(cena);
    this.desmarcarForaDeCena();
    // As rotas da cena mexem em quem está nas cenas separadas
    if (this.cenas().length) this.lerCenas();
  }

  /** NPC escolhido com uma cena aberta entra nela, não na primeira */
  protected aoEscolherNpcs(cena: Cena): void {
    const antes = new Set(this.cena()?.npcs.map((n) => n.fichaId) ?? []);
    const novos = cena.npcs.map((n) => n.fichaId).filter((id) => !antes.has(id));
    const ativa = this.cenaAtiva();
    if (!ativa || !novos.length) {
      this.aplicarCena(cena);
      return;
    }
    this.cenaVersao++;
    this.cena.set(cena);
    this.mover(novos, ativa.id);
  }

  protected readonly marcados = computed(() => [...this.selecionados()]);

  /** A marca não atravessa de cena: nada escondido recebe XP ou dano */
  protected escolherCena(cenaId: number | null): void {
    this.cenaEscolhida.set(cenaId);
    this.selecionados.set(new Set());
  }

  protected aplicarCenas({ cenas }: Cenas): void {
    this.cenasVersao++;
    this.cenas.set(cenas);
    // Criar, apagar e mover mudam quais NPCs estão em cena
    const jogoId = this.jogoId()!;
    const epoca = this.epoca;
    this.lerCena(jogoId, epoca).subscribe((lida) => {
      if (epoca === this.epoca && lida.versao === this.cenaVersao) this.cena.set(lida.cena);
    });
  }

  protected mover(fichaIds: number[], cenaId: number | null): void {
    const epoca = this.epoca;
    this.cenaApi.mover(this.jogoId()!, fichaIds, cenaId).subscribe({
      next: (cenas) => {
        if (epoca !== this.epoca) return;
        this.selecionados.update((s) => new Set([...s].filter((id) => !fichaIds.includes(id))));
        this.aplicarCenas(cenas);
      },
      error: (falha) => epoca === this.epoca && this.toast.error(erroDaCena(falha)),
    });
  }

  /** A falha só delas não derruba o painel: ficam as da tela */
  private lerCenas(): void {
    const epoca = this.epoca;
    const versao = this.cenasVersao;
    this.cenaApi.cenas(this.jogoId()!).subscribe({
      next: ({ cenas }) => epoca === this.epoca && versao === this.cenasVersao && this.cenas.set(cenas),
      error: (erro) => this.falhouLeitura(erro, epoca),
    });
  }

  private desmarcarForaDeCena(): void {
    if (!this.cena()) return;
    const emCena = this.emCena();
    const fora = new Set(this.npcsDoJogo().filter((f) => !emCena.has(f.id)).map((f) => f.id));
    this.companheiros().forEach((c) => fora.has(c.donoFichaId!) && fora.add(c.id));
    this.selecionados.update((s) => new Set([...s].filter((id) => !fora.has(id))));
  }

  /** A falha só dela não derruba o painel: fica a da tela, a não ser que o acesso tenha caído */
  private lerCena(jogoId: number, epoca: number): Observable<{ cena: Cena | null; versao: number }> {
    const versao = this.cenaVersao;
    return this.cenaApi.ler(jogoId).pipe(
      map((cena) => ({ cena: cena as Cena | null, versao })),
      catchError((erro: { status?: number }) => {
        this.falhouLeitura(erro, epoca);
        const semAcesso = erro.status === 403 || erro.status === 404;
        return of({ cena: semAcesso ? null : this.cena(), versao });
      }),
    );
  }

  protected nivelDe(ficha: Ficha): number {
    return this.linhas()[ficha.id]?.resumo?.nivel ?? ficha.nivel;
  }

  /** Sem o dono na lista não há com que comparar: o nível aparece */
  protected nivelDoDono(companheiro: Ficha): number | null {
    const dono = this.fichas().find((f) => f.id === companheiro.donoFichaId);
    return dono ? this.nivelDe(dono) : null;
  }

  /** Um bônus ou aptidão à vista em todas as linhas: `b:nome` ou `a:nome` */
  protected readonly comparado = signal<string | null>(null);
  protected readonly opcoesDeComparar = computed(() => {
    const resumos = Object.values(this.linhas()).flatMap((l) => (l.resumo ? [l.resumo] : []));
    const jogoId = this.jogoId();
    const grupo = (rotulo: string, tipo: 'a' | 'b', nomes: string[]) =>
      ({ label: rotulo, items: [...new Set(nomes)].map((nome) => ({ nome, chave: `${tipo}:${nome}` })) });
    return [
      grupo('Bônus', 'b', resumos.flatMap((r) => Object.keys(r.bonusTotais ?? {}))),
      grupo('Aptidões', 'a', jogoId && this.partes.ligada('APTIDOES', jogoId)
        ? resumos.flatMap((r) => (r.origens?.aptidoes ?? []).map((a) => a.nome))
        : []),
    ].filter((g) => g.items.length > 0);
  });
  protected readonly dado = computed(() => {
    const jogoId = this.jogoId();
    return jogoId ? this.partes.dadoDosTestes(jogoId) : null;
  });

  protected comparadoDe(ficha: Ficha): NumeroAberto | null {
    const chave = this.comparado();
    const resumo = chave ? this.linhas()[ficha.id]?.resumo : undefined;
    if (!chave || !resumo) return null;
    const nome = chave.slice(2);
    if (chave.startsWith('a:')) {
      const aptidao = resumo.origens?.aptidoes?.find((a) => a.nome === nome);
      return aptidao ? { ...aptidao, tipo: 'APTIDAO' } : null;
    }
    const total = resumo.bonusTotais?.[nome];
    return total === undefined ? null
      : { tipo: 'BONUS', nome, total, origens: resumo.origens?.bonus?.find((b) => b.nome === nome)?.origens ?? [] };
  }

  protected colunas(fichas: Ficha[]): Ficha[][] {
    if (fichas.length <= 4) return [fichas];
    const metade = Math.ceil(fichas.length / 2);
    return [fichas.slice(0, metade), fichas.slice(metade)];
  }

  protected readonly selecionados = signal<ReadonlySet<number>>(new Set());
  protected readonly acaoVidaGrupo = computed<AcaoBarra | null>(() => {
    const marcados = this.selecionados();
    if (marcados.size < 2) return null;
    return {
      id: 'vida-grupo', rotulo: `Dano ou cura (${marcados.size})`, icone: 'pi pi-heart',
      executar: () => this.painelVidaGrupo?.abrir(
        this.todas().filter((f) => marcados.has(f.id)).map(({ id, nome }) => ({ id, nome }))),
    };
  });

  @ViewChild(PainelVidaGrupoComponent) private painelVidaGrupo?: PainelVidaGrupoComponent;

  protected aoDarVidaEmGrupo({ entregues, falharam }: { entregues: number[]; falharam: number[] }): void {
    entregues.forEach((id) => this.marcar(id, false));
    falharam.forEach((id) => this.marcar(id, true));
  }

  protected readonly todosMarcados = computed(
    () => this.emJogoNaTela().length > 0 && this.emJogoNaTela().every((f) => this.selecionados().has(f.id)),
  );

  // XP
  readonly valorXp = signal<number | null>(null);
  protected readonly repetirXp = signal<number | null>(null);
  protected readonly motivoXp = signal('');
  private readonly dialogoXp = viewChild<Dialog>('dialogoXp');
  protected readonly dialogoAberto = signal(false);
  protected readonly destinatarios = signal<number[]>([]);
  protected readonly soParaNpcs = computed(() => {
    const npcs = new Set(this.fichas().filter((f) => f.isNpc).map((f) => f.id));
    return this.destinatarios().length > 0 && this.destinatarios().every((id) => npcs.has(id));
  });
  protected readonly falhas = signal<number[]>([]);
  /** O lote terminou com alguém de fora: o diálogo passa a ser o do resultado */
  protected readonly houveFalha = signal(false);
  /** Lendo se um envio sem confirmação chegou, antes de deixar somar de novo */
  protected readonly conferindo = signal(false);
  protected readonly avisoAnterior = signal('');
  private abertura = 0;
  protected readonly entregues = signal(0);
  protected readonly faltaValor = signal(false);
  protected readonly enviando = signal<{ atual: number; total: number } | null>(null);
  protected readonly subiu = signal<Record<number, number>>({});
  protected readonly naoEnviados = signal<ReadonlySet<number>>(new Set());
  /** XP de antes de um envio sem confirmação: ao repetir, só reenvia se não subiu */
  private readonly semConfirmacao = new Map<number, { xp: number; nivel: number; valor: number }>();

  /** Há marcados, e nenhum deles ganha XP nem dinheiro por conta própria */
  protected readonly soCompanheirosMarcados = computed(() => {
    const marcados = [...this.selecionados()];
    const ids = new Set(this.companheiros().map((c) => c.id));
    return marcados.length > 0 && marcados.every((id) => ids.has(id));
  });

  protected readonly acaoXp = computed<AcaoBarra>(() => {
    const marcados = [...this.selecionados()];
    const alvos = marcados.length > 0
      ? marcados.filter((id) => !this.semXp().has(id))
      : this.emJogo().map((f) => f.id);
    return {
      id: 'dar-xp',
      rotulo: marcados.length === 0 ? 'Dar XP ao grupo' : alvos.length > 0 ? `Dar XP a ${alvos.length}` : 'Dar XP',
      icone: 'pi pi-star',
      desabilitada: alvos.length > 0 ? undefined
        : marcados.length > 0 ? 'Companheiro acompanha o nível do dono' : 'Nenhum personagem em jogo',
      executar: () => this.abrirXp(alvos),
    };
  });

  // Dinheiro: a ação só existe em jogo com moedas
  private readonly carteiraApi = inject(CarteiraApiService);
  protected readonly moedas = signal<Moeda[]>([]);
  protected readonly alvosDoDinheiro = signal<{ id: number; nome: string }[] | null>(null);

  protected readonly acaoDinheiro = computed<AcaoBarra | null>(() => {
    if (this.moedas().length === 0) return null;
    const marcados = this.selecionados();
    const alvos = this.emJogo().filter((f) => marcados.size === 0 || marcados.has(f.id));
    const soNpcs = marcados.size > 0 && this.fichas().every((f) => !marcados.has(f.id) || f.isNpc);
    return {
      id: 'dinheiro',
      rotulo: marcados.size > 0 ? `Dinheiro (${alvos.length})` : 'Dinheiro',
      icone: 'pi pi-wallet',
      desabilitada: alvos.length > 0 ? undefined
        : this.soCompanheirosMarcados() ? 'Companheiro não recebe'
        : soNpcs ? 'NPC não entra' : 'Nenhum personagem em jogo',
      executar: () => this.alvosDoDinheiro.set(alvos.map(({ id, nome }) => ({ id, nome }))),
    };
  });

  protected aoDarDinheiro({ entregues, falharam, tirou }: {
    entregues: number[];
    falharam: number[];
    tirou: boolean;
  }): void {
    entregues.forEach((id) => this.marcar(id, false));
    falharam.forEach((id) => this.marcar(id, true));
    if (falharam.length > 0) return;
    const feito = tirou ? 'Dinheiro tirado de' : 'Dinheiro enviado a';
    this.toast.success(`${feito} ${this.contar(entregues.length)}.`);
  }

  @ViewChild(PainelVidaComponent) private painelVida?: PainelVidaComponent;

  protected abrirVida(ficha: Ficha): void {
    this.painelVida?.abrir(ficha);
  }

  // Condições temporárias: com a parte desligada somem as etiquetas e as ações
  private readonly partes = inject(PartesJogoService);
  protected readonly recuperaAoSubir = computed(() => {
    const jogoId = this.jogoId();
    return !!jogoId && this.partes.subirRecupera(jogoId);
  });
  @ViewChild(PainelSessaoComponent) private painelSessao?: PainelSessaoComponent;
  @ViewChild(PainelCondicoesComponent) private painelCondicoes?: PainelCondicoesComponent;
  protected readonly condicoesLigadas = computed(() => {
    const jogoId = this.jogoId();
    return !!jogoId && this.partes.ligada('CONDICOES', jogoId);
  });
  private readonly ativas = signal<Record<number, FichaCondicao[]>>({});
  private readonly etiquetas = computed(() =>
    Object.fromEntries(Object.entries(this.ativas()).map(([id, condicoes]) => [
      id,
      condicoes.map((c) => ({
        ...c,
        titulo: c.acumulos > 1 ? `${c.nome} ×${c.acumulos}` : c.nome,
        quando: soDoItem(c.id) ? '' : ateQuando(c.duracaoTipo, c.rodadasRestantes),
        origem: soDoItem(c.id) ? `${pelosItens(c.pelosItens)}. Sai ao desequipar.` : pelosItens(c.pelosItens),
      })),
    ])));

  protected condicoesDe(fichaId: number) {
    const condicoes = this.condicoesLigadas() ? this.etiquetas()[fichaId] : undefined;
    return condicoes?.length ? condicoes : null;
  }

  /** Quem a rodada muda: condição contada em rodadas ou com dano a avisar */
  private readonly naRodada = computed(() => {
    // As condições vêm de todos em jogo; quem está escondido (parte desligada) não entra
    const naTela = new Set(this.todas().map((f) => f.id));
    return Object.entries(this.ativas())
      .filter(([id, condicoes]) => naTela.has(Number(id))
        && condicoes.some((c) => c.duracaoTipo === 'RODADAS' || !!c.danoPorRodada))
      .map(([id]) => Number(id));
  });

  protected readonly acaoRodada = computed<AcaoBarra | null>(() => {
    const alvos = this.naRodada();
    if (!this.condicoesLigadas() || alvos.length === 0) return null;
    return {
      id: 'rodada', rotulo: 'Avançar rodada', icone: 'pi pi-forward',
      executar: () => this.painelCondicoes?.avancar(alvos),
    };
  });

  protected readonly acaoAplicar = computed<AcaoBarra | null>(() => {
    const marcados = [...this.selecionados()];
    if (!this.condicoesLigadas() || marcados.length === 0) return null;
    return {
      id: 'condicao', rotulo: 'Aplicar condição', icone: 'pi pi-exclamation-circle',
      executar: () => this.painelCondicoes?.abrirAplicar(marcados),
    };
  });

  private readonly sessaoApi = inject(SessaoApiService);
  /** O que a leitura da sessão disse deste jogo; sem resposta, não há a ação */
  private readonly sessaoLida = signal<{ jogoId: number; temRenascido?: boolean } | null>(null);
  private sessaoPedida: number | null = null;

  private readonly comSessao = computed(() => {
    const jogoId = this.jogoId();
    return !!jogoId && this.partes.ligada('RENASCIMENTO', jogoId) && this.partes.ligada('PROSPECCAO', jogoId);
  });

  /** Uma vez ao abrir o Painel: as linhas só leem o que está à vista, e o renascido pode estar no fim */
  private lerSessao(jogoId: number): void {
    if (this.sessaoPedida === jogoId) return;
    this.sessaoPedida = jogoId;
    this.sessaoApi.buscar(jogoId).subscribe({
      next: ({ temRenascido }) => this.sessaoPedida === jogoId && this.sessaoLida.set({ jogoId, temRenascido }),
      error: () => {
        // Sem a ação e sem erro na tela
      },
    });
  }

  // Mesa online: a coluna só existe com a mesa aberta, e a ação só com ela fechada
  private readonly injector = inject(Injector);
  protected readonly mesaAberta = computed(() => {
    const jogoId = this.jogoId();
    return !!jogoId && this.partes.mesaAberta(jogoId);
  });
  protected readonly acaoMesa = computed<AcaoBarra | null>(() => {
    const jogoId = this.jogoId();
    if (!jogoId || !this.partes.ligada('MESA_ONLINE', jogoId) || this.mesaAberta()) return null;
    return { id: 'mesa', rotulo: 'Abrir mesa online', icone: 'pi pi-comments', executar: () => this.abrirMesa() };
  });

  private abrirMesa(): void {
    const jogoId = this.jogoId()!;
    this.confirmacao.confirm({
      header: 'Abrir a mesa online?',
      message: 'Os jogadores recebem o convite na ficha. Nada muda na ficha deles.',
      acceptButtonProps: { label: 'Abrir mesa' },
      rejectButtonProps: { label: 'Cancelar', severity: 'secondary', outlined: true },
      // A API só é baixada por quem abre a mesa
      accept: async () => {
        const { MesaApiService } = await import('@core/services/api/mesa-api.service');
        this.injector.get(MesaApiService).abrir(jogoId).subscribe({
          next: () => this.partes.mesaMudou(jogoId, true),
          error: (erro) => this.toast.error(erro?.error?.message ?? 'Não foi possível abrir a mesa.'),
        });
      },
    });
  }

  /** Só com o 20 em jogo e alguém que já renasceu: sem isso o Painel fica como sempre */
  protected readonly acaoSessao = computed<AcaoBarra | null>(() => {
    const lida = this.sessaoLida();
    if (!this.comSessao() || lida?.jogoId !== this.jogoId()) return null;
    // Servidor sem o campo: vale o que as linhas lidas mostram
    const linhas = this.linhas();
    const tem = lida?.temRenascido
      ?? this.emJogo().some((f) => (linhas[f.id]?.resumo?.renascimento?.renascimentos ?? 0) > 0);
    if (!tem) return null;
    return {
      id: 'sessao', rotulo: 'Encerrar sessão', icone: 'pi pi-flag',
      executar: () => this.painelSessao?.abrir(),
    };
  });

  /** Com alguém escolhido, aplicar; sem, avançar a rodada; sem condições, fica o dinheiro */
  protected readonly secundaria = computed(() =>
    this.selecionados().size > 0
      ? (this.acaoAplicar() ?? this.acaoDinheiro())
      : (this.acaoRodada() ?? this.acaoDinheiro()));

  protected readonly maisAcoes = computed(() => {
    const naBarra = this.secundaria()?.id;
    // Encerrar a sessão nunca vai para a barra: fica por último no "Mais"
    return [this.acaoRodada(), this.acaoVidaGrupo(), this.acaoDinheiro(), this.acaoMesa(), this.acaoSessao()]
      .filter((a): a is AcaoBarra => !!a && a.id !== naBarra);
  });

  /** Com "Mais" ao lado, os três só cabem numa linha a 390 px com o texto curto */
  protected readonly principalNaBarra = computed<AcaoBarra>(() => {
    const xp = this.acaoXp();
    // Com o "Mais" que a sessão traz, "Dar XP ao grupo" ao lado do dinheiro quebra a linha a 360 px
    const apertado = this.maisAcoes().length > 0 && (this.secundaria()?.id !== 'dinheiro' || !!this.acaoSessao());
    return apertado ? { ...xp, rotulo: 'Dar XP', descricao: xp.rotulo } : xp;
  });

  protected lerCondicoes(): void {
    const jogoId = this.jogoId();
    if (!jogoId || !this.condicoesLigadas()) return;
    const epoca = this.epoca;
    const numero = ++this.leituraDeCondicoes;
    this.leitura.listCondicoesAtivas(jogoId).subscribe({
      next: (lista) => {
        if (epoca !== this.epoca || numero !== this.leituraDeCondicoes) return;
        this.ativas.set(Object.fromEntries(lista.map((f) => [f.fichaId, f.condicoes])));
      },
      // Fica o que já estava na tela
      error: (erro) => this.falhouLeitura(erro, epoca),
    });
  }
  private leituraDeCondicoes = 0;

  protected aoAplicarCondicao({ entregues, recusados }: { entregues: number[]; recusados: number[] }): void {
    entregues.forEach((id) => {
      this.marcar(id, false);
      this.lerLinha(id);
    });
    recusados.forEach((id) => this.marcar(id, true));
  }

  /** Muda a cada troca de jogo: resposta do jogo anterior é descartada */
  private epoca = 0;
  /** Última leitura pedida por ficha: resposta atrasada não passa por cima */
  private readonly leituras = new Map<number, number>();
  /** Fichas à vista, e em que faixas: só delas se lê o detalhe */
  private readonly visiveis = new Map<number, Set<string>>();
  private readonly lidaEm = new Map<number, number>();
  private ultimoCiclo = 0;
  private ciclo = 0;
  private cicloComFalha = 0;
  /** O servidor respondeu 429: nada de novo até o próximo ciclo */
  private esperando = false;

  constructor() {
    this.bonus.usarResumos((id) => this.linhas()[id]?.resumo);
    const tempo = inject(TempoRealService);
    toObservable(this.jogoId)
      .pipe(
        switchMap((id) => (id ? merge(tempo.fichasDoJogo(id), tempo.doJogo('participantes', id)) : EMPTY)),
        debounceTime(100),
        takeUntilDestroyed(),
      )
      .subscribe(() => this.atualizarPeloCanal());
    inject(DestroyRef).onDestroy(() => clearTimeout(this.depois));
    effect(() => {
      const jogoId = this.jogoId();
      untracked(() => this.trocarDeJogo(jogoId));
    });
    effect(() => {
      const jogoId = this.jogoId();
      if (this.comSessao()) untracked(() => this.lerSessao(jogoId!));
    });

    const visivel = () => document.visibilityState === 'visible';
    const noRelogio = () => {
      if (!visivel()) return;
      this.esperando = false;
      this.atualizar(false);
    };
    const noFoco = () => {
      if (visivel() && !this.esperando && Date.now() - this.ultimoCiclo >= ENTRE_FOCOS) this.atualizar(false);
    };
    const relogio = setInterval(noRelogio, INTERVALO);
    document.addEventListener('visibilitychange', noFoco);
    window.addEventListener('focus', noFoco);
    inject(DestroyRef).onDestroy(() => {
      this.epoca++;
      clearInterval(relogio);
      document.removeEventListener('visibilitychange', noFoco);
      window.removeEventListener('focus', noFoco);
    });
  }

  // ===== Leitura =====

  private depois?: ReturnType<typeof setTimeout>;

  /** Com uma leitura no ar, o aviso não se perde: lê de novo quando ela acabar */
  private atualizarPeloCanal(): void {
    clearTimeout(this.depois);
    if (document.visibilityState !== 'visible') return;
    if (this.atualizando()) this.depois = setTimeout(() => this.atualizarPeloCanal(), 500);
    else this.atualizar(false);
  }

  private trocarDeJogo(jogoId: number | null): void {
    this.epoca++;
    this.leituras.clear();
    this.semConfirmacao.clear();
    this.fichas.set([]);
    this.lidosCompanheiros.set([]);
    this.linhas.set({});
    this.participantes.set([]);
    this.pendentes.set([]);
    this.resolvidos.set(new Map());
    this.resolvendo.set(new Set());
    this.selecionados.set(new Set());
    this.abertos.set(new Set());
    this.buscaNpc.set('');
    this.cena.set(null);
    this.cenas.set([]);
    this.cenaEscolhida.set(null);
    this.escolhendo.set(false);
    this.grupoEditado.set(null);
    this.bonus.limpar();
    this.comparado.set(null);
    this.subiu.set({});
    this.naoEnviados.set(new Set());
    this.dialogoAberto.set(false);
    this.enviando.set(null);
    this.moedas.set([]);
    this.alvosDoDinheiro.set(null);
    this.ativas.set({});
    if (jogoId) this.partes.reler(jogoId);
    this.erro.set(false);
    this.semConexao.set(false);
    this.ultimaLeitura.set('');
    this.visiveis.clear();
    this.lidaEm.clear();
    this.esperando = false;
    this.atualizando.set(false);
    this.carregando.set(jogoId !== null);
    this.confirmacao.close();
    this.atualizar();
  }

  /** `pedida`: o Mestre tocou em atualizar. Sem isso é leitura de fundo. */
  protected atualizar(pedida = true): void {
    const jogoId = this.jogoId();
    if (!jogoId || this.atualizando()) return;

    const epoca = this.epoca;
    const ciclo = ++this.ciclo;
    this.ultimoCiclo = Date.now();
    if (pedida) {
      this.esperando = false;
      this.bonus.relerVantagens(jogoId);
    }
    this.atualizando.set(true);
    // Na tela de erro, a tentativa de fundo não troca a mensagem por esqueleto
    if (this.erro() && pedida) {
      this.erro.set(false);
      this.carregando.set(true);
    }

    if (pedida) {
      this.carteiraApi.moedas(jogoId).subscribe({
        next: (moedas) => epoca === this.epoca && this.moedas.set(moedas),
        error: () => {
          // Sem a lista a ação só não aparece; "Atualizar" tenta de novo
        },
      });
    }
    this.lerCondicoes();
    this.lerCenas();
    this.leitura.listParticipantes(jogoId).subscribe({
      next: (lista) => {
        if (epoca !== this.epoca) return;
        this.participantes.set(lista);
        this.esquecerResolvidos('p', ciclo);
      },
      error: (erro) => this.falhouLeitura(erro, epoca),
    });
    this.leitura.listarPendentesJogo(jogoId).subscribe({
      next: (lista) => {
        if (epoca !== this.epoca) return;
        this.pendentes.set(lista);
        this.esquecerResolvidos('u', ciclo);
      },
      error: (erro) => this.falhouLeitura(erro, epoca),
    });
    // As duas juntas antes de ordenar e de limpar as marcas: sem os NPCs, um marcado se perderia
    forkJoin([
      this.leitura.listFichas(jogoId), this.lerNpcs(jogoId, epoca), this.lerCompanheiros(jogoId, epoca),
      this.lerCena(jogoId, epoca),
    ]).subscribe({
      next: ([personagens, npcs, companheiros, lida]) => {
        if (epoca !== this.epoca) return;
        const fichas = [...personagens, ...npcs];
        this.fichas.set(fichas.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')));
        this.lidosCompanheiros.set(companheiros);
        const todas = [...fichas, ...companheiros];
        const ativos = new Set(todas.filter((f) => f.status === 'ATIVA').map((f) => f.id));
        this.selecionados.update((s) => new Set([...s].filter((id) => ativos.has(id))));
        if (lida.versao === this.cenaVersao) this.cena.set(lida.cena);
        this.desmarcarForaDeCena();
        this.erro.set(false);
        this.carregando.set(false);
        this.atualizando.set(false);
        this.ultimaLeitura.set(new Date(Date.now()).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }));
        if (this.cicloComFalha !== ciclo) this.semConexao.set(false);
        const existem = new Set(todas.map((f) => f.id));
        this.bonus.manter(existem);
        // Linha aberta fora da vista também atualiza os números
        this.bonus.abertas().forEach((id) => !this.visiveis.has(id) && this.lerLinha(id));
        this.visiveis.forEach((_, id) => existem.has(id) && this.lerLinha(id));
      },
      error: (erro) => {
        if (epoca !== this.epoca) return;
        this.falhouLeitura(erro, epoca);
        // Com o painel já na tela, a falha de uma releitura não apaga nada;
        // sem acesso é outra coisa: o que está ali deixou de ser da pessoa
        const semAcesso = erro.status === 403 || erro.status === 404;
        if (semAcesso) {
          this.fichas.set([]);
          this.lidosCompanheiros.set([]);
          this.linhas.set({});
          this.participantes.set([]);
          this.pendentes.set([]);
          this.cena.set(null);
          this.cenas.set([]);
        }
        this.erro.set(semAcesso || this.erro() || this.carregando());
        this.carregando.set(false);
        this.atualizando.set(false);
      },
    });
  }

  /** A falha só deles não derruba o painel: ficam os da tela, a não ser que o acesso tenha caído */
  private lerNpcs(jogoId: number, epoca: number): Observable<Ficha[]> {
    return this.leitura.listNpcs(jogoId).pipe(
      catchError((erro: { status?: number }) => {
        this.falhouLeitura(erro, epoca);
        const semAcesso = erro.status === 403 || erro.status === 404;
        return of(semAcesso ? [] : this.fichas().filter((f) => f.isNpc));
      }),
    );
  }

  /** 404 é servidor sem companheiros: nem aviso. Outra falha deixa os da tela. */
  private lerCompanheiros(jogoId: number, epoca: number): Observable<Ficha[]> {
    if (!this.partes.ligada('COMPANHEIROS', jogoId)) return of([]);
    return this.leitura.listCompanheiros(jogoId).pipe(
      catchError((erro: { status?: number }) => {
        if (erro.status === 404) return of([]);
        this.falhouLeitura(erro, epoca);
        return of(erro.status === 403 ? [] : this.lidosCompanheiros());
      }),
    );
  }

  private esquecerResolvidos(tipo: 'p' | 'u', ciclo: number): void {
    this.resolvidos.update(
      (r) => new Map([...r].filter(([chave, resolvidoNo]) => !chave.startsWith(tipo) || resolvidoNo >= ciclo)),
    );
  }

  private falhouLeitura(erro: { status?: number }, epoca: number): void {
    if (epoca !== this.epoca) return;
    if (erro.status === 429) {
      this.esperando = true;
    } else if (!erro.status || erro.status >= 500) {
      this.cicloComFalha = this.ciclo;
      this.semConexao.set(true);
    }
  }

  protected aVista(fichaId: number, visivel: boolean, faixa = 'p'): void {
    const faixas = this.visiveis.get(fichaId) ?? new Set<string>();
    if (!visivel) {
      // O NPC em dois grupos só sai da leitura quando nenhuma das linhas está à vista
      faixas.delete(faixa);
      if (!faixas.size) this.visiveis.delete(fichaId);
      return;
    }
    this.visiveis.set(fichaId, faixas.add(faixa));
    // Rolar para lá e para cá não relê o que acabou de ser lido
    if (Date.now() - (this.lidaEm.get(fichaId) ?? -INTERVALO) >= INTERVALO) this.lerLinha(fichaId);
  }

  protected lerLinha(fichaId: number): void {
    if (this.esperando) return;
    this.lidaEm.set(fichaId, Date.now());
    const leitura = this.novaLeitura(fichaId);
    const epoca = this.epoca;
    this.leitura.getFichaResumo(fichaId).subscribe({
      next: (resumo) => {
        if (leitura()) this.mudarLinha(fichaId, { resumo, falhou: false });
      },
      error: (erro) => {
        this.falhouLeitura(erro, epoca);
        if (leitura()) this.mudarLinha(fichaId, { falhou: true });
      },
    });
    this.leitura.getEstadoCombate(fichaId).subscribe({
      next: (estado) => {
        if (leitura()) this.mudarLinha(fichaId, { membros: this.feridos(estado) });
      },
      // Sem o estado de combate a linha só fica sem as etiquetas
      error: (erro) => this.falhouLeitura(erro, epoca),
    });
  }

  /** Devolve um teste: "esta ainda é a última leitura desta ficha, neste jogo?" */
  private novaLeitura(fichaId: number): () => boolean {
    const epoca = this.epoca;
    const numero = (this.leituras.get(fichaId) ?? 0) + 1;
    this.leituras.set(fichaId, numero);
    return () => epoca === this.epoca && this.leituras.get(fichaId) === numero;
  }

  private mudarLinha(fichaId: number, mudanca: Linha): void {
    const nivelAntes = this.linhas()[fichaId]?.resumo?.nivel;
    // O companheiro sobe junto: sem reler, mostraria o nível velho até o próximo ciclo
    if (mudanca.resumo && nivelAntes !== undefined && mudanca.resumo.nivel !== nivelAntes) {
      this.companheirosDe().get(fichaId)?.forEach((c) => this.lerLinha(c.id));
    }
    this.linhas.update((l) => ({ ...l, [fichaId]: { ...l[fichaId], ...mudanca } }));
    if (mudanca.resumo) this.conferirEnvio(fichaId, mudanca.resumo);
  }

  /** Envio sem confirmação que a leitura mostra ter chegado deixa de estar pendente */
  private conferirEnvio(fichaId: number, resumo: FichaResumo): void {
    const pendencia = this.semConfirmacao.get(fichaId);
    // Durante um envio quem confere é o próprio envio
    if (this.enviando() || !pendencia || resumo.xp < pendencia.xp + pendencia.valor) return;

    this.semConfirmacao.delete(fichaId);
    this.marcarNaoEnviado(fichaId, false);
    this.marcar(fichaId, false);
    this.anotarNivel(fichaId, pendencia.nivel, resumo.nivel);
    if (this.falhas().includes(fichaId)) {
      this.falhas.update((f) => f.filter((id) => id !== fichaId));
      this.entregues.update((n) => n + 1);
    }
  }

  private marcarNaoEnviado(fichaId: number, marcado: boolean): void {
    this.naoEnviados.update((n) => {
      const novo = new Set(n);
      if (marcado) novo.add(fichaId);
      else novo.delete(fichaId);
      return novo;
    });
  }

  private anotarNivel(fichaId: number, antes: number, depois: number): void {
    if (depois > antes) this.subiu.update((s) => ({ ...s, [fichaId]: depois }));
  }

  private feridos(estado: FichaEstadoCombate): Membro[] {
    return (estado.membros ?? [])
      .filter((m) => m.perdido || m.danoRecebido > 0)
      .map((m) => ({
        texto: m.perdido ? `Perdido: ${m.nome}` : `${m.nome} ${m.vidaRestante}/${m.vida}`,
        perdido: !!m.perdido,
      }));
  }

  protected tentarLinha(fichaId: number): void {
    this.esperando = false;
    this.lerLinha(fichaId);
  }

  protected caido(ficha: Ficha): boolean {
    const resumo = this.linhas()[ficha.id]?.resumo;
    return ficha.status !== 'MORTA' && !!resumo && resumo.vidaTotal > 0 && resumo.vidaAtual === 0;
  }

  /** O gênero é texto do Mestre: só concorda quando é um destes dois */
  protected rotuloDaMorte(ficha: Ficha): string {
    const genero = ficha.generoNome?.trim().toLowerCase();
    if (genero === 'feminino') return 'Morta';
    return genero === 'masculino' ? 'Morto' : 'Fora de combate: morte';
  }

  protected porcentagem(atual: number, total: number): number {
    return total > 0 ? Math.max(0, Math.min(100, (atual / total) * 100)) : 0;
  }

  // ===== Seleção e grupos =====

  protected marcar(fichaId: number, marcado: boolean): void {
    this.selecionados.update((s) => {
      const novo = new Set(s);
      if (marcado) novo.add(fichaId);
      else novo.delete(fichaId);
      return novo;
    });
  }

  protected marcarTodos(marcado: boolean): void {
    this.selecionados.set(new Set(marcado ? this.emJogoNaTela().map((f) => f.id) : []));
  }

  protected alternar(grupo: Grupo): void {
    const abrir = !this.abertos().has(grupo.id);
    this.abertos.update((a) => {
      const novo = new Set(a);
      if (abrir) novo.add(grupo.id);
      else novo.delete(grupo.id);
      return novo;
    });
  }

  // ===== Pedidos =====

  protected aprovar(pedido: Participante): void {
    this.responder('p' + pedido.id, this.jogosApi.aprovarParticipante(this.jogoId()!, pedido.id));
  }

  protected recusar(pedido: Participante): void {
    const jogoId = this.jogoId()!;
    this.confirmacao.confirm({
      header: 'Recusar pedido',
      message: `Recusar o pedido de ${pedido.nomeUsuario}?`,
      acceptLabel: 'Recusar pedido',
      rejectLabel: 'Cancelar',
      acceptButtonStyleClass: 'p-button-danger',
      rejectButtonStyleClass: 'p-button-text p-button-secondary',
      accept: () => this.responder('p' + pedido.id, this.jogosApi.rejeitarParticipante(jogoId, pedido.id)),
    });
  }

  protected readonly sessaoAcabou = SESSAO_ACABOU;

  protected resolverUso(uso: ProspeccaoUsoResponse, acao: 'confirmar' | 'reverter'): void {
    this.responder('u' + uso.usoId, this.prospeccaoApi[acao](uso.fichaId, uso.usoId));
  }

  private responder(chave: string, chamada: Observable<unknown>): void {
    if (this.resolvendo().has(chave)) return;
    const epoca = this.epoca;
    this.resolvendo.update((r) => new Set(r).add(chave));
    const soltar = () =>
      this.resolvendo.update((r) => new Set([...r].filter((c) => c !== chave)));
    chamada.subscribe({
      next: () => {
        if (epoca !== this.epoca) return;
        this.resolvidos.update((r) => new Map(r).set(chave, this.ciclo));
        soltar();
      },
      // O interceptor mostra o erro; o pedido continua na lista
      error: () => {
        if (epoca === this.epoca) soltar();
      },
    });
  }

  // ===== XP =====

  protected abrirXp(alvos: number[]): void {
    if (this.enviando() || alvos.length === 0) return;
    this.destinatarios.set(alvos);
    this.falhas.set([]);
    this.houveFalha.set(false);
    this.entregues.set(0);
    this.faltaValor.set(false);
    this.valorXp.set(null);
    this.repetirXp.set(this.ultimoXp());
    this.motivoXp.set('');
    this.dialogoAberto.set(true);
    void this.conferirAnteriores(alvos);
  }

  private async conferirAnteriores(alvos: number[]): Promise<void> {
    const abertura = ++this.abertura;
    // Guardado antes de ler: a própria leitura que confirma apaga a pendência
    const pendentes = alvos.flatMap((id) => {
      const p = this.semConfirmacao.get(id);
      return p ? [{ id, alvo: p.xp + p.valor }] : [];
    });
    this.avisoAnterior.set('');
    this.conferindo.set(pendentes.length > 0);
    if (pendentes.length === 0) return;

    const resumos = await Promise.all(pendentes.map((p) => this.reler(p.id)));
    if (abertura !== this.abertura) return;

    const avisos = pendentes.map(({ id, alvo }, i) => {
      const resumo = resumos[i];
      if (!resumo) return `Não deu para conferir o envio anterior de ${this.nomes([id])}.`;
      return resumo.xp >= alvo ? `O envio anterior de ${this.nomes([id])} chegou. Dar XP agora soma de novo.` : '';
    });
    this.avisoAnterior.set(avisos.filter(Boolean).join(' '));
    this.conferindo.set(false);
  }

  protected fecharXp(): void {
    if (this.enviando()) return;
    // Depois de uma rodada o motivo já foi enviado
    if (!this.motivoXp().trim() || this.houveFalha()) return this.dialogoAberto.set(false);
    this.confirmacao.confirm({
      header: 'Descartar o motivo?',
      message: 'O que você escreveu ainda não foi salvo.',
      acceptButtonProps: { label: 'Descartar' },
      rejectButtonProps: { label: 'Continuar editando', severity: 'secondary', outlined: true },
      accept: () => this.dialogoAberto.set(false),
    });
  }

  protected aoMudarVisivelXp(visivel: boolean): void {
    if (visivel || !this.dialogoAberto()) return;
    this.fecharXp();
    // o p-dialog já se escondeu sozinho: mostra de novo enquanto pergunta
    const dialogo = this.dialogoXp();
    if (this.dialogoAberto() && dialogo) dialogo.visible = true;
  }

  /** Um por vez. Falha não para a fila: quem faltou fica marcado para repetir. */
  protected async enviarXp(): Promise<void> {
    if (this.enviando() || this.conferindo()) return;
    const valor = this.valorXp();
    this.faltaValor.set(!valor || valor < 1);
    if (!valor || valor < 1) return;

    const epoca = this.epoca;
    // Só "Tentar de novo" confere o envio anterior; uma rodada nova sempre soma
    const repetindo = this.houveFalha();
    const alvos = repetindo ? this.falhas() : this.destinatarios();
    if (alvos.length === 0) return;
    if (!repetindo) alvos.forEach((id) => this.semConfirmacao.delete(id));
    const falhas: number[] = [];
    this.guardarUltimoXp(valor);

    for (const [indice, fichaId] of alvos.entries()) {
      this.enviando.set({ atual: indice + 1, total: alvos.length });
      const entregue = await this.entregarXp(fichaId, valor, epoca);
      if (epoca !== this.epoca) return;

      if (entregue) {
        this.entregues.update((n) => n + 1);
        this.marcar(fichaId, false);
      } else {
        falhas.push(fichaId);
        this.marcar(fichaId, true);
      }
      this.marcarNaoEnviado(fichaId, !entregue);
    }

    this.enviando.set(null);
    this.falhas.set(falhas);
    this.houveFalha.set(falhas.length > 0);
    if (falhas.length === 0) {
      this.dialogoAberto.set(false);
      this.toast.success(`XP entregue a ${this.contarFichas(this.entregues())}.`);
    }
  }

  private async entregarXp(fichaId: number, valor: number, epoca: number): Promise<boolean> {
    // Relê antes: é o ponto de partida para saber se o XP chegou
    const antes = await this.reler(fichaId);
    if (!antes || epoca !== this.epoca) return false;

    // Só existe ao repetir: a rodada nova apaga as pendências antes de começar
    const anterior = this.semConfirmacao.get(fichaId);
    const partida = anterior ?? { xp: antes.xp, nivel: antes.nivel, valor };
    const chegou = (resumo: FichaResumo) => resumo.xp >= partida.xp + valor;

    let depois: FichaResumo | null = anterior && chegou(antes) ? antes : null;
    if (!depois) {
      try {
        const motivo = this.motivoXp().trim();
        depois = await firstValueFrom(this.fichasApi.concederXp(fichaId, valor, ...(motivo ? [motivo] as const : [])));
      } catch {
        // A resposta pode ter se perdido depois de gravar
        const atual = await this.reler(fichaId);
        depois = atual && chegou(atual) ? atual : null;
      }
    }
    if (epoca !== this.epoca) return false;

    if (!depois) {
      this.semConfirmacao.set(fichaId, partida);
      return false;
    }
    this.semConfirmacao.delete(fichaId);
    this.novaLeitura(fichaId);
    this.mudarLinha(fichaId, { resumo: depois, falhou: false });
    this.anotarNivel(fichaId, partida.nivel, depois.nivel);
    return true;
  }

  private async reler(fichaId: number): Promise<FichaResumo | null> {
    const leitura = this.novaLeitura(fichaId);
    try {
      const resumo = await firstValueFrom(this.leitura.getFichaResumo(fichaId));
      if (leitura()) this.mudarLinha(fichaId, { resumo, falhou: false });
      return resumo;
    } catch {
      return null;
    }
  }

  protected nomes(ids: number[]): string {
    const porId = new Map(this.todas().map((f) => [f.id, f.nome]));
    return ids.map((id) => porId.get(id)).join(', ');
  }

  protected contarFichas(total: number): string {
    return total === 1 ? '1 ficha' : `${total} fichas`;
  }

  protected contar(total: number): string {
    return total === 1 ? '1 personagem' : `${total} personagens`;
  }

  protected numero(valor: string | number | null): number | null {
    return typeof valor === 'number' ? valor : null;
  }

  private ultimoXp(): number | null {
    try {
      return Number(localStorage.getItem(CHAVE_ULTIMO_XP)) || null;
    } catch {
      return null;
    }
  }

  private guardarUltimoXp(valor: number): void {
    try {
      localStorage.setItem(CHAVE_ULTIMO_XP, String(valor));
    } catch {
      // Sem armazenamento o campo só começa vazio
    }
  }
}
