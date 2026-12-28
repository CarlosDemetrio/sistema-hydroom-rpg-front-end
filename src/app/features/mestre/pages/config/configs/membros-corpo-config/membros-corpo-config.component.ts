import { Component, computed, inject, signal } from '@angular/core';
import { FormGroup, ReactiveFormsModule, ValidatorFn, Validators } from '@angular/forms';
import { ConfirmationService } from 'primeng/api';
import { MessageModule } from 'primeng/message';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';

import { DetalheGavetaComponent } from '@shared/components/detalhe/detalhe-gaveta.component';
import { porcentagemDeVida } from '@shared/components/detalhe/detalhe-membro';
import { CampoOrdemComponent, RodapeDialogoComponent } from '@shared/components/config-dialogo/dialogo.components';
import { ConfigSimplesBase } from '@shared/components/config-dialogo/config-simples.base';
import {
  BaseConfigTableComponent,
  ConfigTableColumn,
} from '@shared/components/base-config/base-config-table.component';
import { MembroCorpoConfig, ReordenarRequest } from '@core/models';
import { MembroCorpoConfigService } from '@core/services/business/config';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { AjudaComponent } from '@shared/ajuda/ajuda.component';
import {
  DIALOGO_SIMPLES,
  ESTILOS_FORMULARIO,
} from '@shared/components/config-dialogo/formulario-config';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';
import { POSICOES, nomeDaPosicao } from '@shared/components/corpo/posicoes';

@Component({
  selector: 'app-membros-corpo-config',
  standalone: true,
  imports: [
    VOLTAR_FECHA,
    AjudaComponent,
    ReactiveFormsModule,
    ConfirmDialogModule,
    DialogModule,
    InputNumberModule,
    InputTextModule,
    MessageModule,
    SelectModule,
    BaseConfigTableComponent,
    DetalheGavetaComponent,
    RodapeDialogoComponent,
    CampoOrdemComponent,
  ],
  providers: [ConfirmationService],
  styles: ESTILOS_FORMULARIO,
  template: `


      @if (!hasGame()) {
        <p-message severity="warn" styleClass="mb-3 w-full">
          Selecione um jogo no cabeçalho para gerenciar Membros do Corpo.
        </p-message>
      }

      <div class="flex align-items-start">
      <app-base-config-table
        [comDetalhe]="true"
        [abertoId]="detalheId()"
        (onDetalhe)="abrirDetalhe($event)"
        [titulo]="'Membros do Corpo'"
        [subtitulo]="'Partes do corpo para anotar dano. Cada uma aguenta uma parte da vida total.'"
        [labelNovo]="'Novo Membro'"
        ajuda="config.membro.tela"
        [items]="filteredItemsFormatted()"
        [loading]="loading()"
        [columns]="columns"
        [canReorder]="true"
        [rowsPerPage]="10"
        (onCreate)="openDrawer()"
        (onEdit)="openDrawerByFormatted($event)"
        (onDelete)="confirmDelete($event.id!)"
        (onReorder)="handleReorder($event)"
        (onSearch)="searchQuery.set($event)"
      />

      <app-detalhe-gaveta
        [editando]="drawerVisible()"
        tipo="membro"
        [jogoId]="currentGameId()"
        [linhas]="detalheAberto()?.linhas ?? []"
        [itens]="items()"
        [indice]="detalheAberto()?.indice ?? null"
        [podeEditar]="true"
        (indiceMudou)="irNoDetalhe($event)"
        (editar)="openDrawerByFormatted($event)"
        (fechou)="fecharDetalhe()"
      />
      </div>


    <p-dialog
      #dialogo
      [visible]="drawerVisible()"
      (visibleChange)="onDrawerVisibleChange($event)"
      [header]="editMode() ? 'Editar Membro' : 'Novo Membro do Corpo'"
      [modal]="true"
      [draggable]="false"
      [resizable]="false"
      [style]="estiloDialogo"
    >
      <form [formGroup]="form" (ngSubmit)="save()">
        <button type="submit" hidden aria-hidden="true"></button>
        <div class="flex flex-column gap-4">

          <div class="flex flex-column gap-2">
            <label for="nome" class="font-semibold">Nome <span class="obrigatorio">*</span></label>
            <input
              #primeiroCampo pInputText id="nome" formControlName="nome" placeholder="Ex: Cabeça"
              [invalid]="form.get('nome')?.invalid && form.get('nome')?.touched"
            />
            @if (erro('nome', 'o nome'); as mensagem) {
              <small id="nome-erro" class="erro-campo" role="alert">{{ mensagem }}</small>
            }
          </div>

          <!-- Porcentagem de Vida -->
          <div class="flex flex-column gap-2">
            <div class="flex align-items-center gap-1">
              <label for="porcentagemVida" class="font-semibold">
                Porcentagem de vida <span class="obrigatorio">*</span>
              </label>
              <app-ajuda chave="config.membro.porcentagem" />
            </div>
            <p-input-number
              inputId="porcentagemVida"
              formControlName="porcentagemVida" [invalid]="!!form.get('porcentagemVida')?.invalid && !!form.get('porcentagemVida')?.touched"
              [min]="1"
              [max]="100"
              suffix="%"
            />
            <small class="text-color-secondary">
              Quanto da vida total este membro aguenta. Ex.: 25% de 40 de vida são 10.
            </small>
            @if (erro('porcentagemVida', 'a porcentagem'); as mensagem) {
              <small id="porcentagemVida-erro" class="erro-campo" role="alert">{{ mensagem }}</small>
            }
          </div>

          <div class="flex flex-column gap-2">
            <div class="flex align-items-center gap-1">
              <label for="posicao" class="font-semibold">Onde fica no corpo</label>
              <app-ajuda chave="config.membro.posicao" />
            </div>
            <p-select inputId="posicao" formControlName="posicao" [options]="editMode() ? posicoes : posicoesAoCriar"
              optionLabel="nome" optionValue="valor" appendTo="body" [fluid]="true" />
          </div>

          <app-campo-ordem [controle]="controleDaOrdem" [minimo]="ordemMinima" [editando]="editMode()" />

        </div>
      </form>

      <ng-template #footer>
        <app-rodape-dialogo item="membro" [editando]="editMode()" [salvando]="saving()" [bloqueio]="motivoDoBloqueio()" (salvar)="save()"
          (criarOutro)="salvarECriarOutro()" (cancelar)="cancelar()" />
      </ng-template>
    </p-dialog>

    <p-confirmDialog />
  `,
})
export class MembrosCorpoConfigComponent extends ConfigSimplesBase<MembroCorpoConfig, MembroCorpoConfigService> {
  protected service = inject(MembroCorpoConfigService);
  private configApi = inject(ConfigApiService);

