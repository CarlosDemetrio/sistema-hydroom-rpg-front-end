import { Directive, ElementRef, ViewChild, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ValidatorFn, Validators } from '@angular/forms';
import { ConfirmationService } from 'primeng/api';
import { Observable } from 'rxjs';

import { JogoScopedConfig } from '@core/models/config-base.model';
import { ReordenarRequest } from '@core/models';
import { BaseConfigService } from '@core/services/business/config/base-config.service';
import { BaseConfigComponent } from '@shared/components/base-config/base-config.component';
import { markFormGroupTouched } from '@shared/utils/form-helpers';
import { uniqueNameValidator } from '@shared/validators/config-validators';

/**
 * Rodapé do diálogo. No celular os botões ficam em coluna (Salvar primeiro);
 * no computador, em linha, com Salvar na direita.
 */
export const RODAPE_DO_DIALOGO = `
  <ng-template #footer>
    <div class="flex flex-column sm:flex-row-reverse gap-2 w-full">
      <p-button label="Salvar" icon="pi pi-check" styleClass="w-full" [loading]="saving()" (onClick)="save()" />
      @if (!editMode()) {
        <p-button label="Salvar e criar outro" severity="secondary" styleClass="w-full"
          [disabled]="saving()" (onClick)="salvarECriarOutro()" />
      }
      <p-button label="Cancelar" severity="secondary" [outlined]="true" styleClass="w-full" (onClick)="closeDrawer()" />
    </div>
  </ng-template>
`;

/** A ordem já vem sugerida: fica recolhida. O botão oculto faz o Enter salvar. */
export const MAIS_OPCOES = `
  <p-fieldset legend="Mais opções" [toggleable]="true" [collapsed]="true">
    <div class="flex flex-column gap-2">
      <div class="flex align-items-center gap-1">
        <label for="ordemExibicao" class="font-semibold">Ordem de exibição</label>
        <app-ajuda chave="config.ordemExibicao" />
      </div>
      <p-input-number inputId="ordemExibicao" formControlName="ordemExibicao" [showButtons]="true"
        [min]="ordemMinima" inputmode="numeric" />
      <small class="text-color-secondary">Sem número, o item vai para o fim da lista.</small>
    </div>
  </p-fieldset>
  <button type="submit" class="hidden" tabindex="-1" aria-hidden="true"></button>
`;

type ItemDeConfig = JogoScopedConfig & { nome: string; ordemExibicao?: number };
type Ordem = { itemId: number; novaOrdem: number }[];

/** O que as telas de configuração de um formulário curto têm em comum */
@Directive()
export abstract class ConfigSimplesBase<
  T extends ItemDeConfig,
  S extends BaseConfigService<T>,
> extends BaseConfigComponent<T, S> {
  protected confirmationService = inject(ConfirmationService);

  drawerVisible = signal(false);
  saving = signal(false);
  searchQuery = signal('');

  @ViewChild('nomeInput') private nomeInput?: ElementRef<HTMLInputElement>;
  private ordemOriginal: number | null = null;

  /** "Índole criada", "Gênero criado" */
  protected readonly feminino: boolean = false;
  protected readonly ordemMinima: number = 1;

  /** Limites do nome, iguais aos do servidor */
  protected abstract validadoresDoNome(item: T | undefined): ValidatorFn[];

  protected pedidoDeOrdem(_jogoId: number, _pedido: ReordenarRequest): Observable<void> | null {
    return null;
  }

  openDrawer(item?: T): void {
    this.openDialog(item);
    this.drawerVisible.set(true);
  }

  closeDrawer(): void {
    this.drawerVisible.set(false);
    this.closeDialog();
  }

  onDrawerVisibleChange(visible: boolean): void {
    if (!visible) this.closeDrawer();
  }

  override openDialog(item?: T): void {
    super.openDialog(item);
    this.ordemOriginal = item?.ordemExibicao ?? null;
    if (!item) this.form.patchValue({ ordemExibicao: this.proximaOrdem() });

    const nome = this.form.get('nome')!;
    nome.setValidators([Validators.required, ...this.validadoresDoNome(item)]);
    nome.updateValueAndValidity();
  }

  protected nomeUnico(item: T | undefined): ValidatorFn {
    return uniqueNameValidator(this.items(), item?.id ?? null);
  }

  private proximaOrdem(): number {
    return Math.max(0, ...this.items().map((i) => i.ordemExibicao ?? 0)) + 1;
  }

  override save(): void {
    this.gravar(false);
  }

  salvarECriarOutro(): void {
    this.gravar(true);
  }

  /** O que vai no corpo do POST ou do PUT */
  protected montarDados(): Record<string, unknown> {
    const valor = this.form.value;
    return { ...valor, ordemExibicao: valor.ordemExibicao ?? this.ordemOriginal ?? this.proximaOrdem() };
  }

  protected enviar(dados: Record<string, unknown>): Observable<T> {
    return this.editMode()
      ? this.service.updateItem(this.currentEditId()!, dados)
      : this.service.createItem(dados);
  }

  /** O toast do erro já vem do interceptor */
  protected aoFalhar(_erro: unknown): void {
    // nada além de liberar o botão
  }

  private gravar(criarOutro: boolean): void {
    if (this.saving()) return;
    if (this.form.invalid) {
      markFormGroupTouched(this.form);
      this.toastService.warning('Preencha todos os campos obrigatórios', 'Atenção');
      return;
    }

    const editando = this.editMode();
    this.saving.set(true);
    this.enviar(this.montarDados())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (salvo) => {
          this.saving.set(false);
          const acao = (editando ? 'atualizad' : 'criad') + (this.feminino ? 'a' : 'o');
          this.toastService.success(`${this.getEntityName()} ${acao} com sucesso`, 'Sucesso');

          if (criarOutro && this.drawerVisible()) {
            // Já entra na lista: a próxima ordem e o nome repetido dependem dele
            this.items.update((lista) => [...lista, salvo]);
            this.openDialog();
            this.nomeInput?.nativeElement.focus();
          } else {
            this.closeDrawer();
          }
          this.loadData();
        },
        error: (erro) => {
          this.saving.set(false);
          this.aoFalhar(erro);
        },
      });
  }

  protected mensagemDeExclusao(_item: T | undefined): string {
    return `Tem certeza que deseja excluir ${this.feminino ? 'esta' : 'este'} ${this.getEntityName()}?`;
  }

  override confirmDelete(id: number): void {
    this.confirmationService.confirm({
      message: this.mensagemDeExclusao(this.items().find((i) => i.id === id)),
      header: 'Confirmar exclusão',
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Sim, excluir',
      rejectLabel: 'Cancelar',
      acceptButtonProps: { severity: 'danger' },
      accept: () => this.delete(id),
    });
  }

  handleReorder(ordem: Ordem): void {
    const jogoId = this.currentGameId();
    if (!jogoId || ordem.length === 0) return;
    this.pedidoDeOrdem(jogoId, { itens: ordem.map((p) => ({ id: p.itemId, ordemExibicao: p.novaOrdem })) })
      ?.pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.toastService.success('Ordem salva com sucesso.', 'Reordenação');
          this.loadData();
        },
        // O título "Reordenação" é o sinal para a tabela voltar à ordem anterior
        error: () => {
          this.toastService.error('Erro ao salvar a ordem.', 'Reordenação');
          this.loadData();
        },
      });
  }
}
