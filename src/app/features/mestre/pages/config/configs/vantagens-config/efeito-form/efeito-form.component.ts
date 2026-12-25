import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from '@openng/optimus-ui/button';
import { InputNumberModule } from '@openng/optimus-ui/inputnumber';
import { InputTextModule } from '@openng/optimus-ui/inputtext';
import { SelectModule } from '@openng/optimus-ui/select';
import { SliderModule } from '@openng/optimus-ui/slider';
import { TagModule } from '@openng/optimus-ui/tag';
import { TextareaModule } from '@openng/optimus-ui/textarea';
import { ToggleSwitchModule } from '@openng/optimus-ui/toggleswitch';

import { AtributoConfig } from '@core/models/atributo-config.model';
import { AptidaoConfig } from '@core/models/aptidao-config.model';
import { BonusConfig, DadoProspeccaoConfig, MembroCorpoConfig } from '@core/models/config.models';
import { TipoEfeito, CriarVantagemEfeitoDto } from '@core/models/vantagem-efeito.model';
import { AjudaComponent } from '../../../../../../../shared/ajuda/ajuda.component';
import { DadoUpPreviewComponent } from './dado-up-preview/dado-up-preview.component';
import { PartesJogoService, type Parte } from '@core/services/regras/partes-jogo.service';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';
import { FormulaEditorComponent } from '../../../../../../../shared/components/formula-editor/formula-editor.component';
import { compilarFormula } from '../../../../../../../shared/components/formula-editor/formula-parser';
import { menos } from '@shared/sinal-de-menos';

/** Opção unificada para o dropdown de campo alvo da fórmula customizada. */
export interface CampoAlvoOption {
  id: number;
  nome: string;
  /** 'atributo' | 'bonus' — determina qual FK preencher no DTO */
  tipo: 'atributo' | 'bonus';
  /** Sigla exibida no hint de variáveis disponíveis (ex: FOR, BBA) */
  sigla: string | null;
}

export interface TipoEfeitoOption {
  label: string;
  value: TipoEfeito;
  descricao: string;
}

export function rotuloTipoEfeito(tipo: TipoEfeito): string {
  return TIPOS_EFEITO.find((t) => t.value === tipo)?.label ?? tipo;
}

/** Efeito que só existe com a parte ligada no jogo */
const PARTE_DO_EFEITO: Partial<Record<TipoEfeito, Parte>> = {
  BONUS_APTIDAO: 'APTIDOES',
  BONUS_ESSENCIA: 'ESSENCIA',
  BONUS_VIDA_MEMBRO: 'DANO_MEMBRO',
};

const TIPOS_EFEITO: TipoEfeitoOption[] = [
  {
    value: 'BONUS_ATRIBUTO',
    label: 'Bônus em Atributo',
    descricao: 'Adiciona um valor fixo e/ou por nível a um atributo específico (ex: +2 em Força).',
  },
  {
    value: 'BONUS_APTIDAO',
    label: 'Bônus em Aptidão',
    descricao: 'Adiciona um valor fixo e/ou por nível a uma aptidão específica.',
  },
  {
    value: 'BONUS_DERIVADO',
    label: 'Bônus em Derivado',
    descricao: 'Adiciona um valor a um bônus derivado (BBA, BBM, Defesa, etc.).',
  },
  {
    value: 'BONUS_VIDA',
    label: 'Bônus em Vida Total',
    descricao: 'Aumenta o total de Pontos de Vida do personagem.',
  },
  {
    value: 'BONUS_VIDA_MEMBRO',
    label: 'Bônus em Vida de Membro',
    descricao: 'Aumenta os Pontos de Vida de um membro específico do corpo.',
  },
  {
    value: 'BONUS_ESSENCIA',
    label: 'Bônus em Essência',
    descricao: 'Aumenta a capacidade máxima de Essência do personagem.',
  },
  {
    value: 'DADO_UP',
    label: 'Avanço de Dado (Dado Up)',
    descricao: 'Cada nível desta vantagem avança o dado uma posição na sequência.',
  },
  {
    value: 'FORMULA_CUSTOMIZADA',
    label: 'Fórmula Customizada',
    descricao: 'Soma o resultado de uma conta num atributo ou bônus. Escolha o campo alvo e escreva a fórmula.',
  },
];

