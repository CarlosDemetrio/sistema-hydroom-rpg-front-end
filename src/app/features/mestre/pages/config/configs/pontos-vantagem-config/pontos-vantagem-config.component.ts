import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ConfirmationService } from 'primeng/api';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { MessageModule } from 'primeng/message';
import { TooltipModule } from 'primeng/tooltip';

import { DetalheGavetaComponent } from '@shared/components/detalhe/detalhe-gaveta.component';
import { RodapeDialogoComponent } from '@shared/components/config-dialogo/dialogo.components';
import { ConfigSimplesBase } from '@shared/components/config-dialogo/config-simples.base';
import {
  BaseConfigTableComponent,
  ConfigTableColumn,
} from '@shared/components/base-config/base-config-table.component';
import { PontosVantagemConfig } from '@core/models/config.models';
import { PontosVantagemConfigService } from '@core/services/business/config';
import { AjudaComponent } from '@shared/ajuda/ajuda.component';
import {
  DIALOGO_SIMPLES,
  ESTILOS_FORMULARIO,
} from '@shared/components/config-dialogo/formulario-config';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';
import { RouterLink } from '@angular/router';
import { tap } from 'rxjs';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { NivelConfig } from '@core/models/config.models';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

@Component({
  selector: 'app-pontos-vantagem-config',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    VOLTAR_FECHA,
    AjudaComponent,
    ReactiveFormsModule,
    ConfirmDialogModule,
    DialogModule,
    InputNumberModule,
    MessageModule,
    TooltipModule,
    BaseConfigTableComponent,
    DetalheGavetaComponent,
    RodapeDialogoComponent,
    RouterLink,
  ],
  providers: [ConfirmationService],
  styles: ESTILOS_FORMULARIO,
  template: `


      @if (!hasGame()) {
        <p-message severity="warn" styleClass="mb-3 w-full">
          Selecione um jogo no cabeçalho para gerenciar Pontos de Vantagem.
        </p-message>
      }

      @if (lacunasNaSequencia().length > 0) {
        <p-message
          severity="warn"
          [text]="'Faltam os níveis: ' + lacunasNaSequencia().join(', ') + '. Personagens com XP suficiente pulam diretamente.'"
          styleClass="mb-3 w-full"
        />
      }

      <p-message severity="info" styleClass="mb-3 w-full">
        Só os níveis cadastrados aqui dão pontos de vantagem. Os demais dão 0.
      </p-message>

      <div class="flex align-items-start">
      <app-base-config-table
        [comDetalhe]="true"
        [abertoId]="detalheId()"
        (onDetalhe)="abrirDetalhe($event)"
        [titulo]="'Pontos de Vantagem por Nível'"
        [subtitulo]="'Configure quantos pontos de vantagem os personagens ganham ao atingir cada nível'"
        [labelNovo]="'Novo Nível'"
        ajuda="config.pontosVantagem.tela"
        [items]="filteredItems()"
        [loading]="loading()"
        [columns]="columns"
        [canReorder]="false"
        [rowsPerPage]="15"
        (onCreate)="openDrawer()"
        (onEdit)="openDrawer($event)"
        (onDelete)="confirmDelete($event.id!)"
        (onSearch)="searchQuery.set($event)"
      >
        <p filtros class="text-sm text-color-secondary mt-0 mb-3">
          Pontos de atributo{{ comAptidoes() ? ', de aptidão' : '' }} e XP de cada nível mudam em
          <a routerLink="/mestre/config/niveis" class="font-semibold text-color inline-block py-2">Níveis</a>.
        </p>
        <ng-template #customCell let-item let-col="col">
          @if (col.field === 'pontosGanhos') {
            @if (item.pontosGanhos >= 2) {
              <strong [pTooltip]="'Marco especial: ' + item.pontosGanhos + ' pontos'">{{ item.pontosGanhos }}</strong>
            } @else {
              <span>{{ item.pontosGanhos }}</span>
            }
          }
          @if (col.field === 'acumulado') {
            <span class="font-semibold text-primary">{{ acumuladoPorNivel().get(item.nivel) ?? 0 }}</span>
          }
        </ng-template>
      </app-base-config-table>

      <app-detalhe-gaveta
        [editando]="drawerVisible()"
        tipo="pontosVantagem"
        [jogoId]="currentGameId()"
        [linhas]="detalheAberto()?.linhas ?? []"
        [itens]="comAcumulado()"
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
      (visibleChange)="onDrawerVisibleChange($event)"
      [header]="tituloDoDialogo()"
      [modal]="true"
      [draggable]="false"
      [resizable]="false"
      [style]="estiloDialogo"
    >
      <form [formGroup]="form" (ngSubmit)="save()">
        <button type="submit" hidden aria-hidden="true"></button>
        <div class="flex flex-column gap-4">

          <!-- Nível -->
          <div class="flex flex-column gap-2">
            <label for="nivel" class="font-semibold">
              Nível <span class="obrigatorio">*</span>
            </label>
            <p-input-number #primeiroCampo inputId="nivel" formControlName="nivel" [invalid]="!!form.get('nivel')?.invalid && !!form.get('nivel')?.touched" [min]="1" />
            <small class="text-color-secondary">Cada nível tem um só registro.</small>
            @if (erro('nivel', 'o nível'); as mensagem) {
              <small id="nivel-erro" class="erro-campo" role="alert">{{ mensagem }}</small>
            }
          </div>

          <!-- Pontos Ganhos -->
          <div class="flex flex-column gap-2">
            <div class="flex align-items-center gap-1">
              <label for="pontosGanhos" class="font-semibold">
                Pontos ganhos <span class="obrigatorio">*</span>
              </label>
              <app-ajuda chave="config.pontosVantagem.pontos" />
            </div>
            <p-input-number inputId="pontosGanhos" formControlName="pontosGanhos" [invalid]="!!form.get('pontosGanhos')?.invalid && !!form.get('pontosGanhos')?.touched" [min]="0" />
            @if (erro('pontosGanhos', 'os pontos ganhos'); as mensagem) {
              <small id="pontosGanhos-erro" class="erro-campo" role="alert">{{ mensagem }}</small>
            }
          </div>

        </div>
      </form>

      <ng-template #footer>
        <app-rodape-dialogo item="nível" [editando]="editMode()" [salvando]="saving()" [bloqueio]="motivoDoBloqueio()" (salvar)="save()"
          (criarOutro)="salvarECriarOutro()" (cancelar)="cancelar()" />
      </ng-template>
    </p-dialog>

    <p-confirmDialog />
  `,
})
export class PontosVantagemConfigComponent extends ConfigSimplesBase<
  PontosVantagemConfig,
  PontosVantagemConfigService
