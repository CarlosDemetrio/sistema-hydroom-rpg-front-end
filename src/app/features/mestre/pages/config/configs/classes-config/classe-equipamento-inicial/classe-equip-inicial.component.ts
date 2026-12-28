import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  signal,
  DestroyRef,
  effect,
  output,
  untracked,
  ViewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { ConfirmationService } from 'primeng/api';
import { EMPTY, catchError, expand, forkJoin, map, of, reduce } from 'rxjs';
import { ButtonModule } from 'primeng/button';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { Dialog, DialogModule } from 'primeng/dialog';
import { DividerModule } from 'primeng/divider';
import { InputNumberModule } from 'primeng/inputnumber';
import { MessageModule } from 'primeng/message';
import { SkeletonModule } from 'primeng/skeleton';
import { RadioButtonModule } from 'primeng/radiobutton';
import { SelectModule } from 'primeng/select';
import { TagModule } from 'primeng/tag';
import { TooltipModule } from 'primeng/tooltip';

import { Descarte } from '@shared/components/config-dialogo/descarte';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { ToastService } from '@services/toast.service';
import { ClasseEquipamentoInicial, CreateClasseEquipamentoInicialDto, DonoDoKit } from '@core/models/classe-equipamento-inicial.model';
import { ItemConfigResumo } from '@core/models/item-config.model';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';

interface ItemOption {
  label: string;
  value: number;
  cor: string;
  raridade: string;
}

/**
 * ClasseEquipInicialComponent — Equipamentos iniciais nas telas de Classe e de Raça.
 *
 * Recebe o dono do kit e o id dele via input() e gerencia os equipamentos
 * iniciais: itens obrigatórios e grupos de escolha.
 */
