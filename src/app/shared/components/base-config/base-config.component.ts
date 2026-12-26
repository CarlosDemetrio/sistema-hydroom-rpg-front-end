import { Directive, DestroyRef, Injector, OnInit, WritableSignal, inject, signal, computed, effect, untracked } from '@angular/core';
import { FormBuilder, FormGroup } from '@angular/forms';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { Observable, Subscription, filter, last, tap } from 'rxjs';
import { emSilencio } from '@core/services/tempo-real/leitura-calada';
import { TempoRealService } from '@core/services/tempo-real/tempo-real.service';
import { JogoScopedConfig } from '@core/models/config-base.model';
import { BaseConfigService } from '@core/services/business/config/base-config.service';
import { IConfigComponent } from '@shared/interfaces/config-component.interface';
import { ToastService } from '@services/toast.service';
import { markFormGroupTouched } from '@shared/utils/form-helpers';
import { ConfigLoadState } from './config-load-state.service';

/**
 * Classe abstrata base para componentes de configuração
 *
 * IMPORTANTE:
 * - Loading é gerenciado pelo LoadingInterceptor (global)
 * - Erros são tratados pelo ErrorInterceptor (global)
 * - Toasts são gerenciados pelo ToastService (global)
 * - Componentes apenas delegam para services e atualizam estado local
 *
 * Implementa:
 * - Ciclo de vida padrão
 * - Métodos CRUD genéricos (sem tratamento de erro)
 * - Integração com services
 * - Gerenciamento de formulário
 * - Validação de jogo selecionado
 *
 * @template T - Tipo da configuração (AtributoConfig, etc)
 * @template S - Tipo do service (AtributoConfigService, etc)
 */
@Directive() // Usar @Directive() ao invés de @Component() para classes abstratas
export abstract class BaseConfigComponent<
  T extends JogoScopedConfig,
  S extends BaseConfigService<T>
