import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { Subscription } from 'rxjs';

import type { EstadoDaMesa, Jogada } from '@core/models/mesa.model';
import { MesaApiService } from '@core/services/api/mesa-api.service';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { TempoRealService } from '@core/services/tempo-real/tempo-real.service';
import { cabe } from '@shared/components/dado/cabe-na-mesa';

/** De quanto em quanto se relê quando o canal está fora */
const SEM_CANAL_MS = 30_000;
const SEM_LEITURA = 'Não foi possível ler a mesa';
/** Com mais que isto esperando a vez, as mais antigas saem prontas */
const ESPERANDO_O_DADO = 3;

/** O que se sabe da mesa de um jogo. Sem `providedIn`: quem mostra a mesa fornece. */
@Injectable()
export class MesaStore {
  private readonly api = inject(MesaApiService);
  private readonly tempo = inject(TempoRealService);
  private readonly partes = inject(PartesJogoService);

  private readonly _estado = signal<EstadoDaMesa | null>(null);
  private readonly _jogadas = signal<Jogada[]>([]);
  private readonly _temMais = signal(false);
  private readonly _lendo = signal(false);
  private readonly _erro = signal<string | null>(null);
  private readonly _encerrou = signal(false);
  readonly estado = this._estado.asReadonly();
  readonly jogadas = this._jogadas.asReadonly();
  readonly temMais = this._temMais.asReadonly();
  readonly lendo = this._lendo.asReadonly();
  readonly erro = this._erro.asReadonly();
  readonly encerrou = this._encerrou.asReadonly();

  /** A fila do dado: a primeira é a que está na mesa */
  private readonly _fila = signal<Jogada[]>([]);
  private readonly _pousou = signal(false);
  readonly atual = computed(() => this._fila()[0] ?? null);
  /** O dado da atual já parou */
  readonly pousou = this._pousou.asReadonly();
  /** De quem ainda não se pode mostrar o total nem os dados */
  readonly rolando = computed<ReadonlySet<string>>(() =>
    new Set(this._fila().slice(this._pousou() ? 1 : 0).map((j) => j.id)));
  /** A mesa desenhada está à vista: o dado cai nela, e não por cima da tela */
  readonly noCentro = signal(false);
  /** As que já caíram na tela, com o dado */
  private readonly lancadas = new Set<string>();
  /** O que está no centro: a jogada da vez ou a última que vale */
  readonly ultima = computed(() => this.atual()
    ?? this._jogadas().find((j) => !j.anulada && !this.rolando().has(j.id)) ?? null);
  /** As que já foram vistas com os dados: cada uma anima uma vez, ou nunca */
  private readonly vistas = new Set<string>();
  /** Até a resposta deste pedido, o que chega não anima */
  private silencioAte: number | null = null;
  private voltas?: Subscription;
  private readonly aoMudarVisibilidade = () => {
    if (document.visibilityState === 'hidden') this.esvaziar();
    else {
      this.calarAProxima();
      this.reler();
    }
  };

