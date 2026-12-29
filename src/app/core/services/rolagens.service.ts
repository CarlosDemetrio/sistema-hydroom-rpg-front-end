import { Injectable, effect, inject, signal, untracked } from '@angular/core';

import type { Mao, Rolagem } from '@core/calculo/sorteio';
import { guardarMaos, lerMaos, MaoGuardada, MAXIMO_DE_MAOS } from '@core/services/maos-guardadas';
import { CurrentGameService } from '@core/services/current-game.service';
import { AuthService } from '@services/auth.service';
import type { DadoDaFicha } from '@shared/components/parcelas/dado-da-ficha';

export interface Entrada { texto: string; rolagem: Rolagem }
/** O personagem que a aba Dados oferece rolar, gravado pela ficha aberta */
export interface Atalho { fichaId: number; nome: string; dado: number; daFicha: DadoDaFicha }

const VAZIA: Mao = { grupos: [], soma: 0, vale: 'todos' };
const GUARDADAS = 10;

/**
 * A combinação montada e as últimas rolagens. A mão e as guardadas com nome ficam no aparelho, por conta;
 * as rolagens, só na memória. Sair ou trocar de usuário limpa a memória.
 */
@Injectable({ providedIn: 'root' })
export class RolagensService {
  private readonly auth = inject(AuthService);

  readonly mao = signal<Mao>(VAZIA);
  /** A rolagem que está na tela; mudar a combinação apaga */
  readonly ultima = signal<Entrada | null>(null);
  readonly ultimas = signal<Entrada[]>([]);

  private readonly jogo = inject(CurrentGameService);
  private readonly _atalho = signal<(Atalho & { noJogo: number | null }) | null>(null);
  readonly atalho = this._atalho.asReadonly();

  private readonly _comNome = signal<MaoGuardada[]>([]);
  readonly comNome = this._comNome.asReadonly();

  private dono?: number;
  /** De quem a mão já foi lida do aparelho */
  private carregada?: number;

  constructor() {
    effect(() => {
      const saiu = this.auth.saiu?.();
      const id = this.auth.currentUser()?.id;
      untracked(() => {
        // Sessão vencida (sem usuário e sem saída) não apaga nada
        if (saiu || (id !== undefined && this.dono !== undefined && id !== this.dono)) this.limpar();
        if (id !== undefined) {
          this.dono = id;
          this.carregar(id);
        }
      });
    });
    effect(() => {
      const mao = this.mao();
      untracked(() => {
        // VAZIA é a limpeza daqui de dentro: não apaga o que está no aparelho
        if (mao !== VAZIA) this.gravar(mao);
      });
    });
    effect(() => {
      const jogoId = this.jogo.currentGameId();
      untracked(() => {
        const atalho = this._atalho();
        if (atalho && atalho.noJogo !== jogoId) this._atalho.set(null);
      });
    });
  }

  guardarAtalho(atalho: Atalho): void {
    this._atalho.set({ ...atalho, noJogo: this.jogo.currentGameId() });
  }

  /** A própria ficha perdeu o dado; o que outra gravou fica */
  soltarAtalho(fichaId: number): void {
    if (this._atalho()?.fichaId === fichaId) this._atalho.set(null);
  }

  registrar(texto: string, rolagem: Rolagem): void {
    const entrada = { texto, rolagem };
    this.ultima.set(entrada);
    this.ultimas.update((antes) => [entrada, ...antes].slice(0, GUARDADAS));
  }

  /** Nome repetido troca a antiga; `false` quando já não cabe outra */
  guardarComNome(nome: string, mao: Mao): boolean {
    const atuais = this._comNome();
    const onde = atuais.findIndex((m) => m.nome === nome);
    if (onde < 0 && atuais.length >= MAXIMO_DE_MAOS) return false;
    this._comNome.set(onde < 0 ? [...atuais, { nome, mao }] : atuais.map((m, i) => (i === onde ? { nome, mao } : m)));
    this.gravar(this.mao());
    return true;
  }

  excluirGuardada(nome: string): void {
    this._comNome.update((atuais) => atuais.filter((m) => m.nome !== nome));
    this.gravar(this.mao());
  }

  private carregar(id: number): void {
    if (this.carregada === id) return;
    this.carregada = id;
    const { ultima, comNome } = lerMaos(id);
    this._comNome.set(comNome);
    const mao = this.mao();
    if (ultima && !mao.grupos.length && !mao.soma) this.mao.set(ultima);
  }

  private gravar(mao: Mao): void {
    if (this.dono === undefined) return;
    const vazia = !mao.grupos.length && !mao.soma;
    guardarMaos(this.dono, { ultima: vazia ? null : mao, comNome: this._comNome() });
  }

  private limpar(): void {
    this.carregada = undefined;
    this._comNome.set([]);
    this.mao.set(VAZIA);
    this.ultima.set(null);
    this.ultimas.set([]);
    this._atalho.set(null);
  }
}
