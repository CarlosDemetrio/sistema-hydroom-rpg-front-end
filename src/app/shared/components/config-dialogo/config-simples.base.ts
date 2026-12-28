import { Directive, ElementRef, ViewChild, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ValidatorFn, Validators } from '@angular/forms';
import { ConfirmationService } from 'primeng/api';
import { Dialog } from 'primeng/dialog';
import { InputNumber } from 'primeng/inputnumber';
import { Observable } from 'rxjs';

import { JogoScopedConfig } from '@core/models/config-base.model';
import { ReordenarRequest } from '@core/models';
import { BaseConfigService } from '@core/services/business/config/base-config.service';
import { BaseConfigComponent } from '@shared/components/base-config/base-config.component';
import { markFormGroupTouched } from '@shared/utils/form-helpers';
import { uniqueNameValidator } from '@shared/validators/config-validators';
import { Descarte } from './descarte';
import { erroDoCampo } from './formulario-config';

type ItemDeConfig = JogoScopedConfig & { nome?: string; ordemExibicao?: number };
type Ordem = { itemId: number; novaOrdem: number }[];

/** Nome feito só de espaços é nome vazio */
const semSoEspacos: ValidatorFn = ({ value }) =>
  typeof value === 'string' && value !== '' && !value.trim() ? { required: true } : null;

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

  private readonly descarte = new Descarte(
    this.confirmationService,
    () => [this.form.getRawValue(), this.foraDoFormulario()],
  );
  @ViewChild('dialogo') private dialogo?: Dialog;

  /** Onde o cursor volta depois de "Salvar e criar outro" */
  @ViewChild('primeiroCampo') private primeiroCampo?: ElementRef<HTMLInputElement> | InputNumber;
  private ordemOriginal: number | null = null;
  /** Muda a cada abertura e fechamento: a resposta de um envio antigo não mexe no diálogo */
  private abertura = 0;
  /** Edições sem resposta: reabrir agora mostraria os valores de antes */
  private readonly emEnvio = new Set<number>();
  /** "Editar" pedido enquanto o registro ainda estava sendo gravado */
  private aguardando: { id: number; abertura: number } | null = null;

  /** "Índole criada", "Gênero criado" */
  protected readonly feminino: boolean = false;
  protected readonly ordemMinima: number = 1;
  /** O servidor recusa o registro sem ordem (habilidade) */
  protected readonly ordemObrigatoria: boolean = false;

  get controleDaOrdem(): FormControl<number | null> {
    return this.form.get('ordemExibicao') as FormControl<number | null>;
  }

  /** Limites do nome, iguais aos do servidor; telas sem nome ficam com a lista vazia */
  protected validadoresDoNome(_item: T | undefined): ValidatorFn[] {
    return [];
  }

  protected pedidoDeOrdem(_jogoId: number, _pedido: ReordenarRequest): Observable<void> | null {
    return null;
  }

  openDrawer(item?: T): void {
    const id = item?.id;
    if (id !== undefined && this.emEnvio.has(id)) {
      this.aguardando = { id, abertura: this.abertura };
      this.toastService.info('Ainda salvando. O registro abre assim que terminar.', 'Aguarde');
      return;
    }
    this.aguardando = null;
    this.openDialog(item);
    this.drawerVisible.set(true);
    this.guardarRetrato();
  }

  /** O que o diálogo guarda fora do `form` e também se perderia */
  protected foraDoFormulario(): unknown {
    return null;
  }

  /** Para quem preenche o diálogo depois de aberto, sem o Mestre ter feito nada */
  protected guardarRetrato(): void {
    this.descarte.guardar();
  }

  /** Fechar por Cancelar, X, Esc ou voltar: pergunta antes de perder o que foi preenchido */
  protected cancelar(): void {
    if (this.saving()) return this.closeDrawer();
    this.descarte.fechar(() => this.closeDrawer(), this.dialogo);
  }

  closeDrawer(): void {
    this.drawerVisible.set(false);
    this.closeDialog();
  }

  onDrawerVisibleChange(visible: boolean): void {
    if (!visible && this.drawerVisible()) this.cancelar();
  }

  override openDialog(item?: T): void {
    this.novaAbertura();
    super.openDialog(item);
    this.ordemOriginal = item?.ordemExibicao ?? null;
    if (!item && this.form.contains('ordemExibicao')) {
      this.form.patchValue({ ordemExibicao: this.ordemSugerida() });
    }

    const nome = this.form.get('nome');
    nome?.setValidators([Validators.required, semSoEspacos, ...this.validadoresDoNome(item)]);
    nome?.updateValueAndValidity();
  }

  override closeDialog(): void {
    this.novaAbertura();
    super.closeDialog();
  }

  private novaAbertura(): void {
    this.abertura++;
    this.saving.set(false);
  }

  protected nomeUnico(item: T | undefined): ValidatorFn {
    return uniqueNameValidator(this.items() as (T & { nome: string })[], item?.id ?? null);
  }

  /** Sem a lista, a sugestão repetiria um número que já existe */
  private ordemSugerida(): number | null {
    return this.listaCarregada() || this.ordemObrigatoria ? this.proximaOrdem() : null;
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
    if (!this.form.contains('ordemExibicao')) return { ...valor };
    return { ...valor, ordemExibicao: valor.ordemExibicao ?? this.ordemOriginal ?? this.ordemSugerida() };
  }

  protected enviar(dados: Record<string, unknown>): Observable<T> {
    return this.editMode()
      ? this.service.updateItem(this.currentEditId()!, dados)
      : this.service.createItem(dados);
  }

  /** O que impede gravar (fórmula inválida, falta um cadastro), em uma frase */
  protected motivoDoBloqueio(): string | null {
    return null;
  }

  /** Mensagem do campo depois de tocado; `nome` completa a frase ("o nome") */
  protected erro(campo: string, nome: string): string | null {
    return erroDoCampo(this.form.get(campo), nome);
  }

  /** O que "Salvar e criar outro" ainda preenche no diálogo novo */
  protected aoPrepararProximo(_dados: Record<string, unknown>): void {
    // só o que o formulário já traz
  }

  /**
   * O toast do erro já vem do interceptor. `noDialogo` diz se o diálogo que
   * enviou ainda está na tela; se não, nada dele pode mudar.
   */
  protected aoFalhar(_erro: unknown, _noDialogo: boolean): void {
    // nada além de liberar o botão
  }

  private gravar(criarOutro: boolean): void {
    if (this.saving() || this.motivoDoBloqueio()) return;
    if (this.form.invalid) {
      markFormGroupTouched(this.form);
      this.toastService.warning('Confira os campos marcados', 'Atenção');
      return;
    }

    const editando = this.editMode();
    const id = this.currentEditId();
    const abertura = this.abertura;
    const jogoId = this.currentGameId();
    const mesmoJogo = () => jogoId === this.currentGameId();
    const noDialogo = () => abertura === this.abertura && mesmoJogo();
    const dados = this.montarDados();
    this.saving.set(true);
    if (id !== null) this.emEnvio.add(id);
    this.enviar(dados)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (salvo) => {
          if (id !== null) this.emEnvio.delete(id);
          const acao = (editando ? 'atualizad' : 'criad') + (this.feminino ? 'a' : 'o');
          this.toastService.success(`${this.getEntityName()} ${acao} com sucesso`, 'Sucesso');
          // Trocou de jogo: a lista e o diálogo já são do outro
          if (!mesmoJogo()) return;
          // A linha já fica com o gravado, sem esperar a lista voltar
          if (id !== null) {
            this.items.update((lista) => lista.map((i) => (i.id === id ? { ...i, ...salvo } : i)));
          }

          if (noDialogo()) {
            this.saving.set(false);
            if (criarOutro) this.prepararProximo(salvo, dados);
            else this.closeDrawer();
          }
          this.loadData();
          if (id !== null) this.abrirOQueEsperava(id);
        },
        error: (erro) => {
          if (id !== null) this.emEnvio.delete(id);
          const aqui = noDialogo();
          if (aqui) this.saving.set(false);
          this.aoFalhar(erro, aqui);
          if (id !== null) this.abrirOQueEsperava(id);
        },
      });
  }

  /** Só abre se nada mais foi aberto ou fechado desde o pedido */
  private abrirOQueEsperava(id: number): void {
    const espera = this.aguardando;
    if (espera?.id !== id) return;
    this.aguardando = null;
    const item = this.items().find((i) => i.id === id);
    if (item && espera.abertura === this.abertura) this.openDrawer(item);
  }

  private prepararProximo(salvo: T, dados: Record<string, unknown>): void {
    // Já entra na lista: a próxima ordem e o nome repetido dependem dele
    this.items.update((lista) => [...lista, salvo]);
    this.openDialog();
    this.aoPrepararProximo(dados);
    this.guardarRetrato();
    const campo = this.primeiroCampo;
    (campo instanceof InputNumber ? campo.input : campo)?.nativeElement.focus();
  }

  protected mensagemDeExclusao(_item: T | undefined): string {
    return `Tem certeza que deseja excluir ${this.feminino ? 'esta' : 'este'} ${this.getEntityName()}?`;
  }

  override confirmDelete(id: number): void {
    this.confirmationService.confirm({
      message: `${this.mensagemDeExclusao(this.items().find((i) => i.id === id))} Esta ação não pode ser desfeita.`,
      header: 'Confirmar exclusão',
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Sim, excluir',
      rejectLabel: 'Cancelar',
      acceptButtonProps: { severity: 'danger' },
      rejectButtonProps: { severity: 'secondary', outlined: true },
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
        // recusa: o interceptor avisa, e aqui só se relê o que ficou no servidor
        error: () => this.loadData(),
      });
  }
}
