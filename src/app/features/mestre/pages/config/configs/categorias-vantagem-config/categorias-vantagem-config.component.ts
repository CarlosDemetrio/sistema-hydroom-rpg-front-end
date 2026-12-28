import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormGroup, ReactiveFormsModule, ValidatorFn, Validators } from '@angular/forms';
import { ColorPickerModule } from 'primeng/colorpicker';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { TextareaModule } from 'primeng/textarea';
import { ConfirmationService } from 'primeng/api';
import { tap } from 'rxjs';

import { DetalheGavetaComponent } from '@shared/components/detalhe/detalhe-gaveta.component';
import {
  BaseConfigTableComponent,
  ConfigTableColumn,
} from '@shared/components/base-config/base-config-table.component';
import { CategoriaVantagem } from '@core/models/config.models';
import { CategoriaVantagemConfigService } from '@core/services/business/config';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { ESTILOS_FORMULARIO } from '@shared/components/config-dialogo/formulario-config';
import { ConfigSimplesBase } from '@shared/components/config-dialogo/config-simples.base';
import { CampoOrdemComponent, RodapeDialogoComponent } from '@shared/components/config-dialogo/dialogo.components';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';

/** Cor mostrada enquanto a categoria não tem uma */
const COR_PADRAO = '#6c757d';

@Component({
  selector: 'app-categorias-vantagem-config',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    VOLTAR_FECHA,
    ReactiveFormsModule,
    ColorPickerModule,
    ConfirmDialogModule,
    DialogModule,
    InputTextModule,
    MessageModule,
    TextareaModule,
    BaseConfigTableComponent,
    DetalheGavetaComponent,
    CampoOrdemComponent,
    RodapeDialogoComponent,
  ],
  providers: [ConfirmationService],
  // Alvo de toque do seletor de cor
  styles: [ESTILOS_FORMULARIO, `
    :host ::ng-deep .p-colorpicker-preview {
      width: 44px;
      height: 44px;
    }
  `],
  template: `
      @if (!hasGame()) {
        <p-message severity="warn" styleClass="mb-3 w-full">
          Selecione um jogo no cabeçalho para gerenciar Categorias de Vantagem.
        </p-message>
      }

      <div class="flex align-items-start">
      <app-base-config-table
        [comDetalhe]="true"
        [abertoId]="detalheId()"
        (onDetalhe)="abrirDetalhe($event)"
        [titulo]="'Categorias de Vantagem'"
        ajuda="config.categoriaVantagem.tela"
        [subtitulo]="'Grupos como Combate ou Magia, para achar vantagens mais rápido.'"
        [labelNovo]="'Nova Categoria'"
        [items]="linhas()"
        [columns]="columns"
        [canReorder]="false"
        [rowsPerPage]="15"
        (onCreate)="openDrawer()"
        (onEdit)="openDrawer($event)"
        (onDelete)="confirmDelete($event.id!)"
        (onSearch)="searchQuery.set($event)"
      >
        <ng-template #customCell let-item let-col="col">
          @if (col.field === 'nome' && item.cor) {
            <span class="inline-flex align-items-center gap-2">
              <span class="flex-shrink-0 border-round" style="width: 12px; height: 12px" aria-hidden="true"
                [style.background-color]="item.cor"></span>{{ item.nome }}</span>
          }
        </ng-template>
      </app-base-config-table>

      <app-detalhe-gaveta
        [editando]="drawerVisible()"
        tipo="categoria"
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

    <p-dialog
      #dialogo
      [visible]="drawerVisible()"
      (visibleChange)="onDrawerVisibleChange($event)"
      [header]="editMode() ? 'Editar Categoria' : 'Nova Categoria'"
      [modal]="true"
      [draggable]="false"
      [resizable]="false"
      [style]="{ width: '32rem', maxWidth: '95vw' }"
    >
      <form [formGroup]="form" (ngSubmit)="save()">
        <div class="flex flex-column gap-4">
          <div class="flex flex-column gap-2">
            <label for="nome" class="font-semibold">Nome <span class="obrigatorio">*</span></label>
            <input #primeiroCampo pInputText id="nome" formControlName="nome" placeholder="Ex: Combate"
              maxlength="100" autocomplete="off" />
            @if (erro('nome', 'o nome'); as mensagem) {
              <small id="nome-erro" class="erro-campo" role="alert">{{ mensagem }}</small>
            }
          </div>

          <div class="flex flex-column gap-2">
            <label for="cor" class="font-semibold">Cor</label>
            <div class="flex align-items-center gap-3">
              <p-colorpicker formControlName="cor" format="hex" defaultColor="6c757d" appendTo="body"
                (onChange)="onColorChange($event.value)" />
              <input pInputText id="cor" class="flex-1 min-w-0" [value]="form.get('cor')?.value ?? ''"
                (input)="onColorHexInput($any($event.target).value)" placeholder="Sem cor" maxlength="7"
                autocapitalize="off" autocomplete="off" spellcheck="false" />
            </div>
            @if (form.get('cor')?.errors?.['pattern']) {
              <small class="erro-campo">Use o formato #RRGGBB, como #FF5500.</small>
            }
            <div class="flex align-items-center gap-2">
              <span class="inline-flex align-items-center gap-2">
                <span class="flex-shrink-0 border-round" style="width: 12px; height: 12px" aria-hidden="true"
                  [style.background-color]="corValue()"></span>{{ form.get('nome')?.value || 'Exemplo' }}
              </span>
              <small class="text-color-secondary">Como aparece na lista</small>
            </div>
          </div>

          <div class="flex flex-column gap-2">
            <label for="descricao" class="font-semibold">Descrição</label>
            <textarea pTextarea id="descricao" formControlName="descricao" [rows]="3" [autoResize]="true"
              placeholder="Opcional"></textarea>
          </div>

          <app-campo-ordem [controle]="controleDaOrdem" [minimo]="ordemMinima" [editando]="editMode()" />
          <!-- Enter salva: os botões ficam no rodapé, fora do formulário -->
          <button type="submit" class="hidden" tabindex="-1" aria-hidden="true"></button>
        </div>
      </form>
      <ng-template #footer>
        <app-rodape-dialogo item="categoria" [editando]="editMode()" [salvando]="saving()" [bloqueio]="motivoDoBloqueio()" (salvar)="save()"
          (criarOutro)="salvarECriarOutro()" (cancelar)="cancelar()" />
      </ng-template>
    </p-dialog>

    <p-confirmDialog />
  `,
})
export class CategoriaVantagemConfigComponent extends ConfigSimplesBase<
  CategoriaVantagem,
  CategoriaVantagemConfigService
