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
import { HttpContext } from '@angular/common/http';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { Observable, catchError, forkJoin, map, of } from 'rxjs';
import { ConfirmationService } from 'primeng/api';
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
import { Ficha, miniaturaDoAvatar } from '@core/models/ficha.model';
import { NpcDificuldadeConfig } from '@core/models/npc-dificuldade-config.model';
import { NpcCreateDto } from '@core/models/dtos/ficha.dto';
import { ClassePersonagem, Raca, GeneroConfig, IndoleConfig, PresencaConfig } from '@core/models/config.models';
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
  etapa: 'atributos' | 'completar';
}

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
    EfeitosEscolhaComponent,
  ],
  providers: [ConfirmationService, BonusNaLinhaService],
  styles: `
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
                </td>
                <td>
                  <div class="flex justify-content-end gap-2">
                    @if (npc.status === 'RASCUNHO') {
                      <p-button label="Continuar" icon="pi pi-pencil" [text]="true" (onClick)="continuar(npc.id)" />
                    }
                    <app-bonus-botao [ficha]="npc" [jogoId]="currentGameId()!" />
                    <p-button label="Ver ficha" icon="pi pi-eye" [text]="true" (onClick)="verFicha(npc.id)" />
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
            {{ p.etapa === 'atributos' ? 'os atributos não foram gravados.' : 'não foi concluído.' }}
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
          <div class="col-12 lg:col-5 flex flex-column gap-3">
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
                @if (dificuldadeSelecionada(); as d) {
                  <small class="text-color-secondary">Valores de {{ d.nome }}. Você pode mudar.</small>
                }
              </div>
            } @else if (!carregandoConfig() && !erroConfig()) {
              <small class="text-color-secondary">
                Nenhuma dificuldade cadastrada.
                <a href="/mestre/config/npc-dificuldades" (click)="irPara($event, '/mestre/config/npc-dificuldades')">Cadastrar dificuldades</a>
              </small>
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
              <p-fieldset
                [legend]="'Atributos · ' + resumoAtributos()"
                [toggleable]="true"
                [collapsed]="atributosRecolhidos()"
                (collapsedChange)="atributosRecolhidos.set($event)"
              >
                <div class="grid">
                  @for (atributo of atributos(); track atributo.id) {
                    <div class="col-12 flex align-items-center justify-content-between gap-2">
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
                        [min]="atributo.valorMinimo ?? 0"
                        [max]="atributo.valorMaximo ?? 999"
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
            } @else if (!carregandoConfig() && !erroConfig()) {
              <small class="text-color-secondary">
                Este jogo ainda não tem atributos.
                <a href="/mestre/config/atributos" (click)="irPara($event, '/mestre/config/atributos')">Cadastrar atributos</a>
              </small>
            }
          </div>
        </div>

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
            <p-button label="Criar NPC" icon="pi pi-check" [loading]="isSaving()" [disabled]="carregandoConfig() || erroConfig()" (onClick)="salvar()" />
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
  });

  /** `getRawValue`: campo desabilitado durante o envio continua valendo */
  private valores = toSignal(this.form.valueChanges.pipe(map(() => this.form.getRawValue())), {
    initialValue: this.form.getRawValue(),
  });

  racasOptions = computed(() => this.racas().map((r) => ({ label: r.nome, value: r.id })));
  /** As mesmas opções com o que cada uma dá, na tela e no leitor de tela */
  protected racasNaLista = computed(() => this.racas().map((r) => comLeitura(r, resumoDaRaca(r))));
  protected classesNaLista = computed(() => {
    const ids = new Set(this.classesOptions().map((o) => o.value));
    return this.classes()
      .filter((c) => ids.has(c.id))
      .map((c) => comLeitura(c, resumoDaClasse(c)));
  });

  /** Só as classes que a raça escolhida aceita; raça sem restrição aceita todas */
  classesOptions = computed(() => {
    const racaId = this.valores()['racaId'];
    const permitidas = this.racas().find((r) => r.id === racaId)?.classesPermitidas ?? [];
    const ids = new Set(permitidas.map((p) => p.classeId));
    return this.classes()
      .filter((c) => ids.size === 0 || ids.has(c.id))
      .map((c) => ({ label: c.nome, value: c.id }));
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

  motivoSemCriar = computed(() => {
    if (this.carregandoConfig()) return 'Aguarde as configurações do jogo carregarem.';
    if (this.erroConfig()) return 'Para criar, carregue as configurações com "Tentar novamente".';
    return null;
  });

  resumoAtributos = computed(() => {
    // Recolhido, só a legenda aparece: ela já traz a raça somada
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
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((config) => {
        for (const atributo of config.atributos) {
          this.form.addControl(`atributo_${atributo.id}`, new FormControl(atributo.valorMinimo ?? 0));
        }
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
    this.atributosRecolhidos.set(dificuldade !== null);

    for (const atributo of this.atributos()) {
      const doModelo = dificuldade?.valoresAtributo.find((v) => v.atributoId === atributo.id)?.valorBase;
      this.form.controls[`atributo_${atributo.id}`].setValue(doModelo ?? atributo.valorMinimo ?? 0);
    }
  }

  onRacaChange(): void {
    const opcoes = this.classesOptions();
    const atual = this.form.controls['classeId'].value;
    if (!opcoes.some((o) => o.value === atual)) {
      this.form.controls['classeId'].setValue(opcoes[0]?.value ?? null);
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
    this.form.reset(this.padroes(`NPC ${this.npcs().length + 1}`));
    this.onRacaChange();
    this.form.markAsPristine();
    this.form.markAsUntouched();
    this.drawerVisible.set(true);
  }

  private padroes(nome: string): Record<string, unknown> {
    const atributos = Object.fromEntries(
      this.atributos().map((a) => [`atributo_${a.id}`, a.valorMinimo ?? 0]),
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
      ...atributos,
    };
  }

  private preencherNaoTocados(): void {
    const padroes = this.padroes(this.form.controls['nome'].value);
    for (const [campo, valor] of Object.entries(padroes)) {
      const controle = this.form.controls[campo];
      if (!controle.dirty) controle.setValue(valor);
    }
    this.onRacaChange();
    this.reaplicarDificuldade();
  }

  /** Os valores do modelo entram sem marcar o campo, e os padrões acabaram de cobri-los */
  private reaplicarDificuldade(): void {
    const id = this.form.controls['dificuldadeId'].value;
    const dificuldade = this.dificuldades().find((d) => d.id === id) ?? null;
    this.dificuldadeSelecionada.set(dificuldade);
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
    this.drawerVisible.set(false);
  }

  selecionarTexto(evento: FocusEvent): void {
    (evento.target as HTMLInputElement).select();
  }

  faixa(atributo: AtributoConfig): string {
    return `mín. ${atributo.valorMinimo ?? 0} · máx. ${atributo.valorMaximo ?? 999}`;
  }

  protected readonly foto = miniaturaDoAvatar;

  resumoNpc(npc: Ficha): string {
    return [npc.racaNome, npc.classeNome, `Nível ${npc.nivel}`].filter(Boolean).join(' · ');
  }

  salvar(): void {
    // Sem a configuração inteira o NPC nasceria zerado e, pior, Ativo
    if (this.isSaving() || this.carregandoConfig() || this.erroConfig()) return;

    const pendencia = this.pendencia();
    if (pendencia) {
      this.iniciarEnvio();
      if (pendencia.etapa === 'atributos') this.gravarAtributos(pendencia.fichaId);
      else this.concluir(pendencia.fichaId);
      return;
    }

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      document.getElementById('npc-nome')?.focus();
      return;
    }

    const jogoId = this.currentGameId();
    if (!jogoId) return;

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
    };

    this.iniciarEnvio();
    this.fichaService
      .criarNpc(jogoId, dto, semToast())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (npc) => {
          this.npcs.update((lista) => [...lista, npc]);
          this.gravarAtributos(npc.id);
        },
        error: (erro) => this.falhou(erro),
      });
  }

  private gravarAtributos(fichaId: number): void {
    const atributos = this.atributos().map((a) => ({
      atributoConfigId: a.id,
      base: this.form.controls[`atributo_${a.id}`].value ?? a.valorMinimo ?? 0,
    }));
    if (atributos.length === 0) {
      this.concluir(fichaId);
      return;
    }
    this.fichasApi
      .atualizarAtributos(fichaId, atributos, semToast())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.concluir(fichaId),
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
      // Os dados do NPC já foram gravados: só os atributos ainda mudam
      for (const [nome, controle] of Object.entries(this.form.controls)) {
        if (!nome.startsWith('atributo_')) controle.disable();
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