> implements IConfigComponent<T>, OnInit {

  // Injeções comuns
  protected destroyRef = inject(DestroyRef);
  protected fb = inject(FormBuilder);
  protected toastService = inject(ToastService);
  private injetorDaBase = inject(Injector);
  private estadoCarga = inject(ConfigLoadState);
  private cargaAtual?: Subscription;
  private apoioAtual?: Subscription;
  private releitura?: Subscription;

  // Service específico (cada subclasse injeta o seu)
  protected abstract service: S;

  // Estado local
  items = signal<T[]>([]);
  /** A lista do jogo atual já chegou: lista vazia é vazia mesmo */
  protected listaCarregada = signal(false);
  dialogVisible = signal(false);
  /** Detalhe só de leitura: as linhas como estavam na tela ao tocar e a posição aberta */
  detalheAberto = signal<{ linhas: any[]; indice: number } | null>(null);
  detalheId = computed<number | null>(() => {
    const aberto = this.detalheAberto();
    return aberto?.linhas[aberto.indice]?.id ?? null;
  });
  editMode = signal(false);
  currentEditId = signal<number | null>(null);

  /** Falso na tela que já trata mudança de fora do jeito dela */
  protected readonly recarregaComMudancaDeFora: boolean = true;

  // Referências do jogo
  hasGame = computed(() => this.service.hasCurrentGame());
  currentGameId = computed(() => this.service.currentGameId());
  currentGameName = computed(() => {
    const game = this.service.currentGame();
    return game?.nome;
  });

  // Formulário (cada subclasse implementa buildForm)
  form!: FormGroup;

  // Métodos abstratos (cada subclasse implementa)

  /** Constrói o formulário reativo */
  protected abstract buildForm(): FormGroup;

  /** Nome da entidade (singular) - Ex: "Atributo" */
  protected abstract getEntityName(): string;

  /** Nome da entidade (plural) - Ex: "Atributos" */
  protected abstract getEntityNamePlural(): string;

  /**
   * Inicialização do componente
   * Valida jogo selecionado e carrega dados
   */
  ngOnInit(): void {
    this.form = this.buildForm();
    this.estadoCarga.limpar();
    this.destroyRef.onDestroy(() => this.estadoCarga.limpar());
    this.observarTrocaDeJogo();
    this.observarOrdemRecusada();
    this.observarMudancaDeFora();

    if (!this.hasGame()) {
      this.toastService.warning(
        `Selecione um jogo no cabeçalho para gerenciar ${this.getEntityNamePlural()}`,
        'Aviso'
      );
      return;
    }

    this.carregarApoio();
    this.loadData();
  }

  /**
   * Gancho para os dados de apoio dos formulários (tipos, atributos, classes...).
   * Devolva o pedido já guardando o resultado em um `tap`; a base assina na
   * abertura e a cada troca de jogo, e oferece "Tentar novamente" se falhar.
   */
  protected dadosDeApoio(_jogoId: number): Observable<unknown> | null {
    return null;
  }

  /** Apaga o que `dadosDeApoio` guardou, para nada do outro jogo sobrar */
  protected limparDadosDeApoio(): void {
    // sem dados de apoio por padrão
  }

  private carregarApoio(): void {
    this.apoioAtual?.unsubscribe();
    const jogoId = this.currentGameId();
    const pedido = jogoId ? this.dadosDeApoio(jogoId) : null;
    if (!pedido) return;

    this.estadoCarga.iniciou('apoio');
    this.apoioAtual = pedido.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      error: () => this.estadoCarga.falhou(() => this.carregarApoio(), 'apoio'),
    });
  }

  /** A ordem gravada é a do servidor: relê em vez de adivinhar o que ficou salvo */
  private observarOrdemRecusada(): void {
    this.estadoCarga.recusas$
      .pipe(
        filter((jogoId) => jogoId === this.currentGameId()),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(() => {
        this.estadoCarga.descartarOrdem();
        this.loadData();
      });
  }

  /** Regra mudada em outro aparelho: a lista acompanha, mas nunca por baixo do diálogo */
  private observarMudancaDeFora(): void {
    if (!this.recarregaComMudancaDeFora) return;
    const pendente = signal(false);
    // Buscado aqui: sem jogo carregado não há o que ouvir
    this.injetorDaBase.get(TempoRealService)
      .versoesDasRegras()
      .pipe(
        filter((evento) => evento === 'tudo' || evento.jogoId === this.currentGameId()),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(() => pendente.set(true));
    const gaveta = this as unknown as { drawerVisible?: WritableSignal<boolean> };
    let vistas = this.service.desatualizado?.() ?? 0;
    effect(() => {
      // Recusa ou gravação sem resposta: sem o aviso em tempo real, só a releitura resolve
      const agora = this.service.desatualizado?.() ?? 0;
      if (agora > vistas) {
        vistas = agora;
        pendente.set(true);
      }
      if (!pendente() || this.dialogVisible() || gaveta.drawerVisible?.()) return;
      untracked(() => {
        pendente.set(false);
        this.atualizarCalado();
      });
    }, { injector: this.injetorDaBase });
  }

  /** Sem esqueleto e sem toast: se falhar, fica o que está na tela */
  private atualizarCalado(): void {
    const jogoId = this.currentGameId();
    if (!jogoId || !this.listaCarregada()) return;
    this.releitura?.unsubscribe();
    this.releitura = this.service.loadItems()
      .pipe(emSilencio(), last(), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (itens) => {
          if (this.currentGameId() === jogoId) this.items.set(itens);
        },
        error: (erro) => {
          this.esvaziarSemAcesso(erro);
          if (!this.listaCarregada()) this.estadoCarga.falhou(() => this.loadData());
        },
      });
  }

  /** Perdeu o acesso: o que estava na tela sai */
  private esvaziarSemAcesso(erro: { status?: number } | null | undefined): void {
    if (![401, 403, 404].includes(erro?.status ?? 0)) return;
    this.items.set([]);
    this.listaCarregada.set(false);
    this.fecharDetalhe();
  }

  private observarTrocaDeJogo(): void {
    let jogoCarregado = this.currentGameId();
    toObservable(this.currentGameId, { injector: this.injetorDaBase })
      .pipe(
        filter((jogoId) => jogoId !== jogoCarregado),
        tap((jogoId) => (jogoCarregado = jogoId)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((jogoId) => {
        // Nada do jogo anterior pode sobrar na tela: um "Salvar" gravaria no jogo errado
        this.cargaAtual?.unsubscribe();
        this.releitura?.unsubscribe();
        this.closeDialog();
        this.fecharGaveta();
        this.fecharDetalhe();
        this.items.set([]);
        this.listaCarregada.set(false);
        this.apoioAtual?.unsubscribe();
        this.limparDadosDeApoio();
        this.estadoCarga.limpar();
        this.estadoCarga.jogoTrocou();
        if (!jogoId) return;
        this.carregarApoio();
        this.loadData();
      });
  }

  /**
   * Várias telas ligam o p-dialog a um `drawerVisible` próprio. Declarar o signal
   * aqui exigiria `override` em todas elas (noImplicitOverride).
   */
  private fecharGaveta(): void {
    const tela = this as unknown as { drawerVisible?: WritableSignal<boolean> };
    tela.drawerVisible?.set(false);
  }

  abrirDetalhe(detalhe: { linhas: any[]; indice: number }): void {
    this.detalheAberto.set(detalhe);
  }

  irNoDetalhe(indice: number): void {
    this.detalheAberto.update((aberto) => aberto && { ...aberto, indice });
  }

  fecharDetalhe(): void {
    this.detalheAberto.set(null);
  }

  /**
   * Carrega lista de itens
   * O toast do erro vem do interceptor global; aqui só se registra a falha
   */
  loadData(): void {
    this.cargaAtual?.unsubscribe();
    // A releitura calada saiu antes: não passa por cima desta
    this.releitura?.unsubscribe();
    this.estadoCarga.iniciou();
    this.cargaAtual = this.service.loadItems()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (items) => {
          this.items.set(items);
          this.listaCarregada.set(true);
          this.estadoCarga.terminou();
        },
        error: (erro) => {
          this.esvaziarSemAcesso(erro);
          this.estadoCarga.falhou(() => this.loadData());
        },
      });
  }

  /**
   * Abre dialog para criar ou editar item
   * @param item Item a ser editado (opcional)
   */
  openDialog(item?: T): void {
    this.service.abrirEdicao?.(item);
    if (item?.id) {
      this.editMode.set(true);
      this.currentEditId.set(item.id);
      this.resetForm();
      this.form.patchValue(item);
    } else {
      this.editMode.set(false);
      this.currentEditId.set(null);
      this.resetForm();
    }
    this.dialogVisible.set(true);
  }

  /**
   * Fecha dialog e reseta formulário
   */
  closeDialog(): void {
    this.dialogVisible.set(false);
    this.resetForm();
  }

  /**
   * Salva item (criar ou atualizar)
   * Loading e erros são gerenciados por interceptors globais
   */
  save(): void {
    if (this.form.invalid) {
      markFormGroupTouched(this.form);
      this.toastService.warning('Preencha todos os campos obrigatórios', 'Atenção');
      return;
    }

    const data = this.form.value;
    const operation$ = this.editMode()
      ? this.service.updateItem(this.currentEditId()!, data)
      : this.service.createItem(data);

    operation$.pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          const action = this.participio(this.editMode() ? 'atualizad' : 'criad');
          this.toastService.success(
            `${this.getEntityName()} ${action} com sucesso`,
            'Sucesso'
          );
          this.closeDialog();
          this.loadData();
        }
        // Não precisa error handler - ErrorInterceptor cuida
      });
  }

  /**
   * Confirma exclusão do item
   * Subclasses devem sobrescrever para usar ConfirmationService
   * @param id ID do item
   */
  confirmDelete(id: number): void {
    // Implementação padrão - deleta diretamente
    // Subclasses devem sobrescrever para adicionar confirmação
    this.delete(id);
  }

  /**
   * Deleta item
   * Loading e erros são gerenciados por interceptors globais
   * @param id ID do item
   */
  delete(id: number): void {
    this.service.deleteItem(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.toastService.success(
            `${this.getEntityName()} ${this.participio('excluíd')} com sucesso`,
            'Sucesso'
          );
          this.loadData();
        }
        // Não precisa error handler - ErrorInterceptor cuida
      });
  }

  /** Concorda com o gênero do nome: "Classe excluída", "Nível excluído" */
  private participio(radical: string): string {
    const [nucleo] = this.getEntityName().split(' ');
    const feminino = /(a|ade|agem|ção|são|dão)$/.test(nucleo) || ['Classe', 'Índole'].includes(nucleo);
    return radical + (feminino ? 'a' : 'o');
  }

  /**
   * Reseta formulário
   */
  resetForm(): void {
    // reset() sem valor leva tudo a null e apaga os padrões do formulário
    this.form.reset(this.buildForm().getRawValue());
    this.form.markAsUntouched();
    this.form.markAsPristine();
  }
}