> {
  protected service = inject(CategoriaVantagemConfigService);
  private configApi = inject(ConfigApiService);

  protected override readonly feminino = true;
  protected override readonly ordemMinima = 0;

  /** Cor do exemplo, acompanhando o seletor e o campo */
  protected corValue = signal<string>(COR_PADRAO);

  /** categoriaId -> vantagens que a usam; `null` enquanto não carregou, para não mostrar um zero falso */
  protected vantagensCount = signal<Map<number, number> | null>(null);

  readonly columns: ConfigTableColumn[] = [
    { field: 'nome', header: 'Nome' },
    { field: 'quantidade', header: 'Vantagens' },
  ];

  protected filteredItems = computed(() => {
    const q = this.searchQuery().toLowerCase().trim();
    return this.items()
      .filter((c) => !q || c.nome.toLowerCase().includes(q))
      .sort((a, b) => a.ordemExibicao - b.ordemExibicao);
  });

  protected linhas = computed(() =>
    this.filteredItems().map((c) => {
      const mapa = this.vantagensCount();
      const total = mapa?.get(c.id) ?? 0;
      return { ...c, quantidade: mapa && (total === 1 ? '1 vantagem' : `${total} vantagens`) };
    }),
  );

  protected override dadosDeApoio(jogoId: number) {
    return this.configApi.listVantagens(jogoId).pipe(
      tap((vantagens) => {
        const mapa = new Map<number, number>();
        for (const { categoriaVantagemId: id } of vantagens) {
          if (id) mapa.set(id, (mapa.get(id) ?? 0) + 1);
        }
        this.vantagensCount.set(mapa);
      }),
    );
  }

  protected override limparDadosDeApoio(): void {
    this.vantagensCount.set(null);
  }

  protected getEntityName(): string { return 'Categoria'; }
  protected getEntityNamePlural(): string { return 'Categorias de Vantagem'; }

  protected buildForm(): FormGroup {
    return this.fb.group({
      nome: [''],
      descricao: [''],
      cor: [COR_PADRAO, [Validators.pattern(/^#[0-9A-Fa-f]{6}$/)]],
      ordemExibicao: [null, [Validators.min(0)]],
    });
  }

  protected override validadoresDoNome(item: CategoriaVantagem | undefined): ValidatorFn[] {
    return [Validators.maxLength(100), this.nomeUnico(item)];
  }

  override openDialog(item?: CategoriaVantagem): void {
    super.openDialog(item);
    if (item) this.form.patchValue({ cor: item.cor ?? '', descricao: item.descricao ?? '' });
    this.corValue.set(item?.cor || COR_PADRAO);
  }

  /** O seletor pode devolver o hexadecimal sem "#" */
  protected onColorChange(value: string | object | null | undefined): void {
    if (!value || typeof value !== 'string') return;
    this.definirCor(value);
  }

  protected onColorHexInput(value: string): void {
    this.definirCor(value);
  }

  private definirCor(value: string): void {
    const cor = !value || value.startsWith('#') ? value : `#${value}`;
    this.corValue.set(cor || COR_PADRAO);
    this.form.patchValue({ cor });
  }

  protected override mensagemDeExclusao(item: CategoriaVantagem | undefined): string {
    const regra = 'Só é possível excluir categoria sem vantagens.';
    const mapa = this.vantagensCount();
    if (!mapa) {
      return `As vantagens ainda não carregaram, então não dá para saber se alguma usa esta categoria. ${regra}`;
    }
    const total = item ? (mapa.get(item.id) ?? 0) : 0;
    if (total === 0) return 'Tem certeza que deseja excluir esta Categoria de Vantagem?';
    const uso = total === 1 ? '1 vantagem usa' : `${total} vantagens usam`;
    return `${uso} esta categoria. ${regra}`;
  }
}