interface EfeitoFormState {
  atributoAlvoId: number | null;
  aptidaoAlvoId: number | null;
  bonusAlvoId: number | null;
  membroAlvoId: number | null;
  valorFixo: number | null;
  valorPorNivel: number | null;
  formula: string;
  descricaoEfeito: string;
  /** Campo alvo selecionado para FORMULA_CUSTOMIZADA (atributo ou bônus) */
  campoAlvoFormula: CampoAlvoOption | null;
  /** Texto da fórmula customizada */
  formulaCustomizada: string;
  dadoNome: string;
  /** "3, 4, 6, 8"; vazio usa os dados do jogo */
  dadoFaces: string;
  dadoReinicia: boolean;
}

/** Como no back: de 1 a 20 inteiros de 2 a 100. Vazio dá lista vazia; fora disso, nulo. */
export function lerFaces(texto: string): number[] | null {
  if (!texto.trim()) return [];
  const partes = texto.split(',').map((p) => p.trim());
  const valida = partes.length <= 20 && partes.every((p) => /^\d{1,3}$/.test(p) && +p >= 2 && +p <= 100);
  return valida ? partes.map(Number) : null;
}

@Component({
  selector: 'app-efeito-form',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    VOLTAR_FECHA,
    FormsModule,
    RouterLink,
    ButtonModule,
    InputNumberModule,
    InputTextModule,
    SelectModule,
    SliderModule,
    TagModule,
    TextareaModule,
    ToggleSwitchModule,
    AjudaComponent,
    DadoUpPreviewComponent,
    FormulaEditorComponent,
  ],
  template: `
    <div class="flex flex-column gap-3">

      <!-- Tipo de efeito -->
      <div class="flex flex-column gap-2">
        <div class="flex align-items-center gap-1">
          <label for="efeito-tipo" class="font-semibold">Tipo de efeito <span class="text-red-500">*</span></label>
          <app-ajuda chave="config.vantagem.tipoEfeito" [valores]="valoresTipoEfeito()" />
        </div>
        <p-select
          inputId="efeito-tipo"
          appendTo="body"
          styleClass="w-full"
          class="w-full"
          [options]="tiposEfeito"
          optionLabel="label"
          optionValue="value"
          placeholder="Selecione o tipo de efeito..."
          [(ngModel)]="tipoSelecionadoModel"
          [invalid]="tentouSubmeter() && !tipoSelecionado()"
          (onChange)="onTipoChange($event.value)"
        />
        @if (tipoSelecionado()) {
          <small class="text-color-secondary">{{ descricaoTipoAtual() }}</small>
        }
      </div>

      @if (!dadosCarregados()) {
        <div class="flex flex-wrap align-items-center gap-2">
          <small role="status">As listas do jogo não carregaram.</small>
          <p-button label="Tentar novamente" severity="secondary" [outlined]="true" (onClick)="tentarNovamente.emit()" />
        </div>
      }

      @if (tipoSelecionado()) {

        <!-- Alvo: Atributo -->
        @if (mostrarAlvoAtributo()) {
          <div class="flex flex-column gap-2">
            <label for="efeito-atributo" class="font-semibold">
              Atributo alvo <span class="text-red-500">*</span>
            </label>
            <p-select
              inputId="efeito-atributo"
              [options]="atributosDisponiveis()"
              optionLabel="nome"
              optionValue="id"
              placeholder="Selecione o atributo..."
              appendTo="body"
              styleClass="w-full"
              class="w-full"
              [filter]="atributosDisponiveis().length > 8"
              [(ngModel)]="form.atributoAlvoId"
              [invalid]="tentouSubmeter() && !form.atributoAlvoId"
            />
            @if (dadosCarregados() && !atributosDisponiveis().length) {
              <small class="text-color-secondary">
                O jogo não tem atributos.
                <a routerLink="/mestre/config/atributos" class="font-semibold">Cadastrar atributos</a>
              </small>
            }
          </div>
        }

        <!-- Alvo: Aptidão -->
        @if (mostrarAlvoAptidao()) {
          <div class="flex flex-column gap-2">
            <label for="efeito-aptidao" class="font-semibold">
              Aptidão alvo <span class="text-red-500">*</span>
            </label>
            <p-select
              inputId="efeito-aptidao"
              [options]="aptidoesDisponiveis()"
              optionLabel="nome"
              optionValue="id"
              placeholder="Selecione a aptidão..."
              appendTo="body"
              styleClass="w-full"
              class="w-full"
              [filter]="aptidoesDisponiveis().length > 8"
              [(ngModel)]="form.aptidaoAlvoId"
              [invalid]="tentouSubmeter() && !form.aptidaoAlvoId"
            />
            @if (dadosCarregados() && !aptidoesDisponiveis().length) {
              <small class="text-color-secondary">
                O jogo não tem aptidões.
                <a routerLink="/mestre/config/aptidoes" class="font-semibold">Cadastrar aptidões</a>
              </small>
            }
          </div>
        }

        <!-- Alvo: Bônus Derivado -->
        @if (mostrarAlvoBonus()) {
          <div class="flex flex-column gap-2">
            <label for="efeito-bonus" class="font-semibold">
              Bônus derivado alvo <span class="text-red-500">*</span>
            </label>
            <p-select
              inputId="efeito-bonus"
              [options]="bonusDisponiveis()"
              optionLabel="nome"
              optionValue="id"
              placeholder="Selecione o bônus..."
              appendTo="body"
              styleClass="w-full"
              class="w-full"
              [filter]="bonusDisponiveis().length > 8"
              [(ngModel)]="form.bonusAlvoId"
              [invalid]="tentouSubmeter() && !form.bonusAlvoId"
            />
            @if (dadosCarregados() && !bonusDisponiveis().length) {
              <small class="text-color-secondary">
                O jogo não tem bônus.
                <a routerLink="/mestre/config/bonus" class="font-semibold">Cadastrar bônus</a>
              </small>
            }
          </div>
        }

        <!-- Alvo: Membro do corpo -->
        @if (mostrarAlvoMembro()) {
          <div class="flex flex-column gap-2">
            <label for="efeito-membro" class="font-semibold">
              Membro do corpo alvo <span class="text-red-500">*</span>
            </label>
            <p-select
              inputId="efeito-membro"
              [options]="membrosDisponiveis()"
              optionLabel="nome"
              optionValue="id"
              placeholder="Selecione o membro..."
              appendTo="body"
              styleClass="w-full"
              class="w-full"
              [filter]="membrosDisponiveis().length > 8"
              [(ngModel)]="form.membroAlvoId"
              [invalid]="tentouSubmeter() && !form.membroAlvoId"
            />
            @if (dadosCarregados() && !membrosDisponiveis().length) {
              <small class="text-color-secondary">
                O jogo não tem membros do corpo.
                <a routerLink="/mestre/config/membros-corpo" class="font-semibold">Cadastrar membros do corpo</a>
              </small>
            }
          </div>
        }

        <!-- Valores numéricos (todos exceto DADO_UP e FORMULA_CUSTOMIZADA) -->
        @if (mostrarValorNumerico()) {
          <div class="grid m-0">
            <div class="col-12 md:col-6 flex flex-column gap-1 p-0 md:pr-2 mb-2">
              <label for="efeito-fixo" class="font-semibold">Valor fixo</label>
              <p-inputnumber
                inputId="efeito-fixo"
                [(ngModel)]="form.valorFixo"
                [invalid]="tentouSubmeter() && !form.valorFixo && !form.valorPorNivel"
                placeholder="0"
                [showButtons]="true"
                buttonLayout="horizontal"
                incrementButtonIcon="pi pi-plus"
                decrementButtonIcon="pi pi-minus"
                [min]="-999"
                [max]="999"
                styleClass="w-full"
                inputStyleClass="w-full text-center"
              />
              <small class="text-color-secondary">Vale uma vez, em qualquer nível.</small>
            </div>
            <div class="col-12 md:col-6 flex flex-column gap-1 p-0 md:pr-2 mb-2">
              <label for="efeito-nivel" class="font-semibold">Valor por nível</label>
              <p-inputnumber
                inputId="efeito-nivel"
                [(ngModel)]="form.valorPorNivel"
                [invalid]="tentouSubmeter() && !form.valorFixo && !form.valorPorNivel"
                placeholder="0"
                [showButtons]="true"
                buttonLayout="horizontal"
                incrementButtonIcon="pi pi-plus"
                decrementButtonIcon="pi pi-minus"
                [min]="-999"
                [max]="999"
                styleClass="w-full"
                inputStyleClass="w-full text-center"
              />
              <small class="text-color-secondary">Soma a cada nível comprado.</small>
            </div>
          </div>

          <!-- Preview calculado -->
          @if (podeMostrarPreview()) {
            <div class="p-3 border-round surface-100 flex flex-column gap-2">
              <div class="flex align-items-center justify-content-between">
                <span class="font-semibold text-sm">Previsão no nível {{ nivelPreview() }}</span>
                <p-tag
                  [value]="(calcularPreview() > 0 ? '+' : '') + menos(calcularPreview())"
                  [severity]="calcularPreview() < 0 ? 'danger' : 'success'"
                />
              </div>
              @if (nivelMaximoVantagem() > 1) {
                <p-slider
                  [(ngModel)]="nivelPreviewModel"
                  [min]="1"
                  [max]="nivelMaximoVantagem()"
                  (onChange)="onNivelPreviewChange($event.value ?? 0)"
                />
                <small class="text-color-secondary">Arraste para ver o bônus em outros níveis.</small>
              }
            </div>
          }
        }

        <!-- DADO_UP: preview visual de progressão de dado -->
        @if (isDadoUp()) {
          <div class="flex align-items-center gap-1">
            <span class="font-semibold">Evolução do dado</span>
            <app-ajuda chave="config.vantagem.dadoUp" />
          </div>
          <div class="flex flex-column gap-2">
            <label for="efeito-dado-nome" class="font-semibold">Nome do dado (opcional)</label>
            <input id="efeito-dado-nome" pInputText class="w-full" maxlength="60" autocomplete="off"
              placeholder="Ex: Dano ofensivo" [(ngModel)]="form.dadoNome" />
          </div>
          <div class="flex flex-column gap-2">
            <label for="efeito-dado-faces" class="font-semibold">Faces por nível</label>
            <input id="efeito-dado-faces" pInputText class="w-full" inputmode="decimal" autocomplete="off"
              maxlength="100" placeholder="Ex: 3, 4, 6, 8" [(ngModel)]="form.dadoFaces"
              [invalid]="facesDoDado() === null" />
            @if (facesDoDado() === null) {
              <small [style.color]="'var(--app-perda)'" role="alert">{{ AVISO_FACES }}</small>
            } @else {
              <small class="text-color-secondary">Uma por nível, separadas por vírgula. Vazio usa os dados do jogo.</small>
            }
          </div>
          <div class="flex align-items-center gap-3" style="min-height: 44px">
            <p-toggleswitch inputId="efeito-dado-reinicia" [(ngModel)]="form.dadoReinicia" />
            <label for="efeito-dado-reinicia">Ao acabar, guarda o último e recomeça</label>
          </div>

          <app-dado-up-preview
            [dadosOrdenados]="dadosDisponiveis()"
            [nivelMaximo]="nivelMaximoVantagem()"
            [faces]="facesDoDado() ?? []"
            [reinicia]="form.dadoReinicia"
          />
        }

        <!-- FORMULA_CUSTOMIZADA: sub-formulário de campo alvo + fórmula -->
        @if (mostrarFormula()) {
          

          <!-- Campo alvo -->
          <div class="flex flex-column gap-2">
            <label for="efeito-campo" class="font-semibold">Campo alvo <span class="text-red-500">*</span></label>
            <p-select
              inputId="efeito-campo"
              appendTo="body"
              styleClass="w-full"
              class="w-full"
              [showClear]="true"
              [options]="camposAlvoFormula()"
              optionLabel="nome"
              [(ngModel)]="form.campoAlvoFormula"
              [invalid]="tentouSubmeter() && !form.campoAlvoFormula"
              placeholder="Selecione o campo que receberá o resultado..."
              [filter]="true"
              filterPlaceholder="Buscar campo..."
            >
              <ng-template #item let-opt>
                <div class="flex align-items-center gap-2 min-w-0 white-space-normal" style="overflow-wrap: anywhere">
                  <p-tag
                    [value]="opt.tipo === 'atributo' ? 'ATR' : 'BÔN'"
                    severity="secondary"
                    class="flex-shrink-0"
                  />
                  <span class="min-w-0">{{ opt.nome }}</span>
                  @if (opt.sigla) {
                    <span class="text-color-secondary text-sm font-mono flex-shrink-0">{{ opt.sigla }}</span>
                  }
                </div>
              </ng-template>
              <ng-template #selectedItem let-opt>
                <div class="flex align-items-center gap-2 min-w-0 white-space-normal" style="overflow-wrap: anywhere">
                  <p-tag
                    [value]="opt.tipo === 'atributo' ? 'ATR' : 'BÔN'"
                    severity="secondary"
                    class="flex-shrink-0"
                  />
                  <span class="min-w-0">{{ opt.nome }}</span>
                  @if (opt.sigla) {
                    <span class="text-color-secondary text-sm font-mono flex-shrink-0">{{ opt.sigla }}</span>
                  }
                </div>
              </ng-template>
            </p-select>
            <small class="text-color-secondary">
              Atributos e bônus derivados do jogo estão disponíveis como alvos.
            </small>
          </div>

          <!-- Fórmula customizada: a mesma peça do custo -->
          <div class="flex flex-column gap-2">
            <app-formula-editor
              label="Fórmula *"
              [formula]="form.formulaCustomizada"
              (formulaChange)="form.formulaCustomizada = $event"
              [variaveisFixas]="variaveisFixas"
              [variaveisDinamicas]="variaveisDinamicas()"
              [tabelaNiveis]="tabelaNiveis()"
              placeholder="Ex: nivel_vantagem * 2"
              fraseResultado="o efeito soma"
            />
            <small class="text-color-secondary">
              "Nível" é o do personagem. Resultado quebrado é arredondado.
            </small>
          </div>
        }

        <!-- Descrição do efeito (opcional) -->
        <div class="flex flex-column gap-2">
          <label for="efeito-descricao" class="font-semibold">
            Descrição do efeito (opcional)
          </label>
          <textarea
            id="efeito-descricao"
            pTextarea
            [(ngModel)]="form.descricaoEfeito"
            [rows]="2"
            placeholder="Ex: Aumenta a precisão em combate corpo a corpo."
            [autoResize]="true"
          ></textarea>
        </div>

      }

      @if (tentouSubmeter() && !podeSubmeter()) {
        <small class="text-red-500" role="alert">{{ oQueFalta() }}</small>
      }

      <!-- Ações -->
      <div class="flex flex-column-reverse sm:flex-row sm:justify-content-end gap-2 pt-2">
        <p-button
          styleClass="w-full"
          label="Cancelar"
          severity="secondary"
          [outlined]="true"
          (onClick)="cancelar.emit()"
        />
        <p-button
          styleClass="w-full"
          label="Salvar efeito"
          icon="pi pi-check"
          [loading]="salvando()"
          [disabled]="salvando()"
          (onClick)="salvar()"
        />
      </div>

    </div>
  `,
})
export class EfeitoFormComponent {
  protected readonly menos = menos;
  // ============================================================
  // Inputs
  // ============================================================