@Component({
  selector: 'app-classe-equip-inicial',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    VOLTAR_FECHA,
    FormsModule,
    RouterLink,
    ButtonModule,
    ConfirmDialogModule,
    DialogModule,
    DividerModule,
    InputNumberModule,
    MessageModule,
    RadioButtonModule,
    SelectModule,
    SkeletonModule,
    TagModule,
    TooltipModule,
  ],
  providers: [ConfirmationService],
  styles: `
    /* Campo em que se digita não leva setas; a altura é a do toque */
    :host ::ng-deep .p-inputnumber-input {
      min-height: 44px;
    }
  `,
  template: `
    <div class="flex flex-column gap-3 p-2">

      @if (erro()) {
        <p-message severity="error">
          <div class="flex flex-wrap align-items-center gap-3">
            <span>Não foi possível carregar os equipamentos iniciais.</span>
            <p-button label="Tentar novamente" icon="pi pi-refresh" size="small" severity="secondary"
              [outlined]="true" (onClick)="recarregarEquipamentos()" />
          </div>
        </p-message>
      } @else if (loading()) {
        <p-skeleton height="6rem" />
      } @else {

      @if (catalogoCarregado() && itensCatalogo().length === 0) {
        <p-message severity="warn">
          <span>
            Este jogo ainda não tem itens.
            <a routerLink="/mestre/config/itens" class="font-semibold">Cadastrar itens</a>
          </span>
        </p-message>
      }

      <!-- Seção: Itens Obrigatórios -->
      <div class="flex flex-column gap-2">
        <div class="flex flex-wrap gap-2 justify-content-between align-items-center">
          <div class="rpg-section-title">Itens Obrigatórios</div>
          <p-button
            icon="pi pi-plus"
            label="Item obrigatório"
            size="small"
            [outlined]="true"
            (onClick)="openAddDialog(true)"
          />
        </div>

        @if (obrigatorios().length) {
          <div class="flex flex-column gap-2">
            @for (equip of obrigatorios(); track equip.id) {
              <div class="flex justify-content-between align-items-center gap-2 p-3 surface-100 border-round">
                <div class="flex flex-wrap align-items-center gap-2 min-w-0">
                  <div
                    class="border-round flex-shrink-0"
                    [style.background-color]="equip.itemRaridadeCor"
                    style="width: 0.8rem; height: 0.8rem; border: 1px solid var(--surface-border)"
                  ></div>
                  <span class="font-semibold min-w-0" style="overflow-wrap: anywhere">{{ equip.itemConfigNome }}</span>
                  <span class="text-sm text-color-secondary">× {{ equip.quantidade }}</span>
                  <p-tag [value]="equip.itemRaridade" severity="secondary" />
                  @if (nivelExigido().get(equip.itemConfigId); as nivel) {
                    <p-message severity="warn" variant="simple" size="small" class="w-full">
                      Exige nível {{ nivel }}: quem começa no nível 1 não consegue usar
                    </p-message>
                  }
                </div>
                <p-button
                  icon="pi pi-trash"
                  [rounded]="true"
                  [text]="true"
                  severity="danger"
                  (onClick)="confirmRemove(equip)"
                  pTooltip="Remover"
                  [ariaLabel]="'Remover ' + equip.itemConfigNome"
                />
              </div>
            }
          </div>
        } @else {
          <div class="text-center p-3 text-color-secondary text-sm surface-50 border-round">
            <i class="pi pi-box mb-1 block"></i>
            Nenhum item obrigatório. Todo personagem {{ dono() === 'raca' ? 'desta raça' : 'desta classe' }} começaria com o que for colocado aqui.
          </div>
        }
      </div>

      <p-divider />

      <!-- Seção: Grupos de Escolha -->
      <div class="flex flex-column gap-2">
        <div class="flex flex-wrap gap-2 justify-content-between align-items-center">
          <div class="rpg-section-title">Grupos de Escolha</div>
          <p-button
            icon="pi pi-plus"
            label="Grupo de escolha"
            size="small"
            [outlined]="true"
            (onClick)="openAddDialog(false, novoNumeroGrupo())"
          />
        </div>

        @if (grupos().length === 0) {
          <div class="text-center p-3 text-color-secondary text-sm surface-50 border-round">
            <i class="pi pi-list mb-1 block"></i>
            Nenhum grupo de escolha. Em um grupo, o jogador escolhe 1 item ao criar o personagem.
          </div>
        }

        @for (grupo of grupos(); track grupo.numero) {
          <div
            class="border-round p-3"
            style="border: 2px solid var(--primary-200, var(--surface-border))"
          >
            <div class="flex flex-wrap gap-2 justify-content-between align-items-center mb-2">
              <span class="font-semibold text-primary">
                Grupo {{ grupo.numero }}
                <span class="text-color-secondary font-normal text-sm ml-1">
                  — Jogador escolhe 1 de {{ grupo.itens.length }}
                </span>
              </span>
              <div class="flex gap-1">
                <p-button
                  icon="pi pi-plus"
                  size="small"
                  [text]="true"
                  severity="secondary"
                  label="Adicionar ao grupo"
                  (onClick)="openAddDialog(false, grupo.numero)"
                />
                <p-button
                  icon="pi pi-trash"
                  size="small"
                  [text]="true"
                  severity="danger"
                  pTooltip="Remover grupo inteiro"
                  [ariaLabel]="'Remover grupo ' + grupo.numero"
                  (onClick)="confirmRemoveGrupo(grupo.numero)"
                />
              </div>
            </div>

            <div class="flex flex-column gap-2">
              @for (equip of grupo.itens; track equip.id) {
                <div class="flex justify-content-between align-items-center p-2 surface-200 border-round">
                  <div class="flex flex-wrap align-items-center gap-2 min-w-0">
                    <div
                      class="border-round flex-shrink-0"
                      [style.background-color]="equip.itemRaridadeCor"
                      style="width: 0.8rem; height: 0.8rem; border: 1px solid var(--surface-border)"
                    ></div>
                    <span class="font-semibold text-sm min-w-0" style="overflow-wrap: anywhere">{{ equip.itemConfigNome }}</span>
                    <span class="text-xs text-color-secondary">× {{ equip.quantidade }}</span>
                    @if (nivelExigido().get(equip.itemConfigId); as nivel) {
                      <p-message severity="warn" variant="simple" size="small" class="w-full">
                        Exige nível {{ nivel }}: quem começa no nível 1 não consegue usar
                      </p-message>
                    }
                  </div>
                  <p-button
                    icon="pi pi-times"
                    [rounded]="true"
                    [text]="true"
                    size="small"
                    severity="danger"
                    (onClick)="confirmRemove(equip)"
                    pTooltip="Remover do grupo"
                    [ariaLabel]="'Remover ' + equip.itemConfigNome + ' do grupo'"
                  />
                </div>
              }
            </div>
          </div>
        }
      </div>

      }
    </div>

    <!-- Dialog de Adicionar Item -->
    <p-dialog
      [visible]="addDialogVisible()"
      (visibleChange)="onAddDialogChange($event)"
      #dialogo
      header="Adicionar Equipamento Inicial"
      [modal]="true"
      [draggable]="false"
      [resizable]="false"
      [style]="{ width: '30rem' }"
    >
      <div class="flex flex-column gap-4 p-2">

        @if (erroCatalogo()) {
          <p-message severity="error">
            <div class="flex flex-wrap align-items-center gap-3">
              <span>Não foi possível carregar os itens do jogo.</span>
              <p-button label="Tentar novamente" icon="pi pi-refresh" size="small" severity="secondary"
                [outlined]="true" (onClick)="recarregarCatalogo()" />
            </div>
          </p-message>
        } @else if (itensCatalogo().length === 0) {
          <p-message severity="warn">
            <span>
              Este jogo ainda não tem itens para entregar {{ dono() === 'raca' ? 'à raça' : 'à classe' }}.
              <a routerLink="/mestre/config/itens" class="font-semibold">Cadastrar itens</a>
            </span>
          </p-message>
        }

        <!-- Select de item com chip de raridade -->
        <div class="flex flex-column gap-2">
          <label for="equip-item" class="font-semibold">Item <span class="text-red-500">*</span></label>
          <p-select
            inputId="equip-item"
            [options]="itensOptions()"
            [(ngModel)]="novoItemId"
            optionLabel="label"
            optionValue="value"
            placeholder="Buscar item..."
            [filter]="true"
            filterBy="label"
            appendTo="body"
            [panelStyle]="{ maxWidth: 'calc(100vw - 1rem)' }"
            emptyMessage="Nenhum item cadastrado"
          >
            <ng-template #item let-opt>
              <div class="flex align-items-center gap-2 w-full white-space-normal">
                <div
                  class="border-round flex-shrink-0"
                  [style.background-color]="opt.cor"
                  style="width: 0.8rem; height: 0.8rem; border: 1px solid var(--surface-border)"
                ></div>
                <span class="min-w-0" style="overflow-wrap: anywhere">{{ opt.label }}</span>
                <span class="text-xs text-color-secondary ml-auto">{{ opt.raridade }}</span>
              </div>
            </ng-template>
          </p-select>
        </div>

        <!-- Quantidade -->
        <div class="flex flex-column gap-2">
          <label for="equip-qtd" class="font-semibold">Quantidade <span class="text-red-500">*</span></label>
          <p-input-number
            inputId="equip-qtd"
            [(ngModel)]="novaQuantidade"
            [min]="1"
            [max]="99"
          />
        </div>

        <!-- Obrigatório ou Grupo -->
        <div class="flex flex-column gap-2">
          <span class="font-semibold">Tipo</span>
          <div class="flex gap-3">
            <div class="flex align-items-center gap-2">
              <p-radioButton
                inputId="tipoObrigatorio"
                name="tipoEquip"
                [value]="true"
                [(ngModel)]="novoObrigatorio"
                (onClick)="novoGrupoEscolha.set(null)"
              />
              <label for="tipoObrigatorio">Obrigatório</label>
            </div>
            <div class="flex align-items-center gap-2">
              <p-radioButton
                inputId="tipoGrupo"
                name="tipoEquip"
                [value]="false"
                [(ngModel)]="novoObrigatorio"
              />
              <label for="tipoGrupo">Grupo de Escolha</label>
            </div>
          </div>
        </div>

        @if (!novoObrigatorio()) {
          <div class="flex flex-column gap-2">
            <label for="equip-grupo" class="font-semibold">Grupo <span class="text-red-500">*</span></label>
            <p-input-number
              inputId="equip-grupo"
              [(ngModel)]="novoGrupoEscolha"
              [min]="1"
              placeholder="Número do grupo"
            />
            @if (gruposNumeros().length > 0) {
              <small class="text-color-secondary">
                Grupos existentes: {{ gruposNumeros().join(', ') }}
              </small>
            }
          </div>
        }

      </div>

      <ng-template #footer>
        <p-button
          label="Cancelar"
          severity="secondary"
          [outlined]="true"
          type="button"
          (onClick)="closeAddDialog()"
        />
        <p-button
          label="Adicionar"
          icon="pi pi-check"
          [disabled]="!podeAdicionar()"
          (onClick)="adicionarEquipamento()"
        />
      </ng-template>
    </p-dialog>

    <p-confirmDialog />
  `,
})
export class ClasseEquipInicialComponent {
  readonly dono = input<DonoDoKit>('classe');
  readonly donoId = input.required<number>();
  /** Jogo do dono: é dele o catálogo de itens */
  readonly jogoId = input<number | null>(null);

