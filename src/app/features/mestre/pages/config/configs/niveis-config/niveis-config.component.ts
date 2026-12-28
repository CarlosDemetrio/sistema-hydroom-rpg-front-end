import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ConfirmationService } from 'primeng/api';
import { CheckboxModule } from 'primeng/checkbox';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { MessageModule } from 'primeng/message';
import { TagModule } from 'primeng/tag';

import { DetalheGavetaComponent } from '@shared/components/detalhe/detalhe-gaveta.component';
import { RodapeDialogoComponent } from '@shared/components/config-dialogo/dialogo.components';
import { ConfigSimplesBase } from '@shared/components/config-dialogo/config-simples.base';
import {
  BaseConfigTableComponent,
  ConfigTableColumn,
} from '@shared/components/base-config/base-config-table.component';
import { NivelConfig } from '@core/models';
import { NivelConfigService } from '@core/services/business/config';
import { AjudaComponent } from '@shared/ajuda/ajuda.component';
import {
  DIALOGO_SIMPLES,
  ESTILOS_FORMULARIO,
} from '@shared/components/config-dialogo/formulario-config';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';
import { EscadaApiService } from '@core/services/api/escada-api.service';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { RouterLink } from '@angular/router';
import { tap } from 'rxjs';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { PontosVantagemConfig } from '@core/models/config.models';

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