> {
  protected service = inject(PontosVantagemConfigService);

  protected loading = signal(false);
  protected readonly estiloDialogo = DIALOGO_SIMPLES;

  readonly columns: ConfigTableColumn[] = [
    { field: 'nivel',        header: 'Nível',         width: '8rem' },
    { field: 'pontosGanhos', header: 'Pontos Ganhos',  width: '10rem' },
    { field: 'acumulado',    header: 'Acumulado',      width: '10rem' },
    { field: 'outrosPontos', header: 'O nível também dá' },
  ];

  /** Filtra e ordena por nível */
  protected filteredItems = computed(() => {
    const q = this.searchQuery().toLowerCase().trim();
    return this.items()
      .filter((n) => !q || String(n.nivel).includes(q))
      .sort((a, b) => a.nivel - b.nivel)
      .map((n) => ({ ...n, outrosPontos: this.outrosDoNivel(n.nivel) }));
  });

  private readonly configApi = inject(ConfigApiService);
  private readonly partes = inject(PartesJogoService);
  protected readonly comAptidoes = computed(() => this.partes.ligada('APTIDOES', this.currentGameId()));
  private readonly niveis = signal<NivelConfig[] | null>(null);

  private outrosDoNivel(nivel: number): string | null {
    const n = this.niveis()?.find((x) => x.nivel === nivel);
    if (!n) return null;
    return [
      plural(n.pontosAtributo, 'atributo', 'atributos'),
      ...(this.comAptidoes() ? [plural(n.pontosAptidao, 'aptidão', 'aptidões')] : []),
    ].join(' · ');
  }

  protected override dadosDeApoio(jogoId: number) {
    return this.configApi.listNiveis(jogoId).pipe(tap((niveis) => this.niveis.set(niveis)));
  }

  protected override limparDadosDeApoio(): void {
    this.niveis.set(null);
  }

  protected tituloDoDialogo(): string {
    if (!this.editMode()) return 'Novo nível';
    return `Editar pontos do nível ${this.items().find((i) => i.id === this.currentEditId())?.nivel}`;
  }

  private primeiroNivelLivre(): number {
    const usados = new Set(this.items().map((i) => i.nivel));
    let nivel = 1;
    while (usados.has(nivel)) nivel++;
    return nivel;
  }

  override openDialog(item?: PontosVantagemConfig): void {
    super.openDialog(item);
    if (!item) this.form.patchValue({ nivel: this.primeiroNivelLivre() });
  }

  /** Mapa nível -> total acumulado de pontos de vantagem */
  protected acumuladoPorNivel = computed(() => {
    const sorted = [...this.items()].sort((a, b) => a.nivel - b.nivel);
    let acumulado = 0;
    const mapa = new Map<number, number>();
    for (const item of sorted) {
      acumulado += item.pontosGanhos;
      mapa.set(item.nivel, acumulado);
    }
    return mapa;
  });

  /** Para o detalhe: cada nível com o total até ele */
  protected comAcumulado = computed(() =>
    this.items().map((p) => ({ ...p, acumulado: this.acumuladoPorNivel().get(p.nivel) })),
  );

  /** Detecta lacunas na sequência de níveis cadastrados */
  protected lacunasNaSequencia = computed(() => {
    const niveis = new Set(this.items().map(n => n.nivel));
    if (niveis.size < 2) return [];
    const lacunas: number[] = [];
    const min = Math.min(...niveis);
    const max = Math.max(...niveis);
    for (let i = min + 1; i < max; i++) {
      if (!niveis.has(i)) lacunas.push(i);
    }
    return lacunas;
  });

  protected override readonly feminino = true;

  protected getEntityName(): string { return 'Configuração de Pontos'; }
  protected getEntityNamePlural(): string { return 'Configurações de Pontos de Vantagem'; }

  protected buildForm(): FormGroup {
    return this.fb.group({
      nivel:        [1,  [Validators.required, Validators.min(1)]],
      pontosGanhos: [1,  [Validators.required, Validators.min(0)]],
    });
  }

  protected override mensagemDeExclusao(): string {
    return 'Tem certeza que deseja excluir esta configuração de pontos? Fichas já criadas não são afetadas.';
  }
}