  /** Quantos itens iniciais o dono tem, a cada mudança */
  readonly totalMudou = output<number>();

  private readonly configApi = inject(ConfigApiService);
  private readonly toastService = inject(ToastService);
  private readonly confirmationService = inject(ConfirmationService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly equipamentos = signal<ClasseEquipamentoInicial[]>([]);
  protected readonly loading = signal(false);
  protected readonly erro = signal(false);
  protected readonly erroCatalogo = signal(false);
  protected readonly addDialogVisible = signal(false);

  // Listas de apoio
  protected readonly itensCatalogo = signal<ItemConfigResumo[]>([]);
  /** Só depois da resposta dá para afirmar que o jogo não tem itens */
  protected readonly catalogoCarregado = signal(false);

  private readonly descarte = new Descarte(this.confirmationService, () => [
    this.novoItemId(), this.novaQuantidade(), this.novoObrigatorio(), this.novoGrupoEscolha(),
  ]);
  @ViewChild('dialogo') private dialogo?: Dialog;

  // Estado do formulário de adicionar
  protected novoItemId = signal<number | null>(null);
  protected novaQuantidade = signal<number>(1);
  protected novoObrigatorio = signal<boolean>(true);
  protected novoGrupoEscolha = signal<number | null>(null);

  // Computed: separação em obrigatórios e grupos
  protected readonly obrigatorios = computed(() =>
    this.equipamentos().filter((e) => e.obrigatorio)
  );

  protected readonly grupos = computed(() => {
    const naoObrig = this.equipamentos().filter((e) => !e.obrigatorio && e.grupoEscolha != null);
    const mapaGrupos = new Map<number, ClasseEquipamentoInicial[]>();
    for (const e of naoObrig) {
      const g = e.grupoEscolha!;
      if (!mapaGrupos.has(g)) mapaGrupos.set(g, []);
      mapaGrupos.get(g)!.push(e);
    }
    return [...mapaGrupos.entries()]
      .sort(([a], [b]) => a - b)
      .map(([numero, itens]) => ({ numero, itens }));
  });

  protected readonly novoNumeroGrupo = computed(() => {
    const nums = this.grupos().map((g) => g.numero);
    return nums.length > 0 ? Math.max(...nums) + 1 : 1;
  });

  protected readonly gruposNumeros = computed(() =>
    this.grupos().map((g) => g.numero)
  );

  /** Só os itens que um personagem de nível 1 não usa */
  protected readonly nivelExigido = computed(
    () => new Map(this.itensCatalogo().filter((i) => i.nivelMinimo > 1).map((i) => [i.id, i.nivelMinimo])),
  );

  protected readonly itensOptions = computed((): ItemOption[] =>
    this.itensCatalogo().map((item) => ({
      label: item.nome,
      value: item.id,
      cor: item.raridadeCor,
      raridade: item.raridadeNome,
    }))
  );

  protected readonly podeAdicionar = computed(() => {
    if (!this.novoItemId() || this.novaQuantidade() < 1) return false;
    if (!this.novoObrigatorio() && !this.novoGrupoEscolha()) return false;
    return true;
  });

  constructor() {
    effect(() => {
      const id = this.donoId();
      if (id) {
        untracked(() => this.loadEquipamentos(id));
      }
    });
    effect(() => {
      const jogoId = this.jogoId();
      if (jogoId) {
        untracked(() => this.loadCatalogo(jogoId));
      }
    });
  }

  protected recarregarEquipamentos(): void {
    this.loadEquipamentos(this.donoId());
  }

  protected recarregarCatalogo(): void {
    const jogoId = this.jogoId();
    if (jogoId) this.loadCatalogo(jogoId);
  }

  private loadEquipamentos(donoId: number): void {
    this.loading.set(true);
    this.erro.set(false);
    this.configApi.listEquipamentosIniciais(this.dono(), donoId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (data) => {
          this.equipamentos.set(data);
          this.totalMudou.emit(data.length);
          this.loading.set(false);
        },
        error: () => {
          this.erro.set(true);
          this.loading.set(false);
        },
      });
  }