@Component({
  selector: 'app-niveis-config',
  standalone: true,
  imports: [
    VOLTAR_FECHA,
    AjudaComponent,
    ReactiveFormsModule,
    CheckboxModule,
    ConfirmDialogModule,
    DialogModule,
    InputNumberModule,
    MessageModule,
    TagModule,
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
          Selecione um jogo no cabeçalho para gerenciar Níveis.
        </p-message>
      }

      @if (lacunasNaSequencia().length > 0) {
        <p-message
          severity="warn"
          [text]="'Faltam os níveis: ' + lacunasNaSequencia().join(', ') + '. Personagens com XP suficiente pulam diretamente.'"
          styleClass="mb-3 w-full"
        />
      }

      @if (xpAMais()) {
        <p class="m-0 mb-3 text-sm text-color-secondary">
          A tabela mostra o XP de base. Quem renasceu precisa de {{ xpAMais() }}% a mais por renascimento (Regras do jogo).
        </p>
      }

      <div class="flex align-items-start">
      <app-base-config-table
        [comDetalhe]="true"
        [abertoId]="detalheId()"
        (onDetalhe)="abrirDetalhe($event)"
        [titulo]="'Níveis'"
        [subtitulo]="'XP de cada nível e o que o personagem ganha ao chegar nele.'"
        [labelNovo]="'Novo Nível'"
        ajuda="config.nivel.tela"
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
          Os pontos de vantagem de cada nível mudam em
          <a routerLink="/mestre/config/pontos-vantagem" class="font-semibold text-color inline-block py-2">Pontos de vantagem</a>.
          Pontos a mais por nível, em
          <a routerLink="/mestre/config/classes" class="font-semibold text-color inline-block py-2">Classes</a> e
          <a routerLink="/mestre/config/racas" class="font-semibold text-color inline-block py-2">Raças</a>.
        </p>
        <ng-template #customCell let-item let-col="col">
          @if (col.field === 'xp' && niveisComXpInvalida().has(item.nivel)) {
            <p-tag severity="warn" [value]="item.xp + ': menor que o nível anterior'" />
          }
        </ng-template>
      </app-base-config-table>

      <app-detalhe-gaveta
        [editando]="drawerVisible()"
        tipo="nivel"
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
      (visibleChange)="onDrawerVisibleChange($event)"
      [header]="editMode() ? 'Editar Nível' : 'Novo Nível'"
      [modal]="true"
      [draggable]="false"
      [resizable]="false"
      [style]="estiloDialogo"
    >
      <form [formGroup]="form" (ngSubmit)="save()">
        <button type="submit" hidden aria-hidden="true"></button>
        <div class="flex flex-column gap-4">

          <div class="flex flex-column gap-2">
            <div class="flex align-items-center gap-1">
              <label for="nivel" class="font-semibold">
                Nível <span class="obrigatorio">*</span>
              </label>
              <app-ajuda chave="config.nivel.numero" />
            </div>
            <p-input-number #primeiroCampo inputId="nivel" formControlName="nivel" [invalid]="!!form.get('nivel')?.invalid && !!form.get('nivel')?.touched" [readonly]="editMode()" [min]="0" />
            @if (editMode()) {
              <small class="text-color-secondary">O número não muda depois de criado. Para outro, crie um nível novo.</small>
            }
            @if (erro('nivel', 'o nível'); as mensagem) {
              <small id="nivel-erro" class="erro-campo" role="alert">{{ mensagem }}</small>
            }
          </div>

          <div class="flex flex-column gap-2">
            <div class="flex align-items-center gap-1">
              <label for="xpNecessaria" class="font-semibold">
                XP necessária <span class="obrigatorio">*</span>
              </label>
              <app-ajuda chave="config.nivel.xp" />
            </div>
            <p-input-number inputId="xpNecessaria" formControlName="xpNecessaria" [invalid]="!!form.get('xpNecessaria')?.invalid && !!form.get('xpNecessaria')?.touched" [min]="0" [useGrouping]="true" />
            <small class="text-color-secondary">XP acumulada para chegar a este nível.</small>
            @if (erro('xpNecessaria', 'o XP'); as mensagem) {
              <small id="xpNecessaria-erro" class="erro-campo" role="alert">{{ mensagem }}</small>
            }
          </div>

          <div class="text-xl font-semibold">O que se ganha ao subir</div>

          <div class="flex flex-column gap-2">
            <div class="flex align-items-center gap-1">
              <label for="pontosAtributo" class="font-semibold">
                Pontos de atributo <span class="obrigatorio">*</span>
              </label>
              <app-ajuda chave="config.nivel.pontosAtributo" />
            </div>
            <p-input-number inputId="pontosAtributo" formControlName="pontosAtributo" [invalid]="!!form.get('pontosAtributo')?.invalid && !!form.get('pontosAtributo')?.touched" [min]="0" />
            @if (erro('pontosAtributo', 'os pontos de atributo'); as mensagem) {
              <small id="pontosAtributo-erro" class="erro-campo" role="alert">{{ mensagem }}</small>
            }
          </div>

          @if (comAptidoes()) {
            <div class="flex flex-column gap-2">
              <div class="flex align-items-center gap-1">
                <label for="pontosAptidao" class="font-semibold">
                  Pontos de aptidão <span class="obrigatorio">*</span>
                </label>
                <app-ajuda chave="config.nivel.pontosAptidao" />
              </div>
              <p-input-number inputId="pontosAptidao" formControlName="pontosAptidao" [invalid]="!!form.get('pontosAptidao')?.invalid && !!form.get('pontosAptidao')?.touched" [min]="0" />
              @if (erro('pontosAptidao', 'os pontos de aptidão'); as mensagem) {
                <small id="pontosAptidao-erro" class="erro-campo" role="alert">{{ mensagem }}</small>
              }
            </div>
          }

          <div class="flex flex-column gap-2">
            <div class="flex align-items-center gap-1">
              <label for="limitadorAtributo" class="font-semibold">
                Limite por atributo <span class="obrigatorio">*</span>
              </label>
              <app-ajuda chave="config.nivel.limitador" />
            </div>
            <p-input-number inputId="limitadorAtributo" formControlName="limitadorAtributo" [invalid]="!!form.get('limitadorAtributo')?.invalid && !!form.get('limitadorAtributo')?.touched" [min]="1" />
            <small class="text-color-secondary">Valor máximo de um atributo neste nível.</small>
            @if (erro('limitadorAtributo', 'o limite'); as mensagem) {
              <small id="limitadorAtributo-erro" class="erro-campo" role="alert">{{ mensagem }}</small>
            }
          </div>

          <!-- Permite Renascimento -->
          <div class="flex flex-column gap-1">
            <div class="flex align-items-center gap-2">
              <p-checkbox inputId="permitirRenascimento" formControlName="permitirRenascimento" [binary]="true" />
              <label for="permitirRenascimento" class="font-semibold cursor-pointer">
                Permite renascimento
              </label>
              <app-ajuda chave="config.nivel.renascimento" />
            </div>
            <small class="text-color-secondary">
              Disponível para personagens a partir deste nível.
            </small>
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
export class NiveisConfigComponent extends ConfigSimplesBase<
  NivelConfig,
  NivelConfigService
> {
  private readonly partes = inject(PartesJogoService);
  protected readonly comAptidoes = computed(() => this.partes.ligada('APTIDOES', this.currentGameId()));
  protected service = inject(NivelConfigService);

  private readonly escadaApi = inject(EscadaApiService);
  /** Zero: regra desligada ou servidor antigo */
  protected readonly xpAMais = signal(0);

  constructor() {
    super();
    effect((aoSair) => {
      const jogoId = this.currentGameId();
      this.xpAMais.set(0);
      if (!jogoId) return;
      const pedido = untracked(() => this.escadaApi.buscar(jogoId)).subscribe({
        next: (escada) => this.xpAMais.set(escada?.renascerXpAMais ?? 0),
        // Sem a escada, a tela fica como sempre foi
        error: () => {},
      });
      aoSair(() => pedido.unsubscribe());
    });
  }

  protected loading = signal(false);
  protected readonly estiloDialogo = DIALOGO_SIMPLES;

  readonly columns: ConfigTableColumn[] = [
    { field: 'nivel',                header: 'Nível',      width: '6rem' },
    { field: 'xp',                   header: 'XP',         width: '10rem' },
    { field: 'ganhos',               header: 'Ao subir' },
    { field: 'pontosVantagem',       header: 'Pontos de vantagem' },
    { field: 'permitirRenascimento', header: 'Renascer',   width: '8rem' },
  ];

  protected filteredItems = computed(() => {
    const q = this.searchQuery().toLowerCase().trim();
    return this.items()
      .filter((n) => !q || String(n.nivel).includes(q))
      .sort((a, b) => a.nivel - b.nivel)
      .map((n) => ({
        ...n,
        xp: n.xpNecessaria.toLocaleString('pt-BR'),
        ganhos: [
          plural(n.pontosAtributo, 'atributo', 'atributos'),
          ...(this.comAptidoes() ? [plural(n.pontosAptidao, 'aptidão', 'aptidões')] : []),
          `teto ${n.limitadorAtributo}`,
        ].join(' · '),
        pontosVantagem: this.pontosDoNivel(n.nivel),
      }));
  });

  private readonly configApi = inject(ConfigApiService);
  /** Nulo até chegar: "Nenhum" só quando se sabe que não há */
  private readonly pontos = signal<PontosVantagemConfig[] | null>(null);

  private pontosDoNivel(nivel: number): string | null {
    const lista = this.pontos();
    if (!lista) return null;
    const total = lista.find((p) => p.nivel === nivel)?.pontosGanhos ?? 0;
    return total ? plural(total, 'ponto', 'pontos') : 'Nenhum';
  }

  protected override dadosDeApoio(jogoId: number) {
    return this.configApi.listPontosVantagem(jogoId).pipe(tap((pontos) => this.pontos.set(pontos)));
  }

  protected override limparDadosDeApoio(): void {
    this.pontos.set(null);
  }

  /** Níveis com XP menor que o nível anterior (inconsistência de progressão) */
  protected niveisComXpInvalida = computed(() => {
    const sorted = [...this.items()].sort((a, b) => a.nivel - b.nivel);
    const invalidos = new Set<number>();
    for (let i = 1; i < sorted.length; i++) {
      if (sorted[i].xpNecessaria < sorted[i - 1].xpNecessaria) {
        invalidos.add(sorted[i].nivel);
      }
    }
    return invalidos;
  });

  /** Lacunas na sequência de níveis (ex: tem 1, 3, 5 — faltam 2 e 4) */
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

  protected getEntityName(): string { return 'Nível'; }
  protected getEntityNamePlural(): string { return 'Níveis'; }

  protected buildForm(): FormGroup {
    return this.fb.group({
      nivel:                [1,    [Validators.required, Validators.min(0)]],
      xpNecessaria:         [0,    [Validators.required, Validators.min(0)]],
      pontosAtributo:       [3,    [Validators.required, Validators.min(0)]],
      pontosAptidao:        [3,    [Validators.required, Validators.min(0)]],
      limitadorAtributo:    [10,   [Validators.required, Validators.min(1)]],
      permitirRenascimento: [false],
    });
  }

  protected override aoPrepararProximo(dados: Record<string, unknown>): void {
    this.form.patchValue({ nivel: (dados['nivel'] as number) + 1 });
  }

}
