import { EntregaHabilidade } from '@core/models/ficha-habilidade.model';
/**
 * Único ponto que sabe quais partes o Mestre desligou em cada jogo.
 *
 * Sem resposta, com erro ou chave ausente, a parte está ligada. O que foi lido fica em
 * `regras:{jogoId}` para o celular abrir sem piscar; sair ou trocar de usuário apaga.
 */
import { HttpClient, HttpContext, HttpErrorResponse } from '@angular/common/http';
import { Injectable, Injector, effect, inject, signal, untracked } from '@angular/core';
import { Observable, catchError, defer, finalize, map, of, shareReplay, tap, throwError, timeout } from 'rxjs';

import type { ModoCusto } from '@core/calculo/calculo-ficha';
import { CurrentGameService } from '@core/services/current-game.service';
import { TempoRealService } from '@core/services/tempo-real/tempo-real.service';
import { SKIP_ERROR_INTERCEPTOR } from '@core/tokens/skip-error.token';
import { environment } from '@env/environment';
import { AuthService } from '@services/auth.service';
import { Parte } from './partes.catalogo';

export type { Parte } from './partes.catalogo';

export type EvolucaoCompanheiro = 'NIVEL_DO_DONO' | 'XP_PROPRIO';
export type ModoPegarItem = 'LIVRE' | 'PAGANDO' | 'SO_O_MESTRE';

export interface RegrasDoJogo {
  usaDanoPorMembro?: boolean;
  danoMembroAfetaVidaTotal?: boolean;
  /** O dano que passa do membro continua na vida; servidor antigo não manda (= falso) */
  danoExcedenteContinua?: boolean;
  partes?: Partial<Record<Parte, boolean>>;
  modoCustoVantagem?: ModoCusto;
  /** Atributo em vigor em cada conta; nulo quando não há */
  atributoVidaId?: number | null;
  atributoEssenciaId?: number | null;
  atributoCargaId?: number | null;
  /** Subir de nível enche vida e essência; servidor antigo não manda */
  subirNivelRecupera?: boolean;
  dadoTeste?: number | null;
  /** Servidor antigo não manda os dois */
  evolucaoCompanheiro?: EvolucaoCompanheiro;
  /** Nulo é sem limite; no PUT, 0 tira o limite */
  limiteCompanheiros?: number | null;
  /** Ligado, o Mestre aprova quem entra; ausente em servidor antigo */
  entradaComAprovacao?: boolean;
  /** Jogadores passam itens entre si; servidor antigo não manda */
  jogadoresPassamItens?: boolean;
  /** O requisito de nível do item vale pelo maior nível já alcançado; servidor antigo não manda */
  renascidoCumpreNivelDoItem?: boolean;
  /** O que o jogador faz sozinho; servidor antigo não manda nenhum dos seis */
  jogadorRedistribuiPontos?: boolean;
  modoPegarItem?: ModoPegarItem;
  jogadorSomaDinheiro?: boolean;
  jogadorCuraTudo?: boolean;
  jogadorVeItensDoMestre?: boolean;
  numeroSorteTravado?: boolean;
  /** Quem põe a habilidade na ficha; servidor antigo não manda */
  entregaHabilidade?: EntregaHabilidade;
  /** Dica de mesa online aberta; só a leitura das regras traz, o pacote não */
  mesaAberta?: boolean;
}

export interface EfeitoParte {
  parte: Parte;
  personagens: number;
  mensagem: string;
}

interface Guardado {
  desligadas: Parte[];
  afetaVida: boolean;
  excedente?: boolean;
  porNivel?: boolean;
  recupera?: boolean;
  dado?: number;
  xpProprio?: boolean;
  limite?: number;
  /** Ao contrário das outras, só está ligada se o servidor disser */
  influencia?: boolean;
  badalares?: boolean;
  mesaOnline?: boolean;
  redistribui?: boolean;
  pegar?: ModoPegarItem;
  sorteTravada?: boolean;
}

const PREFIXO = 'regras:';
const CHAVE_DONO = `${PREFIXO}dono`;
const TUDO_LIGADO: Guardado = { desligadas: [], afetaVida: true };
const silencioso = () => ({ context: new HttpContext().set(SKIP_ERROR_INTERCEPTOR, true) });