  /** O endpoint é paginado: o select precisa de todos os itens */
  private loadCatalogo(jogoId: number): void {
    const pagina = (n: number) => this.configApi.listItens(jogoId, n, 200);
    this.erroCatalogo.set(false);
    this.catalogoCarregado.set(false);
    pagina(0)
      .pipe(
        expand((r, i) => (i + 1 < r.totalPages ? pagina(i + 1) : EMPTY)),
        reduce((todos, r) => todos.concat(r.content), [] as ItemConfigResumo[]),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (itens) => {
          this.itensCatalogo.set(itens);
          this.catalogoCarregado.set(true);
        },
        error: () => this.erroCatalogo.set(true),
      });
  }

  protected openAddDialog(obrigatorio: boolean, grupo: number | null = null): void {
    this.novoItemId.set(null);
    this.novaQuantidade.set(1);
    this.novoObrigatorio.set(obrigatorio);
    this.novoGrupoEscolha.set(grupo);

    this.addDialogVisible.set(true);
    this.descarte.guardar();
  }

  /** Fechar por Cancelar, X, Esc ou voltar: pergunta antes de perder o que foi preenchido */
  protected closeAddDialog(): void {
    this.descarte.fechar(() => this.addDialogVisible.set(false), this.dialogo);
  }

  protected onAddDialogChange(visible: boolean): void {
    if (!visible && this.addDialogVisible()) this.closeAddDialog();
  }

  protected adicionarEquipamento(): void {
    const donoId = this.donoId();
    const itemId = this.novoItemId();
    if (!donoId || !itemId) return;

    const dto: CreateClasseEquipamentoInicialDto = {
      itemConfigId: itemId,
      obrigatorio: this.novoObrigatorio(),
      grupoEscolha: this.novoObrigatorio() ? null : this.novoGrupoEscolha(),
      quantidade: this.novaQuantidade(),
    };

    this.configApi.addEquipamentoInicial(this.dono(), donoId, dto)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (novo) => {
          this.equipamentos.set([...this.equipamentos(), novo]);
          this.totalMudou.emit(this.equipamentos().length);
          this.addDialogVisible.set(false);
          this.toastService.success('Equipamento inicial adicionado', 'Sucesso');
        },
      });
  }

  protected confirmRemove(equip: ClasseEquipamentoInicial): void {
    const donoId = this.donoId();
    const dono = this.dono();
    this.confirmationService.confirm({
      message: `Remover "${equip.itemConfigNome}" dos equipamentos iniciais?`,
      header: 'Confirmar Remoção',
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Sim, remover',
      rejectLabel: 'Cancelar',
      acceptButtonProps: { severity: 'danger' },
      rejectButtonProps: { severity: 'secondary', outlined: true },
      accept: () => {
        this.configApi.removeEquipamentoInicial(dono, donoId, equip.id)
          .pipe(takeUntilDestroyed(this.destroyRef))
          .subscribe({
            next: () => {
              this.equipamentos.set(this.equipamentos().filter((e) => e.id !== equip.id));
              this.totalMudou.emit(this.equipamentos().length);
              this.toastService.success('Equipamento removido', 'Sucesso');
            },
          });
      },
    });
  }

  protected confirmRemoveGrupo(numeroGrupo: number): void {
    const donoId = this.donoId();
    const dono = this.dono();
    const grupo = this.grupos().find((g) => g.numero === numeroGrupo);
    if (!grupo) return;

    this.confirmationService.confirm({
      message: `Remover todos os itens do Grupo ${numeroGrupo}? Esta ação não pode ser desfeita.`,
      header: 'Confirmar Remoção do Grupo',
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Sim, remover grupo',
      rejectLabel: 'Cancelar',
      acceptButtonProps: { severity: 'danger' },
      rejectButtonProps: { severity: 'secondary', outlined: true },
      accept: () => {
        // Uma recusa não pode esconder as remoções que deram certo: recarrega sempre
        forkJoin(
          grupo.itens.map((e) =>
            this.configApi.removeEquipamentoInicial(dono, donoId, e.id).pipe(
              map(() => true),
              catchError(() => of(false)),
            ),
          ),
        )
          .pipe(takeUntilDestroyed(this.destroyRef))
          .subscribe((resultados) => {
            if (resultados.every(Boolean)) {
              this.toastService.success(`Grupo ${numeroGrupo} removido`, 'Sucesso');
            }
            this.loadEquipamentos(donoId);
          });
      },
    });
  }
}
