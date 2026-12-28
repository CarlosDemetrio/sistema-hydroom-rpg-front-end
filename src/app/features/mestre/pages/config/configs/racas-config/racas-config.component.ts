import { Component, ElementRef, ViewChild, computed, inject, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { AvisoNaoSalvoComponent } from '@shared/components/aviso-nao-salvo/aviso-nao-salvo.component';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { FormGroup, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { forkJoin, tap } from 'rxjs';
import { ConfirmationService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { Dialog, DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SkeletonModule } from 'primeng/skeleton';
import { SelectModule } from 'primeng/select';
import { TabsModule } from 'primeng/tabs';
import { TextareaModule } from 'primeng/textarea';
import { AutoCompleteModule } from 'primeng/autocomplete';
import { RacaAparencia } from '@core/models/aparencia.model';
import { ImagemCadastro } from '@core/models/imagem-cadastro.model';
import { CampoImagemComponent } from '@shared/components/campo-imagem/campo-imagem.component';

import { BaseConfigComponent } from '@shared/components/base-config/base-config.component';
import {
  BaseConfigTableComponent,
  ConfigTableColumn,
} from '@shared/components/base-config/base-config-table.component';
import {
  Raca,
  AtributoConfig,
  ClassePersonagem,
  RacaPontosConfig,
  RacaVantagemPreDefinida,
  VantagemConfig,
} from '@core/models';
import { RacaConfigService } from '@core/services/business/config';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { AjudaComponent } from '@shared/ajuda/ajuda.component';
import { Aba, comSinal, Pendencia, faltaNasAbas, avisoAoFechar, resumir } from '../classes-config/resumo-config';
import { ClasseEquipInicialComponent } from '../classes-config/classe-equipamento-inicial/classe-equip-inicial.component';
import { uniqueNameValidator } from '@shared/validators/config-validators';
import { Ganho, TipoDeGanho, ganhoDePontos } from '../classes-config/por-nivel/por-nivel';
import { MudarGanho, OpcaoDeGanho, PontosDeGanho, PorGanho, PorNivelComponent } from '../classes-config/por-nivel/por-nivel.component';
import { ListaDeValoresComponent, LinhaDeValor } from '../classes-config/sempre/lista-de-valores.component';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { classeServe } from '@core/calculo/classe-da-raca';
import { DinheiroInicialComponent } from '../dinheiro-inicial/dinheiro-inicial.component';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';
import { AlturaEmCmDirective } from '@shared/altura/altura-em-cm.directive';

const SEM_APARENCIA: RacaAparencia = {
  alturaMin: null,
  alturaMax: null,
  idadeMin: null,
  idadeMax: null,
  pesoMin: null,
  pesoMax: null,
  coresOlhos: [],
  coresCabelo: [],
  coresPele: [],
};

const aparenciaDe = (raca: Raca | null | undefined): RacaAparencia => ({
  alturaMin: raca?.alturaMin ?? null,
  alturaMax: raca?.alturaMax ?? null,
  idadeMin: raca?.idadeMin ?? null,
  idadeMax: raca?.idadeMax ?? null,
  pesoMin: raca?.pesoMin ?? null,
  pesoMax: raca?.pesoMax ?? null,
  coresOlhos: raca?.coresOlhos ?? [],
  coresCabelo: raca?.coresCabelo ?? [],
  coresPele: raca?.coresPele ?? [],
});

type LimiteRaca = 'alturaMin' | 'alturaMax' | 'idadeMin' | 'idadeMax' | 'pesoMin' | 'pesoMax';

const FAIXAS: { rotulo: string; limites: [string, string]; campos: [LimiteRaca, LimiteRaca]; sufixo: string; casas: number; fixas: number; max: number }[] = [
  { rotulo: 'Altura', limites: ['mínima', 'máxima'], campos: ['alturaMin', 'alturaMax'], sufixo: ' m', casas: 2, fixas: 2, max: 20 },
  { rotulo: 'Idade', limites: ['mínima', 'máxima'], campos: ['idadeMin', 'idadeMax'], sufixo: ' anos', casas: 0, fixas: 0, max: 100000 },
  { rotulo: 'Peso', limites: ['mínimo', 'máximo'], campos: ['pesoMin', 'pesoMax'], sufixo: ' kg', casas: 2, fixas: 0, max: 999.99 },
];

const CORES_DA_RACA = [
  { campo: 'coresOlhos', rotulo: 'Cores dos olhos' },
  { campo: 'coresCabelo', rotulo: 'Cores do cabelo' },
  { campo: 'coresPele', rotulo: 'Cores da pele' },
] as const;
import { DetalheGavetaComponent } from '@shared/components/detalhe/detalhe-gaveta.component';

@Component({
  selector: 'app-racas-config',
  standalone: true,
  imports: [
    VOLTAR_FECHA,
    AvisoNaoSalvoComponent,
    DetalheGavetaComponent,
    AlturaEmCmDirective,
    DinheiroInicialComponent,
    ClasseEquipInicialComponent,
    FormsModule,
    ReactiveFormsModule,
    ButtonModule,
    ConfirmDialogModule,
    DialogModule,
    InputNumberModule,
    InputTextModule,
    MessageModule,
    RouterLink,
    SelectModule,
    SkeletonModule,
    TabsModule,
    NgTemplateOutlet,
    ListaDeValoresComponent,
    AjudaComponent,
    TextareaModule,
    BaseConfigTableComponent,
    PorNivelComponent,
    AutoCompleteModule,
    CampoImagemComponent,
  ],
  providers: [ConfirmationService],
  // Alvo de toque: os botões - e + saem com 40px
  styles: `
    :host ::ng-deep .rodape-form .p-button {
      min-height: 44px;
    }

    /* O diálogo vai para o body: :host não o alcança */
    ::ng-deep .abas-cadastro .p-tab {
      min-height: 44px;
    }

    /* As quatro abas cabem na largura do celular */
    @media (max-width: 767.98px) {
      ::ng-deep .abas-cadastro .p-tab {
        padding-inline: 0.5rem;
      }
    }

    :host ::ng-deep .p-inputnumber-horizontal .p-inputnumber-button {
      flex: 0 0 44px;
      width: 44px;
      min-height: 44px;
    }

    /* O número encolhe no lugar dos botões, sem rolagem lateral */
    :host ::ng-deep .p-inputnumber-horizontal .p-inputnumber-input {
      flex: 1 1 0;
      width: 0;
      min-width: 0;
    }

    :host ::ng-deep .aparencia-raca .p-inputtext,
    :host ::ng-deep .aparencia-raca .p-autocomplete-input-multiple {
      min-height: 44px;
      font-size: 16px;
    }

    /* Campo em que se digita não leva setas; a altura é a do toque */
    :host ::ng-deep .p-inputnumber-input {
      min-height: 44px;
    }
  `,
  template: `

      @if (!hasGame()) {
        <p-message severity="warn" styleClass="mb-3 w-full">
          Selecione um jogo no cabeçalho para gerenciar Raças.
        </p-message>
      }
      <div class="flex align-items-start">
      <app-base-config-table
        [comDetalhe]="true"
        [abertoId]="detalheId()"
        (onDetalhe)="abrirDetalhe($event)"
        [titulo]="'Raças'"
        [ajuda]="'config.raca.tela'"
        [subtitulo]="'Configure as raças de personagem (Humano, Elfo, Anão, etc.)'"
        [labelNovo]="'Nova Raça'"
        [items]="racasComInfo()"
        [loading]="loading()"
        [columns]="columns"
        [canReorder]="true"
        [rowsPerPage]="10"
        (onCreate)="openDrawer()"
        (onEdit)="openDrawer($event)"
        (onDelete)="confirmDelete($event.id!)"
        (onReorder)="handleReorder($event)"
        (onSearch)="searchQuery.set($event)"
      />

      <app-detalhe-gaveta
        [editando]="drawerVisible()"
        tipo="raca"
        [jogoId]="currentGameId()"
        [linhas]="detalheAberto()?.linhas ?? []"
        [itens]="items()"
        [indice]="detalheAberto()?.indice ?? null"
        [podeEditar]="true"
        (indiceMudou)="irNoDetalhe($event)"
        (editar)="openDrawer($event)"
        (fechou)="fecharDetalhe()"
      />
      </div>


    <!-- DIALOG -->
    <p-dialog
      #dialogo
      [visible]="drawerVisible()"
      (visibleChange)="onDrawerVisibleChange($event, dialogo)"
      [header]="titulo()"
      [modal]="true"
      [draggable]="false"
      [resizable]="false"
      [style]="{ width: '56rem', maxWidth: '95vw' }"
    >
      <ng-template #dados>
        <form [formGroup]="form" (ngSubmit)="save()">
          <div class="flex flex-column gap-4">
            <div class="flex flex-column gap-2">
              <label for="nome" class="font-semibold">
                Nome <span class="text-red-500">*</span>
              </label>
              <input pInputText id="nome" formControlName="nome" placeholder="Ex: Humano"
                [invalid]="form.get('nome')?.invalid && form.get('nome')?.touched" />
              @if (form.get('nome')?.invalid && form.get('nome')?.touched) {
                <small class="text-red-500">
                  @if (form.get('nome')?.errors?.['required']) { Campo obrigatório }
                  @if (form.get('nome')?.errors?.['minlength']) { Mínimo de 2 caracteres }
                  @if (form.get('nome')?.errors?.['uniqueName']) { Este nome já está em uso }
                </small>
              }
            </div>

            <div class="flex flex-column gap-2">
              <label for="descricao" class="font-semibold">Descrição</label>
              <!-- Só com a aba à vista: escondido, o campo mede a altura como zero -->
              @if (!editMode() || aba() === 'nome') {
                <textarea pTextarea id="descricao" formControlName="descricao" [rows]="4" maxlength="2000"
                  placeholder="Descreva a raça, sua origem e características..." [autoResize]="true"></textarea>
              }
            </div>

            <div class="flex flex-column gap-2">
              <div class="flex align-items-center gap-1">
                <label for="ordemExibicao" class="font-semibold">Ordem de exibição</label>
                <app-ajuda chave="config.ordemExibicao" />
              </div>
              <p-inputnumber inputId="ordemExibicao" formControlName="ordemExibicao"
                [maxFractionDigits]="0" [min]="1" />
            </div>
          </div>
          <!-- Enter no teclado salva: os botões visíveis ficam no rodapé -->
          <button type="submit" hidden></button>
        </form>
      </ng-template>

      @if (!editMode()) {
        <ng-container *ngTemplateOutlet="dados" />
      } @else {
        <!-- As abas ficam montadas: o que foi digitado numa não some na outra -->
        <p-tabs class="abas-cadastro" [value]="aba()" (valueChange)="irParaAba($event)">
          <p-tablist>
            <p-tab value="nivel">Por nível</p-tab>
            <p-tab value="sempre">Sempre</p-tab>
            <p-tab value="comeca">Começa com</p-tab>
            <p-tab value="nome">{{ tela.celular() ? 'Nome' : 'Nome e descrição' }}</p-tab>
          </p-tablist>
          <p-tabpanels>
            <p-tabpanel value="nivel">
              <div class="flex flex-column gap-3">
                <small class="font-semibold">{{ jaFicaSalvo }}</small>
                @if (todasVantagens().length === 0) {
                  <p-message severity="warn">
                    <span>
                      Este jogo ainda não tem vantagens.
                      <a routerLink="/mestre/config/vantagens" class="font-semibold" style="color: var(--p-primary-color)">Cadastrar vantagens</a>
                    </span>
                  </p-message>
                }
                @if (drawerVisible()) {
                <app-por-nivel [ajudas]="ajudasDoNivel()" (irPara)="irParaCadastro($event)" [ganhos]="ganhos()" [tipos]="tiposDeGanho()" [opcoes]="opcoesDeGanho()"
                  vazio="Esta raça ainda não dá nada por nível."
                  [carregando]="loadingPontosConfig() || loadingVantagens()" [erro]="erroDoNivel()"
                  [gravando]="gravandoNivel()" (por)="por($event)" (mudar)="mudar($event)" (tirar)="tirar($event)"
                  (abrir)="abrirNoDetalhe($event)" (tentarNovamente)="recarregarNivel()" />
                }
              </div>
            </p-tabpanel>

            <p-tabpanel value="sempre">
              <div class="flex flex-column gap-4">
                <small class="font-semibold">{{ jaFicaSalvo }}</small>
                <small class="text-color-secondary">Mudar, adicionar ou tirar aqui recalcula as fichas desta raça.</small>
                <section class="flex flex-column gap-2">
                  <div class="flex align-items-center gap-1">
                    <h3 class="text-base font-semibold m-0">Atributos</h3>
                    <app-ajuda chave="config.raca.bonusAtributo" />
                  </div>
                  <small class="text-color-secondary">Valores positivos = bônus. Negativos = penalidade.</small>
                  @if (todosAtributos().length === 0) {
                    <p-message severity="warn">
                      <span>
                        Este jogo ainda não tem atributos.
                        <a routerLink="/mestre/config/atributos" class="font-semibold" style="color: var(--p-primary-color)">Cadastrar atributos</a>
                      </span>
                    </p-message>
                  }
                  @if (drawerVisible()) {
                  <app-lista-de-valores #listaAtributos chave="atributo" [linhas]="linhasDeAtributo()"
                    [opcoes]="atributosDisponiveis()" [escolha]="selectedAtributoId()" [valor]="bonusValor()"
                    rotulo="Atributo" rotuloValor="Valor" botao="Adicionar atributo"
                    vazio="Nenhum bônus configurado. A raça não altera atributos."
                    [semOpcoes]="todosAtributos().length ? 'Todos os atributos do jogo já estão nesta raça.' : ''"
                    (escolhaMudou)="selectedAtributoId.set($event)" (valorMudou)="bonusValor.set($event!)"
                    (adicionar)="addRacaBonus()" (mudarValor)="mudarBonusAtributo($event)" (tirar)="removeRacaBonus($event)"
                    (desistiu)="selectedAtributoId.set(null); bonusValor.set(1)" />
                  }
                </section>

                <section class="flex flex-column gap-2">
                  <div class="flex align-items-center gap-1">
                    <h3 class="text-base font-semibold m-0">Classes permitidas</h3>
                    <app-ajuda chave="config.raca.classesPermitidas" />
                  </div>
                  @if (classesDeVerdade(); as frase) {
                    <small class="text-color-secondary" data-classes-de-verdade>{{ frase }}</small>
                  }

                  @for (cp of selectedRaca()?.classesPermitidas ?? []; track cp.id) {
                    <div class="flex justify-content-between align-items-center gap-2 p-3 surface-100 border-round">
                      <span class="font-semibold">{{ cp.classeNome }}</span>
                      <p-button icon="pi pi-trash" [rounded]="true" [text]="true" severity="danger"
                        [ariaLabel]="'Remover ' + cp.classeNome" (onClick)="removeRacaClasse(cp.id)" />
                    </div>
                  } @empty {
                    <div class="text-center p-3 text-color-secondary surface-50 border-round">Sem lista própria: a raça não limita as classes.</div>
                  }

                  @if (todasClasses().length === 0) {
                    <p-message severity="warn">
                      <span>
                        Este jogo ainda não tem classes.
                        <a routerLink="/mestre/config/classes" class="font-semibold" style="color: var(--p-primary-color)">Cadastrar classes</a>
                      </span>
                    </p-message>
                  } @else if (classesDisponiveis().length === 0) {
                    <small class="text-color-secondary">Todas as classes do jogo já estão na lista.</small>
                  }

                  <div class="grid m-0">
                    <div class="col-12 md:col-9 flex flex-column gap-1 px-0 md:pr-2">
                      <label for="classe-id" class="text-sm font-semibold">Classe</label>
                      <p-select inputId="classe-id" [options]="classesDisponiveis()" [(ngModel)]="selectedClasseId"
                        optionLabel="nome" optionValue="id" placeholder="Selecione uma classe..."
                        appendTo="body" class="w-full" emptyMessage="Nenhuma classe disponível" />
                    </div>
                    <div class="col-12 md:col-3 flex align-items-end px-0">
                      <p-button icon="pi pi-plus" label="Adicionar" styleClass="w-full" class="w-full"
                        [disabled]="!selectedClasseId()" (onClick)="addRacaClasse()" />
                    </div>
                  </div>
                </section>
              </div>
            </p-tabpanel>

            <p-tabpanel value="comeca">
              <div class="flex flex-column gap-4">
                <small class="font-semibold">{{ jaFicaSalvo }}</small>
                @if (drawerVisible() && selectedRaca(); as raca) {
                  <app-classe-equip-inicial dono="raca" [donoId]="raca.id" [jogoId]="raca.jogoId" />
                  <app-dinheiro-inicial dono="raca" [donoId]="raca.id" [jogoId]="raca.jogoId" />
                }
              </div>
            </p-tabpanel>

            <p-tabpanel value="nome">
              <div class="flex flex-column gap-4">
                <ng-container *ngTemplateOutlet="dados" />
                <!-- Fechar não destrói o conteúdo do diálogo: é este @if que solta o campo -->
                @if (drawerVisible() && selectedRaca(); as raca) {
                  <app-campo-imagem cadastro="racas" [idDoCadastro]="raca.id" [nome]="nomeSalvo(raca)"
                    [imagem]="raca.imagem" (mudou)="aoMudarImagem(raca.id, $event)" [entregarDepois]="imagemChegou" />
                }
              <div class="flex flex-column gap-3 aparencia-raca">
                <div class="flex align-items-center gap-1">
                  <div class="text-xl font-semibold">Aparência</div>
                  <app-ajuda chave="config.raca.aparencia" />
                </div>
                <small class="text-color-secondary">Vazio = o jogador escreve o que quiser.</small>

                <div class="grid m-0">
                  @for (faixa of faixas; track faixa.rotulo) {
                    @for (campo of faixa.campos; track campo; let i = $index) {
                      <div class="col-6 flex flex-column gap-1">
                        <label [for]="'raca-' + campo" class="text-sm font-semibold">
                          {{ faixa.rotulo }} {{ faixa.limites[i] }}
                        </label>
                        <p-inputnumber [inputId]="'raca-' + campo" locale="pt-BR" [suffix]="faixa.sufixo"
                          [useGrouping]="false" [appAlturaEmCm]="campo.startsWith('altura')"
                          [minFractionDigits]="faixa.fixas" [maxFractionDigits]="faixa.casas"
                          [min]="0" [max]="faixa.max" [fluid]="true"
                          [ngModel]="limite(campo)" (ngModelChange)="mudarLimite(campo, $event)" />
                        @if (errosAparencia()[campo]) {
                          <small class="text-red-500">{{ errosAparencia()[campo] }}</small>
                        }
                      </div>
                    }
                  }
                  @for (cor of coresDaRaca; track cor.campo) {
                    <div class="col-12 flex flex-column gap-1">
                      <label [for]="'raca-' + cor.campo" class="text-sm font-semibold">{{ cor.rotulo }}</label>
                      <p-autocomplete [inputId]="'raca-' + cor.campo" [multiple]="true" [typeahead]="false"
                        [addOnBlur]="true" [addOnTab]="true" separator="," [fluid]="true"
                        placeholder="Escreva a cor e tecle Enter"
                        [ngModel]="aparencia()[cor.campo]" (ngModelChange)="mudarCores(cor.campo, $event)" />
                      @if (errosAparencia()[cor.campo]) {
                        <small class="text-red-500">{{ errosAparencia()[cor.campo] }}</small>
                      }
                    </div>
                  }
                </div>

                <div class="flex justify-content-end">
                  <p-button label="Salvar aparência" icon="pi pi-check" [style]="{ minHeight: '44px' }"
                    [loading]="salvandoAparencia()" [disabled]="!aparenciaMudou()" (onClick)="salvarAparencia()" />
                </div>
              </div>
              </div>
            </p-tabpanel>
          </p-tabpanels>
        </p-tabs>
      }

      <ng-template #footer>
        <div class="flex flex-column gap-2 w-full">
          <app-aviso-nao-salvo />
          <!-- No celular, em coluna: Salvar, Salvar e criar outro, Cancelar -->
          <div class="rodape-form flex flex-column-reverse sm:flex-row justify-content-end gap-2 w-full">
            <p-button [label]="editMode() ? 'Fechar' : 'Cancelar'" severity="secondary" [outlined]="true" styleClass="w-full"
              (onClick)="pedirFechar()" />
            @if (!editMode()) {
              <p-button label="Salvar e criar outro" severity="secondary" styleClass="w-full"
                [disabled]="loading()" (onClick)="save(true)" />
              <p-button label="Criar Raça" icon="pi pi-check" styleClass="w-full" [loading]="loading()" (onClick)="save()" />
            } @else if (aba() === 'nome') {
              <p-button label="Salvar nome e descrição" icon="pi pi-check" styleClass="w-full" [loading]="loading()"
                (onClick)="save()" />
            }
          </div>
        </div>
      </ng-template>
    </p-dialog>

    @if (drawerVisible() && noDetalhe(); as d) {
      <app-detalhe-gaveta [sobreposta]="true" tipo="vantagem" [jogoId]="currentGameId()" [linhas]="d.linhas"
        [itens]="d.linhas" [indice]="d.aberto ? 0 : null" [podeEditar]="true"
        (editar)="editarNoCadastro()" [antesDeIr]="antesDeSairDoDetalhe"
        (fechou)="fecharNoDetalhe()" />
    }

    <p-confirmDialog />
  `,
})
export class RacasConfigComponent extends BaseConfigComponent<
  Raca,
  RacaConfigService
> {
  protected service = inject(RacaConfigService);
  private confirmationService = inject(ConfirmationService);
  private configApi = inject(ConfigApiService);
  private partes = inject(PartesJogoService);
  protected comAptidoes = computed(() => this.partes.ligada('APTIDOES', this.currentGameId()));
  private host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected drawerVisible = signal(false);
  /** Muda a cada abrir e fechar: identifica o diálogo de onde saiu um envio */
  private abertura = 0;
  @ViewChild(DinheiroInicialComponent) private dinheiroInicial?: DinheiroInicialComponent;
  @ViewChild(PorNivelComponent) private porNivelFilho?: PorNivelComponent;
  @ViewChild('listaAtributos') private listaAtributos?: ListaDeValoresComponent;
  protected readonly tela = inject(TelaCelular);
  private router = inject(Router);
  protected loading = signal(false);
  protected searchQuery = signal('');
  protected aba = signal<Aba>('nivel');
  protected readonly jaFicaSalvo = 'O que você põe, muda ou tira aqui já fica salvo.';
  /** Vantagem aberta pelo nome, na aba Por nível */
  protected noDetalhe = signal<{ linhas: unknown[]; aberto: boolean } | null>(null);
  protected gravandoNivel = signal(false);
  protected selectedRaca = signal<Raca | null>(null);

  // Sub-recursos — Bônus em Atributos e Classes Permitidas
  protected todosAtributos = signal<AtributoConfig[]>([]);
  protected todasClasses = signal<ClassePersonagem[]>([]);
  protected selectedAtributoId = signal<number | null>(null);
  protected selectedClasseId = signal<number | null>(null);
  protected bonusValor = signal(1);

  // Sub-recursos — Pontos por Nível
  protected pontosConfig = signal<RacaPontosConfig[]>([]);
  protected loadingPontosConfig = signal(false);

  // Sub-recursos — Vantagens Pré-definidas
  protected vantagensPreDefinidas = signal<RacaVantagemPreDefinida[]>([]);
  protected loadingVantagens = signal(false);
  protected todasVantagens = signal<VantagemConfig[]>([]);
  protected erroPontos = signal(false);
  protected erroVantagens = signal(false);

  // Sub-recurso — Aparência: o que está no formulário (o salvo é o da raça aberta)
  protected aparencia = signal<RacaAparencia>(SEM_APARENCIA);
  protected errosAparencia = signal<Record<string, string>>({});
  protected salvandoAparencia = signal(false);
  protected readonly faixas = FAIXAS;
  protected readonly coresDaRaca = CORES_DA_RACA;

  protected aparenciaMudou = computed(
    () => JSON.stringify(this.aparencia()) !== JSON.stringify(aparenciaDe(this.selectedRaca())),
  );

  /** A altura é guardada em centímetros e digitada em metros */
  protected limite(campo: LimiteRaca): number | null {
    const valor = this.aparencia()[campo];
    return valor !== null && campo.startsWith('altura') ? valor / 100 : valor;
  }

  protected mudarLimite(campo: LimiteRaca, valor: number | null): void {
    const gravado = valor !== null && campo.startsWith('altura') ? Math.round(valor * 100) : valor;
    this.aparencia.update((a) => ({ ...a, [campo]: gravado }));
    this.limparErroDaFaixa(campo);
  }

  /** O que o servidor recusou na faixa some quando mínimo e máximo voltam a combinar */
  private limparErroDaFaixa(campo: LimiteRaca): void {
    const par = [campo.replace(/Max$/, 'Min'), campo.replace(/Min$/, 'Max')] as LimiteRaca[];
    const [minimo, maximo] = par.map((c) => this.aparencia()[c]);
    if (minimo !== null && maximo !== null && minimo > maximo) return;
    this.errosAparencia.update((erros) =>
      Object.fromEntries(Object.entries(erros).filter(([c]) => !(par as string[]).includes(c))),
    );
  }

  protected mudarCores(campo: (typeof CORES_DA_RACA)[number]['campo'], cores: string[] | null): void {
    this.aparencia.update((a) => ({ ...a, [campo]: cores ?? [] }));
  }

  protected salvarAparencia(): void {
    const racaId = this.selectedRaca()?.id;
    if (!racaId) return;
    const aindaAqui = this.guardaDoEnvio();
    const nome = this.selectedRaca()!.nome;
    const enviada = this.aparencia();
    this.salvandoAparencia.set(true);
    this.errosAparencia.set({});
    this.configApi.salvarAparenciaRaca(racaId, enviada)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (raca) => {
          this.items.update((itens) => itens.map((i) => (i.id === raca.id ? raca : i)));
          this.avisarSecao('Aparência salva', nome, aindaAqui);
          // Outro diálogo aberto: o que está nele não é desta resposta
          if (!aindaAqui()) return;
          this.salvandoAparencia.set(false);
          this.selectedRaca.set(raca);
          // Digitado enquanto gravava continua na tela
          if (this.aparencia() === enviada) this.aparencia.set(aparenciaDe(raca));
        },
        error: (erro: { error?: { errors?: Record<string, string> } }) => {
          if (!aindaAqui()) return;
          this.salvandoAparencia.set(false);
          this.errosAparencia.set(erro?.error?.errors ?? {});
        },
      });
  }

  readonly columns: ConfigTableColumn[] = [
    { field: 'ordemExibicao',  header: 'Ordem',   width: '5rem' },
    { field: 'nome',           header: 'Nome' },
    { field: 'resumo',         header: 'Resumo' },
  ];

  protected filteredItems = computed(() => {
    const q = this.searchQuery().toLowerCase().trim();
    if (!q) return this.items();
    return this.items().filter(
      (r) =>
        r.nome?.toLowerCase().includes(q) ||
        (r.descricao ?? '').toLowerCase().includes(q),
    );
  });

  protected racasComInfo = computed(() =>
    this.filteredItems().map((r) => ({
      ...r,
      resumo: [
        resumir(
          // Ordem fixa, como nas etiquetas do NPC: o servidor não garante nenhuma
          [...(r.bonusAtributos ?? [])]
            .sort((a, b) => b.bonus - a.bonus || (a.atributoNome ?? '').localeCompare(b.atributoNome ?? '', 'pt-BR'))
            .map((b) => `${comSinal(b.bonus)} ${b.atributoNome || '(excluído)'}`),
        ),
        this.quantasClasses(r),
      ].filter(Boolean).join(' · '),
    }))
  );

  /** As que a criação de personagem oferece a um jogador desta raça */
  private oferecidas(raca: Raca): ClassePersonagem[] {
    return this.todasClasses().filter((c) => !c.insolita && classeServe(c, raca));
  }

  private quantasClasses(raca: Raca): string {
    // Sem as classes carregadas, só se sabe o que a raça diz
    const total = this.todasClasses().length
      ? this.oferecidas(raca).length
      : raca.classesPermitidas?.length ?? 0;
    const todas = this.todasClasses().length ? total === this.todasClasses().length : !total;
    return todas ? 'todas as classes' : `${total} ${total === 1 ? 'classe' : 'classes'}`;
  }

  protected classesDeVerdade = computed(() => {
    const raca = this.selectedRaca();
    if (!raca || !this.todasClasses().length) return '';
    const servem = this.oferecidas(raca);
    const soMestre = this.todasClasses().filter((c) => c.insolita && classeServe(c, raca));
    return [
      `Hoje o jogador desta raça pode escolher ${servem.length} de ${this.todasClasses().length} classes`
        + (servem.length ? `: ${servem.map((c) => c.nome).join(', ')}.` : '.'),
      soMestre.length ? `Só o Mestre concede: ${soMestre.map((c) => c.nome).join(', ')}.` : '',
    ].filter(Boolean).join(' ');
  });

  protected ganhos = computed((): Ganho[] => [
    ...[...this.vantagensPreDefinidas()]
      .sort((a, b) => a.vantagemConfigNome.localeCompare(b.vantagemConfigNome))
      .map((v) => ({ tipo: 'VANTAGEM' as const, id: v.id, nivel: v.nivel, nome: v.vantagemConfigNome, apoio: 'Vantagem' })),
    ...this.pontosConfig().map(ganhoDePontos),
  ]);

  protected tiposDeGanho = computed((): TipoDeGanho[] => [
    ...(!this.loadingVantagens() && !this.erroVantagens() ? ['VANTAGEM' as const] : []),
    ...(!this.loadingPontosConfig() && !this.erroPontos() ? ['PONTOS' as const] : []),
  ]);

  protected opcoesDeGanho = computed((): Partial<Record<TipoDeGanho, OpcaoDeGanho[]>> => ({
    VANTAGEM: this.todasVantagens().map((v) => ({ id: v.id, nome: v.nome, titulo: v.tipoVantagem === 'TITULO' })),
  }));

  protected erroDoNivel = computed(() => [
    this.erroVantagens() ? 'Não foi possível carregar as vantagens pré-definidas.' : '',
    this.erroPontos() ? 'Não foi possível carregar os pontos por nível.' : '',
  ].filter(Boolean).join(' ') || null);

  protected linhasDeAtributo = computed((): LinhaDeValor[] => (this.selectedRaca()?.bonusAtributos ?? [])
    .map((b) => ({ id: b.id, nome: b.atributoNome, valor: b.bonus, apoio: b.bonus < 0 ? '(penalidade)' : null })));

  protected atributosDisponiveis = computed(() => {
    const ja = new Set((this.selectedRaca()?.bonusAtributos ?? []).map((b) => b.atributoId));
    return this.todosAtributos().filter((a) => !ja.has(a.id));
  });

  protected classesDisponiveis = computed(() => {
    const ja = new Set((this.selectedRaca()?.classesPermitidas ?? []).map((c) => c.classeId));
    return this.todasClasses().filter((c) => !ja.has(c.id));
  });

  /** O que foi escolhido ou digitado numa aba e ainda não entrou */
  private pendencias(): Pendencia[] {
    const nome: Pendencia | false = !!this.form?.dirty
      && { aba: 'nome', nome: 'Nome e descrição', botao: 'Salvar nome e descrição' };
    if (!this.editMode()) return [nome].filter((p): p is Pendencia => !!p);
    const mudou = (valor: number | null, inicial: number) => valor != null && valor !== inicial;
    const itens: (Pendencia | false | undefined)[] = [
      (this.selectedAtributoId() !== null || mudou(this.bonusValor(), 1) || this.listaAtributos?.temPendencia()) &&
        { aba: 'sempre', nome: 'Atributos' },
      this.selectedClasseId() !== null && { aba: 'sempre', nome: 'Classes permitidas' },
      this.porNivelFilho?.temPendencia() && { aba: 'nivel', nome: 'Por nível' },
      this.dinheiroInicial?.temPendencia() && { aba: 'comeca', nome: 'Dinheiro inicial', botao: 'Salvar dinheiro inicial' },
      nome,
      this.aparenciaMudou() && { aba: 'nome', nome: 'Aparência', botao: 'Salvar aparência' },
    ];
    return itens.filter((p): p is Pendencia => !!p);
  }

  protected getEntityName(): string { return 'Raça'; }
  protected getEntityNamePlural(): string { return 'Raças'; }

  protected buildForm(): FormGroup {
    return this.fb.group({
      nome:          ['', [Validators.required, Validators.minLength(2), Validators.maxLength(50)]],
      descricao:     ['', [Validators.maxLength(2000)]],
      ordemExibicao: [null, [Validators.min(1)]],
    });
  }

  protected override dadosDeApoio(jogoId: number) {
    return forkJoin({
      atributos: this.configApi.listAtributos(jogoId),
      classes: this.configApi.listClasses(jogoId),
      vantagens: this.configApi.listVantagens(jogoId),
    }).pipe(
      tap((apoio) => {
        this.todosAtributos.set(apoio.atributos);
        this.todasClasses.set(apoio.classes);
        this.todasVantagens.set(apoio.vantagens);
      }),
    );
  }

  protected override limparDadosDeApoio(): void {
    this.todosAtributos.set([]);
    this.todasClasses.set([]);
    this.todasVantagens.set([]);
  }

  /**
   * Guarda de todo pedido do diálogo, chamado no envio: a função devolvida diz,
   * na resposta, se ainda é a mesma abertura e o mesmo jogo
   */
  /** O nome salvo, não o que está sendo digitado */
  protected titulo(): string {
    if (!this.editMode()) return 'Nova Raça';
    const salvo = this.items().find((i) => i.id === this.currentEditId()) ?? this.selectedRaca();
    return salvo?.nome ?? '';
  }

  protected ajudasDoNivel() {
    return {
      PONTOS: { chave: 'config.raca.pontos' as const, valores: { aptidao: this.comAptidoes() ? null : ' ' } },
      VANTAGEM: { chave: 'config.raca.vantagens' as const },
    };
  }

  protected irParaCadastro(cadastro: string): void {
    this.pedirFechar(() => void this.router.navigate(['/mestre/config', cadastro]));
  }

  private guardaDoEnvio(): () => boolean {
    const abertura = this.abertura;
    const jogoId = this.currentGameId();
    return () => abertura === this.abertura && jogoId === this.currentGameId();
  }

  /** Aviso de seção: se o diálogo já é outro, diz de qual registro foi */
  private avisarSecao(mensagem: string, registro: string, aindaAqui: () => boolean): void {
    this.toastService.success(aindaAqui() ? mensagem : `${mensagem.replace(/\.$/, '')} (${registro})`, 'Sucesso');
  }

  openDrawer(linha?: Raca): void {
    const item = linha && (this.items().find((i) => i.id === linha.id) ?? linha);
    this.openDialog(item);
    this.selectedRaca.set(item ?? null);
    this.abertura++;
    this.aba.set('nivel');
    this.drawerVisible.set(true);
    this.limparSubRecursos();
    if (item?.id) {
      this.loadPontosConfig(item.id);
      this.loadVantagensPreDefinidas(item.id);
    }
  }

  protected irParaAba(aba: string | number | undefined): void {
    this.aba.set(aba as Aba);
  }

  closeDrawer(): void {
    this.abertura++;
    this.drawerVisible.set(false);
    this.selectedRaca.set(null);
    this.limparSubRecursos();
    this.closeDialog();
  }

  /** Nada de uma raça pode aparecer na outra */
  private limparSubRecursos(): void {
    this.loading.set(false);
    this.pontosConfig.set([]);
    this.vantagensPreDefinidas.set([]);
    this.erroPontos.set(false);
    this.erroVantagens.set(false);
    this.loadingPontosConfig.set(false);
    this.loadingVantagens.set(false);
    this.gravandoNivel.set(false);
    this.noDetalhe.set(null);
    this.selectedAtributoId.set(null);
    this.selectedClasseId.set(null);
    this.bonusValor.set(1);
    this.aparencia.set(aparenciaDe(this.selectedRaca()));
    this.errosAparencia.set({});
    this.salvandoAparencia.set(false);
  }

  protected onDrawerVisibleChange(visible: boolean, dialogo: Dialog): void {
    if (visible) return;
    if (this.pendencias().length) dialogo.visible = true;
    this.pedirFechar();
  }

  /** Fechar pelo usuário: nada escolhido e não gravado some calado */
  protected pedirFechar(depois?: () => void): void {
    const fechar = () => {
      this.closeDrawer();
      depois?.();
    };
    const pendentes = this.pendencias();
    if (!pendentes.length) {
      fechar();
      return;
    }
    this.abrirPendentes(pendentes);
    this.confirmationService.confirm({
      ...avisoAoFechar(pendentes),
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Descartar',
      rejectLabel: 'Continuar editando',
      acceptButtonProps: { severity: 'danger' },
      rejectButtonProps: { severity: 'secondary', outlined: true },
      accept: fechar,
    });
  }

  private abrirPendentes(pendentes: Pendencia[]): void {
    this.aba.set(pendentes[0].aba);
  }

  /** Formulário limpo para o próximo cadastro, com a ordem seguinte */
  private prepararProximo(criada: Raca, ordem: number | null): void {
    // O nome que acabou de entrar já vale para a validação de repetido
    this.items.update((itens) => [...itens, criada]);
    this.openDrawer();
    if (ordem != null) this.form.patchValue({ ordemExibicao: ordem + 1 });
    this.host.nativeElement.ownerDocument.getElementById('nome')?.focus();
  }

  /** A imagem já foi salva no servidor: só a tela acompanha, sem mexer no formulário */
  protected aoMudarImagem(racaId: number, imagem: ImagemCadastro | null): void {
    this.items.update((itens) => itens.map((i) => (i.id === racaId ? { ...i, imagem } : i)));
    this.selectedRaca.update((r) => (r?.id === racaId ? { ...r, imagem } : r));
  }

  /** O selecionado não muda ao salvar a edição; a lista, sim */
  protected nomeSalvo(raca: Raca): string {
    return this.items().find((i) => i.id === raca.id)?.nome ?? raca.nome;
  }

  protected readonly imagemChegou = (racaId: number, imagem: ImagemCadastro | null) =>
    this.aoMudarImagem(racaId, imagem);

  override openDialog(item?: Raca): void {
    super.openDialog(item);
    const nomeControl = this.form.get('nome');
    if (nomeControl) {
      const currentId = item?.id ?? null;
      nomeControl.setValidators([
        Validators.required,
        Validators.minLength(2),
        Validators.maxLength(50),
        uniqueNameValidator(this.items(), currentId),
      ]);
      nomeControl.updateValueAndValidity();
    }
  }

  override save(criarOutro = false): void {
    if (this.loading()) return;
    if (this.form.invalid) {
      super.save();
      return;
    }
    const data = this.form.value;
    const operation$ = this.editMode()
      ? this.service.updateItem(this.currentEditId()!, data)
      : this.service.createItem(data);

    const aindaAqui = this.guardaDoEnvio();
    const jogoId = this.currentGameId();
    const editando = this.editMode();
    this.loading.set(true);
    operation$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (raca) => {
        const action = editando ? 'atualizada' : 'criada';
        const mesmoJogo = this.currentGameId() === jogoId;
        // Cancelou, abriu outro ou trocou de jogo antes da resposta: só a lista se atualiza
        if (!aindaAqui() || !this.drawerVisible()) {
          this.toastService.success(`Raça ${action} com sucesso`, 'Sucesso');
          if (mesmoJogo) this.loadData();
          return;
        }
        // O que foi gravado deixa de estar pendente; o que se digitou enquanto ia, não
        if (JSON.stringify(this.form.value) === JSON.stringify(data)) this.form.markAsPristine();
        const pendentes = this.editMode() ? this.pendencias() : [];
        if (pendentes.length) {
          this.abrirPendentes(pendentes);
          this.toastService.warning(
            `Os dados foram salvos, mas ${faltaNasAbas(pendentes)}`,
            'Atenção',
          );
        } else {
          this.toastService.success(`Raça ${action} com sucesso`, 'Sucesso');
        }
        if (criarOutro) {
          this.prepararProximo(raca, data.ordemExibicao);
        } else if (!this.editMode()) {
          this.selectedRaca.set(raca);
          this.aparencia.set(aparenciaDe(raca));
          this.aba.set('nivel');
          this.editMode.set(true);
          this.currentEditId.set(raca.id);
          this.loadPontosConfig(raca.id);
          this.loadVantagensPreDefinidas(raca.id);
        }
        this.loadData();
        this.loading.set(false);
      },
      error: () => {
        if (aindaAqui()) this.loading.set(false);
      },
    });
  }

  addRacaBonus(): void {
    const racaId = this.selectedRaca()?.id;
    const atributoId = this.selectedAtributoId();
    if (!racaId || !atributoId || this.bonusValor() === null) return;
    const aindaAqui = this.guardaDoEnvio();
    const nome = this.selectedRaca()!.nome;
    this.configApi.addRacaBonusAtributo(racaId, { atributoId, bonus: this.bonusValor() })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          if (aindaAqui()) {
            this.selectedAtributoId.set(null);
            this.bonusValor.set(1);
          }
          this.refreshSelectedRaca(racaId);
          this.avisarSecao('Bônus adicionado à raça', nome, aindaAqui);
        },
      });
  }

  removeRacaBonus(bonusId: number): void {
    const racaId = this.selectedRaca()?.id;
    if (!racaId) return;
    this.confirmarRemocao('Remover este bônus da raça? As fichas desta raça serão recalculadas.', () => {
      const aindaAqui = this.guardaDoEnvio();
      const nome = this.selectedRaca()!.nome;
      this.configApi.removeRacaBonusAtributo(racaId, bonusId)
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: () => {
            this.refreshSelectedRaca(racaId);
            this.avisarSecao('Bônus removido da raça', nome, aindaAqui);
          },
        });
    });
  }

  protected mudarBonusAtributo({ id, valor }: { id: number; valor: number }): void {
    const raca = this.selectedRaca();
    if (!raca) return;
    const aindaAqui = this.guardaDoEnvio();
    this.configApi.updateRacaBonusAtributo(raca.id, id, valor).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.refreshSelectedRaca(raca.id);
        this.avisarSecao('Bônus da raça mudado', raca.nome, aindaAqui);
      },
      error: () => undefined, // o interceptor já mostra a mensagem do back
    });
  }

  addRacaClasse(): void {
    const racaId = this.selectedRaca()?.id;
    const classeId = this.selectedClasseId();
    if (!racaId || !classeId) return;
    const aindaAqui = this.guardaDoEnvio();
    const nome = this.selectedRaca()!.nome;
    this.configApi.addRacaClassePermitida(racaId, { classeId })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          if (aindaAqui()) {
            this.selectedClasseId.set(null);
          }
          this.refreshSelectedRaca(racaId);
          this.avisarSecao('Classe adicionada à raça', nome, aindaAqui);
        },
      });
  }

  removeRacaClasse(classePermitidaId: number): void {
    const racaId = this.selectedRaca()?.id;
    if (!racaId) return;
    this.confirmarRemocao('Remover esta classe das permitidas?', () => {
      const aindaAqui = this.guardaDoEnvio();
      const nome = this.selectedRaca()!.nome;
      this.configApi.removeRacaClassePermitida(racaId, classePermitidaId)
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: () => {
            this.refreshSelectedRaca(racaId);
            this.avisarSecao('Classe removida da raça', nome, aindaAqui);
          },
        });
    });
  }

  /** Toda remoção de dentro do diálogo pergunta antes */
  private confirmarRemocao(message: string, accept: () => void): void {
    this.confirmationService.confirm({
      message,
      header: 'Confirmar remoção',
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Sim, remover',
      rejectLabel: 'Cancelar',
      acceptButtonProps: { severity: 'danger' },
      rejectButtonProps: { severity: 'secondary', outlined: true },
      accept,
    });
  }

  private refreshSelectedRaca(racaId: number): void {
    this.configApi.getRaca(racaId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (atual) => {
          // A lista também precisa saber: é dela que "Editar" e as colunas leem
          this.items.update((itens) => itens.map((i) => (i.id === atual.id ? atual : i)));
          if (this.selectedRaca()?.id === atual.id) this.selectedRaca.set(atual);
        },
      });
  }

  override confirmDelete(id: number): void {
    this.confirmationService.confirm({
      message: 'Tem certeza que deseja excluir esta Raça? Esta ação não pode ser desfeita.',
      header: 'Confirmar Exclusão',
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Sim, excluir',
      rejectLabel: 'Cancelar',
      acceptButtonProps: { severity: 'danger' },
      rejectButtonProps: { severity: 'secondary', outlined: true },
      accept: () => this.delete(id),
    });
  }

  protected handleReorder(payload: { itemId: number; novaOrdem: number }[]): void {
    const jogoId = this.currentGameId();
    if (!jogoId || payload.length === 0) return;
    this.configApi.reordenarRacas(jogoId, { itens: payload.map((p) => ({ id: p.itemId, ordemExibicao: p.novaOrdem })) })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.toastService.success('Ordem salva com sucesso.', 'Reordenação');
          this.recarregarSemEsqueleto(jogoId);
        },
        // recusa: o interceptor avisa, e aqui só se relê o que ficou no servidor
        error: () => this.recarregarSemEsqueleto(jogoId),
      });
  }

  /** A lista continua na tela enquanto a nova ordem volta do servidor */
  private recarregarSemEsqueleto(jogoId: number): void {
    this.service.loadItems()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (itens) => {
          if (this.currentGameId() === jogoId) this.items.set(itens);
        },
        error: () => undefined, // o interceptor já mostra a mensagem do back
      });
  }

  // ─── Pontos por Nível ────────────────────────────────────────────────────────

  protected loadPontosConfig(racaId: number): void {
    const aindaAqui = this.guardaDoEnvio();
    this.loadingPontosConfig.set(true);
    this.erroPontos.set(false);
    this.configApi.listRacaPontosConfig(racaId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (lista) => {
          // Resposta atrasada de outra abertura não mexe na que está na tela
          if (!aindaAqui()) return;
          this.loadingPontosConfig.set(false);
          this.pontosConfig.set([...lista].sort((a, b) => a.nivel - b.nivel));
        },
        error: () => {
          if (!aindaAqui()) return;
          this.erroPontos.set(true);
          this.loadingPontosConfig.set(false);
        },
      });
  }

  // ─── Aba Por nível ─────────────────────────────────────────────────────────

  protected por(pedido: PorGanho): void {
    if (pedido.tipo === 'PONTOS') this.salvarPontos({ id: null, dto: pedido.pontos });
    else if (pedido.tipo === 'VANTAGEM') this.addVantagemPreDefinida(pedido.id, pedido.nivel);
  }

  protected mudar({ ganho, nivel, pontos }: MudarGanho): void {
    if (ganho.tipo === 'PONTOS') this.salvarPontos({ id: ganho.id, dto: pontos! });
    else this.mudarNivelDaVantagem(ganho.id, nivel!);
  }

  protected tirar(ganho: Ganho): void {
    if (ganho.tipo === 'PONTOS') this.confirmDeletePontosConfig(ganho.id);
    else this.confirmDeleteVantagemPreDefinida(ganho.id);
  }

  protected recarregarNivel(): void {
    const racaId = this.selectedRaca()!.id;
    if (this.erroPontos()) this.loadPontosConfig(racaId);
    if (this.erroVantagens()) this.loadVantagensPreDefinidas(racaId);
  }

  protected abrirNoDetalhe(ganho: Ganho): void {
    const id = this.vantagensPreDefinidas().find((v) => v.id === ganho.id)?.vantagemConfigId;
    const registro = this.todasVantagens().find((v) => v.id === id);
    if (registro) this.noDetalhe.set({ linhas: [registro], aberto: true });
  }

  protected fecharNoDetalhe(): void {
    this.noDetalhe.update((d) => d && { ...d, aberto: false });
  }

  /** Pela ligação também se sai da tela: o que não foi gravado pergunta antes */
  protected readonly antesDeSairDoDetalhe = (ir: () => void): void => {
    this.fecharNoDetalhe();
    this.pedirFechar(ir);
  };

  /** O texto se corrige no cadastro dele */
  protected editarNoCadastro(): void {
    const busca = (this.noDetalhe()?.linhas[0] as { nome?: string } | undefined)?.nome;
    this.fecharNoDetalhe();
    this.pedirFechar(() => void this.router.navigate(['/mestre/config', 'vantagens'], { queryParams: { busca } }));
  }

  protected salvarPontos({ id, dto }: { id: number | null; dto: PontosDeGanho }): void {
    const racaId = this.selectedRaca()?.id;
    if (!racaId) return;
    const pedido$ = id
      ? this.configApi.updateRacaPontosConfig(racaId, id, dto)
      : this.configApi.createRacaPontosConfig(racaId, dto);
    const aindaAqui = this.guardaDoEnvio();
    const nome = this.selectedRaca()!.nome;
    this.gravandoNivel.set(true);
    pedido$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        if (aindaAqui()) {
          this.gravandoNivel.set(false);
          this.porNivelFilho?.fechar();
        }
        this.avisarSecao(id ? 'Pontos atualizados com sucesso.' : 'Nível adicionado com sucesso.', nome, aindaAqui);
        if (this.selectedRaca()?.id === racaId) this.loadPontosConfig(racaId);
      },
      // o interceptor já mostra a mensagem do back
      error: () => {
        if (aindaAqui()) this.gravandoNivel.set(false);
      },
    });
  }

  protected confirmDeletePontosConfig(pontosConfigId: number): void {
    this.confirmationService.confirm({
      message: 'Deseja remover a configuração de pontos deste nível?',
      header: 'Confirmar Remoção',
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Sim, remover',
      rejectLabel: 'Cancelar',
      acceptButtonProps: { severity: 'danger' },
      rejectButtonProps: { severity: 'secondary', outlined: true },
      accept: () => this.deletePontosConfig(pontosConfigId),
    });
  }

  private deletePontosConfig(pontosConfigId: number): void {
    const racaId = this.selectedRaca()?.id;
    if (!racaId) return;
    const aindaAqui = this.guardaDoEnvio();
    const nome = this.selectedRaca()!.nome;
    this.configApi.deleteRacaPontosConfig(racaId, pontosConfigId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.avisarSecao('Configuração removida com sucesso.', nome, aindaAqui);
          if (this.selectedRaca()?.id === racaId) this.loadPontosConfig(racaId);
        },
        error: () => undefined, // o interceptor já mostra a mensagem do back
      });
  }

  // ─── Vantagens Pré-definidas ─────────────────────────────────────────────────

  protected loadVantagensPreDefinidas(racaId: number): void {
    const aindaAqui = this.guardaDoEnvio();
    this.loadingVantagens.set(true);
    this.erroVantagens.set(false);
    this.configApi.listRacaVantagensPreDefinidas(racaId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (lista) => {
          // Resposta atrasada de outra abertura não mexe na que está na tela
          if (!aindaAqui()) return;
          this.loadingVantagens.set(false);
          this.vantagensPreDefinidas.set([...lista].sort((a, b) => a.nivel - b.nivel));
        },
        error: () => {
          if (!aindaAqui()) return;
          this.erroVantagens.set(true);
          this.loadingVantagens.set(false);
        },
      });
  }

  protected addVantagemPreDefinida(vantagemId: number, nivel: number): void {
    const racaId = this.selectedRaca()?.id;
    if (!racaId || !vantagemId || nivel < 1) return;

    const aindaAqui = this.guardaDoEnvio();
    const nome = this.selectedRaca()!.nome;
    this.gravandoNivel.set(true);
    this.configApi.createRacaVantagemPreDefinida(racaId, { nivel, vantagemConfigId: vantagemId })
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: () => {
          this.avisarSecao('Vantagem adicionada com sucesso.', nome, aindaAqui);
          if (aindaAqui()) {
            this.gravandoNivel.set(false);
            this.porNivelFilho?.fechar();
          }
          if (this.selectedRaca()?.id === racaId) this.loadVantagensPreDefinidas(racaId);
        },
        // o interceptor já mostra a mensagem do back
        error: () => {
          if (aindaAqui()) this.gravandoNivel.set(false);
        },
      });
  }

  /** Não há PUT: põe no nível novo e só depois tira do antigo */
  private mudarNivelDaVantagem(predefinidaId: number, nivel: number): void {
    const raca = this.selectedRaca();
    const antiga = this.vantagensPreDefinidas().find((v) => v.id === predefinidaId);
    if (!raca || !antiga) return;
    const aindaAqui = this.guardaDoEnvio();
    const reler = () => {
      if (aindaAqui()) {
        this.gravandoNivel.set(false);
        this.porNivelFilho?.fechar();
      }
      if (this.selectedRaca()?.id === raca.id) this.loadVantagensPreDefinidas(raca.id);
    };
    this.gravandoNivel.set(true);
    this.configApi.createRacaVantagemPreDefinida(raca.id, { nivel, vantagemConfigId: antiga.vantagemConfigId })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.configApi.deleteRacaVantagemPreDefinida(raca.id, predefinidaId)
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe({
              next: () => {
                reler();
                this.avisarSecao('Nível da vantagem mudado', raca.nome, aindaAqui);
              },
              error: () => {
                reler();
                this.toastService.warning(`Ficou nos dois níveis. Tire a do nível ${antiga.nivel}.`, 'Atenção');
              },
            });
        },
        error: () => {
          if (aindaAqui()) this.gravandoNivel.set(false);
        },
      });
  }

  protected confirmDeleteVantagemPreDefinida(predefinidaId: number): void {
    this.confirmationService.confirm({
      message: 'Deseja remover esta vantagem pré-definida da raça?',
      header: 'Confirmar Remoção',
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Sim, remover',
      rejectLabel: 'Cancelar',
      acceptButtonProps: { severity: 'danger' },
      rejectButtonProps: { severity: 'secondary', outlined: true },
      accept: () => this.deleteVantagemPreDefinida(predefinidaId),
    });
  }

  private deleteVantagemPreDefinida(predefinidaId: number): void {
    const racaId = this.selectedRaca()?.id;
    if (!racaId) return;
    const aindaAqui = this.guardaDoEnvio();
    const nome = this.selectedRaca()!.nome;
    this.configApi.deleteRacaVantagemPreDefinida(racaId, predefinidaId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.avisarSecao('Vantagem removida com sucesso.', nome, aindaAqui);
          if (this.selectedRaca()?.id === racaId) this.loadVantagensPreDefinidas(racaId);
        },
        error: () => undefined, // o interceptor já mostra a mensagem do back
      });
  }
}