  protected loading = signal(false);
  protected readonly estiloDialogo = DIALOGO_SIMPLES;

  readonly columns: ConfigTableColumn[] = [
    { field: 'nome',                 header: 'Nome' },
    { field: 'porcentagemFormatada', header: 'Vida', width: '10rem' },
    { field: 'posicaoFormatada',     header: 'Onde fica', width: '12rem' },
  ];

  protected readonly posicoes = POSICOES;
  /** Vazio: o servidor descobre pelo nome */
  protected readonly posicoesAoCriar = [{ valor: '', nome: 'Descobrir pelo nome' }, ...POSICOES];

  /** Items com porcentagem formatada para exibição na tabela */
  protected filteredItemsFormatted = computed(() => {
    const q = this.searchQuery().toLowerCase().trim();
    const mapped = this.items().map((m) => ({
      ...m,
      porcentagemFormatada: porcentagemDeVida(m.porcentagemVida) || '—',
      posicaoFormatada: nomeDaPosicao(m.posicao) || '—',
    }));
    if (!q) return mapped;
    return mapped.filter((m) => m.nome?.toLowerCase().includes(q));
  });

  protected getEntityName(): string { return 'Membro do Corpo'; }
  protected getEntityNamePlural(): string { return 'Membros do Corpo'; }

  protected buildForm(): FormGroup {
    return this.fb.group({
      nome:              ['', [Validators.required, Validators.maxLength(50)]],
      porcentagemVida:   [75, [Validators.required, Validators.min(1), Validators.max(100)]],
      posicao:           [''],
      ordemExibicao:     [null, [Validators.min(1)]],
    });
  }

  /** O servidor guarda de 0 a 1; o campo é de 0 a 100 */
  override openDialog(item?: MembroCorpoConfig): void {
    super.openDialog(item);
    // Editando vem o que vale; servidor antigo não manda e vale "fora do desenho"
    this.form.patchValue({ posicao: item ? (item.posicao ?? 'FORA') : '' });
    if (item?.porcentagemVida != null) {
      this.form.patchValue({ porcentagemVida: Math.round(item.porcentagemVida * 100) });
    }
  }

  /** Chamado quando o item vem da tabela formatada (tem porcentagemFormatada extra) */
  openDrawerByFormatted(item: any): void {
    const original = this.items().find((m) => m.id === item.id);
    // A linha traz a ordem que está na tela; o item carregado pode estar atrasado
    if (original) this.openDrawer({ ...original, ordemExibicao: item.ordemExibicao });
  }

  protected override validadoresDoNome(item: MembroCorpoConfig | undefined): ValidatorFn[] {
    return [Validators.maxLength(50), this.nomeUnico(item)];
  }

  /** O campo é de 0 a 100; o servidor guarda de 0 a 1 */
  protected override montarDados(): Record<string, unknown> {
    const dados = super.montarDados();
    return {
      ...dados,
      porcentagemVida: (dados['porcentagemVida'] as number) / 100,
      posicao: dados['posicao'] || null,
    };
  }


  protected override pedidoDeOrdem(jogoId: number, pedido: ReordenarRequest) {
    return this.configApi.reordenarMembrosCorpo(jogoId, pedido);
  }
}
