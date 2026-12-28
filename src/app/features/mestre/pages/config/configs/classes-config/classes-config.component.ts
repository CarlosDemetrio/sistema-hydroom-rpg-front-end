import { Component, ElementRef, ViewChild, computed, inject, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { AvisoNaoSalvoComponent } from '@shared/components/aviso-nao-salvo/aviso-nao-salvo.component';
import { FormGroup, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { Observable, forkJoin, tap } from 'rxjs';
import { ConfirmationService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { Dialog, DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { MultiSelectModule } from 'primeng/multiselect';
import { TabsModule } from 'primeng/tabs';
import { ToggleSwitchModule } from 'primeng/toggleswitch';
import { TextareaModule } from 'primeng/textarea';

import { BaseConfigComponent } from '@shared/components/base-config/base-config.component';
import {
  BaseConfigTableComponent,
  ConfigTableColumn,
} from '@shared/components/base-config/base-config-table.component';
import { ClassePersonagem, BonusConfig, AptidaoConfig, Raca } from '@core/models';
import { ClassePontosConfig } from '@core/models/classe-pontos-config.model';
import { ClasseVantagemPreDefinida, ClasseVantagemPreDefinidaRequest } from '@core/models/classe-vantagem-predefinida.model';
import { VantagemConfig } from '@core/models/vantagem-config.model';
import { ClasseConfigService } from '@core/services/business/config';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { AjudaComponent } from '@shared/ajuda/ajuda.component';
import { Aba, comSinal, Pendencia, faltaNasAbas, avisoAoFechar, resumir } from './resumo-config';
import { uniqueNameValidator } from '@shared/validators/config-validators';
import { ClasseEquipInicialComponent } from './classe-equipamento-inicial/classe-equip-inicial.component';
import { Ganho, TipoDeGanho, ganhoDePontos } from './por-nivel/por-nivel';
import { MudarGanho, OpcaoDeGanho, PontosDeGanho, PorGanho, PorNivelComponent } from './por-nivel/por-nivel.component';
import { ListaDeValoresComponent, LinhaDeValor } from './sempre/lista-de-valores.component';
import { DinheiroInicialComponent } from '../dinheiro-inicial/dinheiro-inicial.component';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';
import { CargaPropria, HabilidadesDaClasse } from './classe-habilidades/habilidades-da-classe.service';
import { HabilidadesConfigComponent } from '../habilidades-config/habilidades-config.component';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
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
    MultiSelectModule,
    ToggleSwitchModule,
    TabsModule,
    NgTemplateOutlet,
    RouterLink,
    AjudaComponent,
    TextareaModule,
    BaseConfigTableComponent,
    ClasseEquipInicialComponent,
    PorNivelComponent,
    ListaDeValoresComponent,
    HabilidadesConfigComponent,
    CargaPropria,
  ],
  providers: [ConfirmationService, HabilidadesDaClasse],
  styles: `
    :host ::ng-deep .rodape-form .p-button {
      min-height: 44px;
    }

    /* Campo em que se digita não leva setas; a altura é a do toque */
    :host ::ng-deep .p-inputnumber-input {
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
              <!-- Só com a aba à vista: escondido, o campo mede a altura como zero -->
              @if (!editMode() || aba() === 'nome') {
                <textarea pTextarea id="descricao" formControlName="descricao" [rows]="4" maxlength="2000"
                  placeholder="Descreva a classe, suas habilidades e estilo de jogo..." [autoResize]="true"></textarea>
              }
            </div>

            <div class="flex flex-column gap-2">
              <label for="racaIds" class="font-semibold">Só para as raças</label>
              <p-multiselect inputId="racaIds" formControlName="racaIds" [options]="todasRacas()" optionLabel="nome"
                optionValue="id" placeholder="Qualquer raça" display="chip" [showClear]="true" appendTo="body"
                class="w-full" emptyMessage="Nenhuma raça cadastrada" />
              <small class="text-color-secondary">Vazio: qualquer raça.</small>
            </div>

            <div class="flex align-items-center gap-2" style="min-height: 44px">
              <p-toggleswitch inputId="insolita" formControlName="insolita" />
              <label for="insolita" class="font-semibold">Insólita: só o Mestre concede</label>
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
                  [emTodoNivel]="emTodoNivel()" [rodape]="rodapeDoNivel()"
                  vazio="Esta classe ainda não dá nada por nível."
                  [carregando]="carregandoNivel()" [erro]="erroDoNivel()"
                  [gravando]="gravandoNivel() || habilidades.gravando()" [recusa]="habilidades.recusa()"
                  (por)="por($event)" (mudar)="mudar($event)" (tirar)="tirar($event)" (abrir)="abrirNoDetalhe($event)"
                  (criarNova)="habilidades.criarNova($event)" (irParaSempre)="aba.set('sempre')"
                  (tentarNovamente)="recarregarNivel()" (mexeu)="habilidades.recusa.set(null)" />
                }
              </div>
            </p-tabpanel>

            <p-tabpanel value="sempre">
              <div class="flex flex-column gap-4">
                <small class="font-semibold">{{ jaFicaSalvo }}</small>
                <small class="text-color-secondary">Mudar, adicionar ou tirar aqui recalcula as fichas desta classe.</small>
                <section class="flex flex-column gap-2">
                  <div class="flex align-items-center gap-1">
                    <h3 class="text-base font-semibold m-0">Bônus por nível</h3>
                    <app-ajuda chave="config.classe.bonus" />
                  </div>
                  @if (todosBonus().length === 0) {
                    <p-message severity="warn">
                      <span>
                        Este jogo ainda não tem bônus.
                        <a routerLink="/mestre/config/bonus" class="font-semibold" style="color: var(--p-primary-color)">Cadastrar bônus</a>
                      </span>
                    </p-message>
                  }
                  @if (drawerVisible()) {
                  <app-lista-de-valores #listaBonus chave="bonus" [linhas]="linhasDeBonus()" [opcoes]="bonusDisponiveis()"
                    [escolha]="selectedBonusId()" [valor]="valorPorNivelInput()" rotulo="Bônus" rotuloValor="Valor por nível"
                    botao="Adicionar bônus" sufixo=" por nível" [passo]="0.5" [casas]="2" [exemplo]="true" [aceitaZero]="false"
                    vazio="Nenhum bônus configurado. A classe não soma nada aos bônus do jogo."
                    [semOpcoes]="todosBonus().length ? 'Todos os bônus do jogo já estão nesta classe.' : ''"
                    (escolhaMudou)="selectedBonusId.set($event)" (valorMudou)="valorPorNivelInput.set($event!)"
                    (adicionar)="addClasseBonus()" (mudarValor)="mudarBonus($event)" (tirar)="removeClasseBonus($event)"
                    (desistiu)="selectedBonusId.set(null); valorPorNivelInput.set(1)" />
                  }
                </section>
                @if (comAptidoes()) {
                  <section class="flex flex-column gap-2">
                    <div class="flex align-items-center gap-1">
                      <h3 class="text-base font-semibold m-0">Aptidões</h3>
                      <app-ajuda chave="config.classe.aptidoes" />
                    </div>
                    @if (todasAptidoes().length === 0) {
                      <p-message severity="warn">
                        <span>
                          Este jogo ainda não tem aptidões.
                          <a routerLink="/mestre/config/aptidoes" class="font-semibold" style="color: var(--p-primary-color)">Cadastrar aptidões</a>
                        </span>
                      </p-message>
                    }
                    @if (drawerVisible()) {
                  <app-lista-de-valores #listaAptidoes chave="aptidao" [linhas]="linhasDeAptidao()"
                      [opcoes]="aptidoesDisponiveis()" [escolha]="selectedAptidaoId()" [valor]="bonusAptidaoInput()"
                      rotulo="Aptidão" rotuloValor="Bônus fixo" botao="Adicionar aptidão"
                      vazio="Nenhuma aptidão com bônus. Personagens desta classe não ganham bônus em aptidões."
                      [semOpcoes]="todasAptidoes().length ? 'Todas as aptidões do jogo já estão nesta classe.' : ''"
                      (escolhaMudou)="selectedAptidaoId.set($event)" (valorMudou)="bonusAptidaoInput.set($event!)"
                      (adicionar)="addClasseAptidaoBonus()" (mudarValor)="mudarAptidaoBonus($event)"
                      (tirar)="removeClasseAptidaoBonus($event)"
                      (desistiu)="selectedAptidaoId.set(null); bonusAptidaoInput.set(0)" />
                  }
                  </section>
                }
              </div>
            </p-tabpanel>

            <p-tabpanel value="comeca">
              <div class="flex flex-column gap-4">
                <small class="font-semibold">{{ jaFicaSalvo }}</small>
                @if (drawerVisible() && selectedClasse(); as classe) {
                  <app-classe-equip-inicial [donoId]="classe.id" [jogoId]="classe.jogoId" />
                  <app-dinheiro-inicial [donoId]="classe.id" [jogoId]="classe.jogoId" />
                }
              </div>
            </p-tabpanel>

            <p-tabpanel value="nome">
              <ng-container *ngTemplateOutlet="dados" />
            </p-tabpanel>
          </p-tabpanels>
        </p-tabs>
      }

      @if (drawerVisible() && habilidades.criando(); as pedido) {
        <app-habilidades-config appCargaPropria [novaNaClasse]="pedido" (concluiu)="habilidades.criou(fecharFormulario())" />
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
              <p-button label="Criar Classe" icon="pi pi-check" styleClass="w-full" [loading]="loading()" (onClick)="save()" />
            } @else if (aba() === 'nome') {
              <p-button label="Salvar nome e descrição" icon="pi pi-check" styleClass="w-full" [loading]="loading()"
                (onClick)="save()" />
            }
          </div>
        </div>
      </ng-template>
    </p-dialog>

    @if (drawerVisible() && noDetalhe(); as d) {
      <app-detalhe-gaveta [sobreposta]="true" [tipo]="d.tipo" [jogoId]="currentGameId()" [linhas]="d.linhas"
        [itens]="d.linhas" [indice]="d.aberto ? 0 : null" [podeEditar]="true"
        (editar)="editarNoCadastro(d.tipo)" [antesDeIr]="antesDeSairDoDetalhe"
        (fechou)="fecharNoDetalhe()" />
    }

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
  private router = inject(Router);
  protected readonly habilidades = inject(HabilidadesDaClasse);
  protected readonly tela = inject(TelaCelular);

  protected drawerVisible = signal(false);
  /** Muda a cada abrir e fechar: identifica o diálogo de onde saiu um envio */
  private abertura = 0;
  @ViewChild(DinheiroInicialComponent) private dinheiroInicial?: DinheiroInicialComponent;
  @ViewChild(PorNivelComponent) private porNivelFilho?: PorNivelComponent;
  @ViewChild('listaBonus') private listaBonus?: ListaDeValoresComponent;
  @ViewChild('listaAptidoes') private listaAptidoes?: ListaDeValoresComponent;
  protected comHabilidades = computed(() => this.partes.ligada('HABILIDADES', this.currentGameId()));
  protected loading = signal(false);
  protected searchQuery = signal('');
  protected aba = signal<Aba>('nivel');
  protected selectedClasse = signal<ClassePersonagem | null>(null);
  protected readonly jaFicaSalvo = 'O que você põe, muda ou tira aqui já fica salvo.';
  /** Habilidade ou vantagem aberta pelo nome, na aba Por nível */
  protected noDetalhe = signal<{ tipo: 'habilidade' | 'vantagem'; linhas: unknown[]; aberto: boolean } | null>(null);
  protected gravandoNivel = signal(false);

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
  protected vantagensPreDefinidas = signal<ClasseVantagemPreDefinida[]>([]);
  protected todasVantagens = signal<VantagemConfig[]>([]);
  protected todasRacas = signal<Raca[]>([]);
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

  protected ganhos = computed((): Ganho[] => [
    ...(this.comHabilidades() ? this.habilidades.ganhos() : []),
    ...[...this.vantagensPreDefinidas()]
      .sort((a, b) => a.vantagemConfigNome.localeCompare(b.vantagemConfigNome))
      .map((v) => ({ tipo: 'VANTAGEM' as const, id: v.id, nivel: v.nivel, nome: v.vantagemConfigNome, apoio: 'Vantagem' })),
    ...this.pontosConfig().map(ganhoDePontos),
  ]);

  /** Sem a lista carregada não se põe: não daria para saber o que já tem */
  protected tiposDeGanho = computed((): TipoDeGanho[] => [
    ...(this.comHabilidades() && this.habilidades.todas() !== null ? ['HABILIDADE' as const] : []),
    ...(!this.carregandoVantagens() && !this.erroVantagens() ? ['VANTAGEM' as const] : []),
    ...(!this.carregandoPontos() && !this.erroPontos() ? ['PONTOS' as const] : []),
  ]);

  protected opcoesDeGanho = computed((): Partial<Record<TipoDeGanho, OpcaoDeGanho[]>> => ({
    HABILIDADE: this.habilidades.paraAdicionar().map((h) => ({ id: h.id, nome: h.nome, nivel: h.nivelMinimo })),
    VANTAGEM: this.todasVantagens().map((v) => ({ id: v.id, nome: v.nome, titulo: v.tipoVantagem === 'TITULO' })),
  }));

  protected emTodoNivel = computed(() => {
    const bonus = this.selectedClasse()?.bonusConfig ?? [];
    return bonus.length
      ? `Em todo nível: ${bonus.map((b) => `${comSinal(b.valorPorNivel)} ${b.bonusNome || '(excluído)'}`).join(', ')}`
      : '';
  });

  protected rodapeDoNivel = computed(() => this.comHabilidades()
    ? [this.habilidades.deTodas(),
      'Quem já tem continua com ela; quem já passou do nível não a recebe sozinho, mas a vê como disponível na ficha.',
    ].filter(Boolean).join(' ')
    : '');

  protected carregandoNivel = computed(() => this.carregandoPontos() || this.carregandoVantagens()
    || (this.comHabilidades() && this.habilidades.todas() === null && !this.habilidades.erro()));

  protected erroDoNivel = computed(() => [
    this.comHabilidades() && this.habilidades.erro() ? 'Não foi possível carregar as habilidades.' : '',
    this.erroVantagens() ? 'Não foi possível carregar as vantagens pré-definidas.' : '',
    this.erroPontos() ? 'Não foi possível carregar os pontos por nível.' : '',
  ].filter(Boolean).join(' ') || null);

  protected linhasDeBonus = computed((): LinhaDeValor[] => (this.selectedClasse()?.bonusConfig ?? []).map((b) => ({
    id: b.id, nome: b.bonusNome, valor: b.valorPorNivel, apoio: this.getBonusFormula(b.bonusId),
  })));

  protected linhasDeAptidao = computed((): LinhaDeValor[] => (this.selectedClasse()?.aptidaoBonus ?? [])
    .map((a) => ({ id: a.id, nome: a.aptidaoNome, valor: a.bonus })));

  protected bonusDisponiveis = computed(() => {
    const ja = new Set((this.selectedClasse()?.bonusConfig ?? []).map((b) => b.bonusId));
    return this.todosBonus().filter((b) => !ja.has(b.id));
  });

  protected aptidoesDisponiveis = computed(() => {
    const ja = new Set((this.selectedClasse()?.aptidaoBonus ?? []).map((a) => a.aptidaoId));
    return this.todasAptidoes().filter((a) => !ja.has(a.id));
  });

  /** O que foi escolhido ou digitado numa aba e ainda não entrou */
  private pendencias(): Pendencia[] {
    const nome: Pendencia | false = !!this.form?.dirty
      && { aba: 'nome', nome: 'Nome e descrição', botao: 'Salvar nome e descrição' };
    if (!this.editMode()) return [nome].filter((p): p is Pendencia => !!p);
    const mudou = (valor: number | null, inicial: number) => valor != null && valor !== inicial;
    const itens: (Pendencia | false | undefined)[] = [
      (this.selectedBonusId() !== null || mudou(this.valorPorNivelInput(), 1) || this.listaBonus?.temPendencia()) &&
        { aba: 'sempre', nome: 'Bônus' },
      (this.selectedAptidaoId() !== null || mudou(this.bonusAptidaoInput(), 0) || this.listaAptidoes?.temPendencia()) &&
        { aba: 'sempre', nome: 'Aptidões' },
      this.porNivelFilho?.temPendencia() && { aba: 'nivel', nome: 'Por nível' },
      this.dinheiroInicial?.temPendencia() && { aba: 'comeca', nome: 'Dinheiro inicial', botao: 'Salvar dinheiro inicial' },
      nome,
    ];
    return itens.filter((p): p is Pendencia => !!p);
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
      descricao:     ['', [Validators.maxLength(2000)]],
      ordemExibicao: [null, [Validators.min(1)]],
      racaIds:       [[] as number[]],
      insolita:      [false],
    });
  }

  protected override dadosDeApoio(jogoId: number) {
    return forkJoin({
      bonus: this.configApi.listBonus(jogoId),
      aptidoes: this.configApi.listAptidoes(jogoId),
      vantagens: this.configApi.listVantagens(jogoId),
      racas: this.configApi.listRacas(jogoId),
    }).pipe(
      tap((apoio) => {
        this.todosBonus.set(apoio.bonus);
        this.todasAptidoes.set(apoio.aptidoes);
        this.todasVantagens.set(apoio.vantagens);
        this.todasRacas.set(apoio.racas);
      }),
    );
  }

  protected override limparDadosDeApoio(): void {
    this.todosBonus.set([]);
    this.todasAptidoes.set([]);
    this.todasVantagens.set([]);
    this.todasRacas.set([]);
  }

  /**
   * Guarda de todo pedido do diálogo, chamado no envio: a função devolvida diz,
   * na resposta, se ainda é a mesma abertura e o mesmo jogo
   */
  /** O nome salvo, não o que está sendo digitado */
  protected titulo(): string {
    if (!this.editMode()) return 'Nova Classe';
    const salvo = this.items().find((i) => i.id === this.currentEditId()) ?? this.selectedClasse();
    return salvo?.nome ?? '';
  }

  protected ajudasDoNivel() {
    return {
      PONTOS: { chave: 'config.classe.pontos' as const, valores: { aptidao: this.comAptidoes() ? null : ' ' } },
      VANTAGEM: { chave: 'config.classe.vantagens' as const },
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

  openDrawer(linha?: ClassePersonagem): void {
    const item = linha && (this.items().find((i) => i.id === linha.id) ?? linha);
    this.openDialog(item);
    this.selectedClasse.set(item ?? null);
    this.abertura++;
    this.aba.set('nivel');
    this.drawerVisible.set(true);
    this.limparSubRecursos();
    this.habilidades.definirClasses(this.items());
    if (item?.id) this.carregarDaClasse(item.id);
  }

  private carregarDaClasse(classeId: number): void {
    this.loadPontosConfig(classeId);
    this.loadVantagensPreDefinidas(classeId);
    if (this.comHabilidades()) this.habilidades.abrir(classeId, this.currentGameId()!);
  }

  protected irParaAba(aba: string | number | undefined): void {
    this.aba.set(aba as Aba);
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
    this.vantagensPreDefinidas.set([]);
    this.erroPontos.set(false);
    this.erroVantagens.set(false);
    this.carregandoPontos.set(false);
    this.carregandoVantagens.set(false);
    this.gravandoNivel.set(false);
    this.noDetalhe.set(null);
    this.habilidades.abrir(null, this.currentGameId() ?? 0);
    this.selectedBonusId.set(null);
    this.selectedAptidaoId.set(null);
    this.valorPorNivelInput.set(1.0);
    this.bonusAptidaoInput.set(0);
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
    const digitado = JSON.stringify(this.form.value);
    // O X do campo devolve nulo, que no servidor quer dizer "não mexa"
    const data = { ...this.form.value, racaIds: this.form.value.racaIds ?? [] };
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
        // O que foi gravado deixa de estar pendente; o que se digitou enquanto ia, não
        if (JSON.stringify(this.form.value) === digitado) this.form.markAsPristine();
        const pendentes = this.editMode() ? this.pendencias() : [];
        if (pendentes.length) {
          this.abrirPendentes(pendentes);
          this.toastService.warning(
            `Os dados foram salvos, mas ${faltaNasAbas(pendentes)}`,
            'Atenção',
          );
        } else {
          this.toastService.success(`Classe ${action} com sucesso`, 'Sucesso');
        }
        if (criarOutro) {
          this.prepararProximo(classe, data.ordemExibicao);
        } else if (!this.editMode()) {
          this.selectedClasse.set(classe);
          this.aba.set('nivel');
          this.editMode.set(true);
          this.currentEditId.set(classe.id);
          this.habilidades.definirClasses([...this.items(), classe]);
          this.carregarDaClasse(classe.id);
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
    this.confirmarRemocao('Remover este bônus da classe? As fichas desta classe serão recalculadas.', () => {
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
    this.confirmarRemocao('Remover esta aptidão da classe? As fichas desta classe serão recalculadas.', () => {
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

  protected mudarBonus({ id, valor }: { id: number; valor: number }): void {
    this.mudarNaClasse((classeId) => this.configApi.updateClasseBonus(classeId, id, valor), 'Bônus da classe mudado');
  }

  protected mudarAptidaoBonus({ id, valor }: { id: number; valor: number }): void {
    this.mudarNaClasse((classeId) => this.configApi.updateClasseAptidaoBonus(classeId, id, valor), 'Aptidão da classe mudada');
  }

  private mudarNaClasse(pedido: (classeId: number) => Observable<unknown>, mensagem: string): void {
    const classe = this.selectedClasse();
    if (!classe) return;
    const aindaAqui = this.guardaDoEnvio();
    pedido(classe.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.refreshSelectedClasse(classe.id);
        this.avisarSecao(mensagem, classe.nome, aindaAqui);
      },
      error: () => undefined, // o interceptor já mostra a mensagem do back
    });
  }

  // ─── Aba Por nível ────────────────────────────────────────────────────────

  protected por(pedido: PorGanho): void {
    if (pedido.tipo === 'PONTOS') this.salvarPontos({ id: null, dto: pedido.pontos });
    else if (pedido.tipo === 'VANTAGEM') this.addClasseVantagemPreDefinida(pedido.id, pedido.nivel);
    else this.habilidades.adicionar(pedido.id, pedido.nivel, this.fecharFormulario());
  }

  protected mudar({ ganho, nivel, pontos }: MudarGanho): void {
    if (ganho.tipo === 'PONTOS') this.salvarPontos({ id: ganho.id, dto: pontos! });
    else if (ganho.tipo === 'VANTAGEM') this.mudarNivelDaVantagem(ganho.id, nivel!);
    else this.habilidades.mudarNivel(ganho.id, nivel, this.fecharFormulario());
  }

  protected tirar(ganho: Ganho): void {
    if (ganho.tipo === 'PONTOS') this.confirmRemoveClassePontos(ganho.id);
    else if (ganho.tipo === 'VANTAGEM') this.confirmRemoveClasseVantagem(ganho.id);
    else this.habilidades.tirar(ganho.id);
  }

  /** Gravou: o formulário fecha, se o diálogo ainda for o mesmo */
  protected fecharFormulario(): () => void {
    const aindaAqui = this.guardaDoEnvio();
    return () => {
      if (aindaAqui()) this.porNivelFilho?.fechar();
    };
  }

  protected recarregarNivel(): void {
    const classeId = this.selectedClasse()!.id;
    if (this.habilidades.erro()) this.habilidades.carregar();
    if (this.erroPontos()) this.loadPontosConfig(classeId);
    if (this.erroVantagens()) this.loadVantagensPreDefinidas(classeId);
  }

  protected abrirNoDetalhe(ganho: Ganho): void {
    const tipo = ganho.tipo === 'HABILIDADE' ? 'habilidade' : 'vantagem';
    const id = tipo === 'habilidade' ? ganho.id : this.vantagensPreDefinidas().find((v) => v.id === ganho.id)?.vantagemConfigId;
    const lista: { id: number }[] = (tipo === 'habilidade' ? this.habilidades.todas() : this.todasVantagens()) ?? [];
    const registro = lista.find((r) => r.id === id);
    if (registro) this.noDetalhe.set({ tipo, linhas: [registro], aberto: true });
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
  protected editarNoCadastro(tipo: 'habilidade' | 'vantagem'): void {
    const busca = (this.noDetalhe()?.linhas[0] as { nome?: string } | undefined)?.nome;
    this.fecharNoDetalhe();
    this.pedirFechar(() => void this.router.navigate(
      ['/mestre/config', tipo === 'habilidade' ? 'habilidades' : 'vantagens'], { queryParams: { busca } }));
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

  salvarPontos({ id, dto }: { id: number | null; dto: PontosDeGanho }): void {
    const classeId = this.selectedClasse()?.id;
    if (!classeId) return;
    const pedido$ = id
      ? this.configApi.updateClassePontosConfig(classeId, id, dto)
      : this.configApi.addClassePontosConfig(classeId, dto);
    const aindaAqui = this.guardaDoEnvio();
    const nome = this.selectedClasse()!.nome;
    this.gravandoNivel.set(true);
    pedido$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        if (aindaAqui()) {
          this.gravandoNivel.set(false);
          this.porNivelFilho?.fechar();
        }
        if (this.selectedClasse()?.id === classeId) this.loadPontosConfig(classeId);
        this.avisarSecao(id ? 'Pontos do nível atualizados' : 'Pontos do nível adicionados', nome, aindaAqui);
      },
      // o interceptor já mostra a mensagem do back
      error: () => {
        if (aindaAqui()) this.gravandoNivel.set(false);
      },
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

  addClasseVantagemPreDefinida(vantagemId: number, nivel: number): void {
    const classeId = this.selectedClasse()?.id;
    if (!classeId || !vantagemId || nivel < 1) return;
    const dto: ClasseVantagemPreDefinidaRequest = { nivel, vantagemConfigId: vantagemId };
    const aindaAqui = this.guardaDoEnvio();
    const nome = this.selectedClasse()!.nome;
    this.gravandoNivel.set(true);
    this.configApi.addClasseVantagemPreDefinida(classeId, dto)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          if (aindaAqui()) {
            this.gravandoNivel.set(false);
            this.porNivelFilho?.fechar();
          }
          if (this.selectedClasse()?.id === classeId) this.loadVantagensPreDefinidas(classeId);
          this.avisarSecao('Vantagem pré-definida adicionada', nome, aindaAqui);
        },
        // o interceptor já mostra a mensagem do back
        error: () => {
          if (aindaAqui()) this.gravandoNivel.set(false);
        },
      });
  }

  /** Não há PUT: põe no nível novo e só depois tira do antigo */
  private mudarNivelDaVantagem(predefinidaId: number, nivel: number): void {
    const classe = this.selectedClasse();
    const antiga = this.vantagensPreDefinidas().find((v) => v.id === predefinidaId);
    if (!classe || !antiga) return;
    const aindaAqui = this.guardaDoEnvio();
    const reler = () => {
      if (aindaAqui()) {
        this.gravandoNivel.set(false);
        this.porNivelFilho?.fechar();
      }
      if (this.selectedClasse()?.id === classe.id) this.loadVantagensPreDefinidas(classe.id);
    };
    this.gravandoNivel.set(true);
    this.configApi.addClasseVantagemPreDefinida(classe.id, { nivel, vantagemConfigId: antiga.vantagemConfigId })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.configApi.removeClasseVantagemPreDefinida(classe.id, predefinidaId)
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe({
              next: () => {
                reler();
                this.avisarSecao('Nível da vantagem mudado', classe.nome, aindaAqui);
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
