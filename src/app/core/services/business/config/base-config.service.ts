import { Injectable, Injector, inject, signal } from '@angular/core';
import { Observable, catchError, defer, map, of, switchMap, tap, throwError } from 'rxjs';
import { emSilencio } from '@core/services/tempo-real/leitura-calada';
import { AvisoNaoSalvoService } from '@core/services/aviso-nao-salvo.service';
import { ToastService } from '@services/toast.service';
import { EXCLUIDO_POR_OUTRO, EdicaoAtrasada, MUDOU_POR_OUTRO, mudouPorOutro } from './edicao-atrasada';
import { CurrentGameService } from '@core/services/current-game.service';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { DadosRegras, comGuardado, pedirDeNovo } from '@core/services/regras/regras-jogo.service';

/**
 * Classe abstrata base para todos os Business Services de configuração.
 *
 * Cada service específico estende esta classe e:
 * - Define o tipo genérico T
 * - Implementa os métodos abstratos que delegam para ConfigApiService
 */
@Injectable()
export abstract class BaseConfigService<T extends { id?: number; jogoId?: number }> {
  protected currentGameService = inject(CurrentGameService);
  protected configApi = inject(ConfigApiService);
  protected injetor = inject(Injector);

  /** Nome da lista no pacote de regras; sem ele, só a rota. */
  protected readonly noPacote?: keyof DadosRegras;

  currentGameId = this.currentGameService.currentGameId;
  hasCurrentGame = this.currentGameService.hasCurrentGame;
  currentGame = this.currentGameService.currentGame;

  protected abstract getEndpointName(): string;
  protected abstract getApiListMethod(): (jogoId: number) => Observable<T[]>;
  protected abstract getApiCreateMethod(): (data: any) => Observable<T>;
  protected abstract getApiUpdateMethod(): (id: number, data: any) => Observable<T>;
  protected abstract getApiDeleteMethod(): (id: number) => Observable<void>;

  /** O registro como a pessoa o abriu para editar */
  private base: { id: number; item: object } | null = null;

  /** Muda a cada abertura: resposta de uma edição anterior não vira base da atual */
  private abertura = 0;

  /** Sobe quando a lista da tela pode estar velha (recusa ou gravação sem resposta): releia ao fechar */
  readonly desatualizado = signal(0);

  abrirEdicao(item: object & { id?: number } | null | undefined): void {
    this.abertura++;
    this.base = item?.id ? { id: item.id, item } : null;
  }

  private virarBase(abertura: number, salvo: unknown): void {
    const item = salvo as ({ id?: number } & object) | null | undefined;
    if (abertura === this.abertura) this.base = item?.id ? { id: item.id, item } : null;
  }

  /** O registro como está agora no servidor; nulo se foi excluído. */
  protected buscarAtual(id: number): Observable<object | null> {
    return this.getApiListMethod()(this.ensureGameSelected()).pipe(map((lista) => lista.find((i) => i.id === id) ?? null));
  }

  /**
   * Quem não mexeu na ordem não a devolve velha: vai a do servidor (`dados` é o corpo que `gravar` envia).
   * Devolve a ordem que continua no formulário, para a próxima gravação comparar com ela.
   */
  private atualizarOrdem(dados: object, base: object, atual: object | null | undefined): { ordemExibicao?: number } {
    const [meu, antes, agora] = [dados, base, atual].map((r) => (r as { ordemExibicao?: number } | null | undefined)?.ordemExibicao);
    if (agora === undefined || agora === null || !('ordemExibicao' in dados) || meu !== antes) return {};
    Object.assign(dados, { ordemExibicao: agora });
    return { ordemExibicao: meu };
  }

  /**
   * Só grava se ninguém mudou o registro desde que foi aberto. Sem como conferir, grava.
   * Fica ainda o tempo de uma ida ao servidor entre conferir e gravar.
   */
  conferindo<R>(id: number, dados: object, gravar: () => Observable<R>): Observable<R> {
    return defer(() => {
      const base = this.base?.id === id ? this.base.item : null;
      const abertura = this.abertura;
      const naJanela = this.injetor.get(AvisoNaoSalvoService);
      naJanela.limpar();
      let noFormulario: { ordemExibicao?: number } = {};
      const gravando = () => gravar().pipe(tap({
        next: (salvo) => this.virarBase(abertura, salvo && { ...(salvo as object), ...noFormulario }),
        // A resposta pode ter se perdido com o servidor já gravado
        error: () => this.desatualizado.update((n) => n + 1),
      }));
      if (!base) return gravando();
      pedirDeNovo(this.injetor, this.ensureGameSelected());
      return this.buscarAtual(id).pipe(
        emSilencio(),
        catchError((erro: { status?: number }) => of(erro?.status === 404 ? null : undefined)),
        switchMap((atual) => {
          if (atual === undefined) return gravando();
          const aviso = atual === null ? EXCLUIDO_POR_OUTRO : mudouPorOutro(base, atual, dados) ? MUDOU_POR_OUTRO : null;
          if (!aviso) {
            noFormulario = this.atualizarOrdem(dados, base, atual);
            return gravando();
          }
          // Já se abriu outro cadastro: na janela dele o aviso seria falso
          if (abertura === this.abertura) naJanela.avisar(aviso);
          else this.injetor.get(ToastService).warning(aviso, 'Não foi salvo');
          this.desatualizado.update((n) => n + 1);
          return throwError(() => new EdicaoAtrasada(aviso));
        }),
      );
    });
  }

  protected ensureGameSelected(): number {
    const jogoId = this.currentGameId();
    if (!jogoId) {
      throw new Error(
        `Nenhum jogo selecionado. Selecione um jogo no cabeçalho para gerenciar ${this.getEndpointName()}.`
      );
    }
    return jogoId;
  }

  /** Com o pacote guardado, emite duas vezes: o do aparelho e o conferido com o servidor. */
  loadItems(): Observable<T[]> {
    const jogoId = this.ensureGameSelected();
    const conferido = this.getApiListMethod()(jogoId);
    return this.noPacote ? comGuardado(this.injetor, jogoId, this.noPacote, conferido) : conferido;
  }

  createItem(data: Record<string, unknown>): Observable<T> {
    const jogoId = this.ensureGameSelected();
    const dataWithJogoId = { ...data, jogoId };
    // Telas que seguem editando o que acabaram de criar
    const abertura = this.abertura;
    return this.getApiCreateMethod()(dataWithJogoId).pipe(tap((criado) => this.virarBase(abertura, criado)));
  }

  updateItem(id: number, data: Record<string, unknown>): Observable<T> {
    return this.conferindo(id, data, () => this.getApiUpdateMethod()(id, data));
  }

  deleteItem(id: number): Observable<void> {
    return this.getApiDeleteMethod()(id);
  }
}