  vantagemId        = input.required<number>();
  nivelMaximoVantagem = input<number>(1);
  atributosDisponiveis = input<AtributoConfig[]>([]);
  aptidoesDisponiveis  = input<AptidaoConfig[]>([]);
  bonusDisponiveis     = input<BonusConfig[]>([]);
  membrosDisponiveis   = input<MembroCorpoConfig[]>([]);
  dadosDisponiveis     = input<DadoProspeccaoConfig[]>([]);

  // ============================================================
  // Outputs
  // ============================================================

  /** Listas vazias só querem dizer "não cadastrado" depois de carregadas */
  dadosCarregados = input(true);
  salvando = input(false);

  tentarNovamente = output<void>();
  efeitoSalvo = output<CriarVantagemEfeitoDto>();
  cancelar    = output<void>();

  // ============================================================
  // Estado reativo
  // ============================================================

  private readonly partes = inject(PartesJogoService);
  protected readonly valoresTipoEfeito = computed(() => {
    const alvos = [
      'atributo',
      ...(this.partes.ligada('APTIDOES') ? ['aptidão'] : []),
      'bônus', 'vida',
      ...(this.partes.ligada('ESSENCIA') ? ['essência'] : []),
      ...(this.partes.ligada('DANO_MEMBRO') ? ['um membro'] : []),
    ];
    return { alvos: `${alvos.join(', ')} ou o dado` };
  });
  private readonly tiposDoJogo = computed(() =>
    TIPOS_EFEITO.filter((t) => !PARTE_DO_EFEITO[t.value] || this.partes.ligada(PARTE_DO_EFEITO[t.value]!)));
  get tiposEfeito(): TipoEfeitoOption[] {
    return this.tiposDoJogo();
  }