@Injectable({ providedIn: 'root' })
export class PartesJogoService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly injector = inject(Injector);

  private readonly lidas = signal<Record<number, Guardado>>({});
  /** Mesas online abertas. Só na memória: no aparelho ficaria velha */
  private readonly abertas = signal<Record<number, boolean>>({});
  /** Leitura em voo por pessoa e jogo: a ficha e a Sessão pedem juntas */
  private readonly noAr = new Map<string, Observable<void>>();

  constructor() {
    effect(() => {
      this.auth.currentUser?.();
      this.auth.saiu?.();
      untracked(() => this.conferirDono());
    });
    const tempo = inject(TempoRealService);
    // Aviso da mesa: abre a dica; quem lê a mesa confirma ou fecha
    tempo.mesas?.().subscribe((jogoId) => {
      if (this.ligada('MESA_ONLINE', jogoId)) this.mesaMudou(jogoId, true);
    });
    // O Mestre mudou as regras: menu, ficha e criação acompanham sem navegar
    tempo.versoesDasRegras().subscribe((evento) => {
      if (evento === 'tudo') this.relerLidas();
      else if (evento.jogoId !== undefined && this.guardada(evento.jogoId)) this.reler(evento.jogoId);
    });
  }

  ligada(parte: Parte, jogoId?: number | null): boolean {
    if (parte === 'INFLUENCIA') return this.doJogo(jogoId).influencia === true;
    // Opcional: só vale ligada quando o servidor disse que está
    if (parte === 'BADALARES') return this.doJogo(jogoId).badalares === true;
    if (parte === 'MESA_ONLINE') return this.doJogo(jogoId).mesaOnline === true;
    return !this.doJogo(jogoId).desligadas.includes(parte);
  }

  /** Dica das regras e do canal. Quem confirma é a leitura da mesa. */
  mesaAberta(jogoId: number): boolean {
    return this.ligada('MESA_ONLINE', jogoId) && this.abertas()[jogoId] === true;
  }

  mesaMudou(jogoId: number, aberta: boolean): void {
    // untracked: quem chama pode estar dentro de um effect
    if (untracked(this.abertas)[jogoId] === aberta) return;
    this.abertas.update((antes) => ({ ...antes, [jogoId]: aberta }));
  }

  /** Já houve resposta deste jogo, agora ou em outra visita */
  guardada(jogoId: number): boolean {
    if (this.lidas()[jogoId]) return true;
    try {
      return localStorage.getItem(PREFIXO + jogoId) !== null;
    } catch {
      return false;
    }
  }

  danoMembroAfetaVidaTotal(jogoId?: number | null): boolean {
    return this.doJogo(jogoId).afetaVida;
  }

  danoExcedenteContinua(jogoId?: number | null): boolean {
    return this.doJogo(jogoId).excedente === true;
  }

  /** Como as vantagens cobram: sem resposta, por nível */
  modoCusto(jogoId?: number | null): ModoCusto {
    return this.doJogo(jogoId).porNivel === false ? 'TOTAL' : 'POR_NIVEL';
  }

  /** Sem resposta, ou no servidor antigo, vale o de antes: não recupera */
  subirRecupera(jogoId?: number | null): boolean {
    return this.doJogo(jogoId).recupera === true;
  }

  /** Jogador tira ponto já distribuído; sem resposta, tira */
  redistribui(jogoId?: number | null): boolean {
    return this.doJogo(jogoId).redistribui !== false;
  }

  /** Como o jogador pega item; sem resposta, livre */
  modoPegarItem(jogoId?: number | null): ModoPegarItem {
    return this.doJogo(jogoId).pegar ?? 'LIVRE';
  }

  /** Só o Mestre muda o número da sorte escolhido; sem resposta, não trava */
  numeroSorteTravado(jogoId?: number | null): boolean {
    return this.doJogo(jogoId).sorteTravada === true;
  }

  /** Faces do dado dos testes; nulo com a parte desligada. Sem resposta, d20 */
  dadoDosTestes(jogoId?: number | null): number | null {
    return this.ligada('DADO_TESTE', jogoId) ? (this.doJogo(jogoId).dado ?? 20) : null;
  }

  /** Sem resposta, o companheiro acompanha o dono */
  evolucaoCompanheiro(jogoId?: number | null): EvolucaoCompanheiro {
    return this.doJogo(jogoId).xpProprio ? 'XP_PROPRIO' : 'NIVEL_DO_DONO';
  }

  /** Companheiros por personagem; nulo é sem limite */
  limiteCompanheiros(jogoId?: number | null): number | null {
    return this.doJogo(jogoId).limite ?? null;
  }

  carregar(jogoId: number): Observable<void> {
    return defer(() => {
      const chave = `${this.auth.currentUser?.()?.id}:${jogoId}`;
      let pedido = this.noAr.get(chave);
      if (!pedido) {
        const novo: Observable<void> = this.ler(jogoId).pipe(
          map(() => undefined),
          finalize(() => {
            if (this.noAr.get(chave) === novo) this.noAr.delete(chave);
          }),
          shareReplay({ bufferSize: 1, refCount: false }),
        );
        this.noAr.set(chave, (pedido = novo));
      }
      return pedido;
    });
  }

  /** Para quem só quer atualizar: falhou, vale o que já se sabe */
  reler(jogoId: number): void {
    this.carregar(jogoId).subscribe({ error: () => undefined });
  }

  /** Depois de uma recusa: o Mestre pode ter acabado de desligar */
  relerLidas(): void {
    this.noAr.clear();
    Object.keys(this.lidas()).forEach((id) => this.reler(Number(id)));
  }

  /** A resposta inteira, para a tela de regras */
  ler(jogoId: number): Observable<RegrasDoJogo> {
    return defer(() => {
      this.conferirDono();
      const quem = this.auth.currentUser?.()?.id;
      return this.http.get<RegrasDoJogo | null>(this.url(jogoId), silencioso()).pipe(
        timeout(15_000),
        // Servidor sem o endpoint: tudo ligado
        catchError((erro: unknown) => erro instanceof HttpErrorResponse && erro.status === 404
          ? of<RegrasDoJogo>({})
          : throwError(() => erro)),
        map((r) => {
          // Portal de rede pode responder 200 com outra coisa
          if (typeof r !== 'object' || r === null) throw new Error('Resposta inesperada');
          return r;
        }),
        tap((r) => {
          if (quem === this.auth.currentUser?.()?.id) this.gravar(jogoId, r);
        }),
      );
    });
  }

  /** Regras lidas por outro caminho (o pacote) valem aqui também */
  aplicar(jogoId: number, regras: RegrasDoJogo): void {
    this.gravar(jogoId, regras);
  }

  salvar(
    jogoId: number,
    /** Só o que o Mestre trocou: atributo enviado fica fixado no servidor */
    mudanca: RegrasDoJogo,
  ): Observable<RegrasDoJogo> {
    return this.http.put<RegrasDoJogo>(this.url(jogoId), mudanca, silencioso())
      .pipe(tap((r) => {
        // Quem ler agora não pode pegar a resposta pedida antes de salvar
        this.noAr.clear();
        this.gravar(jogoId, r);
      }));
  }

  efeito(jogoId: number, parte: Parte): Observable<EfeitoParte> {
    return this.http.get<EfeitoParte>(`${this.url(jogoId)}/efeito`, {
      ...silencioso(),
      params: { parte },
    });
  }

  private url(jogoId: number): string {
    return `${environment.apiUrl}/jogos/${jogoId}/regras`;
  }

  private doJogo(jogoId?: number | null): Guardado {
    // Buscado só quando falta o jogo: quem usa a ficha passa o dela
    const id = jogoId ?? this.injector.get(CurrentGameService).currentGameId();
    if (id === null) return TUDO_LIGADO;
    return this.lidas()[id] ?? doAparelho(id);
  }

  private gravar(jogoId: number, r: RegrasDoJogo): void {
    const desligadas = (Object.keys(r.partes ?? {}) as Parte[]).filter((p) => r.partes![p] === false);
    if (r.usaDanoPorMembro === false && !desligadas.includes('DANO_MEMBRO')) desligadas.push('DANO_MEMBRO');
    const guardado: Guardado = {
      desligadas,
      afetaVida: r.danoMembroAfetaVidaTotal !== false,
      excedente: r.danoExcedenteContinua === true ? true : undefined,
      porNivel: r.modoCustoVantagem !== 'TOTAL',
      recupera: r.subirNivelRecupera === true,
      dado: r.dadoTeste ?? undefined,
      xpProprio: r.evolucaoCompanheiro === 'XP_PROPRIO',
      limite: r.limiteCompanheiros ?? undefined,
      influencia: r.partes?.INFLUENCIA === true ? true : undefined,
      badalares: r.partes?.BADALARES === true ? true : undefined,
      mesaOnline: r.partes?.MESA_ONLINE === true ? true : undefined,
      redistribui: r.jogadorRedistribuiPontos === false ? false : undefined,
      pegar: r.modoPegarItem,
      sorteTravada: r.numeroSorteTravado === true ? true : undefined,
    };
    this.lidas.update((antes) => ({ ...antes, [jogoId]: guardado }));
    // Sem o campo (pacote de regras, servidor antigo), a dica fica como está
    if (typeof r.mesaAberta === 'boolean') this.mesaMudou(jogoId, r.mesaAberta);
    try {
      localStorage.setItem(PREFIXO + jogoId, JSON.stringify(guardado));
    } catch {
      // Bloqueado ou cheio: fica na memória
    }
  }

  private conferirDono(): void {
    if (this.auth.saiu?.()) {
      this.apagar();
      return;
    }
    const id = this.auth.currentUser?.()?.id;
    // Sessão vencida (sem usuário e sem saída) não apaga nada
    if (id === undefined) return;
    try {
      const dono = localStorage.getItem(CHAVE_DONO);
      if (dono !== null && dono !== String(id)) this.apagar();
      localStorage.setItem(CHAVE_DONO, String(id));
    } catch {
      // Sem aparelho, não há o que herdar
    }
  }

  private apagar(): void {
    this.lidas.set({});
    this.abertas.set({});
    try {
      Object.keys(localStorage)
        .filter((chave) => chave.startsWith(PREFIXO))
        .forEach((chave) => localStorage.removeItem(chave));
    } catch {
      // Sem aparelho
    }
  }
}

function doAparelho(jogoId: number): Guardado {
  try {
    const g = JSON.parse(localStorage.getItem(PREFIXO + jogoId) ?? 'null') as Guardado | null;
    return Array.isArray(g?.desligadas) ? g : TUDO_LIGADO;
  } catch {
    return TUDO_LIGADO;
  }
}
