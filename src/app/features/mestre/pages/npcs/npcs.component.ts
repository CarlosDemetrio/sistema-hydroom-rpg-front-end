import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  Injector,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import {
  AbstractControl,
  FormBuilder,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { classesParaEscolher } from '@core/calculo/classe-da-raca';
import { BaixarFichaVaziaComponent } from '@shared/components/baixar-ficha-vazia.component';
import { HttpContext } from '@angular/common/http';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { NgTemplateOutlet } from '@angular/common';
import {
  EMPTY,
  Observable,
  Subject,
  catchError,
  concatMap,
  debounceTime,
  distinctUntilChanged,
  forkJoin,
  from,
  map,
  merge,
  of,
  switchMap,
  tap,
  timer,
  toArray,
} from 'rxjs';
import { ConfirmationService, MenuItem } from 'primeng/api';
import { MenuModule } from 'primeng/menu';
import { Cena } from '@core/models/cena.model';
import { CenaApiService } from '@core/services/api/cena-api.service';
import { EscolherNpcsComponent } from '../../components/cena/escolher-npcs.component';
import { erroDaCena } from '../../components/cena/erro-da-cena';
import { ButtonModule } from 'primeng/button';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { DialogModule } from 'primeng/dialog';
import { FieldsetModule } from 'primeng/fieldset';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { SkeletonModule } from 'primeng/skeleton';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { TextareaModule } from 'primeng/textarea';
import { ToggleSwitchModule } from 'primeng/toggleswitch';
import { GavetaDaContaComponent } from '@shared/components/parcelas/gaveta-da-conta.component';
import { BonusAbertoComponent } from '../../bonus-na-linha/bonus-aberto.component';
import { BonusBotaoComponent } from '../../bonus-na-linha/bonus-botao.component';
import { BonusNaLinhaService } from '../../bonus-na-linha/bonus-na-linha.service';
import { AtributoConfig } from '@core/models/atributo-config.model';
import { BarraSaldoComponent } from '@shared/components/barra-saldo/barra-saldo.component';
import { linhasAMais, PontosNpcComponent } from '@shared/components/pontos-npc/pontos-npc.component';
import { BonusAMais, Ficha, miniaturaDoAvatar, PontosDaFicha } from '@core/models/ficha.model';
import { NpcDificuldadeConfig } from '@core/models/npc-dificuldade-config.model';
import { NpcCreateDto } from '@core/models/dtos/ficha.dto';
import { BonusConfig, ClassePersonagem, Raca, GeneroConfig, IndoleConfig, PresencaConfig } from '@core/models/config.models';
import {
  EscolhaNpc,
  EtapaNpc,
  NpcTabelaApiService,
  TabelaNpc,
  ValoresNpc,
  nomeDaEtapa,
} from '@core/services/api/npc-tabela-api.service';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { FichaBusinessService } from '@core/services/business/ficha-business.service';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { FichasApiService } from '@core/services/api/fichas-api.service';
import { CurrentGameService } from '@core/services/current-game.service';
import { ToastService } from '@services/toast.service';
import { comparavel } from '@core/calculo/aparencia';
import { primeiraLinhaDaLista } from '@shared/paginacao/primeira-linha';
import { Agrupamento, ehGrupo, trilhaDaLinha } from '@shared/tags/agrupar';
import { CabecalhoGrupoComponent } from '@shared/tags/cabecalho-grupo.component';
import { CampoTagsComponent } from '@shared/tags/campo-tags.component';
import { FiltroTagsComponent } from '@shared/tags/filtro-tags.component';
import { achaPorTag, tagsUsadas, temTodas, textoDasTags } from '@shared/tags/tags';
import { AuthService } from '@services/auth.service';
import { SKIP_ERROR_INTERCEPTOR } from '@core/tokens/skip-error.token';
import { AjudaComponent } from '@shared/ajuda/ajuda.component';
import { comSinal } from '@core/models/condicao.model';
import { menos } from '@shared/sinal-de-menos';
import { EfeitosEscolhaComponent } from '../../../jogador/pages/ficha-form/steps/efeitos-escolha/efeitos-escolha.component';
import {
  comLeitura,
  resumoDaClasse,
  resumoDaRaca,
} from '../../../jogador/pages/ficha-form/steps/step-identificacao/resumo-escolha';
import { EmptyStateComponent } from '@shared/components/empty-state.component';
import { EmblemaComponent } from '@shared/components/tema/emblema.component';
import { LoadingSpinnerComponent } from '@shared/components/loading-spinner.component';
import { PageHeaderComponent } from '@shared/components/page-header/page-header.component';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';
import { perguntaComCompanheiros } from '../../../jogador/pages/ficha-detail/components/companheiros/companheiros.textos';

/** Etapa que falhou depois de o NPC já existir: repetir o POST criaria outro */
interface Pendencia {
  fichaId: number;
  etapa: 'xp' | 'renascimentos' | 'atributos' | 'gloria' | 'completar';
}

/** Na ordem em que são enviados */
const PASSOS: Pendencia['etapa'][] = ['xp', 'renascimentos', 'atributos', 'gloria', 'completar'];

const O_QUE_FALTOU: Record<Exclude<Pendencia['etapa'], 'completar'>, { nome: string; sozinho: string }> = {
  xp: { nome: 'o nível', sozinho: 'o nível não foi gravado' },
  renascimentos: { nome: 'a etapa', sozinho: 'a etapa não foi gravada' },
  atributos: { nome: 'os atributos', sozinho: 'os atributos não foram gravados' },
  gloria: { nome: 'a Glória', sozinho: 'a Glória não foi gravada' },
};

const PERGUNTA_DE_TROCA = 'Trocar os valores?';
const GLORIA_INICIAL = 'Glória inicial';
const ETAPA_INICIAL = '0:0';
const ESPERA_DOS_VALORES = 300;

/** O erro aparece dentro do diálogo; o toast do interceptor seria um segundo aviso */
const semToast = () => new HttpContext().set(SKIP_ERROR_INTERCEPTOR, true);

interface ErroApi {
  status?: number;
  error?: { message?: string; errors?: Record<string, string> | null };
}

/** Conta o que sobra depois de tirar os espaços, que é o que vai para o servidor */
function nomePreenchido({ value }: AbstractControl): ValidationErrors | null {
  const nome = String(value ?? '').trim();
  if (!nome) return { required: true };
  return nome.length < 2 ? { minlength: true } : null;
}

const CAMPOS_PARA_CONCLUIR = ['racaId', 'classeId', 'generoId', 'indoleId', 'presencaId'] as const;

@Component({
  selector: 'app-npcs',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    VOLTAR_FECHA,
    MenuModule,
    EscolherNpcsComponent,
    BaixarFichaVaziaComponent,
    RouterLink,
    NgTemplateOutlet,
    ReactiveFormsModule,
    ButtonModule,
    BonusAbertoComponent,
    BonusBotaoComponent,
    GavetaDaContaComponent,
    ConfirmDialogModule,
    DialogModule,
    FieldsetModule,
    InputNumberModule,
    InputTextModule,
    MessageModule,
    SelectModule,
    SkeletonModule,
    TableModule,
    TagModule,
    TextareaModule,
    ToggleSwitchModule,
    AjudaComponent,
    EmblemaComponent,
    EmptyStateComponent,
    LoadingSpinnerComponent,
    PageHeaderComponent,
    CampoTagsComponent,
    FiltroTagsComponent,
    CabecalhoGrupoComponent,
    BarraSaldoComponent,
    EfeitosEscolhaComponent,
    PontosNpcComponent,
  ],
  providers: [ConfirmationService, BonusNaLinhaService],
  styles: `
    app-barra-saldo {
      --placar-fundo: var(--p-dialog-background);
    }
    .abrir-ficha {
      min-height: 44px;
      padding: 0;
      border: 0;
      background: none;
      color: inherit;
      font: inherit;
      text-align: left;
      cursor: pointer;
    }
    .abrir-ficha:focus-visible {
      outline: 2px solid var(--p-primary-color);
      outline-offset: 2px;
    }
    /* Toque: px, porque a fonte raiz é de 14 px */
    :host ::ng-deep .p-fieldset-toggle-button {
      min-height: 44px;
    }
  `,
  template: `
    <div class="p-3 md:p-4">

      <app-page-header title="NPCs" ajuda="npc.tela" backRoute="/mestre/jogos" class="-mx-3 -mt-3 md:-mx-4 md:-mt-4 mb-3">
        <p-button acoes label="Buscar anotações" icon="pi pi-search" severity="secondary" [outlined]="true"
          routerLink="/mestre/anotacoes" [disabled]="!hasGame()" />
        <app-baixar-ficha-vazia acoes class="hidden md:block" />
        @if (cena()) {
          <p-button acoes label="Grupos" icon="pi pi-users" severity="secondary" [outlined]="true"
            (onClick)="gruposAbertos.set(true)" />
        }
        <p-button
          acoes
          label="Novo NPC"
          icon="pi pi-plus"
          (onClick)="abrirDrawer()"
          [disabled]="!hasGame()"
        />
      </app-page-header>

      @if (currentGameName()) {
        <p class="text-color-secondary mt-0 mb-3">
          Personagens do Mestre em <span class="font-semibold text-primary">{{ currentGameName() }}</span>
        </p>
      }

      @if (hasGame() && !isLoading() && !erroLista() && npcs().length > 0) {
        <div class="flex flex-wrap gap-2 mb-3">
          @if (npcs().length > 8 || busca()) {
            <input pInputText type="search" class="w-full md:w-20rem" style="min-height: 44px; font-size: 16px"
              placeholder="Buscar por nome ou tag..." aria-label="Buscar NPC por nome ou tag"
              [value]="busca()" (input)="aoBuscar($event)" />
          }
          <app-filtro-tags class="w-full md:w-30rem" [opcoes]="tagsDoJogo()" [selecionadas]="tagsEscolhidas()"
            (mudou)="filtrarPorTags($event)" [agrupado]="agrupado()" [total]="npcsFiltrados().length"
            (agrupar)="agrupamento.ligar($event)" />
          @if (!tagsDoJogo().length) {
            <small class="w-full text-color-secondary">Tags ajudam a achar NPCs por cidade, clã ou família.</small>
          }
        </div>
      }

      <app-baixar-ficha-vazia class="block md:hidden mb-3" />

      @if (!hasGame()) {
        <p-message severity="warn">
          <div>
            <p class="font-semibold m-0">Nenhum jogo selecionado</p>
            <p class="text-sm m-0">Escolha um jogo no cabeçalho para ver os NPCs.</p>
          </div>
        </p-message>
      } @else if (isLoading()) {
        <app-loading-spinner message="Carregando NPCs..." />
      } @else if (erroLista()) {
        <div class="flex flex-column align-items-start gap-3">
          <p-message severity="error">Não foi possível carregar os NPCs.</p-message>
          <p-button label="Tentar novamente" icon="pi pi-refresh" [outlined]="true" (onClick)="carregarNpcs()" />
        </div>
      } @else if (npcs().length === 0) {
        <app-empty-state
          data-testid="npc-sem-npc"
          icon="pi pi-users"
          message="Nenhum NPC criado"
          description="NPCs são os monstros, aliados e figurantes que você controla na mesa."
          actionLabel="Criar NPC"
          (action)="abrirDrawer()"
        />
      } @else if (npcsFiltrados().length === 0) {
        <app-empty-state
          data-testid="npc-sem-resultado"
          icon="pi pi-search"
          message="Nenhum NPC com essa busca"
          actionLabel="Limpar busca"
          (action)="limparBusca()"
        />
      } @else if (celular()) {
        <div class="flex flex-column">
          @for (npc of linhas(); track $index) {
            @if (ehGrupo(npc)) {
              <app-cabecalho-grupo class="border-bottom-1 surface-border" [grupo]="npc" (alternar)="agrupamento.alternar($event)" />
            } @else {
            <div class="flex flex-column gap-2 py-3 border-bottom-1 surface-border" data-testid="npc-card">
              <div class="flex align-items-center justify-content-between gap-2">
                <app-emblema [nome]="npc.nome" [foto]="foto(npc)" />
                <span class="font-semibold flex-1 min-w-0" style="overflow-wrap: anywhere">{{ npc.nome }}</span>
                @if (npc.status === 'RASCUNHO') {
                  <p-tag value="Rascunho" severity="warn" />
                }
                @if (emCena().has(npc.id)) {
                  <p-tag value="Em cena" severity="secondary" />
                }
              </div>
              @if (npc.titulo) {
              <span class="text-sm" style="overflow-wrap: anywhere">{{ npc.titulo }}</span>
            }
              @if (npc.tags?.length) {
                <span class="text-sm text-color-secondary" style="overflow-wrap: anywhere">{{ textoDasTags(npc.tags) }}</span>
              }
            <span class="text-sm text-color-secondary">{{ resumoNpc(npc) }}</span>
              <div class="flex flex-wrap gap-2">
                <p-button label="Ver ficha" icon="pi pi-eye" [outlined]="true" (onClick)="verFicha(npc.id)" />
                <app-bonus-botao [ficha]="npc" [jogoId]="currentGameId()!" />
                @if (npc.status === 'RASCUNHO') {
                  <p-button label="Continuar" icon="pi pi-pencil" (onClick)="continuar(npc.id)" />
                }
                @if (cena()) {
                  <p-button icon="pi pi-ellipsis-v" severity="secondary" [text]="true" [ariaLabel]="'Ações de ' + npc.nome"
                    [style]="{ 'min-width': '44px', 'min-height': '44px' }" (onClick)="abrirMenu($event, npc, menu)" />
                }
                <p-button
                  label="Excluir"
                  icon="pi pi-trash"
                  class="ml-auto"
                  [text]="true"
                  severity="danger"
                  [ariaLabel]="'Excluir NPC ' + npc.nome"
                  (onClick)="confirmarExclusao(npc)"
                />
              </div>
              @if (bonus.abertas().has(npc.id)) {
                <div [id]="'painel-bonus-' + npc.id">
                  <app-bonus-aberto [ficha]="npc" [jogoId]="currentGameId()!" [resumo]="bonus.resumos()[npc.id]?.resumo"
                    [falhou]="!!bonus.resumos()[npc.id]?.falhou" />
                </div>
              }
            </div>
            }
          }
        </div>
      } @else {
        <div style="max-width: 60rem">
          <p-table
            [value]="linhas()"
            [rowTrackBy]="trilhaDaLinha"
            [rowHover]="true"
            [paginator]="!agrupado() && npcsFiltrados().length > 10"
            [rows]="10"
            [first]="primeiro()"
            (onPage)="primeiro.set($event.first)"
            dataKey="id"
            [expandedRowKeys]="expandidas()"
          >
            <ng-template #header>
              <tr>
                <th>Nome</th>
                <th>Raça e classe</th>
                <th>Situação</th>
                <th class="text-right">Ações</th>
              </tr>
            </ng-template>
            <ng-template #body let-npc>
              @if (ehGrupo(npc)) {
                <tr>
                  <td colspan="4">
                    <app-cabecalho-grupo [grupo]="npc" (alternar)="agrupamento.alternar($event)" />
                  </td>
                </tr>
              } @else {
              <tr>
                <td class="font-semibold">
                  <div class="flex align-items-center gap-2">
                    <app-emblema [nome]="npc.nome" [foto]="foto(npc)" />
                    <span class="flex flex-column" style="overflow-wrap: anywhere">
                      <button type="button" class="abrir-ficha" [attr.aria-label]="'Ver ficha de ' + npc.nome" (click)="verFicha(npc.id)">
                        {{ npc.nome }} <i class="pi pi-angle-right text-sm" aria-hidden="true"></i>
                      </button>
                      @if (npc.titulo) {
                        <span class="text-sm font-normal text-color-secondary">{{ npc.titulo }}</span>
                      }
                      @if (npc.tags?.length) {
                        <span class="text-sm font-normal text-color-secondary">{{ textoDasTags(npc.tags) }}</span>
                      }
                    </span>
                  </div>
                </td>
                <td>{{ resumoNpc(npc) }}</td>
                <td>
                  @if (npc.status === 'RASCUNHO') {
                    <p-tag value="Rascunho" severity="warn" />
                  }
                  @if (emCena().has(npc.id)) {
                    <p-tag value="Em cena" severity="secondary" />
                  }
                </td>
                <td>
                  <div class="flex justify-content-end gap-2">
                    @if (npc.status === 'RASCUNHO') {
                      <p-button label="Continuar" icon="pi pi-pencil" [text]="true" (onClick)="continuar(npc.id)" />
                    }
                    <app-bonus-botao [ficha]="npc" [jogoId]="currentGameId()!" />
                    <p-button label="Ver ficha" icon="pi pi-eye" [text]="true" (onClick)="verFicha(npc.id)" />
                    @if (cena()) {
                      <p-button icon="pi pi-ellipsis-v" [text]="true" severity="secondary"
                        [ariaLabel]="'Ações de ' + npc.nome" (onClick)="abrirMenu($event, npc, menu)" />
                    }
                    <p-button
                      icon="pi pi-trash"
                      [text]="true"
                      severity="danger"
                      [ariaLabel]="'Excluir NPC ' + npc.nome"
                      (onClick)="confirmarExclusao(npc)"
                    />
                  </div>
                </td>
              </tr>
              }
            </ng-template>
            <ng-template #expandedrow let-npc>
              <tr>
                <td colspan="4" [id]="'painel-bonus-' + npc.id">
                  <app-bonus-aberto [ficha]="npc" [jogoId]="currentGameId()!" [resumo]="bonus.resumos()[npc.id]?.resumo"
                    [falhou]="!!bonus.resumos()[npc.id]?.falhou" />
                </td>
              </tr>
            </ng-template>
          </p-table>
        </div>
      }
    </div>

    <p-confirmDialog />

    <p-menu #menu [popup]="true" appendTo="body" [model]="itensDoMenu()" />
    @if (gruposAbertos() && cena()) {
      <app-escolher-npcs [jogoId]="currentGameId()!" [npcs]="npcs()" [cena]="cena()!" abaInicial="GRUPOS"
        (mudou)="cena.set($event)" (fechar)="gruposAbertos.set(false)" />
    }

    @if (bonus.jaAbriu()) {
      <app-gaveta-da-conta [comLigacao]="bonus.comLigacao()" [conta]="bonus.conta()" [dado]="bonus.dado()" [de]="bonus.de()" [daFicha]="bonus.daFicha()" [jogoId]="bonus.jogoId()" (fechar)="bonus.fecharConta()" />
    }

    <p-dialog
      [visible]="drawerVisible()"
      [modal]="true"
      [draggable]="false"
      [resizable]="false"
      [closable]="false"
      [closeOnEscape]="false"
      [style]="{ width: '56rem' }"
      [breakpoints]="{ '960px': '95vw' }"
    >
      <ng-template #header>
        <span class="flex-1 min-w-0 font-semibold text-xl">Novo NPC</span>
        <p-button
          icon="pi pi-times"
          [text]="true"
          severity="secondary"
          ariaLabel="Fechar"
          [disabled]="isSaving()"
          (onClick)="tentarFechar()"
        />
      </ng-template>

      <form [formGroup]="form" (ngSubmit)="salvar()" (keydown.escape)="tentarFechar()" novalidate>
        @if (pendencia(); as p) {
          <p-message severity="warn" class="block mb-3">
            O NPC foi criado, mas
            {{ oQueFaltou() }}
            {{ erroSalvar() }}
          </p-message>
        } @else if (erroSalvar()) {
          <p-message severity="error" class="block mb-3">{{ erroSalvar() }}</p-message>
        }
        @if (erroConfig()) {
          <div class="flex flex-wrap align-items-center gap-2 mb-3">
            <p-message severity="error">Não foi possível carregar as configurações do jogo.</p-message>
            <p-button label="Tentar novamente" [text]="true" (onClick)="carregarDificuldadesEAtributos()" />
          </div>
        }

        <p class="text-sm text-color-secondary mt-0">
          * obrigatório. Raça, classe, gênero, índole e presença são necessários para concluir a ficha.
        </p>

        @if (faltaParaConcluir(); as falta) {
          <p-message severity="warn" class="block mb-3">Este NPC ficará em rascunho: falta {{ falta }}.</p-message>
        }

        @if (carregandoConfig()) {
          <div class="flex flex-column gap-3">
            <p-skeleton height="3rem" />
            <p-skeleton height="3rem" />
            <p-skeleton height="3rem" />
          </div>
        }

        <div class="grid">
          @if (tabela()) {
            <div class="col-12 flex flex-column gap-3">
              <ng-container *ngTemplateOutlet="identidade" />
              <div class="grid">
                <div class="col-12 md:col-3 flex flex-column gap-2">
                  <label for="npc-nivel" class="font-semibold">Nível</label>
                  <p-inputnumber
                    inputId="npc-nivel"
                    formControlName="nivel"
                    (onBlur)="nivelVazioVoltaAoUm()"
                    class="w-full"
                    [min]="1"
                    [max]="ultimoNivel()"
                    [useGrouping]="false"
                    [showButtons]="true"
                    buttonLayout="horizontal"
                    incrementButtonIcon="pi pi-plus"
                    decrementButtonIcon="pi pi-minus"
                    inputmode="numeric"
                    [fluid]="true"
                  />
                </div>
                @if (etapasOptions().length > 1) {
                  <div class="col-12 md:col-4 flex flex-column gap-2">
                    <label for="npc-etapa" class="font-semibold">Etapa</label>
                    <p-select
                      inputId="npc-etapa"
                      formControlName="etapa"
                      class="w-full"
                      appendTo="body"
                      [options]="etapasOptions()"
                      optionLabel="label"
                      optionValue="value"
                      ariaLabel="Etapa do NPC"
                    />
                  </div>
                }
                <div class="col-12 md:col flex flex-column gap-2">
                  <ng-container *ngTemplateOutlet="dificuldade" />
                </div>
              </div>
              @if (resumoDoNpc(); as r) {
                <div aria-live="polite">
                  <span class="block font-semibold text-xl">{{ r }}</span>
                  <span class="block text-sm text-color-secondary">Antes de vantagens e itens.</span>
                </div>
              }
            </div>
          }
          <div class="col-12 lg:col-5 flex flex-column gap-3">
            @if (!tabela()) {
              <ng-container *ngTemplateOutlet="identidade" />
              <ng-container *ngTemplateOutlet="dificuldade" />
            }

            @if (racas().length > 0) {
              <div class="flex flex-column gap-2">
                <label for="npc-raca" class="font-semibold">Raça</label>
                <p-select
                  inputId="npc-raca"
                  formControlName="racaId"
                  class="w-full"
                  appendTo="body"
                  [options]="racasNaLista()"
                  optionLabel="leitura"
                  optionValue="id"
                  ariaLabel="Raça do NPC"
                  (onChange)="onRacaChange()"
                  [showClear]="true"
                  scrollHeight="50vh"
                >
                  <ng-template #selectedItem let-o>{{ o?.nome }}</ng-template>
                  <ng-template #item let-o>
                    <div class="flex flex-column" style="white-space: normal">
                      <span class="font-semibold">{{ o.nome }}</span>
                      <span class="text-sm text-color-secondary">{{ o.resumo }}</span>
                    </div>
                  </ng-template>
                </p-select>
                @if (erroCampos()['racaId']; as mensagem) {
                  <small class="text-red-500">{{ mensagem }}</small>
                }
                <app-efeitos-escolha [raca]="racaEscolhida() ?? null" />
              </div>
            } @else if (!carregandoConfig() && !erroConfig()) {
              <small class="text-color-secondary">
                Este jogo não tem raças. O NPC será criado sem raça.
                <a href="/mestre/config/racas" (click)="irPara($event, '/mestre/config/racas')">Cadastrar raças</a>
              </small>
            }

            @if (classesOptions().length > 0) {
              <div class="flex flex-column gap-2">
                <label for="npc-classe" class="font-semibold">Classe</label>
                <p-select
                  inputId="npc-classe"
                  formControlName="classeId"
                  class="w-full"
                  appendTo="body"
                  [options]="classesNaLista()"
                  optionLabel="leitura"
                  optionValue="id"
                  ariaLabel="Classe do NPC"
                  scrollHeight="50vh"
                >
                  <ng-template #selectedItem let-o>{{ o?.nome }}</ng-template>
                  <ng-template #item let-o>
                    <div class="flex flex-column" style="white-space: normal">
                      <span class="font-semibold">{{ o.nome }}</span>
                      <span class="text-sm text-color-secondary">{{ o.resumo }}</span>
                    </div>
                  </ng-template>
                </p-select>
                @if (erroCampos()['classeId']; as mensagem) {
                  <small class="text-red-500">{{ mensagem }}</small>
                }
                <app-efeitos-escolha [classe]="classeEscolhida()" />
              </div>
            } @else if (classes().length > 0) {
              <small class="text-color-secondary">
                A raça {{ racaEscolhida()?.nome }} não tem nenhuma classe permitida.
                <a href="/mestre/config/racas" (click)="irPara($event, '/mestre/config/racas')">Ajustar a raça</a>
              </small>
            } @else if (!carregandoConfig() && !erroConfig()) {
              <small class="text-color-secondary">
                Este jogo não tem classes. O NPC será criado sem classe.
                <a href="/mestre/config/classes" (click)="irPara($event, '/mestre/config/classes')">Cadastrar classes</a>
              </small>
            }
          </div>

          <div class="col-12 lg:col-7">
            @if (atributos().length > 0) {
              @if (pontos(); as p) {
                <app-barra-saldo tipo="atributo" [restantes]="sobraDeAtributo()" [total]="p.atributo.total"
                  [semLimite]="semLimite()" />
              }
              <app-pontos-npc class="block mb-3" inputId="npc-sem-limite" [semLimite]="semLimite()" [salvando]="isSaving()"
                [nivel]="nivelNaTela()" [linhas]="aMais()" [bonusAMais]="bonusAMais()" (semLimiteMudou)="mudarLimite($event)" />
              <p-fieldset
                legend="Atributos"
                [toggleable]="true"
                [collapsed]="atributosRecolhidos()"
                (collapsedChange)="atributosRecolhidos.set($event)"
              >
                <div class="grid">
                  @for (atributo of atributos(); track atributo.id) {
                    <div class="col-12 md:col-6 flex md:flex-column align-items-center md:align-items-start justify-content-between gap-2">
                      <label [for]="'npc-attr-' + atributo.id" class="flex flex-column flex-1 min-w-0">
                        <span class="font-medium" style="overflow-wrap: break-word">
                          {{ atributo.nome }} ({{ atributo.abreviacao }})
                        </span>
                        @if (bonusDaRaca().get(atributo.id); as bonus) {
                          <small data-conta class="text-color-secondary">
                            {{ atributo.abreviacao }} {{ menos(valorDe(atributo)) }} ·
                            <span [class.text-red-500]="bonus < 0">Raça {{ comSinal(bonus) }}</span>
                            = <strong class="text-color text-base">{{ menos(valorDe(atributo) + bonus) }}</strong>
                          </small>
                        } @else {
                          <small class="text-color-secondary">{{ faixa(atributo) }}</small>
                        }
                        @if (erroCampos()['atributo_' + atributo.id]; as mensagem) {
                          <small class="text-red-500">{{ mensagem }}</small>
                        }
                      </label>
                      <p-inputnumber
                        class="flex-shrink-0"
                        [inputId]="'npc-attr-' + atributo.id"
                        [formControlName]="'atributo_' + atributo.id"
                        [min]="minimoDe(atributo)"
                        [max]="maximoDe(atributo)"
                        [showButtons]="true"
                        buttonLayout="horizontal"
                        incrementButtonIcon="pi pi-plus"
                        decrementButtonIcon="pi pi-minus"
                        [inputStyle]="{ width: '4rem', 'text-align': 'center' }"
                        [ariaLabel]="atributo.nome"
                      />
                    </div>
                  }
                </div>
              </p-fieldset>
              <!-- Fora da legenda, que não quebra linha bem no celular -->
              @if (atributosRecolhidos()) {
                <p data-resumo class="text-sm text-color-secondary mt-1 mb-2">{{ resumoAtributos() }}</p>
              }
            } @else if (!carregandoConfig() && !erroConfig()) {
              <small class="text-color-secondary">
                Este jogo ainda não tem atributos.
                <a href="/mestre/config/atributos" (click)="irPara($event, '/mestre/config/atributos')">Cadastrar atributos</a>
              </small>
            }

            @if (comGloria()) {
              <p-fieldset
                [legend]="'Glória · ' + totalDeGloria() + ' nos bônus'"
                [toggleable]="true"
                [collapsed]="gloriaRecolhida()"
                (collapsedChange)="gloriaRecolhida.set($event)"
              >
                <div class="grid">
                  @for (b of bonusConfigs(); track b.id) {
                    <div class="col-12 md:col-6 flex md:flex-column align-items-center md:align-items-start justify-content-between gap-2">
                      <label [for]="'npc-gloria-' + b.id" class="font-medium flex-1 min-w-0" style="overflow-wrap: break-word">
                        {{ b.nome }}
                      </label>
                      <p-inputnumber
                        class="flex-shrink-0"
                        [inputId]="'npc-gloria-' + b.id"
                        [formControlName]="'gloria_' + b.id"
                        [min]="0"
                        [max]="999"
                        [useGrouping]="false"
                        [showButtons]="true"
                        buttonLayout="horizontal"
                        incrementButtonIcon="pi pi-plus"
                        decrementButtonIcon="pi pi-minus"
                        [inputStyle]="{ width: '4rem', 'text-align': 'center' }"
                        [ariaLabel]="'Glória em ' + b.nome"
                      />
                    </div>
                  }
                </div>
              </p-fieldset>
            }
          </div>
        </div>

        <ng-template #identidade>
            <div class="flex flex-column gap-2">
              <label for="npc-nome" class="font-semibold">Nome *</label>
              <input
                pInputText
                id="npc-nome"
                formControlName="nome"
                class="w-full"
                maxlength="100"
                autocomplete="off"
                aria-label="Nome do NPC"
                (focus)="selecionarTexto($event)"
              />
              @if (form.controls['nome'].touched && form.controls['nome'].errors; as erros) {
                <small class="text-red-500">
                  @if (erros['required']) {
                    Campo obrigatório
                  } @else {
                    Use de 2 a 100 caracteres
                  }
                </small>
              }
              @if (erroCampos()['nome']; as mensagem) {
                <small class="text-red-500">{{ mensagem }}</small>
              }
            </div>

            <div class="flex flex-column gap-2">
              <app-campo-tags inputId="npc-tags" formControlName="tags" [sugestoes]="tagsDoJogo()"
                exemplos="Cidade de Pedravale, Clã do Norte, Família Dorn." ajudaTexto="Só o Mestre vê." />
              @if (erroCampos()['tags']; as mensagem) {
                <small class="text-red-500">{{ mensagem }}</small>
              }
            </div>
        </ng-template>

        <ng-template #dificuldade>
            @if (dificuldades().length > 0) {
              <div class="flex flex-column gap-2">
                <div class="flex align-items-center gap-1">
                  <label for="npc-dificuldade" class="font-semibold">Dificuldade</label>
                  <app-ajuda chave="npc.dificuldade" />
                </div>
                <p-select
                  inputId="npc-dificuldade"
                  formControlName="dificuldadeId"
                  class="w-full"
                  appendTo="body"
                  [options]="dificuldadesOptions()"
                  optionLabel="label"
                  optionValue="value"
                  placeholder="Sem modelo"
                  [showClear]="true"
                  ariaLabel="Nível de Dificuldade do NPC"
                  (onChange)="onDificuldadeChange($event.value)"
                />
                @if (erroValores() && !pendencia()) {
                  <div class="flex flex-wrap align-items-center gap-2" role="alert">
                    <p-message severity="error">Não foi possível buscar os valores.</p-message>
                    <p-button label="Tentar novamente" [text]="true" (onClick)="pedirValores(true)" />
                  </div>
                } @else if (apoioDaDificuldade(); as apoio) {
                  <small class="text-color-secondary" role="status">{{ apoio }}</small>
                }
              </div>
            } @else if (!carregandoConfig() && !erroConfig()) {
              <small class="text-color-secondary">
                Nenhuma dificuldade cadastrada.
                <a href="/mestre/config/npc-dificuldades" (click)="irPara($event, '/mestre/config/npc-dificuldades')">Cadastrar dificuldades</a>
              </small>
            }
        </ng-template>

        <p-fieldset
          legend="Mais detalhes: gênero, índole, presença, descrição e visibilidade"
          [toggleable]="true"
          [collapsed]="detalhesRecolhidos()"
          (collapsedChange)="detalhesRecolhidos.set($event)"
        >
          <div class="grid">
            @if (generos().length > 0) {
              <div class="col-12 md:col-4 flex flex-column gap-2">
                <label for="npc-genero" class="font-semibold">Gênero</label>
                <p-select inputId="npc-genero" formControlName="generoId" class="w-full" appendTo="body"
                  [options]="generosOptions()" optionLabel="label" optionValue="value" ariaLabel="Gênero do NPC" />
                @if (erroCampos()['generoId']; as mensagem) {
                  <small class="text-red-500">{{ mensagem }}</small>
                }
              </div>
            } @else if (!carregandoConfig() && !erroConfig()) {
              <small class="col-12 text-color-secondary">
                Este jogo não tem gêneros. <a href="/mestre/config/generos" (click)="irPara($event, '/mestre/config/generos')">Cadastrar gêneros</a>
              </small>
            }
            @if (indoles().length > 0) {
              <div class="col-12 md:col-4 flex flex-column gap-2">
                <label for="npc-indole" class="font-semibold">Índole</label>
                <p-select inputId="npc-indole" formControlName="indoleId" class="w-full" appendTo="body"
                  [options]="indolesOptions()" optionLabel="label" optionValue="value" ariaLabel="Índole do NPC" />
                @if (erroCampos()['indoleId']; as mensagem) {
                  <small class="text-red-500">{{ mensagem }}</small>
                }
              </div>
            } @else if (!carregandoConfig() && !erroConfig()) {
              <small class="col-12 text-color-secondary">
                Este jogo não tem índoles. <a href="/mestre/config/indoles" (click)="irPara($event, '/mestre/config/indoles')">Cadastrar índoles</a>
              </small>
            }
            @if (presencas().length > 0) {
              <div class="col-12 md:col-4 flex flex-column gap-2">
                <label for="npc-presenca" class="font-semibold">Presença</label>
                <p-select inputId="npc-presenca" formControlName="presencaId" class="w-full" appendTo="body"
                  [options]="presencasOptions()" optionLabel="label" optionValue="value" ariaLabel="Presença do NPC" />
                @if (erroCampos()['presencaId']; as mensagem) {
                  <small class="text-red-500">{{ mensagem }}</small>
                }
              </div>
            } @else if (!carregandoConfig() && !erroConfig()) {
              <small class="col-12 text-color-secondary">
                Este jogo não tem presenças. <a href="/mestre/config/presencas" (click)="irPara($event, '/mestre/config/presencas')">Cadastrar presenças</a>
              </small>
            }
            <div class="col-12 flex flex-column gap-2">
              <label for="npc-descricao" class="font-semibold">Descrição</label>
              <textarea pTextarea id="npc-descricao" formControlName="descricao" rows="3" maxlength="2000"
                class="w-full"></textarea>
              @if (erroCampos()['descricao']; as mensagem) {
                <small class="text-red-500">{{ mensagem }}</small>
              }
            </div>
            <div class="col-12 flex align-items-center gap-2">
              <p-toggleswitch inputId="npc-visivel" formControlName="visivelGlobalmente" />
              <label for="npc-visivel" class="flex align-items-center" style="min-height: 44px">Visível para os jogadores</label>
              <app-ajuda chave="npc.visivel" />
            </div>
          </div>
        </p-fieldset>
      </form>

      <ng-template #footer>
        @if (motivoSemCriar(); as motivo) {
          <small class="block w-full mb-2 text-color-secondary">{{ motivo }}</small>
        }
        <div class="flex justify-content-between gap-2 w-full">
          @if (pendencia()) {
            <p-button label="Abrir a ficha" [text]="true" severity="secondary" (onClick)="abrirCriado()" />
            <p-button label="Tentar novamente" icon="pi pi-refresh" [loading]="isSaving()" (onClick)="salvar()" />
          } @else {
            <p-button label="Cancelar" [text]="true" severity="secondary" [disabled]="isSaving()" (onClick)="tentarFechar()" />
            <p-button label="Criar NPC" icon="pi pi-check" [loading]="isSaving()" [disabled]="!!motivoSemCriar()" (onClick)="salvar()" />
          }
        </div>
      </ng-template>
    </p-dialog>
  `,
})
export class NpcsComponent implements OnInit {
  private fb = inject(FormBuilder);
  private injector = inject(Injector);
  private router = inject(Router);
  private destroyRef = inject(DestroyRef);
  private fichaService = inject(FichaBusinessService);
  private fichasApi = inject(FichasApiService);
  private configApiService = inject(ConfigApiService);
  private currentGameService = inject(CurrentGameService);
  private readonly authService = inject(AuthService);
  private toastService = inject(ToastService);
  private confirmationService = inject(ConfirmationService);
  private tabelaApi = inject(NpcTabelaApiService);
  private partes = inject(PartesJogoService);
  protected bonus = inject(BonusNaLinhaService);
  protected expandidas = computed<Record<string, boolean>>(() =>
    Object.fromEntries([...this.bonus.abertas()].map((id) => [id, true])),
  );