  tipoSelecionado      = signal<TipoEfeito | null>(null);
  tipoSelecionadoModel: TipoEfeito | null = null;
  nivelPreview         = signal<number>(1);
  nivelPreviewModel    = 1;

  form: EfeitoFormState = {
    atributoAlvoId:     null,
    aptidaoAlvoId:      null,
    bonusAlvoId:        null,
    membroAlvoId:       null,
    valorFixo:          null,
    valorPorNivel:      null,
    formula:            '',
    descricaoEfeito:    '',
    campoAlvoFormula:   null,
    formulaCustomizada: '',
    dadoNome:           '',
    dadoFaces:          '',
    dadoReinicia:       false,
  };

  protected readonly AVISO_FACES = 'Use até 20 números de 2 a 100, separados por vírgula.';
  private facesLidas: { texto: string; faces: number[] | null } = { texto: '', faces: [] };

  /** Mesma referência enquanto o texto não muda, para o preview não recalcular à toa */
  facesDoDado(): number[] | null {
    if (this.facesLidas.texto !== this.form.dadoFaces) {
      this.facesLidas = { texto: this.form.dadoFaces, faces: lerFaces(this.form.dadoFaces) };
    }
    return this.facesLidas.faces;
  }

  /** Indica se o usuário tentou submeter e a fórmula está vazia (para exibir validação) */
  tentouSubmeter = signal(false);