  private jogoId: number | null = null;
  /** Sobe a cada `ligar`: resposta de antes não vale */
  private epoca = 0;
  private pedida = 0;
  private aplicada = 0;
  /** Da mesa a que pertencem as jogadas guardadas */
  private codigo: string | undefined;
  private viuMais = false;
  private buscandoMais = false;
  private avisos?: Subscription;
  private relogio?: ReturnType<typeof setInterval>;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.desligar());
  }

  /** `vigiarPresenca`: o servidor não avisa quando alguém cai, e o "fora agora" só chega relendo */
  ligar(jogoId: number, { vigiarPresenca = false } = {}): void {
    this.desligar();
    this.jogoId = jogoId;
    this.codigo = undefined;
    this.viuMais = this.buscandoMais = false;
    this._estado.set(null);
    this._jogadas.set([]);
    this._temMais.set(false);
    this._erro.set(null);
    this._encerrou.set(false);
    this.vistas.clear();
    this.lancadas.clear();
    this.calarAProxima();
    this.voltas = this.tempo.voltas().subscribe(() => this.calarAProxima());
    document.addEventListener('visibilitychange', this.aoMudarVisibilidade);
    this.avisos = this.tempo.mesa(jogoId).subscribe(() => this.reler());
    this.relogio = setInterval(() => {
      const falta = !this.tempo.conectado() || (vigiarPresenca && !!this._estado()?.aberta);
      if (falta && document.visibilityState !== 'hidden') this.reler();
    }, SEM_CANAL_MS);
    this.reler();
  }

  reler(): void {
    const jogoId = this.jogoId;
    if (jogoId === null) return;
    const epoca = this.epoca;
    const vez = ++this.pedida;
    /** Só a resposta mais nova que já chegou, do mesmo jogo */
    const vale = () => {
      if (epoca !== this.epoca || vez < this.aplicada) return false;
      this.aplicada = vez;
      if (vez === this.pedida) this._lendo.set(false);
      return true;
    };
    this._lendo.set(true);
    this.api.estado(jogoId).subscribe({
      next: (estado) => {
        if (!vale()) return;
        const calada = this.silencioAte !== null;
        if (calada && vez >= this.silencioAte!) this.silencioAte = null;
        this.aplicar(jogoId, estado, calada);
      },
      error: (erro) => {
        if (!vale()) return;
        // Voltar de uma queda não anima o que se acumulou
        this.calarAProxima();
        this._erro.set(erro?.error?.message ?? SEM_LEITURA);
      },
    });
  }

  /** A resposta de quem rolou: entra na lista sem esperar o aviso */
  receber(jogada: Jogada): void {
    this._jogadas.set(juntar(this._jogadas(), [jogada]));
    this.enfileirar([jogada], false);
  }

  /** Verdadeiro só na primeira vez: trocando de lugar no meio, o dado aparece parado */
  lancar(id: string): boolean {
    if (this.lancadas.has(id)) return false;
    this.lancadas.add(id);
    return true;
  }

  /** O dado do pano saiu da vez sem ser anulado, e a última já caiu antes dele: chegaram fora de ordem */
  voltaDepoisDe(noPano: string): boolean {
    const ultima = this.ultima();
    return !!ultima && this.lancadas.has(ultima.id)
      && this._jogadas().some((j) => j.id === noPano && !j.anulada);
  }

  /** O dado parou: o total já pode aparecer */
  pousar(id: string): void {
    if (this.atual()?.id === id) this._pousou.set(true);
  }

  /** A peça saiu da tela: vem a próxima */
  concluir(id: string): void {
    if (this.atual()?.id !== id) return;
    this._pousou.set(false);
    this._fila.update((fila) => fila.slice(1));
  }

  /** Tudo sai pronto na lista */
  esvaziar(): void {
    this._fila.set([]);
    this._pousou.set(false);
  }

  verMais(): void {
    const jogoId = this.jogoId;
    const ultima = this._jogadas().at(-1);
    if (jogoId === null || !ultima || this.buscandoMais) return;
    const epoca = this.epoca;
    const codigo = this.codigo;
    const vale = () => epoca === this.epoca && codigo === this.codigo;
    this.buscandoMais = true;
    this.api.jogadas(jogoId, { antesDe: ultima.id, mesa: codigo }).subscribe({
      next: (pagina) => {
        if (!vale()) return;
        this.buscandoMais = false;
        this.viuMais = true;
        this.enfileirar(pagina.jogadas, true);
        this._jogadas.set(juntar(this._jogadas(), pagina.jogadas));
        this._temMais.set(pagina.temMais);
        this._erro.set(null);
      },
      error: (erro) => {
        if (!vale()) return;
        this.buscandoMais = false;
        this._erro.set(erro?.error?.message ?? SEM_LEITURA);
      },
    });
  }

  private aplicar(jogoId: number, estado: EstadoDaMesa, calada: boolean): void {
    this._estado.set(estado);
    this._erro.set(null);
    this._encerrou.set(!estado.aberta);
    if (!estado.aberta) {
      // As jogadas ficam na tela, para ler até fechar
      this.partes.mesaMudou(jogoId, false);
      this.esvaziar();
      return;
    }
    const novas = estado.jogadas ?? [];
    let guardadas = this._jogadas();
    // Outra mesa, ou tantas jogadas novas que nenhuma se repete (ficaria um buraco no meio)
    const semEmenda = !!estado.temMais && !novas.some((n) => guardadas.some((g) => g.id === n.id));
    if (estado.codigo !== this.codigo || semEmenda) {
      guardadas = [];
      this.viuMais = this.buscandoMais = false;
    }
    if (this.codigo !== undefined && estado.codigo !== this.codigo) this.esvaziar();
    // Antes da lista: no mesmo quadro em que a linha aparece, ela já diz "está rolando"
    this.enfileirar(novas, calada || estado.entrei === false);
    this.codigo = estado.codigo;
    this._jogadas.set(juntar(guardadas, novas));
    // Depois de "Ver mais antigas", só ela sabe se ainda há outras
    if (!this.viuMais) this._temMais.set(!!estado.temMais);
  }

  /** Põe na fila o que é novo e à vista; `novas` vem como o servidor manda, a mais nova primeiro */
  private enfileirar(novas: Jogada[], caladas: boolean): void {
    const porId = new Map(novas.map((j) => [j.id, j]));
    const antes = this._fila();
    // O que foi anulado, ou virou segredo, sai; o resto fica com o dado mais novo
    const fila = antes.map((j) => porId.get(j.id) ?? j).filter((j) => !j.anulada && !j.soTotal);
    for (const jogada of [...novas].reverse()) {
      // Só o total não conta como visto: "Mostrar a todos" ainda vai animar
      if (jogada.soTotal || this.vistas.has(jogada.id)) continue;
      this.vistas.add(jogada.id);
      if (!caladas && anima(jogada)) fila.push(jogada);
    }
    while (fila.length > ESPERANDO_O_DADO + 1) fila.splice(1, 1);
    if (antes[0]?.id !== fila[0]?.id) this._pousou.set(false);
    this._fila.set(fila);
  }

  private calarAProxima(): void {
    this.silencioAte = this.pedida + 1;
  }

  private desligar(): void {
    this.epoca++;
    this.voltas?.unsubscribe();
    document.removeEventListener('visibilitychange', this.aoMudarVisibilidade);
    this.esvaziar();
    this.jogoId = null;
    this.avisos?.unsubscribe();
    clearInterval(this.relogio);
    this._lendo.set(false);
  }
}

/** Dado físico, anulada, tela escondida, movimento reduzido ou dados demais: a linha sai pronta */
function anima(jogada: Jogada): boolean {
  return !jogada.soTotal && !jogada.fisico && !jogada.anulada
    && document.visibilityState !== 'hidden'
    && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    && cabe(jogada.dados.map((d) => ({ faces: d.faces, valor: d.valor, fora: false })));
}

/** Por `id`, sem repetir; a leitura nova vale. Mais nova primeiro, como no servidor. */
function juntar(antes: Jogada[], novas: Jogada[]): Jogada[] {
  const porId = new Map([...antes, ...novas].map((j) => [j.id, j]));
  return [...porId.values()].sort((a, b) => comparar(b.em, a.em) || comparar(b.id, a.id));
}

function comparar(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}
