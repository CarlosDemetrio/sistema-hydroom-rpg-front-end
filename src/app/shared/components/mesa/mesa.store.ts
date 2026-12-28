import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { Subscription } from 'rxjs';

import type { EstadoDaMesa, Jogada } from '@core/models/mesa.model';
import { MesaApiService } from '@core/services/api/mesa-api.service';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { TempoRealService } from '@core/services/tempo-real/tempo-real.service';

/** De quanto em quanto se relê quando o canal está fora */
const SEM_CANAL_MS = 30_000;
const SEM_LEITURA = 'Não foi possível ler a mesa';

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

  ligar(jogoId: number): void {
    this.desligar();
    this.jogoId = jogoId;
    this.codigo = undefined;
    this.viuMais = this.buscandoMais = false;
    this._estado.set(null);
    this._jogadas.set([]);
    this._temMais.set(false);
    this._erro.set(null);
    this._encerrou.set(false);
    this.avisos = this.tempo.mesa(jogoId).subscribe(() => this.reler());
    this.relogio = setInterval(() => {
      if (!this.tempo.conectado() && document.visibilityState !== 'hidden') this.reler();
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
        if (vale()) this.aplicar(jogoId, estado);
      },
      error: (erro) => {
        if (vale()) this._erro.set(erro?.error?.message ?? SEM_LEITURA);
      },
    });
  }

  /** A resposta de quem rolou: entra na lista sem esperar o aviso */
  receber(jogada: Jogada): void {
    this._jogadas.set(juntar(this._jogadas(), [jogada]));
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

  private aplicar(jogoId: number, estado: EstadoDaMesa): void {
    this._estado.set(estado);
    this._erro.set(null);
    this._encerrou.set(!estado.aberta);
    if (!estado.aberta) {
      // As jogadas ficam na tela, para ler até fechar
      this.partes.mesaMudou(jogoId, false);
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
    this.codigo = estado.codigo;
    this._jogadas.set(juntar(guardadas, novas));
    // Depois de "Ver mais antigas", só ela sabe se ainda há outras
    if (!this.viuMais) this._temMais.set(!!estado.temMais);
  }

  private desligar(): void {
    this.epoca++;
    this.jogoId = null;
    this.avisos?.unsubscribe();
    clearInterval(this.relogio);
    this._lendo.set(false);
  }
}

/** Por `id`, sem repetir; a leitura nova vale. Mais nova primeiro, como no servidor. */
function juntar(antes: Jogada[], novas: Jogada[]): Jogada[] {
  const porId = new Map([...antes, ...novas].map((j) => [j.id, j]));
  return [...porId.values()].sort((a, b) => comparar(b.em, a.em) || comparar(b.id, a.id));
}

function comparar(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}