  // ============================================================
  // Computed: quais campos mostrar
  // ============================================================

  mostrarAlvoAtributo  = computed(() => this.tipoSelecionado() === 'BONUS_ATRIBUTO');
  mostrarAlvoAptidao   = computed(() => this.tipoSelecionado() === 'BONUS_APTIDAO');
  mostrarAlvoBonus     = computed(() => this.tipoSelecionado() === 'BONUS_DERIVADO');
  mostrarAlvoMembro    = computed(() => this.tipoSelecionado() === 'BONUS_VIDA_MEMBRO');

  mostrarValorNumerico = computed(() => {
    const tipo = this.tipoSelecionado();
    if (!tipo) return false;
    return ['BONUS_ATRIBUTO', 'BONUS_APTIDAO', 'BONUS_DERIVADO',
            'BONUS_VIDA', 'BONUS_VIDA_MEMBRO', 'BONUS_ESSENCIA'].includes(tipo);
  });

  mostrarFormula = computed(() => this.tipoSelecionado() === 'FORMULA_CUSTOMIZADA');
  isDadoUp       = computed(() => this.tipoSelecionado() === 'DADO_UP');

  descricaoTipoAtual = computed(() => {
    const tipo = this.tipoSelecionado();
    return TIPOS_EFEITO.find(t => t.value === tipo)?.descricao ?? '';
  });