  npcs = signal<Ficha[]>([]);
  isLoading = signal(false);
  erroLista = signal(false);
  isSaving = signal(false);
  drawerVisible = signal(false);
  erroSalvar = signal<string | null>(null);
  pendencia = signal<Pendencia | null>(null);
  private conferindoExclusao = false;
  private readonly cenaApi = inject(CenaApiService);
  /** Nulo: ainda lendo ou falhou; a lista abre igual, sem a etiqueta nem as ações */
  readonly cena = signal<Cena | null>(null);
  protected readonly emCena = computed(() => new Set(this.cena()?.npcs.map((n) => n.fichaId) ?? []));
  protected readonly gruposAbertos = signal(false);
  protected readonly itensDoMenu = signal<MenuItem[]>([]);

  private lerCena(): void {
    const jogoId = this.currentGameId();
    if (!jogoId) return;
    this.cenaApi.ler(jogoId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (cena) => jogoId === this.currentGameId() && this.cena.set(cena),
      error: () => {},
    });
  }

  protected abrirMenu(evento: Event, npc: Ficha, menu: { toggle: (e: Event) => void }): void {
    const entra = !this.emCena().has(npc.id);
    this.itensDoMenu.set([{
      label: entra ? 'Pôr em cena' : 'Tirar de cena',
      icon: entra ? 'pi pi-eye' : 'pi pi-eye-slash',
      command: () => this.porEmCena(npc.id, entra),
    }]);
    menu.toggle(evento);
  }

  porEmCena(fichaId: number, entra: boolean): void {
    const jogoId = this.currentGameId()!;
    this.cenaApi.porNpcs(jogoId, [fichaId], entra).subscribe({
      next: (cena) => jogoId === this.currentGameId() && this.cena.set(cena),
      error: (falha) => this.toastService.error(erroDaCena(falha)),
    });
  }

  atributosRecolhidos = signal(false);
  detalhesRecolhidos = signal(true);
  /** Erros do servidor que têm um campo certo na tela */
  erroCampos = signal<Record<string, string>>({});

  // Configurações carregadas aqui: o ConfigStore não é populado nesta rota
  carregandoConfig = signal(false);
  erroConfig = signal(false);
  dificuldades = signal<NpcDificuldadeConfig[]>([]);
  dificuldadeSelecionada = signal<NpcDificuldadeConfig | null>(null);
  atributos = signal<AtributoConfig[]>([]);
  racas = signal<Raca[]>([]);
  classes = signal<ClassePersonagem[]>([]);
  generos = signal<GeneroConfig[]>([]);
  indoles = signal<IndoleConfig[]>([]);
  presencas = signal<PresencaConfig[]>([]);

  /** Nulo: servidor sem a tabela, e o formulário fica sem nível nem etapa */
  tabela = signal<TabelaNpc | null>(null);
  bonusConfigs = signal<BonusConfig[]>([]);
  buscandoValores = signal(false);
  erroValores = signal(false);
  gloriaRecolhida = signal(true);
  /** A última resposta, com a escolha que a pediu */
  private valoresDaTabela = signal<(EscolhaNpc & { resposta: ValoresNpc; nome: string }) | null>(null);
  private readonly pedidos = new Subject<EscolhaNpc | null>();
  private escolhaPedida = '';
  /** Os últimos valores preenchidos: campo diferente disto foi o Mestre que mudou */
  private preenchidos: Record<string, number> = {};
  private readonly gloriaGravada = new Set<number>();
  /** Tudo o que não chegou ao servidor: o passo que falhou e os que viriam depois */
  protected oQueFaltou = computed(() => {
    const pendencia = this.pendencia();
    if (!pendencia) return '';
    this.valores();
    const v = this.form.getRawValue();
    const { renascimentos, ascensoes } = this.etapaEscolhida();
    const vai: Record<Pendencia['etapa'], boolean> = {
      xp: !!this.tabela() && this.nivelEscolhido() > 1,
      renascimentos: !!this.tabela() && renascimentos + ascensoes > 0,
      atributos: this.atributos().length > 0,
      gloria: this.comGloria() && this.bonusConfigs().some((b) => Number(v[`gloria_${b.id}`]) > 0),
      completar: CAMPOS_PARA_CONCLUIR.every((campo) => v[campo] != null),
    };
    const faltam = PASSOS.slice(PASSOS.indexOf(pendencia.etapa)).filter(
      (passo) => passo !== 'completar' && (vai[passo] || passo === pendencia.etapa),
    ) as (keyof typeof O_QUE_FALTOU)[];
    if (faltam.length === 0) return 'não foi concluído.';
    const texto =
      faltam.length === 1
        ? O_QUE_FALTOU[faltam[0]].sozinho
        : `não foram gravados ${this.listar(faltam.map((passo) => O_QUE_FALTOU[passo].nome))}`;
    return vai.completar ? `${texto}. Ele também não foi concluído.` : `${texto}.`;
  });

  busca = signal('');
  tagsEscolhidas = signal<string[]>([]);
  /** Primeira linha da tabela: filtrar volta ao começo */
  primeiro = primeiraLinhaDaLista({
    total: () => this.npcsFiltrados().length,
    porPagina: () => 10,
    recorte: () => [this.busca(), this.tagsEscolhidas(), this.agrupado()],
  });
  tagsDoJogo = computed(() => tagsUsadas(this.npcs()));
  protected readonly textoDasTags = textoDasTags;

  npcsFiltrados = computed(() => {
    const busca = comparavel(this.busca());
    const tags = this.tagsEscolhidas();
    return this.npcs().filter(
      (n) =>
        temTodas(n, tags) &&
        (!busca ||
          achaPorTag(n, busca) ||
          [n.nome, n.titulo, n.racaNome, n.classeNome].some((t) => !!t && comparavel(t).includes(busca))),
    );
  });

  protected readonly ehGrupo = ehGrupo;
  protected readonly trilhaDaLinha = trilhaDaLinha;
  readonly agrupamento = new Agrupamento('npcs', () => `${this.authService.currentUser()?.id}:${this.currentGameId()}`);
  /** Lembrado ligado num jogo sem tag não agrupa: não haveria botão para desligar */
  agrupado = computed(() => this.agrupamento.ligado() && this.tagsDoJogo().length > 0);
  linhas = computed(() => (this.agrupado() ? this.agrupamento.linhas(this.npcsFiltrados()) : this.npcsFiltrados()));

  /** Abaixo de 768 px a lista vira cartões */
  celular = signal(false);

  hasGame = this.currentGameService.hasCurrentGame;
  currentGameId = this.currentGameService.currentGameId;
  currentGameName = computed(() => this.currentGameService.currentGame()?.nome ?? null);

  form: FormGroup<Record<string, AbstractControl>> = this.fb.group<Record<string, AbstractControl>>({
    nome: new FormControl('', [nomePreenchido, Validators.maxLength(100)]),
    dificuldadeId: new FormControl(null),
    racaId: new FormControl(null),
    classeId: new FormControl(null),
    generoId: new FormControl(null),
    indoleId: new FormControl(null),
    presencaId: new FormControl(null),
    descricao: new FormControl(''),
    visivelGlobalmente: new FormControl(false),
    tags: new FormControl<string[]>([]),
    nivel: new FormControl(1),
    etapa: new FormControl(ETAPA_INICIAL),
    semLimiteDePontos: new FormControl(false),
  });

  /** `getRawValue`: campo desabilitado durante o envio continua valendo */
  private valores = toSignal(this.form.valueChanges.pipe(map(() => this.form.getRawValue())), {
    initialValue: this.form.getRawValue(),
  });

  racasOptions = computed(() => this.racas().map((r) => ({ label: r.nome, value: r.id })));
  /** As mesmas opções com o que cada uma dá, na tela e no leitor de tela */
  protected racasNaLista = computed(() => this.racas().map((r) => comLeitura(r, resumoDaRaca(r))));
  protected classesNaLista = computed(() => {
    const porId = new Map(this.classes().map((c) => [c.id, c]));
    return this.classesOptions().map((o) => {
      const classe = porId.get(o.value)!;
      return comLeitura(classe, resumoDaClasse(classe));
    });
  });

  /** As que servem à raça escolhida, insólitas inclusive: quem cria NPC é o Mestre */
  classesOptions = computed(() => {
    const racaId = this.valores()['racaId'];
    const raca = this.racas().find((r) => r.id === racaId);
    return classesParaEscolher(this.classes(), raca, true, null).map((c) => ({ label: c.nome, value: c.id }));
  });

  generosOptions = computed(() => this.generos().map((g) => ({ label: g.nome, value: g.id })));
  indolesOptions = computed(() => this.indoles().map((i) => ({ label: i.nome, value: i.id })));
  presencasOptions = computed(() => this.presencas().map((p) => ({ label: p.nome, value: p.id })));

  dificuldadesOptions = computed(() =>
    this.dificuldades().map((d) => ({
      label: `${d.nome} · foco ${d.foco === 'FISICO' ? 'físico' : 'mágico'}`,
      value: d.id,
    })),
  );

  racaEscolhida = computed(() => this.racas().find((r) => r.id === this.valores()['racaId']));
  protected classeEscolhida = computed(
    () => this.classes().find((c) => c.id === this.valores()['classeId']) ?? null,
  );

  protected readonly comSinal = comSinal;
  protected readonly menos = menos;
  /** Por atributo, só o que muda o valor */
  protected bonusDaRaca = computed(
    () => new Map((this.racaEscolhida()?.bonusAtributos ?? []).filter((b) => b.bonus).map((b) => [b.atributoId, b.bonus])),
  );

  protected valorDe(atributo: AtributoConfig): number {
    return (this.valores()['atributo_' + atributo.id] as number | null) ?? atributo.valorMinimo ?? 0;
  }

  /** O que o jogo não tem e impede concluir a ficha; `null` quando nada falta */
  faltaParaConcluir = computed(() => {
    if (this.carregandoConfig() || this.erroConfig()) return null;
    return this.listar([
      this.racas().length === 0 && 'raça',
      this.classesOptions().length === 0 && 'classe',
      this.generos().length === 0 && 'gênero',
      this.indoles().length === 0 && 'índole',
      this.presencas().length === 0 && 'presença',
    ]);
  });

  private listar(itens: (string | false)[]): string | null {
    const nomes = itens.filter((i): i is string => !!i);
    if (nomes.length < 2) return nomes[0] ?? null;
    return `${nomes.slice(0, -1).join(', ')} e ${nomes.at(-1)}`;
  }

  protected ultimoNivel = computed(() => Math.max(1, ...(this.tabela()?.linhas ?? []).map((l) => l.nivel)));

  protected etapasOptions = computed(() =>
    (this.tabela()?.etapas ?? []).map(({ renascimentos, ascensoes }) => ({
      label: nomeDaEtapa(renascimentos, ascensoes),
      value: `${renascimentos}:${ascensoes}`,
    })),
  );

  protected comGloria = computed(
    () => !!this.tabela() && this.bonusConfigs().length > 0 && this.partes.ligada('RENASCIMENTO', this.currentGameId()),
  );

  protected totalDeGloria = computed(() =>
    this.bonusConfigs().reduce((soma, b) => soma + (Number(this.valores()['gloria_' + b.id]) || 0), 0),
  );

  protected apoioDaDificuldade = computed(() => {
    const escolhida = this.dificuldadeSelecionada();
    if (!escolhida) return null;
    if (!this.tabela()) return `Valores de ${escolhida.nome}. Você pode mudar.`;
    if (this.buscandoValores()) return 'Buscando os valores...';
    const v = this.valoresDaTabela();
    if (!v) return null;
    if (!v.resposta.segueTabela) return `${v.nome} usa valores fixos: não muda com o nível.`;
    const etapa = this.etapasOptions().length > 1 ? `, ${nomeDaEtapa(v.renascimentos, v.ascensoes)}` : '';
    return `Valores de ${v.nome} no nível ${v.nivel}${etapa}. Você pode mudar.`;
  });

  /**
   * A vida é a inicial, o nível, um por etapa e o atributo dela, com a raça. A ameaça vem do servidor;
   * sem ela (servidor antigo), é o nível mais um por etapa.
   */
  protected resumoDoNpc = computed(() => {
    const v = this.valoresDaTabela();
    if (!v) return null;
    this.valores();
    const { renascimentos, ascensoes } = this.etapaEscolhida();
    const comEtapas = this.nivelEscolhido() + renascimentos + ascensoes;
    const ameaca = v.resposta.ameaca ?? comEtapas;
    const atributo = this.atributos().find((a) => a.id === v.resposta.atributoVidaId);
    const vida = atributo
      ? comEtapas + (v.resposta.vidaInicial ?? 0) + this.valorDe(atributo) + (this.bonusDaRaca().get(atributo.id) ?? 0)
      : null;
    return [
      vida !== null && `Vida ${menos(vida)}`,
      this.partes.ligada('AMEACA', this.currentGameId()) && `Ameaça ${ameaca}`,
    ]
      .filter(Boolean)
      .join(' · ');
  });

  private nivelEscolhido(): number {
    const nivel = Math.trunc(Number(this.form.controls['nivel'].value) || 1);
    return Math.min(Math.max(nivel, 1), this.ultimoNivel());
  }

  private etapaEscolhida(): EtapaNpc {
    const [renascimentos, ascensoes] = String(this.form.controls['etapa'].value ?? ETAPA_INICIAL)
      .split(':')
      .map(Number);
    return { renascimentos, ascensoes };
  }

  motivoSemCriar = computed(() => {
    if (this.carregandoConfig()) return 'Aguarde as configurações do jogo carregarem.';
    if (this.erroConfig()) return 'Para criar, carregue as configurações com "Tentar novamente".';
    if (this.buscandoValores()) return 'Aguarde os valores da tabela.';
    if (this.passouDoTotal()) return 'Para criar, tire os pontos a mais ou ligue "Sem limite de pontos".';
    return null;
  });

  /** O que um jogador igual a este NPC teria; nulo enquanto não chega */
  protected readonly pontos = signal<PontosDaFicha | null>(null);
  private readonly pedidosDePontos = new Subject<EscolhaNpc>();
  protected readonly semLimite = computed(() => this.valores()['semLimiteDePontos'] === true);
  protected readonly nivelNaTela = computed(() => {
    this.valores();
    return this.nivelEscolhido();
  });
  private readonly gastosDeAtributo = computed(() => this.atributos().reduce((s, a) => s + this.valorDe(a), 0));
  protected readonly sobraDeAtributo = computed(() => (this.pontos()?.atributo.total ?? 0) - this.gastosDeAtributo());
  private readonly passouDoTotal = computed(() => !!this.pontos() && !this.semLimite() && this.sobraDeAtributo() < 0);
  protected readonly aMais = computed(() => linhasAMais(this.pontos(), { atributo: this.gastosDeAtributo() }));
  protected readonly bonusAMais = computed<BonusAMais[]>(() => {
    if (!this.dificuldadeSelecionada() || !this.comGloria()) return [];
    return this.bonusConfigs().map((b) => ({
      bonusConfigId: b.id, atributoConfigId: null, nome: b.nome,
      valor: Number(this.valores()['gloria_' + b.id]) || 0, origem: 'DIFICULDADE',
    }));
  });

  /** Com total de pontos, começa do zero, como o jogador: o mínimo de cada um já passaria do total no nível 1 */
  protected minimoDe(atributo: AtributoConfig): number {
    return this.pontos() ? 0 : (atributo.valorMinimo ?? 0);
  }

  private receberPontos(pontos: PontosDaFicha | null): void {
    const primeira = !this.pontos() && !!pontos;
    this.pontos.set(pontos);
    if (!primeira || this.dificuldadeSelecionada()) return;
    for (const a of this.atributos()) {
      const campo = this.form.controls['atributo_' + a.id];
      if (!campo.dirty && campo.value === (a.valorMinimo ?? 0)) campo.setValue(0);
    }
  }

  /** Com trava, o campo para no que ainda cabe; quem já passou só diminui */
  protected maximoDe(atributo: AtributoConfig): number {
    const maximo = atributo.valorMaximo ?? 999;
    if (this.semLimite() || !this.pontos()) return maximo;
    const cabe = this.valorDe(atributo) + this.sobraDeAtributo();
    return Math.max(this.minimoDe(atributo), Math.min(maximo, cabe));
  }

  protected mudarLimite(semLimite: boolean): void {
    this.form.controls['semLimiteDePontos'].setValue(semLimite);
    this.form.controls['semLimiteDePontos'].markAsDirty();
  }

  private pedirPontos(): void {
    if (!this.tabela() || !this.drawerVisible() || this.pendencia()) return;
    const { racaId, classeId } = this.form.getRawValue();
    this.pedidosDePontos.next({
      nivel: this.nivelEscolhido(), ...this.etapaEscolhida(), ...(racaId && { racaId }), ...(classeId && { classeId }),
    });
  }

  resumoAtributos = computed(() => {
    // É o que se lê com o quadro recolhido: já traz a raça somada
    return this.atributos()
      .map((a) => `${a.abreviacao} ${menos(this.valorDe(a) + (this.bonusDaRaca().get(a.id) ?? 0))}`)
      .join(' · ');
  });

  constructor() {
    const consulta = typeof window.matchMedia === 'function' ? window.matchMedia('(max-width: 767px)') : null;
    if (!consulta) return;
    this.celular.set(consulta.matches);
    const atualizar = (evento: MediaQueryListEvent) => this.celular.set(evento.matches);
    consulta.addEventListener?.('change', atualizar);
    this.destroyRef.onDestroy(() => consulta.removeEventListener?.('change', atualizar));
  }

  ngOnInit(): void {
    this.ouvirEscolhas();
    if (this.hasGame()) {
      this.carregarNpcs();
      this.carregarDificuldadesEAtributos();
    }
  }

  protected aoBuscar(evento: Event): void {
    this.busca.set((evento.target as HTMLInputElement).value);
  }

  protected filtrarPorTags(tags: string[]): void {
    this.tagsEscolhidas.set(tags);
  }

  limparBusca(): void {
    this.busca.set('');
    this.filtrarPorTags([]);
  }

  carregarNpcs(): void {
    const jogoId = this.currentGameId();
    if (!jogoId) return;

    this.lerCena();
    this.isLoading.set(true);
    this.erroLista.set(false);
    this.fichaService
      .loadNpcs(jogoId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (lista) => {
          this.npcs.set(lista);
          this.isLoading.set(false);
        },
        error: () => {
          this.erroLista.set(true);
          this.isLoading.set(false);
        },
      });
  }

  carregarDificuldadesEAtributos(): void {
    const jogoId = this.currentGameId();
    if (!jogoId) return;

    this.carregandoConfig.set(true);
    this.erroConfig.set(false);
    const ou = <T>(pedido: Observable<T[]>) =>
      pedido.pipe(
        catchError(() => {
          this.erroConfig.set(true);
          return of([] as T[]);
        }),
      );

    forkJoin({
      dificuldades: ou(this.configApiService.listNpcDificuldades(jogoId)),
      atributos: ou(this.configApiService.listAtributos(jogoId)),
      racas: ou(this.configApiService.listRacas(jogoId)),
      classes: ou(this.configApiService.listClasses(jogoId)),
      generos: ou(this.configApiService.listGeneros(jogoId)),
      indoles: ou(this.configApiService.listIndoles(jogoId)),
      presencas: ou(this.configApiService.listPresencas(jogoId)),
      npc: this.tabelaApi.tabela(jogoId).pipe(
        catchError((erro) => {
          // 404: servidor sem a tabela. Qualquer outra falha é de configuração
          if (erro?.status !== 404) this.erroConfig.set(true);
          return of(null);
        }),
        switchMap((tabela) =>
          (tabela ? ou(this.configApiService.listBonus(jogoId)) : of([] as BonusConfig[])).pipe(
            map((bonus) => ({ tabela, bonus })),
          ),
        ),
      ),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((config) => {
        for (const atributo of config.atributos) {
          this.form.addControl(`atributo_${atributo.id}`, new FormControl(atributo.valorMinimo ?? 0));
        }
        for (const bonus of config.npc.bonus) {
          this.form.addControl(`gloria_${bonus.id}`, new FormControl(0));
        }
        this.tabela.set(config.npc.tabela);
        this.bonusConfigs.set(config.npc.bonus);
        this.dificuldades.set(config.dificuldades);
        this.atributos.set(config.atributos);
        this.racas.set(config.racas);
        this.classes.set(config.classes);
        this.generos.set(config.generos);
        this.indoles.set(config.indoles);
        this.presencas.set(config.presencas);
        this.carregandoConfig.set(false);
        // Diálogo aberto antes de a configuração chegar (ou em nova tentativa)
        if (this.drawerVisible() && !this.pendencia()) {
          this.preencherNaoTocados();
        }
      });
  }

  onDificuldadeChange(dificuldadeId: number | null): void {
    const dificuldade = this.dificuldades().find((d) => d.id === dificuldadeId) ?? null;
    this.dificuldadeSelecionada.set(dificuldade);
    // Os valores do modelo passam do que um jogador teria
    this.form.controls['semLimiteDePontos'].setValue(dificuldade !== null);
    // No celular o formulário fica curto; no computador o Mestre vê e muda os valores
    this.atributosRecolhidos.set(dificuldade !== null && this.celular());

    if (this.tabela()) {
      this.pedirValores();
      if (dificuldade) return;
    }
    this.preencher(
      this.camposDe(
        (id) => dificuldade?.valoresAtributo.find((v) => v.atributoId === id)?.valorBase,
        () => undefined,
      ),
    );
  }

  /** Um valor para cada atributo e bônus; o que não vier fica no mínimo (Glória: 0) */
  private camposDe(
    atributo: (id: number) => number | undefined,
    gloria: (id: number) => number | undefined,
  ): Record<string, number> {
    return Object.fromEntries([
      ...this.atributos().map((a) => [`atributo_${a.id}`, atributo(a.id) ?? this.minimoDe(a)]),
      ...(this.comGloria() ? this.bonusConfigs().map((b) => [`gloria_${b.id}`, gloria(b.id) ?? 0]) : []),
    ]);
  }

  /** Não passa por cima do que o Mestre mudou à mão sem perguntar */
  private preencher(novos: Record<string, number>): void {
    const aplicar = () => {
      for (const [campo, valor] of Object.entries(novos)) this.form.controls[campo].setValue(valor);
      this.preenchidos = novos;
      const temGloria = Object.entries(novos).some(([campo, valor]) => campo.startsWith('gloria_') && valor > 0);
      this.gloriaRecolhida.set(this.celular() || !temGloria);
    };
    const padroes = this.padroes('');
    const perde = Object.entries(novos).some(([campo, novo]) => {
      const atual = this.form.controls[campo].value;
      return atual !== novo && atual !== (this.preenchidos[campo] ?? padroes[campo]);
    });
    if (!perde) {
      aplicar();
      return;
    }
    // O diálogo é um só: tomar o lugar de outra pergunta faria o toque dela cair aqui. Ficam os do Mestre
    const outraAberta = [...document.querySelectorAll('.p-dialog.p-confirmdialog')].some(
      (dialogo) => !dialogo.textContent?.includes(PERGUNTA_DE_TROCA),
    );
    if (outraAberta) return;
    this.confirmationService.confirm({
      header: PERGUNTA_DE_TROCA,
      message: 'Você mudou alguns valores. Trocar pelos da tabela?',
      acceptLabel: 'Trocar os valores',
      rejectLabel: 'Manter os meus',
      rejectButtonProps: { severity: 'secondary', outlined: true },
      accept: aplicar,
    });
  }

  private ouvirEscolhas(): void {
    this.pedidos
      .pipe(
        switchMap((pedido) =>
          pedido
            ? timer(ESPERA_DOS_VALORES).pipe(
                switchMap(() =>
                  this.tabelaApi.valores(this.currentGameId()!, pedido).pipe(catchError(() => of(null))),
                ),
                map((resposta) => ({ pedido, resposta })),
              )
            : EMPTY,
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(({ pedido, resposta }) => this.receber(pedido, resposta));

    this.pedidosDePontos
      .pipe(
        debounceTime(ESPERA_DOS_VALORES),
        distinctUntilChanged((a, b) => !!this.pontos() && JSON.stringify(a) === JSON.stringify(b)),
        // Sem a comparação o NPC continua podendo ser criado: quem confere é o servidor
        switchMap((pedido) => this.tabelaApi.valores(this.currentGameId()!, pedido).pipe(catchError(() => of(null)))),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((resposta) => this.receberPontos(resposta?.pontos ?? null));
    merge(...['nivel', 'etapa', 'racaId', 'classeId'].map((campo) => this.form.controls[campo].valueChanges))
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.pedirPontos());

    merge(this.form.controls['nivel'].valueChanges, this.form.controls['etapa'].valueChanges)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        if (this.drawerVisible()) this.pedirValores();
      });
  }

  protected pedirValores(deNovo = false): void {
    if (!this.tabela() || this.isSaving() || this.pendencia()) return;
    const dificuldade = this.dificuldadeSelecionada();
    if (!dificuldade) {
      this.esquecerValores();
      return;
    }
    // Vazio ou fora da faixa: espera o campo perder o foco
    if (this.form.controls['nivel'].value !== this.nivelEscolhido()) return;
    const pedido = { nivel: this.nivelEscolhido(), ...this.etapaEscolhida(), dificuldadeId: dificuldade.id };
    const chave = JSON.stringify(pedido);
    if (!deNovo && chave === this.escolhaPedida) return;
    this.escolhaPedida = chave;
    this.buscandoValores.set(true);
    this.erroValores.set(false);
    this.pedidos.next(pedido);
  }

  /** O p-inputnumber corrige o que passa da faixa, mas deixa vazio o que foi apagado */
  protected nivelVazioVoltaAoUm(): void {
    if (this.form.controls['nivel'].value == null) this.form.controls['nivel'].setValue(1);
  }

  private receber(pedido: EscolhaNpc, resposta: ValoresNpc | null): void {
    this.buscandoValores.set(false);
    if (!resposta) {
      this.erroValores.set(true);
      return;
    }
    const nome = this.dificuldadeSelecionada()?.nome ?? '';
    this.valoresDaTabela.set({ ...pedido, resposta, nome });
    this.preencher(
      this.camposDe(
        (id) => resposta.atributos.find((a) => a.atributoConfigId === id)?.valor,
        (id) => resposta.gloria.find((g) => g.bonusConfigId === id)?.valor,
      ),
    );
  }

  private esquecerValores(): void {
    this.escolhaPedida = '';
    this.pedidos.next(null);
    this.buscandoValores.set(false);
    this.erroValores.set(false);
    this.valoresDaTabela.set(null);
  }

  onRacaChange(): void {
    const opcoes = this.classesOptions();
    const atual = this.form.controls['classeId'].value;
    if (!opcoes.some((o) => o.value === atual)) {
      // A tela nunca escolhe uma insólita sozinha
      const comum = opcoes.find((o) => !this.classes().find((c) => c.id === o.value)?.insolita);
      this.form.controls['classeId'].setValue(comum?.value ?? null);
    }
  }

  abrirDrawer(): void {
    this.form.enable();
    this.pendencia.set(null);
    this.erroSalvar.set(null);
    this.erroCampos.set({});
    this.detalhesRecolhidos.set(true);
    this.dificuldadeSelecionada.set(null);
    this.atributosRecolhidos.set(false);
    this.gloriaRecolhida.set(true);
    this.esquecerValores();
    this.preenchidos = {};
    this.gloriaGravada.clear();
    this.confirmationService.close();
    this.form.reset(this.padroes(`NPC ${this.npcs().length + 1}`));
    this.onRacaChange();
    this.form.markAsPristine();
    this.form.markAsUntouched();
    this.drawerVisible.set(true);
    this.pedirPontos();
  }

  private padroes(nome: string): Record<string, unknown> {
    const atributos = Object.fromEntries(
      this.atributos().map((a) => [`atributo_${a.id}`, this.minimoDe(a)]),
    );
    return {
      nome,
      dificuldadeId: null,
      racaId: this.racas()[0]?.id ?? null,
      classeId: null,
      generoId: this.generos()[0]?.id ?? null,
      indoleId: this.indoles()[0]?.id ?? null,
      presencaId: this.presencas()[0]?.id ?? null,
      descricao: '',
      visivelGlobalmente: false,
      tags: [],
      nivel: 1,
      etapa: ETAPA_INICIAL,
      semLimiteDePontos: false,
      ...atributos,
      ...Object.fromEntries(this.bonusConfigs().map((b) => [`gloria_${b.id}`, 0])),
    };
  }

  private preencherNaoTocados(): void {
    this.preenchidos = {};
    const padroes = this.padroes(this.form.controls['nome'].value);
    for (const [campo, valor] of Object.entries(padroes)) {
      const controle = this.form.controls[campo];
      if (!controle.dirty) controle.setValue(valor);
    }
    this.onRacaChange();
    this.reaplicarDificuldade();
    this.pedirPontos();
  }

  /** Os valores do modelo entram sem marcar o campo, e os padrões acabaram de cobri-los */
  private reaplicarDificuldade(): void {
    const id = this.form.controls['dificuldadeId'].value;
    const dificuldade = this.dificuldades().find((d) => d.id === id) ?? null;
    this.dificuldadeSelecionada.set(dificuldade);
    if (this.tabela()) {
      this.pedirValores(true);
      return;
    }
    for (const valor of dificuldade?.valoresAtributo ?? []) {
      const controle = this.form.controls[`atributo_${valor.atributoId}`];
      if (controle && !controle.dirty) controle.setValue(valor.valorBase);
    }
  }

  irPara(evento: Event, rota: string): void {
    evento.preventDefault();
    this.tentarFechar(() => this.router.navigate([rota]));
  }

  /** Com o formulário alterado, confirma antes de fechar (e antes de sair por um link) */
  tentarFechar(depois?: () => void): void {
    if (this.isSaving()) return;
    const fechar = () => {
      this.fecharDrawer();
      depois?.();
    };
    if (!this.form.dirty || this.pendencia()) {
      fechar();
      return;
    }
    this.confirmationService.confirm({
      header: 'Descartar as alterações?',
      message: 'O NPC ainda não foi criado.',
      acceptLabel: 'Descartar',
      rejectLabel: 'Continuar editando',
      acceptButtonProps: { severity: 'danger' },
      rejectButtonProps: { severity: 'secondary', outlined: true },
      accept: fechar,
    });
  }

  fecharDrawer(): void {
    this.esquecerValores();
    this.drawerVisible.set(false);
  }

  selecionarTexto(evento: FocusEvent): void {
    (evento.target as HTMLInputElement).select();
  }

  faixa(atributo: AtributoConfig): string {
    return `mín. ${this.minimoDe(atributo)} · máx. ${atributo.valorMaximo ?? 999}`;
  }

  protected readonly foto = miniaturaDoAvatar;

  resumoNpc(npc: Ficha): string {
    return [npc.racaNome, npc.classeNome, `Nível ${npc.nivel}`].filter(Boolean).join(' · ');
  }

  salvar(): void {
    // Sem a configuração inteira o NPC nasceria zerado e, pior, Ativo
    if (this.isSaving() || this.carregandoConfig() || this.erroConfig() || this.buscandoValores()) return;

    const pendencia = this.pendencia();
    if (pendencia) {
      this.iniciarEnvio();
      const { fichaId, etapa } = pendencia;
      if (etapa === 'xp') this.gravarXp(fichaId, null);
      else if (etapa === 'renascimentos') this.gravarEtapa(fichaId);
      else if (etapa === 'atributos') this.gravarAtributos(fichaId);
      else if (etapa === 'gloria') this.gravarGloria(fichaId, true);
      else this.concluir(fichaId);
      return;
    }

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      document.getElementById('npc-nome')?.focus();
      return;
    }

    const jogoId = this.currentGameId();
    if (!jogoId || this.passouDoTotal()) return;

    const v = this.form.getRawValue();
    const dto: NpcCreateDto = {
      jogoId,
      nome: v['nome'].trim(),
      racaId: v['racaId'] ?? null,
      classeId: v['classeId'] ?? null,
      generoId: v['generoId'] ?? null,
      indoleId: v['indoleId'] ?? null,
      presencaId: v['presencaId'] ?? null,
      descricao: v['descricao']?.trim() || undefined,
      visivelGlobalmente: !!v['visivelGlobalmente'],
      tags: v['tags'] ?? [],
      semLimiteDePontos: this.semLimite(),
    };

    this.iniciarEnvio();
    this.fichaService
      .criarNpc(jogoId, dto, semToast())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (npc) => {
          this.npcs.update((lista) => [...lista, npc]);
          this.gravarXp(npc.id, npc.xp);
        },
        error: (erro) => this.falhou(erro),
      });
  }

  /** `xpAtual` nulo: nova tentativa, a ficha é relida para mandar só o que falta */
  private gravarXp(fichaId: number, xpAtual: number | null): void {
    const nivel = this.nivelEscolhido();
    if (!this.tabela() || nivel <= 1) {
      this.gravarEtapa(fichaId);
      return;
    }
    forkJoin({
      niveis: this.configApiService.listNiveis(this.currentGameId()!, semToast()),
      xp: xpAtual !== null ? of(xpAtual) : this.fichasApi.getFicha(fichaId, semToast()).pipe(map((f) => f.xp)),
    })
      .pipe(
        switchMap(({ niveis, xp }) => {
          const falta = (niveis.find((n) => n.nivel === nivel)?.xpNecessaria ?? 0) - xp;
          return falta > 0 ? this.fichasApi.concederXp(fichaId, falta, undefined, semToast()) : of(null);
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => this.gravarEtapa(fichaId),
        error: (erro) => this.falhou(erro, { fichaId, etapa: 'xp' }),
      });
  }

  private gravarEtapa(fichaId: number): void {
    const etapa = this.etapaEscolhida();
    if (!this.tabela() || (etapa.renascimentos === 0 && etapa.ascensoes === 0)) {
      this.gravarAtributos(fichaId);
      return;
    }
    this.fichasApi
      .anotarRenascimentos(fichaId, { ...etapa, passarPorCima: true })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.gravarAtributos(fichaId),
        error: (erro) => this.falhou(erro, { fichaId, etapa: 'renascimentos' }),
      });
  }

  /** Um lançamento por bônus, um de cada vez; `conferir` pula os que já chegaram */
  private gravarGloria(fichaId: number, conferir: boolean): void {
    const lancar = (this.comGloria() ? this.bonusConfigs() : [])
      .map((b) => ({ id: b.id, valor: Number(this.form.controls[`gloria_${b.id}`].value) || 0 }))
      .filter((g) => g.valor > 0);
    if (lancar.length === 0) {
      this.concluir(fichaId);
      return;
    }
    const jaTem = conferir
      ? this.fichasApi
          .listarAjustes(fichaId, semToast())
          .pipe(map((lista) => new Set(lista.filter((a) => a.nome === GLORIA_INICIAL).map((a) => a.alvoConfigId))))
      : of(new Set<number | null>());
    jaTem
      .pipe(
        switchMap((feitos) =>
          from(lancar.filter((g) => !feitos.has(g.id))).pipe(
            concatMap((g) =>
              this.fichasApi
                .criarAjuste(
                  fichaId,
                  {
                    alvo: 'BONUS',
                    alvoConfigId: g.id,
                    valor: g.valor,
                    nome: GLORIA_INICIAL,
                    categoria: 'GLORIA',
                    passarPorCima: true,
                  },
                  semToast(),
                )
                .pipe(tap(() => this.gloriaGravada.add(g.id))),
            ),
            toArray(),
          ),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => this.concluir(fichaId),
        error: (erro) => this.falhou(erro, { fichaId, etapa: 'gloria' }),
      });
  }

  private gravarAtributos(fichaId: number): void {
    const atributos = this.atributos().map((a) => ({
      atributoConfigId: a.id,
      base: this.form.controls[`atributo_${a.id}`].value ?? a.valorMinimo ?? 0,
    }));
    if (atributos.length === 0) {
      this.gravarGloria(fichaId, false);
      return;
    }
    this.fichasApi
      .atualizarAtributos(fichaId, atributos, semToast())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.gravarGloria(fichaId, false),
        error: (erro) => this.falhou(erro, { fichaId, etapa: 'atributos' }),
      });
  }

  /** O NPC nasce Ativo quando nada falta; sem algum dos cinco, fica em rascunho */
  private concluir(fichaId: number): void {
    const v = this.form.getRawValue();
    if (CAMPOS_PARA_CONCLUIR.some((campo) => v[campo] == null)) {
      this.terminar(fichaId);
      return;
    }
    this.fichasApi
      .completar(fichaId, semToast())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.terminar(fichaId),
        error: (erro) => this.falhou(erro, { fichaId, etapa: 'completar' }),
      });
  }

  private terminar(fichaId: number): void {
    const nome = this.form.getRawValue()['nome'].trim();
    const falta = this.faltaParaConcluir();
    this.isSaving.set(false);
    this.fecharDrawer();
    this.toastService.success(
      falta ? `${nome} criado. Ficará em rascunho: falta ${falta}.` : `${nome} criado.`,
    );
    this.verFicha(fichaId);
  }

  private iniciarEnvio(): void {
    this.erroSalvar.set(null);
    this.erroCampos.set({});
    this.isSaving.set(true);
    this.form.disable();
  }

  private falhou(erro: ErroApi, pendencia: Pendencia | null = null): void {
    this.isSaving.set(false);
    this.pendencia.set(pendencia);
    this.form.enable();
    if (pendencia) {
      this.atributosRecolhidos.set(false);
      // Os dados do NPC já foram gravados: só o que ainda vai ser enviado muda
      const { etapa } = pendencia;
      for (const [nome, controle] of Object.entries(this.form.controls)) {
        const atributo = nome.startsWith('atributo_') && etapa !== 'gloria';
        const gloria =
          nome.startsWith('gloria_') && etapa !== 'completar' && !this.gloriaGravada.has(Number(nome.slice(7)));
        if (!atributo && !gloria) controle.disable();
      }
    }
    this.mostrarErro(erro);
  }

  /** Cada erro aparece uma vez: no campo dele ou, sem campo, no alto do diálogo */
  private mostrarErro(erro: ErroApi): void {
    if (erro?.status === 401) {
      this.expirarSessao();
      return;
    }
    const mensagem =
      erro?.status === 0
        ? 'Sem conexão com o servidor. Verifique sua internet.'
        : (erro?.error?.message ?? 'Não foi possível salvar. Tente de novo.');
    const campos: Record<string, string> = {};
    for (const [campo, texto] of Object.entries(erro?.error?.errors ?? {})) {
      const nome = this.form.controls[campo] ? campo : `${campo}Id`;
      if (this.form.controls[nome]?.enabled) campos[nome] = texto;
    }
    const citado = /^Atributo '(.+?)'/.exec(mensagem)?.[1];
    const atributo = this.atributos().find((a) => a.nome === citado);
    if (atributo) campos[`atributo_${atributo.id}`] = mensagem;

    const primeiro = Object.keys(campos)[0];
    this.erroCampos.set(campos);
    const semCampo = Object.values(erro?.error?.errors ?? {}).join('; ');
    this.erroSalvar.set(primeiro ? null : semCampo || mensagem);
    if (!primeiro) return;
    if (primeiro.startsWith('atributo_')) this.atributosRecolhidos.set(false);
    if (['generoId', 'indoleId', 'presencaId', 'descricao'].includes(primeiro)) {
      this.detalhesRecolhidos.set(false);
    }
    this.rolarAte(primeiro);
  }

  /** Sem o interceptor, a sessão expirada é tratada aqui, do mesmo jeito que lá */
  private expirarSessao(): void {
    if (this.injector.get(AuthService).bloqueada?.()) return;
    this.injector.get(AuthService).expirarSessao(this.router.url);
    this.toastService.info('Sua sessão expirou. Faça login novamente.');
    this.router.navigate(['/login']);
  }

  private rolarAte(campo: string): void {
    const id = campo.startsWith('atributo_')
      ? campo.replace('atributo_', 'npc-attr-')
      : `npc-${campo.replace(/Id$/, '')}`;
    // Depois de a seção abrir
    setTimeout(() => document.getElementById(id)?.scrollIntoView?.({ block: 'center' }));
  }

  abrirCriado(): void {
    const pendencia = this.pendencia();
    if (!pendencia) return;
    this.fecharDrawer();
    this.verFicha(pendencia.fichaId);
  }

  confirmarExclusao(npc: Ficha): void {
    // Um segundo toque enquanto a lista vem abriria a pergunta duas vezes
    if (this.conferindoExclusao) return;
    this.conferindoExclusao = true;
    this.fichasApi
      .listCompanheiros(npc.jogoId, npc.id)
      .pipe(
        map((lista) => lista.map((c) => c.nome)),
        catchError(() => of(null)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((nomes) => {
        this.conferindoExclusao = false;
        this.perguntarExclusao(npc, perguntaComCompanheiros(npc.nome, nomes) ?? `Excluir o NPC "${npc.nome}"?`);
      });
  }

  private perguntarExclusao(npc: Ficha, message: string): void {
    this.confirmationService.confirm({
      header: 'Excluir NPC',
      message,
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Excluir',
      rejectLabel: 'Cancelar',
      acceptButtonProps: { severity: 'danger' },
      rejectButtonProps: { severity: 'secondary', outlined: true },
      accept: () => this.excluirNpc(npc),
    });
  }

  excluirNpc(npc: Ficha): void {
    this.fichaService
      .deleteFicha(npc.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.npcs.update((lista) => lista.filter((n) => n.id !== npc.id));
          this.bonus.manter(new Set(this.npcs().map((n) => n.id)));
          this.toastService.success(`NPC "${npc.nome}" excluído.`);
        },
        // A mensagem do servidor (409) já aparece pelo interceptor
        error: () => undefined,
      });
  }

  verFicha(fichaId: number): void {
    this.router.navigate(['/mestre/fichas', fichaId]);
  }

  continuar(fichaId: number): void {
    this.router.navigate(['/mestre/fichas', fichaId, 'edit']);
  }
}
