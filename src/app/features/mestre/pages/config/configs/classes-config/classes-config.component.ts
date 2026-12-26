import { Component, ElementRef, ViewChild, computed, inject, signal } from '@angular/core';
import { AvisoNaoSalvoComponent } from '@shared/components/aviso-nao-salvo/aviso-nao-salvo.component';
import { FormGroup, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { forkJoin, tap } from 'rxjs';
import { ConfirmationService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { Dialog, DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SkeletonModule } from 'primeng/skeleton';
import { FieldsetModule } from 'primeng/fieldset';
import { TagModule } from 'primeng/tag';
import { TextareaModule } from 'primeng/textarea';
import { SelectModule } from 'primeng/select';

import { BaseConfigComponent } from '@shared/components/base-config/base-config.component';
import {
  BaseConfigTableComponent,
  ConfigTableColumn,
} from '@shared/components/base-config/base-config-table.component';
import { ClassePersonagem, BonusConfig, AptidaoConfig } from '@core/models';
import { ClassePontosConfig } from '@core/models/classe-pontos-config.model';
import { ClasseVantagemPreDefinida, ClasseVantagemPreDefinidaRequest } from '@core/models/classe-vantagem-predefinida.model';
import { VantagemConfig } from '@core/models/vantagem-config.model';
import { ClasseConfigService } from '@core/services/business/config';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { AjudaComponent } from '@shared/ajuda/ajuda.component';
import { comSinal, Pendencia, legendaDaSecao, faltaNasSecoes, avisoAoFechar, resumir } from './resumo-config';
import { uniqueNameValidator } from '@shared/validators/config-validators';
import { ClasseEquipInicialComponent } from './classe-equipamento-inicial/classe-equip-inicial.component';
import { PontosNivelComponent, SalvarPontosDoNivel } from './pontos-nivel/pontos-nivel.component';
import { DinheiroInicialComponent } from '../dinheiro-inicial/dinheiro-inicial.component';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';
import { ClasseHabilidadesComponent } from './classe-habilidades/classe-habilidades.component';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { DetalheGavetaComponent } from '@shared/components/detalhe/detalhe-gaveta.component';

@Component({
  selector: 'app-classes-config',
  standalone: true,
  imports: [
    VOLTAR_FECHA,
    AvisoNaoSalvoComponent,
    DetalheGavetaComponent,
    DinheiroInicialComponent,
    FormsModule,
    ReactiveFormsModule,
    ButtonModule,
    ConfirmDialogModule,
    DialogModule,
    InputNumberModule,
    InputTextModule,
    MessageModule,
    SkeletonModule,
    RouterLink,
    FieldsetModule,
    AjudaComponent,
    TagModule,
    TextareaModule,
    SelectModule,
    BaseConfigTableComponent,
    ClasseEquipInicialComponent,
    PontosNivelComponent,
    ClasseHabilidadesComponent,
  ],
  providers: [ConfirmationService],
  styles: `
    :host ::ng-deep .rodape-form .p-button {
      min-height: 44px;
    }

    ::ng-deep .botoes-44 .p-inputnumber-button {
      min-width: 44px;
      min-height: 44px;
    }

    /* Campo em que se digita não leva setas; a altura é a do toque */
    :host ::ng-deep .p-inputnumber-input {
      min-height: 44px;
    }

    /* Título da seção também é alvo de toque */
    :host ::ng-deep .p-fieldset-legend button {
      min-height: 44px;
    }
  `,
  template: `

      @if (!hasGame()) {
        <p-message severity="warn" styleClass="mb-3 w-full">
          Selecione um jogo no cabeçalho para gerenciar Classes.
        </p-message>
      }
      <div class="flex align-items-start">
      <app-base-config-table
        [comDetalhe]="true"
        [abertoId]="detalheId()"
        (onDetalhe)="abrirDetalhe($event)"
        [titulo]="'Classes'"
        [ajuda]="'config.classe.tela'"
        [subtitulo]="'Configure as classes de personagem (Guerreiro, Mago, Ladino, etc.)'"
        [labelNovo]="'Nova Classe'"
        [items]="linhas()"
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
        tipo="classe"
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
      [header]="editMode() ? 'Editar Classe' : 'Nova Classe'"
      [modal]="true"
      [draggable]="false"
      [resizable]="false"
      [style]="{ width: '56rem', maxWidth: '95vw' }"
    >
      <div class="flex flex-column gap-3">
        <form [formGroup]="form" (ngSubmit)="save()">
          <div class="flex flex-column gap-4">
              <div class="flex flex-column gap-2">
                <label for="nome" class="font-semibold">
                  Nome <span class="text-red-500">*</span>
                </label>
                <input pInputText id="nome" formControlName="nome" placeholder="Ex: Guerreiro"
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
                <textarea pTextarea id="descricao" formControlName="descricao" [rows]="4"
                  placeholder="Descreva a classe, suas habilidades e estilo de jogo..." [autoResize]="true"></textarea>
              </div>
          </div>
          <!-- Enter no teclado salva: os botões visíveis ficam no rodapé -->
          <button type="submit" hidden></button>
        </form>

        @if (comHabilidades()) {
          <p-fieldset [toggleable]="true" [legend]="legendaHabilidades()" [collapsed]="!aberta('habilidades')"
            (collapsedChange)="alternarSecao('habilidades', !$event)">
            <!-- Fica montado com a seção fechada: a contagem vem daqui -->
            @if (drawerVisible()) {
              <app-classe-habilidades [classeId]="selectedClasse()?.id ?? null" [jogoId]="currentGameId()!"
                [classes]="items()" (totalMudou)="totalHabilidades.set($event)" />
            }
          </p-fieldset>
        }

        @if (editMode()) {
            <p-fieldset [toggleable]="true" [legend]="legendaBonus()" [collapsed]="!aberta('bonus')"
              (collapsedChange)="alternarSecao('bonus', !$event)">
              <div class="flex flex-column gap-3">
                <div class="flex align-items-center gap-1">
                  <div class="text-xl font-semibold">Bônus por nível da classe</div>
                  <app-ajuda chave="config.classe.bonus" />
                </div>

                @for (bonus of selectedClasse()?.bonusConfig ?? []; track bonus.id) {
                  <div class="flex justify-content-between align-items-center gap-2 p-3 surface-100 border-round">
                        <div class="flex flex-column gap-1">
                          <span class="font-semibold">{{ bonus.bonusNome }}</span>
                          <span class="text-sm" [class.text-color-secondary]="bonus.valorPorNivel >= 0"
                            [style.color]="bonus.valorPorNivel < 0 ? 'var(--app-perda)' : null">
                            {{ comSinal(bonus.valorPorNivel) }} por nível
                          </span>
                          @if (getBonusFormula(bonus.bonusId); as formula) {
                            <code class="text-xs text-color-secondary">{{ formula }}</code>
                          }
                        </div>
                        <p-button icon="pi pi-trash" [rounded]="true" [text]="true" severity="danger"
                          [ariaLabel]="'Remover ' + bonus.bonusNome" (onClick)="removeClasseBonus(bonus.id)" />
                      </div>
                } @empty {
                  <div class="text-center p-3 text-color-secondary surface-50 border-round">Nenhum bônus configurado. A classe não soma nada aos bônus do jogo.</div>
                }

                @if (todosBonus().length === 0) {
                  <p-message severity="warn">
                    <span>
                      Este jogo ainda não tem bônus.
                      <a routerLink="/mestre/config/bonus" class="font-semibold">Cadastrar bônus</a>
                    </span>
                  </p-message>
                } @else if (bonusDisponiveis().length === 0) {
                  <small class="text-color-secondary">Todos os bônus do jogo já estão nesta classe.</small>
                }

                <div class="grid m-0">
                  <div class="col-12 md:col-5 flex flex-column gap-1">
                    <label for="bonus-id" class="text-sm font-semibold">Bônus</label>
                    <p-select inputId="bonus-id" [options]="bonusDisponiveis()" [(ngModel)]="selectedBonusId"
                      optionLabel="nome" optionValue="id" placeholder="Selecione um bônus..."
                      appendTo="body" class="w-full" emptyMessage="Nenhum bônus disponível" />
                  </div>
                  <div class="col-12 md:col-4 flex flex-column gap-1">
                    <label for="bonus-valor" class="text-sm font-semibold">Valor por nível</label>
                    <p-inputnumber inputId="bonus-valor" [(ngModel)]="valorPorNivelInput"
                      [step]="0.5" [minFractionDigits]="0" [maxFractionDigits]="2"
                      [showButtons]="true" buttonLayout="horizontal" incrementButtonIcon="pi pi-plus"
                      decrementButtonIcon="pi pi-minus" incrementButtonAriaLabel="Aumentar"
                      decrementButtonAriaLabel="Diminuir"
                      styleClass="w-full botoes-44" inputStyleClass="w-full text-center" />
                    @if (selectedBonusId() && valorPorNivelInput()) {
                      <small class="text-color-secondary">
                        Exemplo no nível 5:
                        <span [style.color]="valorPorNivelInput() < 0 ? 'var(--app-perda)' : null">{{ comSinal(valorPorNivelInput() * 5) }}</span>
                      </small>
                    }
                  </div>
                  <div class="col-12 md:col-3 flex align-items-end">
                    <p-button icon="pi pi-plus" label="Adicionar" styleClass="w-full" class="w-full"
                      [disabled]="!selectedBonusId() || !valorPorNivelInput()" (onClick)="addClasseBonus()" />
                  </div>
                </div>
              </div>
            </p-fieldset>
            @if (comAptidoes()) {
              <p-fieldset [toggleable]="true" [legend]="legendaAptidoes()" [collapsed]="!aberta('aptidoes')"
                (collapsedChange)="alternarSecao('aptidoes', !$event)">
                <div class="flex flex-column gap-3">
                  <div class="flex align-items-center gap-1">
                    <div class="text-xl font-semibold">Aptidões com bônus de classe</div>
                    <app-ajuda chave="config.classe.aptidoes" />
                  </div>

                  @for (apt of selectedClasse()?.aptidaoBonus ?? []; track apt.id) {
                    <div class="flex justify-content-between align-items-center gap-2 p-3 surface-100 border-round">
                          <div class="flex flex-wrap align-items-center gap-2">
                            <span class="font-semibold">{{ apt.aptidaoNome }}</span>
                            <span class="font-semibold" [style.color]="apt.bonus < 0 ? 'var(--app-perda)' : 'var(--app-sucesso)'">{{ comSinal(apt.bonus) }}</span>
                          </div>
                          <p-button icon="pi pi-trash" [rounded]="true" [text]="true" severity="danger"
                            [ariaLabel]="'Remover ' + apt.aptidaoNome" (onClick)="removeClasseAptidaoBonus(apt.id)" />
                        </div>
                  } @empty {
                    <div class="text-center p-3 text-color-secondary surface-50 border-round">Nenhuma aptidão com bônus. Personagens desta classe não ganham bônus em aptidões.</div>
                  }

                  @if (todasAptidoes().length === 0) {
                    <p-message severity="warn">
                      <span>
                        Este jogo ainda não tem aptidões.
                        <a routerLink="/mestre/config/aptidoes" class="font-semibold">Cadastrar aptidões</a>
                      </span>
                    </p-message>
                  } @else if (aptidoesDisponiveis().length === 0) {
                    <small class="text-color-secondary">Todas as aptidões do jogo já estão nesta classe.</small>
                  }

                  <div class="grid m-0">
                    <div class="col-12 md:col-5 flex flex-column gap-1">
                      <label for="aptidao-id" class="text-sm font-semibold">Aptidão</label>
                      <p-select inputId="aptidao-id" [options]="aptidoesDisponiveis()" [(ngModel)]="selectedAptidaoId"
                        optionLabel="nome" optionValue="id" placeholder="Selecione uma aptidão..."
                        appendTo="body" class="w-full" emptyMessage="Nenhuma aptidão disponível" />
                    </div>
                    <div class="col-12 md:col-4 flex flex-column gap-1">
                      <label for="aptidao-bonus" class="text-sm font-semibold">Bônus fixo</label>
                      <p-inputnumber inputId="aptidao-bonus" [(ngModel)]="bonusAptidaoInput"
                        [showButtons]="true" buttonLayout="horizontal" incrementButtonIcon="pi pi-plus"
                      decrementButtonIcon="pi pi-minus" incrementButtonAriaLabel="Aumentar"
                      decrementButtonAriaLabel="Diminuir"
                        styleClass="w-full botoes-44" inputStyleClass="w-full text-center" />
                    </div>
                    <div class="col-12 md:col-3 flex align-items-end">
                      <p-button icon="pi pi-plus" label="Adicionar" styleClass="w-full" class="w-full"
                        [disabled]="!selectedAptidaoId() || bonusAptidaoInput() === null" (onClick)="addClasseAptidaoBonus()" />
                    </div>
                  </div>
                </div>
              </p-fieldset>
            }
            <p-fieldset [toggleable]="true" [legend]="legendaPontos()" [collapsed]="!aberta('pontos')"
              (collapsedChange)="alternarSecao('pontos', !$event)">
              <div class="flex align-items-center gap-1">
                <div class="text-xl font-semibold">Pontos extras por nível</div>
                <app-ajuda chave="config.classe.pontos"
                  [valores]="{ aptidao: comAptidoes() ? null : ' ' }" />
              </div>
              <app-pontos-nivel [pontos]="pontosConfig()" [carregando]="carregandoPontos()" [erro]="erroPontos()"
                (tentarNovamente)="loadPontosConfig(selectedClasse()!.id)" (salvar)="salvarPontos($event)"
                (remover)="confirmRemoveClassePontos($event)" />
            </p-fieldset>
            <p-fieldset [toggleable]="true" [legend]="legendaVantagens()" [collapsed]="!aberta('vantagens')"
              (collapsedChange)="alternarSecao('vantagens', !$event)">
              <div class="flex flex-column gap-3">
                <div class="flex align-items-center gap-1">
                  <div class="text-xl font-semibold">Vantagens concedidas por nível</div>
                  <app-ajuda chave="config.classe.vantagens" />
                </div>
                <small class="text-color-secondary">
                  O personagem desta classe recebe cada vantagem sozinho ao chegar no nível.
                </small>

                @if (erroVantagens()) {
                  <p-message severity="error">
                    <div class="flex flex-wrap align-items-center gap-3">
                      <span>Não foi possível carregar as vantagens pré-definidas.</span>
                      <p-button label="Tentar novamente" icon="pi pi-refresh" size="small" severity="secondary"
                        [outlined]="true" (onClick)="loadVantagensPreDefinidas(selectedClasse()!.id)" />
                    </div>
                  </p-message>
                } @else if (carregandoVantagens()) {
                  <p-skeleton height="4rem" />
                } @else {
                  @for (vp of vantagensPreDefinidasOrdenadas(); track vp.id) {
                      <div class="flex justify-content-between align-items-center gap-2 p-3 surface-100 border-round">
                        <div class="flex flex-wrap align-items-center gap-2">
                          <p-tag severity="secondary" [value]="'Nível ' + vp.nivel" />
                          <span class="font-semibold">{{ vp.vantagemConfigNome }}</span>
                        </div>
                        <p-button icon="pi pi-trash" [rounded]="true" [text]="true" severity="danger"
                          [ariaLabel]="'Remover ' + vp.vantagemConfigNome" (onClick)="confirmRemoveClasseVantagem(vp.id)" />
                      </div>
                    } @empty {
                      <div class="text-center p-3 text-color-secondary surface-50 border-round">Nenhuma vantagem pré-definida</div>
                    }
                }

                @if (todasVantagens().length === 0) {
                  <p-message severity="warn">
                    <span>
                      Este jogo ainda não tem vantagens.
                      <a routerLink="/mestre/config/vantagens" class="font-semibold">Cadastrar vantagens</a>
                    </span>
                  </p-message>
                }

                <div class="grid m-0">
                  <div class="col-12 md:col-3 flex flex-column gap-1">
                    <label for="vantagem-nivel" class="text-sm font-semibold">Nível</label>
                    <p-inputnumber inputId="vantagem-nivel" [(ngModel)]="novoNivelVantagem" [min]="1"
                      styleClass="w-full" inputStyleClass="w-full" />
                  </div>
                  <div class="col-12 md:col-6 flex flex-column gap-1">
                    <label for="vantagem-id" class="text-sm font-semibold">Vantagem</label>
                    <p-select inputId="vantagem-id" [options]="todasVantagens()" [(ngModel)]="selectedVantagemId"
                      optionLabel="nome" optionValue="id" placeholder="Selecione uma vantagem..."
                      [filter]="true" filterBy="nome" appendTo="body" class="w-full"
                      emptyMessage="Nenhuma vantagem cadastrada">
                      <ng-template #item let-vantagem>
                        <span class="flex-1 min-w-0 mr-2">{{ vantagem.nome }}</span>
                        @if (vantagem.tipoVantagem === 'TITULO') {
                          <p-tag severity="secondary" value="Título" />
                        }
                      </ng-template>
                    </p-select>
                  </div>
                  <div class="col-12 md:col-3 flex align-items-end">
                    <p-button icon="pi pi-plus" label="Adicionar" styleClass="w-full" class="w-full"
                      [disabled]="!selectedVantagemId() || novoNivelVantagem() < 1" (onClick)="addClasseVantagemPreDefinida()" />
                  </div>
                </div>
              </div>
            </p-fieldset>
            <p-fieldset [toggleable]="true" [legend]="legendaEquipamentos()" [collapsed]="!aberta('equipamentos')"
              (collapsedChange)="alternarSecao('equipamentos', !$event)">
              @if (aberta('equipamentos') && selectedClasse(); as classe) {
                <app-classe-equip-inicial [donoId]="classe.id" [jogoId]="classe.jogoId"
                  (totalMudou)="totalEquipamentos.set($event)" />
              }
            </p-fieldset>
            <p-fieldset [toggleable]="true" [legend]="legendaDinheiro()" [collapsed]="!aberta('dinheiro')"
              (collapsedChange)="alternarSecao('dinheiro', !$event)">
              <!-- Fica montado com a seção fechada: o que foi digitado não se perde -->
              @if (selectedClasse(); as classe) {
                <app-dinheiro-inicial [donoId]="classe.id" [jogoId]="classe.jogoId"
                  (totalMudou)="totalMoedas.set($event)" />
              }
            </p-fieldset>
        } @else {
          <small class="text-color-secondary">Depois de criar a classe, as outras seções são liberadas.</small>
        }

        <div [formGroup]="form">
          <p-fieldset [toggleable]="true" legend="Mais opções (ordem de exibição)" [collapsed]="!aberta('opcoes')"
            (collapsedChange)="alternarSecao('opcoes', !$event)">
              <div class="flex flex-column gap-2">
                <div class="flex align-items-center gap-1">
                  <label for="ordemExibicao" class="font-semibold">Ordem de exibição</label>
                  <app-ajuda chave="config.ordemExibicao" />
                </div>
                <p-inputnumber inputId="ordemExibicao" formControlName="ordemExibicao"
                  [maxFractionDigits]="0" [min]="1" />
              </div>
          </p-fieldset>
        </div>
      </div>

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
            }
            <p-button [label]="editMode() ? 'Salvar alterações' : 'Criar Classe'" icon="pi pi-check"
              styleClass="w-full" [loading]="loading()" (onClick)="save()" />
          </div>
        </div>
      </ng-template>
    </p-dialog>

    <p-confirmDialog />
  `,
})
export class ClassesConfigComponent extends BaseConfigComponent<
  ClassePersonagem,
  ClasseConfigService
> {
  protected service = inject(ClasseConfigService);
  private confirmationService = inject(ConfirmationService);
  private configApi = inject(ConfigApiService);
  private partes = inject(PartesJogoService);
  protected comAptidoes = computed(() => this.partes.ligada('APTIDOES', this.currentGameId()));
  private host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected drawerVisible = signal(false);
  /** Muda a cada abrir e fechar: identifica o diálogo de onde saiu um envio */
  private abertura = 0;
  @ViewChild(DinheiroInicialComponent) private dinheiroInicial?: DinheiroInicialComponent;
  @ViewChild(PontosNivelComponent) private pontosNivel?: PontosNivelComponent;
  @ViewChild(ClasseHabilidadesComponent) private habilidadesDaClasse?: ClasseHabilidadesComponent;
  protected comHabilidades = computed(() => this.partes.ligada('HABILIDADES', this.currentGameId()));
  protected totalHabilidades = signal<number | null>(null);
  protected legendaHabilidades = computed(() => {
    const total = this.totalHabilidades();
    return total === null ? 'Habilidades' : legendaDaSecao('Habilidades', total, 'nenhuma só desta classe');
  });
  protected loading = signal(false);
  protected searchQuery = signal('');
  /** Seções abertas do formulário: todas começam recolhidas */
  private secoesAbertas = signal<ReadonlySet<string>>(new Set());
  protected selectedClasse = signal<ClassePersonagem | null>(null);

  // Para sub-recursos
  protected todosBonus = signal<BonusConfig[]>([]);
  protected todasAptidoes = signal<AptidaoConfig[]>([]);
  protected selectedBonusId = signal<number | null>(null);
  protected readonly comSinal = comSinal;
  protected selectedAptidaoId = signal<number | null>(null);
  protected valorPorNivelInput = signal<number>(1.0);
  protected bonusAptidaoInput = signal<number>(0);

  // Sinais para Pontos por Nível e Vantagens Pré-definidas
  protected pontosConfig = signal<ClassePontosConfig[]>([]);
  /** null = ainda não se sabe */
  protected totalEquipamentos = signal<number | null>(null);
  protected totalMoedas = signal<number | null>(null);
  protected vantagensPreDefinidas = signal<ClasseVantagemPreDefinida[]>([]);
  protected novoNivelVantagem = signal<number>(1);
  protected selectedVantagemId = signal<number | null>(null);
  protected todasVantagens = signal<VantagemConfig[]>([]);
  protected erroPontos = signal(false);
  protected erroVantagens = signal(false);
  protected carregandoPontos = signal(false);
  protected carregandoVantagens = signal(false);

  readonly columns: ConfigTableColumn[] = [
    { field: 'ordemExibicao', header: 'Ordem', width: '5rem' },
    { field: 'nome',          header: 'Nome' },
    { field: 'resumo',        header: 'Resumo' },
  ];

  protected filteredItems = computed(() => {
    const q = this.searchQuery().toLowerCase().trim();
    if (!q) return this.items();
    return this.items().filter(
      (c) =>
        c.nome?.toLowerCase().includes(q) ||
        (c.descricao ?? '').toLowerCase().includes(q),
    );
  });

  /** A lista mostra o que a classe faz, não a descrição */
  protected linhas = computed(() =>
    this.filteredItems().map((c) => ({
      ...c,
      resumo: resumir([
        ...(c.bonusConfig ?? []).map(
          (b) => `${comSinal(b.valorPorNivel)} ${b.bonusNome || '(excluído)'} por nível`,
        ),
        ...((this.comAptidoes() && c.aptidaoBonus) || []).map((a) => `${comSinal(a.bonus)} ${a.aptidaoNome || '(excluído)'}`),
      ]) || 'Sem bônus',
    })),
  );

  protected legendaBonus = computed(() =>
    legendaDaSecao('Bônus por nível', this.selectedClasse()?.bonusConfig?.length ?? 0, 'a classe não soma bônus'),
  );
  protected legendaAptidoes = computed(() =>
    legendaDaSecao('Aptidões', this.selectedClasse()?.aptidaoBonus?.length ?? 0, 'sem bônus em aptidões'),
  );
  protected legendaPontos = computed(() =>
    this.carregandoPontos() || this.erroPontos()
      ? 'Pontos por nível'
      : legendaDaSecao('Pontos por nível', this.pontosConfig().length, 'só os da tabela de níveis'),
  );
  protected legendaVantagens = computed(() =>
    this.carregandoVantagens() || this.erroVantagens()
      ? 'Vantagens iniciais'
      : legendaDaSecao('Vantagens iniciais', this.vantagensPreDefinidas().length, 'nenhuma de graça'),
  );

  protected legendaDinheiro = computed(() => {
    const total = this.totalMoedas();
    return total === null
      ? 'Dinheiro inicial'
      : legendaDaSecao('Dinheiro inicial', total, 'a classe não entrega dinheiro');
  });

  protected legendaEquipamentos = computed(() => {
    const total = this.totalEquipamentos();
    return total === null
      ? 'Equipamentos iniciais'
      : legendaDaSecao('Equipamentos iniciais', total, 'a classe não entrega itens');
  });

  protected bonusDisponiveis = computed(() => {
    const ja = new Set((this.selectedClasse()?.bonusConfig ?? []).map((b) => b.bonusId));
    return this.todosBonus().filter((b) => !ja.has(b.id));
  });

  protected aptidoesDisponiveis = computed(() => {
    const ja = new Set((this.selectedClasse()?.aptidaoBonus ?? []).map((a) => a.aptidaoId));
    return this.todasAptidoes().filter((a) => !ja.has(a.id));
  });

  protected vantagensPreDefinidasOrdenadas = computed(() =>
    [...this.vantagensPreDefinidas()].sort((a, b) => a.nivel - b.nivel || a.vantagemConfigNome.localeCompare(b.vantagemConfigNome))
  );

  /** O que foi escolhido ou digitado numa seção e ainda não entrou */
  private pendencias(): Pendencia[] {
    if (!this.editMode()) return [];
    const mudou = (valor: number | null, inicial: number) => valor != null && valor !== inicial;
    return [
      (this.selectedBonusId() !== null || mudou(this.valorPorNivelInput(), 1)) &&
        { secao: 'bonus', nome: 'Bônus' },
      (this.selectedAptidaoId() !== null || mudou(this.bonusAptidaoInput(), 0)) &&
        { secao: 'aptidoes', nome: 'Aptidões' },
      this.pontosNivel?.temPendencia() && { secao: 'pontos', nome: 'Pontos por nível' },
      (this.selectedVantagemId() !== null || mudou(this.novoNivelVantagem(), 1)) &&
        { secao: 'vantagens', nome: 'Vantagens iniciais' },
      this.dinheiroInicial?.temPendencia() && { secao: 'dinheiro', nome: 'Dinheiro inicial' },
      this.habilidadesDaClasse?.temPendencia() && { secao: 'habilidades', nome: 'Habilidades' },
    ].filter((p): p is Pendencia => !!p);
  }

  protected getEntityName(): string { return 'Classe'; }
  protected getEntityNamePlural(): string { return 'Classes'; }

  /** Retorna a formulaBase do BonusConfig correspondente ao bonusId, ou null se não tiver. */
  protected getBonusFormula(bonusId: number): string | null {
    return this.todosBonus().find((b) => b.id === bonusId)?.formulaBase ?? null;
  }

  protected buildForm(): FormGroup {
    return this.fb.group({
      nome:          ['', [Validators.required, Validators.minLength(2), Validators.maxLength(50)]],
      descricao:     ['', [Validators.maxLength(500)]],
      ordemExibicao: [null, [Validators.min(1)]],
    });
  }

  protected override dadosDeApoio(jogoId: number) {
    return forkJoin({
      bonus: this.configApi.listBonus(jogoId),
      aptidoes: this.configApi.listAptidoes(jogoId),
      vantagens: this.configApi.listVantagens(jogoId),
    }).pipe(
      tap((apoio) => {
        this.todosBonus.set(apoio.bonus);
        this.todasAptidoes.set(apoio.aptidoes);
        this.todasVantagens.set(apoio.vantagens);
      }),
    );
  }

  protected override limparDadosDeApoio(): void {
    this.todosBonus.set([]);
    this.todasAptidoes.set([]);
    this.todasVantagens.set([]);
  }

  /**
   * Guarda de todo pedido do diálogo, chamado no envio: a função devolvida diz,
   * na resposta, se ainda é a mesma abertura e o mesmo jogo
   */
  private guardaDoEnvio(): () => boolean {
    const abertura = this.abertura;
    const jogoId = this.currentGameId();
    return () => abertura === this.abertura && jogoId === this.currentGameId();
  }

  /** Aviso de seção: se o diálogo já é outro, diz de qual registro foi */
  private avisarSecao(mensagem: string, registro: string, aindaAqui: () => boolean): void {
    this.toastService.success(aindaAqui() ? mensagem : `${mensagem.replace(/\.$/, '')} (${registro})`, 'Sucesso');
  }

  openDrawer(linha?: ClassePersonagem): void {
    const item = linha && (this.items().find((i) => i.id === linha.id) ?? linha);
    this.openDialog(item);
    this.selectedClasse.set(item ?? null);
    this.abertura++;
    this.secoesAbertas.set(new Set());
    this.drawerVisible.set(true);
    this.limparSubRecursos();
    if (item?.id) {
      this.loadPontosConfig(item.id);
      this.loadVantagensPreDefinidas(item.id);
      this.loadTotalEquipamentos(item.id);
    }
  }

  protected aberta(secao: string): boolean {
    return this.secoesAbertas().has(secao);
  }

  protected alternarSecao(secao: string, abrir: boolean): void {
    this.secoesAbertas.update((atuais) => {
      const novas = new Set(atuais);
      if (abrir) novas.add(secao);
      else novas.delete(secao);
      return novas;
    });
  }

  closeDrawer(): void {
    this.abertura++;
    this.drawerVisible.set(false);
    this.selectedClasse.set(null);
    this.limparSubRecursos();
    this.closeDialog();
  }

  /** Nada de uma classe pode aparecer na outra */
  private limparSubRecursos(): void {
    this.loading.set(false);
    this.pontosConfig.set([]);
    this.totalEquipamentos.set(null);
    this.totalMoedas.set(null);
    this.totalHabilidades.set(null);
    this.vantagensPreDefinidas.set([]);
    this.erroPontos.set(false);
    this.erroVantagens.set(false);
    this.carregandoPontos.set(false);
    this.carregandoVantagens.set(false);
    this.selectedBonusId.set(null);
    this.selectedAptidaoId.set(null);
    this.selectedVantagemId.set(null);
    this.valorPorNivelInput.set(1.0);
    this.bonusAptidaoInput.set(0);
    this.novoNivelVantagem.set(1);
  }

  protected onDrawerVisibleChange(visible: boolean, dialogo: Dialog): void {
    if (visible) return;
    if (this.pendencias().length) dialogo.visible = true;
    this.pedirFechar();
  }

  /** Fechar pelo usuário: nada escolhido e não adicionado some calado */
  protected pedirFechar(): void {
    const pendentes = this.pendencias();
    if (!pendentes.length) {
      this.closeDrawer();
      return;
    }
    this.abrirPendentes(pendentes);
    this.confirmationService.confirm({
      ...avisoAoFechar(pendentes),
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Fechar e descartar',
      rejectLabel: 'Voltar',
      acceptButtonProps: { severity: 'danger' },
      rejectButtonProps: { severity: 'secondary', outlined: true },
      accept: () => this.closeDrawer(),
    });
  }

  private abrirPendentes(pendentes: Pendencia[]): void {
    pendentes.forEach((p) => this.alternarSecao(p.secao, true));
  }

  /** Formulário limpo para o próximo cadastro, com a ordem seguinte */
  private prepararProximo(criada: ClassePersonagem, ordem: number | null): void {
    // O nome que acabou de entrar já vale para a validação de repetido
    this.items.update((itens) => [...itens, criada]);
    this.openDrawer();
    if (ordem != null) this.form.patchValue({ ordemExibicao: ordem + 1 });
    this.host.nativeElement.ownerDocument.getElementById('nome')?.focus();
  }

  override openDialog(item?: ClassePersonagem): void {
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
      next: (classe) => {
        const action = editando ? 'atualizada' : 'criada';
        const mesmoJogo = this.currentGameId() === jogoId;
        // Cancelou, abriu outro ou trocou de jogo antes da resposta: só a lista se atualiza
        if (!aindaAqui() || !this.drawerVisible()) {
          this.toastService.success(`Classe ${action} com sucesso`, 'Sucesso');
          if (mesmoJogo) this.loadData();
          return;
        }
        const pendentes = this.editMode() ? this.pendencias() : [];
        if (pendentes.length) {
          this.abrirPendentes(pendentes);
          this.toastService.warning(
            `Os dados foram salvos, mas ${faltaNasSecoes(pendentes)}`,
            'Atenção',
          );
        } else {
          this.toastService.success(`Classe ${action} com sucesso`, 'Sucesso');
        }
        if (criarOutro) {
          this.prepararProximo(classe, data.ordemExibicao);
        } else if (!this.editMode()) {
          this.selectedClasse.set(classe);
          this.alternarSecao('bonus', true);
          this.editMode.set(true);
          this.currentEditId.set(classe.id);
          this.loadPontosConfig(classe.id);
          this.loadVantagensPreDefinidas(classe.id);
          this.loadTotalEquipamentos(classe.id);
        }
        this.loadData();
        this.loading.set(false);
      },
      error: () => {
        if (aindaAqui()) this.loading.set(false);
      },
    });
  }

  addClasseBonus(): void {
    const classeId = this.selectedClasse()?.id;
    const bonusId = this.selectedBonusId();
    const valorPorNivel = this.valorPorNivelInput();
    if (!classeId || !bonusId || !valorPorNivel) return;
    const aindaAqui = this.guardaDoEnvio();
    const nome = this.selectedClasse()!.nome;
    this.configApi.addClasseBonus(classeId, { bonusId, valorPorNivel })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          if (aindaAqui()) {
            this.selectedBonusId.set(null);
            this.valorPorNivelInput.set(1.0);
          }
          this.refreshSelectedClasse(classeId);
          this.avisarSecao('Bônus adicionado à classe', nome, aindaAqui);
        },
      });
  }

  removeClasseBonus(bonusId: number): void {
    const classeId = this.selectedClasse()?.id;
    if (!classeId) return;
    this.confirmarRemocao('Remover este bônus da classe?', () => {
      const aindaAqui = this.guardaDoEnvio();
      const nome = this.selectedClasse()!.nome;
      this.configApi.removeClasseBonus(classeId, bonusId)
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: () => {
            this.refreshSelectedClasse(classeId);
            this.avisarSecao('Bônus removido da classe', nome, aindaAqui);
          },
        });
    });
  }

  addClasseAptidaoBonus(): void {
    const classeId = this.selectedClasse()?.id;
    const aptidaoId = this.selectedAptidaoId();
    const bonus = this.bonusAptidaoInput();
    if (!classeId || !aptidaoId || bonus === null) return;
    const aindaAqui = this.guardaDoEnvio();
    const nome = this.selectedClasse()!.nome;
    this.configApi.addClasseAptidaoBonus(classeId, { aptidaoId, bonus })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          if (aindaAqui()) {
            this.selectedAptidaoId.set(null);
            this.bonusAptidaoInput.set(0);
          }
          this.refreshSelectedClasse(classeId);
          this.avisarSecao('Aptidão adicionada à classe', nome, aindaAqui);
        },
      });
  }

  removeClasseAptidaoBonus(aptidaoBonusId: number): void {
    const classeId = this.selectedClasse()?.id;
    if (!classeId) return;
    this.confirmarRemocao('Remover esta aptidão da classe?', () => {
      const aindaAqui = this.guardaDoEnvio();
      const nome = this.selectedClasse()!.nome;
      this.configApi.removeClasseAptidaoBonus(classeId, aptidaoBonusId)
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: () => {
            this.refreshSelectedClasse(classeId);
            this.avisarSecao('Aptidão removida da classe', nome, aindaAqui);
          },
        });
    });
  }

  protected loadPontosConfig(classeId: number): void {
    const aindaAqui = this.guardaDoEnvio();
    this.erroPontos.set(false);
    this.carregandoPontos.set(true);
    this.configApi.listClassePontosConfig(classeId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (p) => {
          // Resposta atrasada de outra abertura não mexe na que está na tela
          if (!aindaAqui()) return;
          this.carregandoPontos.set(false);
          this.pontosConfig.set(p);
        },
        error: () => {
          if (!aindaAqui()) return;
          this.carregandoPontos.set(false);
          this.erroPontos.set(true);
        },
      });
  }

  private loadTotalEquipamentos(classeId: number): void {
    const aindaAqui = this.guardaDoEnvio();
    this.configApi.listEquipamentosIniciais('classe', classeId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (lista) => {
          if (aindaAqui()) this.totalEquipamentos.set(lista.length);
        },
        error: () => undefined, // a seção mostra o erro ao ser aberta
      });
  }

  protected loadVantagensPreDefinidas(classeId: number): void {
    const aindaAqui = this.guardaDoEnvio();
    this.erroVantagens.set(false);
    this.carregandoVantagens.set(true);
    this.configApi.listClasseVantagensPreDefinidas(classeId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (v) => {
          // Resposta atrasada de outra abertura não mexe na que está na tela
          if (!aindaAqui()) return;
          this.carregandoVantagens.set(false);
          this.vantagensPreDefinidas.set(v);
        },
        error: () => {
          if (!aindaAqui()) return;
          this.carregandoVantagens.set(false);
          this.erroVantagens.set(true);
        },
      });
  }

  salvarPontos({ id, dto }: SalvarPontosDoNivel): void {
    const classeId = this.selectedClasse()?.id;
    if (!classeId) return;
    const pedido$ = id
      ? this.configApi.updateClassePontosConfig(classeId, id, dto)
      : this.configApi.addClassePontosConfig(classeId, dto);
    const aindaAqui = this.guardaDoEnvio();
    const nome = this.selectedClasse()!.nome;
    pedido$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        if (this.selectedClasse()?.id === classeId) this.loadPontosConfig(classeId);
        this.avisarSecao(id ? 'Pontos do nível atualizados' : 'Pontos do nível adicionados', nome, aindaAqui);
      },
      error: () => undefined, // o interceptor já mostra a mensagem do back
    });
  }

  confirmRemoveClassePontos(pontosConfigId: number): void {
    this.confirmationService.confirm({
      message: 'Remover a configuração de pontos deste nível?',
      header: 'Confirmar Remoção',
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Sim, remover',
      rejectLabel: 'Cancelar',
      acceptButtonProps: { severity: 'danger' },
      rejectButtonProps: { severity: 'secondary', outlined: true },
      accept: () => {
        const classeId = this.selectedClasse()?.id;
        if (!classeId) return;
        const aindaAqui = this.guardaDoEnvio();
        const nome = this.selectedClasse()!.nome;
        this.configApi.removeClassePontosConfig(classeId, pontosConfigId)
          .pipe(takeUntilDestroyed(this.destroyRef))
          .subscribe({
            next: () => {
              if (this.selectedClasse()?.id === classeId) this.loadPontosConfig(classeId);
              this.avisarSecao('Pontos do nível removidos', nome, aindaAqui);
            },
          });
      },
    });
  }

  addClasseVantagemPreDefinida(): void {
    const classeId = this.selectedClasse()?.id;
    const vantagemId = this.selectedVantagemId();
    if (!classeId || !vantagemId || this.novoNivelVantagem() < 1) return;
    const dto: ClasseVantagemPreDefinidaRequest = {
      nivel: this.novoNivelVantagem(),
      vantagemConfigId: vantagemId,
    };
    const aindaAqui = this.guardaDoEnvio();
    const nome = this.selectedClasse()!.nome;
    this.configApi.addClasseVantagemPreDefinida(classeId, dto)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          if (aindaAqui()) {
            this.selectedVantagemId.set(null);
            this.novoNivelVantagem.set(1);
          }
          if (this.selectedClasse()?.id === classeId) this.loadVantagensPreDefinidas(classeId);
          this.avisarSecao('Vantagem pré-definida adicionada', nome, aindaAqui);
        },
        error: () => undefined, // o interceptor já mostra a mensagem do back
      });
  }

  confirmRemoveClasseVantagem(predefinidaId: number): void {
    this.confirmationService.confirm({
      message: 'Remover esta vantagem pré-definida?',
      header: 'Confirmar Remoção',
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Sim, remover',
      rejectLabel: 'Cancelar',
      acceptButtonProps: { severity: 'danger' },
      rejectButtonProps: { severity: 'secondary', outlined: true },
      accept: () => {
        const classeId = this.selectedClasse()?.id;
        if (!classeId) return;
        const aindaAqui = this.guardaDoEnvio();
        const nome = this.selectedClasse()!.nome;
        this.configApi.removeClasseVantagemPreDefinida(classeId, predefinidaId)
          .pipe(takeUntilDestroyed(this.destroyRef))
          .subscribe({
            next: () => {
              if (this.selectedClasse()?.id === classeId) this.loadVantagensPreDefinidas(classeId);
              this.avisarSecao('Vantagem removida', nome, aindaAqui);
            },
          });
      },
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

  private refreshSelectedClasse(classeId: number): void {
    this.configApi.getClasse(classeId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (atual) => {
          // A lista também precisa saber: é dela que "Editar" e as colunas leem
          this.items.update((itens) => itens.map((i) => (i.id === atual.id ? atual : i)));
          if (this.selectedClasse()?.id === atual.id) this.selectedClasse.set(atual);
        },
      });
  }

  override confirmDelete(id: number): void {
    this.confirmationService.confirm({
      message: 'Tem certeza que deseja excluir esta Classe? Esta ação não pode ser desfeita.',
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
    this.configApi.reordenarClasses(jogoId, { itens: payload.map((p) => ({ id: p.itemId, ordemExibicao: p.novaOrdem })) })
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
}