  // ============================================================
  // Computed: FORMULA_CUSTOMIZADA
  // ============================================================

  /**
   * Lista unificada de campos alvo disponíveis para FORMULA_CUSTOMIZADA:
   * atributos do jogo + bônus derivados do jogo.
   */
  camposAlvoFormula = computed<CampoAlvoOption[]>(() => {
    const atributos: CampoAlvoOption[] = this.atributosDisponiveis().map(a => ({
      id: a.id,
      nome: a.nome,
      tipo: 'atributo',
      sigla: a.abreviacao,
    }));
    const bonus: CampoAlvoOption[] = this.bonusDisponiveis().map(b => ({
      id: b.id,
      nome: b.nome,
      tipo: 'bonus',
      sigla: b.sigla ?? null,
    }));
    return [...atributos, ...bonus];
  });

  /** As que o servidor aceita no efeito: total e base não existem */
  readonly variaveisFixas = ['nivel_vantagem', 'nivel'];
  variaveisDinamicas = computed(() =>
    this.atributosDisponiveis()
      .filter(a => !!a.abreviacao)
      .map(a => ({ sigla: a.abreviacao, label: a.nome }))
  );
  tabelaNiveis = computed(() => ({ variavel: 'nivel_vantagem', ate: this.nivelMaximoVantagem() }));

  private formulaRecusada(): boolean {
    const siglas = [...this.variaveisFixas, ...this.variaveisDinamicas().map(v => v.sigla)];
    return !!compilarFormula(this.form.formulaCustomizada, siglas).erro;
  }

  // ============================================================
  // Preview calculado
  // ============================================================

  podeMostrarPreview(): boolean {
    if (!this.mostrarValorNumerico()) return false;
    return (this.form.valorFixo != null && this.form.valorFixo !== 0) ||
           (this.form.valorPorNivel != null && this.form.valorPorNivel !== 0);
  }

  calcularPreview(): number {
    const fixo      = this.form.valorFixo ?? 0;
    const porNivel  = this.form.valorPorNivel ?? 0;
    return fixo + porNivel * this.nivelPreview();
  }

  // ============================================================
  // Validação client-side
  // ============================================================

  podeSubmeter(): boolean {
    const tipo = this.tipoSelecionado();
    if (!tipo) return false;
    if (tipo === 'BONUS_ATRIBUTO'    && !this.form.atributoAlvoId) return false;
    if (tipo === 'BONUS_APTIDAO'     && !this.form.aptidaoAlvoId)  return false;
    if (tipo === 'BONUS_DERIVADO'    && !this.form.bonusAlvoId)    return false;
    if (tipo === 'BONUS_VIDA_MEMBRO' && !this.form.membroAlvoId)   return false;
    if (tipo === 'DADO_UP' && this.facesDoDado() === null)         return false;
    const ehNumerico = !['DADO_UP', 'FORMULA_CUSTOMIZADA'].includes(tipo);
    if (ehNumerico && !this.form.valorFixo && !this.form.valorPorNivel) return false;
    if (tipo === 'FORMULA_CUSTOMIZADA') {
      if (!this.form.campoAlvoFormula) return false;
      if (!this.form.formulaCustomizada.trim()) return false;
      if (this.formulaRecusada()) return false;
    }
    return true;
  }

  /** Primeiro campo que impede salvar, por escrito */
  oQueFalta(): string {
    const tipo = this.tipoSelecionado();
    if (!tipo) return 'Escolha o tipo de efeito.';
    if (tipo === 'BONUS_ATRIBUTO' && !this.form.atributoAlvoId) return 'Escolha o atributo que recebe o bônus.';
    if (tipo === 'BONUS_APTIDAO' && !this.form.aptidaoAlvoId) return 'Escolha a aptidão que recebe o bônus.';
    if (tipo === 'BONUS_DERIVADO' && !this.form.bonusAlvoId) return 'Escolha o bônus calculado.';
    if (tipo === 'BONUS_VIDA_MEMBRO' && !this.form.membroAlvoId) return 'Escolha o membro do corpo.';
    if (tipo === 'DADO_UP') return this.AVISO_FACES;
    if (tipo === 'FORMULA_CUSTOMIZADA') {
      if (!this.form.campoAlvoFormula) return 'Escolha o campo que a fórmula altera.';
      return this.form.formulaCustomizada.trim() ? 'Corrija a fórmula.' : 'Escreva a fórmula.';
    }
    return 'Informe o valor fixo ou o valor por nível.';
  }

  // ============================================================
  // Handlers
  // ============================================================

  onTipoChange(tipo: TipoEfeito | null): void {
    this.tipoSelecionado.set(tipo);
    this.tentouSubmeter.set(false);
    // Reseta todos os campos de alvo ao mudar o tipo
    this.form.atributoAlvoId     = null;
    this.form.aptidaoAlvoId      = null;
    this.form.bonusAlvoId        = null;
    this.form.membroAlvoId       = null;
    this.form.campoAlvoFormula   = null;
    this.form.formulaCustomizada = '';
    if (tipo === 'DADO_UP' || tipo === 'FORMULA_CUSTOMIZADA') {
      this.form.valorFixo = null;
      this.form.valorPorNivel = null;
    }
  }

  onNivelPreviewChange(valor: number): void {
    this.nivelPreview.set(valor);
  }

  salvar(): void {
    this.tentouSubmeter.set(true);
    if (!this.podeSubmeter() || this.salvando()) return;
    const tipo = this.tipoSelecionado()!;

    // Para FORMULA_CUSTOMIZADA, mapeia o campo alvo selecionado para a FK correta
    const campoAlvo = this.form.campoAlvoFormula;
    const atributoAlvoFormula = (tipo === 'FORMULA_CUSTOMIZADA' && campoAlvo?.tipo === 'atributo')
      ? campoAlvo.id
      : null;
    const bonusAlvoFormula = (tipo === 'FORMULA_CUSTOMIZADA' && campoAlvo?.tipo === 'bonus')
      ? campoAlvo.id
      : null;

    const dto: CriarVantagemEfeitoDto = {
      tipoEfeito: tipo,
      ...(this.form.atributoAlvoId  != null && { atributoAlvoId:  this.form.atributoAlvoId }),
      ...(atributoAlvoFormula       != null && { atributoAlvoId:  atributoAlvoFormula }),
      ...(this.form.aptidaoAlvoId   != null && { aptidaoAlvoId:   this.form.aptidaoAlvoId }),
      ...(this.form.bonusAlvoId     != null && { bonusAlvoId:     this.form.bonusAlvoId }),
      ...(bonusAlvoFormula          != null && { bonusAlvoId:     bonusAlvoFormula }),
      ...(this.form.membroAlvoId    != null && { membroAlvoId:    this.form.membroAlvoId }),
      ...(this.form.valorFixo       != null && { valorFixo:       this.form.valorFixo }),
      ...(this.form.valorPorNivel   != null && { valorPorNivel:   this.form.valorPorNivel }),
      ...(this.form.formula?.trim() && { formula: this.form.formula.trim() }),
      ...(tipo === 'FORMULA_CUSTOMIZADA' && this.form.formulaCustomizada.trim()
        && { formula: this.form.formulaCustomizada.trim() }),
      ...(this.form.descricaoEfeito?.trim() && { descricaoEfeito: this.form.descricaoEfeito.trim() }),
      ...(tipo === 'DADO_UP' && {
        ...(this.form.dadoNome.trim() && { dadoNome: this.form.dadoNome.trim() }),
        ...(this.facesDoDado()!.length && { dadoFaces: this.facesDoDado()!.join(',') }),
        ...(this.form.dadoReinicia && { dadoReinicia: true }),
      }),
    };

    this.efeitoSalvo.emit(dto);
  }
}
