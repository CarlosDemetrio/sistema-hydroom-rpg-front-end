/**
 * Fila da aba Sessão: cada toque vira uma ação com id próprio, fica no aparelho até o
 * servidor confirmar e é aplicada lá. Repetir, atrasar ou mandar de duas abas não conta
 * duas vezes, porque o servidor reconhece o id.
 *
 * Guardado: `sessao:<usuarioId>:<fichaId>:acao:<id>`, uma chave por ação, e
 * `sessao:<usuarioId>:<fichaId>` com o último estado visto, regras e a pilha de desfazer.
 */
import { HttpClient, HttpContext, HttpErrorResponse } from '@angular/common/http';
import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { VersaoNovaService } from '@core/services/versao-nova.service';
import { Router } from '@angular/router';
import { Observable, map, timeout } from 'rxjs';

import { golpeNoMembro, membroPerdido, vidaAtualAposGravar } from '@core/calculo/calculo-ficha';
import {
  AcaoSessao, AcoesSessaoResposta, Ficha, FichaEstadoCombate, MembroEstado, ResultadoAcaoSessao,
} from '@core/models/ficha.model';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { SKIP_ERROR_INTERCEPTOR } from '@core/tokens/skip-error.token';
import { environment } from '@env/environment';
import { AuthService, ehContaPendente } from '@services/auth.service';
import { ToastService } from '@services/toast.service';

export interface RegrasSessao {
  usaDanoPorMembro: boolean;
  danoMembroAfetaVidaTotal: boolean;
  /** O que passa do membro continua na vida; ausente = falso */
  danoExcedenteContinua?: boolean;
}

export const REGRAS_PADRAO: RegrasSessao = { usaDanoPorMembro: true, danoMembroAfetaVidaTotal: true };

/** Ficha que o resto da aba precisa saber mesmo sem rede */
export interface DadosFicha {
  jogoId: number;
  somenteLeitura: boolean;
}

export interface Toque {
  vida?: number;
  essencia?: number;
  /** dano positivo fere; negativo cura */
  membro?: { id: number; dano: number };
  /** quantidade negativa usa, positiva repõe */
  item?: { id: number; quantidade: number };
  /** usar uma habilidade: gasta o custo dela */
  habilidade?: { id: number };
  /** enche a vida e cura todas as partes */
  curarTudo?: true;
}

/** A ação como fica no aparelho; `nome` é só para o texto e não vai no envio */
export interface Acao extends AcaoSessao {
  nome?: string;
  /** HABILIDADE: custo visto no toque, para o texto; não vai no envio */
  custo?: number;
  /** DESFAZER: efeito real do alvo, quando já se sabe */
  efeito?: Efeito;
  /** O servidor recusou, com este motivo: só sai de novo se a pessoa pedir */
  recusada?: string;
}

/** O que uma ação mudou (negativo tira), com o nome do membro para o texto */
export interface Efeito {
  vida: number;
  essencia: number;
  membro: number;
  /** Ver `ResultadoAcaoSessao`; só vêm quando diferem do que apareceu */
  vidaGuardada?: number;
  essenciaGuardada?: number;
  /** Quantidade do item `itemId`; `nome` é o dele */
  item?: number;
  itemId?: number;
  nome?: string;
  /** Uso de habilidade: `nome` é o dela */
  habilidade?: boolean;
  /** Ver `ResultadoAcaoSessao` */
  membroGuardado?: number;
  membros?: { membroId: number; valor: number }[];
  curarTudo?: boolean;
}

/** Toque que ainda pode ser desfeito; `efeito` é o do servidor, quando já veio */
interface Desfazivel {
  acao: Acao;
  efeito?: Efeito;
  /** Restauração que valia quando a ação entrou; só em ação confirmada */
  restauracaoId?: number | null;
}

export interface Recusa {
  acao: Acao;
  motivo: string;
  /** Entrou só uma parte */
  parcial: boolean;
}

export type Situacao = 'parada' | 'salvando' | 'sem-conexao' | 'falhou' | 'recusada';

interface Guardado {
  desfazer: Desfazivel[];
  visto: FichaEstadoCombate | null;
  lidoEm: number | null;
  salvoEm: number | null;
  regras: RegrasSessao;
  ficha: DadosFicha | null;
}

const ESPERA_DO_TOQUE = 800;
/** Ação de outra aba: dá tempo de ela mesma enviar antes */
const ESPERA_DE_OUTRA_ABA = 3000;
const ESPERAS = [2000, 5000, 15000, 30000];
const TEMPO_LIMITE = 15_000;
/** O servidor esquece os ids aos 30 dias: depois disso o reenvio contaria de novo */
const VALIDADE = 25 * 24 * 60 * 60 * 1000;
const LOTE = 50;
const PILHA = 20;
/** Acima disso o servidor recusa o lote inteiro */
const MAXIMO = 100_000;
/** "Zerar a vida": o maior golpe que o servidor aceita */
export const ZERAR_VIDA = -MAXIMO;

const limitar = (valor: number, maximo: number) => Math.max(0, Math.min(valor, maximo));
const silencioso = () => ({ context: new HttpContext().set(SKIP_ERROR_INTERCEPTOR, true) });
const noMaximo = (valor: number) => Math.max(-MAXIMO, Math.min(valor, MAXIMO));

/** 0 = sem rede, sem tempo ou resposta 2xx que não dá para ler */
const statusDe = (erro: unknown) =>
  erro instanceof HttpErrorResponse && (erro.status < 200 || erro.status >= 300) ? erro.status : 0;

const ehEstado = (e: FichaEstadoCombate | null | undefined) =>
  typeof e?.vidaAtual === 'number' && Array.isArray(e.membros);

/** Portal de rede ou proxy podem responder 200 com outra coisa */
function exigir<T>(valida: (corpo: T) => boolean) {
  return map((corpo: T) => {
    if (!valida(corpo)) throw new Error('Resposta inesperada');
    return corpo;
  });
}

let contador = 0;
/** A ordem alfabética dos ids é a ordem dos toques */
export function novoId(): string {
  contador = (contador + 1) % 1000;
  return `${Date.now().toString(36)}-${String(contador).padStart(3, '0')}-${Math.random().toString(36).slice(2, 8)}`;
}
const tocadoEm = (id: string) => parseInt(id.split('-')[0], 36);

/** O que o toque pediu, sem corte */
export function pedido(a: Acao): Efeito {
  const valor = a.valor ?? 0;
  return {
    vida: a.tipo === 'VIDA' ? valor : 0,
    essencia: a.tipo === 'ESSENCIA' ? valor : a.tipo === 'HABILIDADE' ? -(a.custo ?? 0) : 0,
    ...(a.tipo === 'HABILIDADE' && { habilidade: true }),
    membro: a.tipo === 'MEMBRO' ? valor : 0,
    ...(a.tipo === 'ITEM' && { item: valor, itemId: a.itemId }),
    ...(a.tipo === 'CURAR_TUDO' && { curarTudo: true }),
    nome: a.nome,
  };
}

const semEfeito = (e: Efeito) =>
  !e.vida && !e.essencia && !e.vidaGuardada && !e.essenciaGuardada && !e.membro && !e.item
  && !e.membroGuardado && !e.membros?.length;

const guardados = ({ vidaGuardada, essenciaGuardada, membroGuardado, membros }: ResultadoAcaoSessao) => ({
  ...(vidaGuardada !== undefined && { vidaGuardada }),
  ...(essenciaGuardada !== undefined && { essenciaGuardada }),
  ...(membroGuardado !== undefined && { membroGuardado }),
  ...(membros !== undefined && { membros }),
});

/**
 * Número mostrado depois de desfazer o que mudou `guardado` no valor do servidor. Só há valor
 * acima do total se o número ainda está cheio: aí ele é o que a ação guardou sem mostrar.
 */
function mostradoSemA(atual: number, total: number, mostrado: number, guardado: number): number {
  const sobra = atual >= total ? Math.max(0, guardado - mostrado) : 0;
  return limitar(Math.min(atual, total) + sobra - guardado, total);
}

function membroCom(m: MembroEstado, dano: number): MembroEstado {
  return { ...m, danoRecebido: dano, vidaRestante: Math.max(0, m.vida - dano), perdido: membroPerdido(m.vida, dano) };
}

/**
 * A única conta do aparelho: o estado visto com as pendentes em ordem, cada uma cortada
 * em 0..total. Nunca vai no envio; a resposta do servidor a substitui.
 */
function simular(visto: FichaEstadoCombate, acoes: Acao[], regras: RegrasSessao) {
  let { vidaAtual: vida, essenciaAtual: essencia, membros, itens } = visto;
  const efeitos = new Map<string, Efeito>();

  const mudarVida = (v: number) => {
    const antes = Math.min(vida, visto.vidaTotal);
    vida = v
      ? vidaAtualAposGravar({ vidaTotal: visto.vidaTotal, vidaAtual: antes, informada: null, danoNovo: -v })
      : vida;
    return v ? vida - antes : 0;
  };
  const mudarEssencia = (v: number) => {
    const total = visto.essenciaTotal;
    // Desligada no jogo: o servidor não manda e não aplica
    if (essencia === null || total === null) return 0;
    const antes = Math.min(essencia, total);
    essencia = v ? limitar(antes + v, total) : essencia;
    return v ? essencia - antes : 0;
  };
  const desfazerVida = ({ vida: mostrado, vidaGuardada }: Efeito) => {
    if (vidaGuardada === undefined) return mudarVida(-mostrado);
    const antes = Math.min(vida, visto.vidaTotal);
    vida = mostradoSemA(vida, visto.vidaTotal, mostrado, vidaGuardada);
    return vida - antes;
  };
  const desfazerEssencia = ({ essencia: mostrado, essenciaGuardada }: Efeito) => {
    const total = visto.essenciaTotal;
    if (essenciaGuardada === undefined || essencia === null || total === null) return mudarEssencia(-mostrado);
    const antes = Math.min(essencia, total);
    essencia = mostradoSemA(essencia, total, mostrado, essenciaGuardada);
    return essencia - antes;
  };
  /** Devolve quanto o dano do membro mudou, no sinal de `valor` */
  const mudarMembro = (id: number | undefined, valor: number) => {
    let mudou = 0;
    membros = membros.map((m) => {
      if (m.membroCorpoConfigId !== id) return m;
      const dano = Math.max(0, m.danoRecebido - valor);
      mudou = m.danoRecebido - dano;
      return membroCom(m, dano);
    });
    return mudou;
  };

  /** A conta do servidor para um golpe ou cura numa parte; nulo se a parte não existe mais */
  const golpear = (id: number | undefined, valor: number) => {
    const alvo = membros.find((m) => m.membroCorpoConfigId === id);
    if (!alvo) return null;
    const continua = !!regras.danoExcedenteContinua && regras.danoMembroAfetaVidaTotal;
    const golpe = golpeNoMembro(alvo.vida, alvo.danoRecebido, valor, continua);
    membros = membros.map((m) => (m === alvo ? membroCom(m, golpe.danoNovo) : m));
    return { ...golpe, guardado: alvo.danoRecebido - golpe.danoNovo };
  };

  const mudarItem = (id: number | undefined, valor: number) => {
    let mudou = 0;
    itens = itens?.map((i) => {
      if (i.id !== id) return i;
      const quantidade = Math.max(0, i.quantidade + valor);
      mudou = quantidade - i.quantidade;
      return { ...i, quantidade };
    });
    return mudou;
  };

  for (const a of acoes) {
    const efeito: Efeito = { vida: 0, essencia: 0, membro: 0, nome: a.nome };
    if (a.tipo === 'VIDA') efeito.vida = mudarVida(a.valor!);
    else if (a.tipo === 'ESSENCIA') efeito.essencia = mudarEssencia(a.valor!);
    else if (a.tipo === 'HABILIDADE') {
      efeito.habilidade = true;
      // Como o servidor: sem essência para o custo inteiro, nada sai
      const custo = a.custo ?? 0;
      if (essencia !== null && custo <= essencia) efeito.essencia = mudarEssencia(-custo);
    }
    else if (a.tipo === 'MEMBRO') {
      let naVida = a.valor!;
      if (regras.usaDanoPorMembro) {
        const golpe = golpear(a.membroId, a.valor!);
        naVida = golpe?.naVida ?? 0;
        efeito.membro = golpe?.membro ?? 0;
        if (golpe && golpe.guardado !== golpe.membro) efeito.membroGuardado = golpe.guardado;
      }
      if (regras.danoMembroAfetaVidaTotal) efeito.vida = mudarVida(naVida);
    } else if (a.tipo === 'CURAR_TUDO') {
      efeito.curarTudo = true;
      efeito.vida = mudarVida(visto.vidaTotal + Math.abs(vida));
      if (regras.usaDanoPorMembro) {
        const curados = membros.filter((m) => m.danoRecebido > 0)
          .map((m) => ({ membroId: m.membroCorpoConfigId, valor: m.danoRecebido }));
        curados.forEach((c) => mudarMembro(c.membroId, c.valor));
        if (curados.length) efeito.membros = curados;
      }
    } else if (a.tipo === 'ITEM') {
      efeito.itemId = a.itemId;
      efeito.item = mudarItem(a.itemId, a.valor!);
    } else if (a.tipo === 'DESFAZER') {
      const real = a.efeito ?? efeitos.get(a.alvo!);
      if (real) {
        efeito.vida = desfazerVida(real);
        efeito.essencia = desfazerEssencia(real);
        if (regras.usaDanoPorMembro) {
          efeito.membro = mudarMembro(a.membroId, -(real.membroGuardado ?? real.membro));
          real.membros?.forEach((m) => mudarMembro(m.membroId, -m.valor));
        }
        if (real.item) mudarItem(real.itemId, -real.item);
      }
    }
    efeitos.set(a.id, efeito);
  }
  return { estado: { ...visto, vidaAtual: vida, essenciaAtual: essencia, membros, itens }, efeitos };
}

/** Só o que o contrato aceita */
function paraEnvio({ id, tipo, valor, membroId, itemId, habilidadeId, alvo }: Acao): AcaoSessao {
  if (tipo === 'DESFAZER') return { id, tipo, alvo };
  if (tipo === 'RESTAURAR' || tipo === 'CURAR_TUDO') return { id, tipo };
  if (tipo === 'HABILIDADE') return { id, tipo, habilidadeId };
  return { id, tipo, valor, ...(tipo === 'MEMBRO' && { membroId }), ...(tipo === 'ITEM' && { itemId }) };
}

export class FilaFicha {
  private readonly _visto = signal<FichaEstadoCombate | null>(null);
  private readonly _pendentes = signal<Acao[]>([]);
  private readonly _desfazer = signal<Desfazivel[]>([]);
  private readonly _situacao = signal<Situacao>('parada');
  private readonly _regras = signal<RegrasSessao>(REGRAS_PADRAO);

  readonly situacao = this._situacao.asReadonly();
  readonly regras = this._regras.asReadonly();
  readonly ficha = signal<DadosFicha | null>(null);
  readonly lidoEm = signal<number | null>(null);
  readonly salvoEm = signal<number | null>(null);
  readonly erroLeitura = signal(false);
  /** A última leitura falhou: o que está na tela pode estar velho */
  readonly leituraFalhou = signal(false);
  /** Mensagem do servidor quando recusa o envio inteiro */
  readonly mensagem = signal('');
  /** Ações que o servidor não aplicou (ou aplicou em parte), à espera do "Entendi" */
  readonly recusas = signal<Recusa[]>([]);
  readonly restaurando = signal(false);
  /** Vida mudada por outra pessoa, sem nada pendente aqui */
  readonly mudancaExterna = signal<{ de: number; para: number } | null>(null);
  /** Sobe a cada valor novo no servidor (gravado aqui ou lido) */
  readonly versao = signal(0);

  readonly pendentes = computed(() => this._pendentes().length);
  readonly naoSalvas = computed(() => (this._situacao() === 'recusada' ? this._pendentes() : []));

  private readonly conta = computed(() => {
    const visto = this._visto();
    return visto && simular(visto, this._pendentes(), this._regras());
  });

  /** O que a tela mostra */
  readonly estado = computed(() =>
    // Recusado não entrou: mostra o servidor sem as pendentes
    this._situacao() === 'recusada' ? this._visto() : (this.conta()?.estado ?? null));

  readonly proximoDesfazer = computed<Efeito | null>(() => {
    const topo = this._desfazer().at(-1);
    if (!topo) return null;
    if (topo.efeito) return topo.efeito;
    const simulado = this.conta()?.efeitos.get(topo.acao.id);
    return simulado && !semEfeito(simulado) ? simulado : pedido(topo.acao);
  });

  private ocupada = false;
  private tentativas = 0;
  private relogio?: ReturnType<typeof setTimeout>;
  private encerrada = false;
  /** Ids que chegaram a ser guardados: se sumirem de lá, outra aba os confirmou */
  private readonly guardadas = new Set<string>();
  /** Lote a repetir depois de uma falha passageira */
  private lote: string[] = [];
  /** O guardado aceitou a última gravação; senão vale a memória */
  private persistiu = true;
  /** `lerDeNovo` chegou com uma chamada em andamento, que começou antes da gravação */
  private releitura = false;
  /** "Restaurar tudo" pedido: espera a chamada em andamento. Nunca vai para o aparelho. */
  private aoRestaurar: { aoFalhar?: () => void } | null = null;

  constructor(
    private readonly fichaId: number,
    private readonly usuarioId: number,
    private readonly http: HttpClient,
    private readonly usuarioAtual: () => number,
    private readonly aoExpirar: () => void,
    private readonly partes: PartesJogoService,
  ) {
    this.recarregar();
    if (this._pendentes().length) this.agendar(0);
  }

  private get url(): string {
    return `${environment.apiUrl}/fichas/${this.fichaId}`;
  }

  private get chave(): string {
    return `sessao:${this.usuarioId}:${this.fichaId}`;
  }

  /** Guarda o pedido, sem corte, e devolve o nome do membro que acabou de ficar perdido */
  aplicar(toque: Toque): string | null {
    this.recarregar();
    const antes = this.estado();
    if (!antes || this._situacao() === 'recusada') return null;

    let acao: Acao | null = null;
    const habilidade = toque.habilidade && antes.habilidades?.find((h) => h.id === toque.habilidade!.id);
    const membro = toque.membro && antes.membros.find((m) => m.membroCorpoConfigId === toque.membro!.id);
    const item = toque.item && antes.itens?.find((i) => i.id === toque.item!.id);
    if (toque.habilidade) {
      const custo = habilidade?.custoEssencia ?? 0;
      // Sem custo, ou sem essência para ele, não há o que mandar
      if (habilidade && custo > 0 && antes.essenciaAtual !== null && custo <= antes.essenciaAtual) {
        acao = { id: novoId(), tipo: 'HABILIDADE', habilidadeId: habilidade.id, custo, nome: habilidade.nome };
      }
    } else if (toque.item) {
      // Sem o que usar, nada vai para a fila
      if (item && toque.item.quantidade && (item.quantidade > 0 || toque.item.quantidade > 0)) {
        acao = { id: novoId(), tipo: 'ITEM', itemId: item.id, valor: toque.item.quantidade, nome: item.nome };
      }
    } else if (toque.curarTudo) {
      acao = { id: novoId(), tipo: 'CURAR_TUDO' };
    } else if (toque.membro && membro && toque.membro.dano) {
      // Parte sem vida restante não toma dano, a não ser que ele continue na vida
      if (toque.membro.dano > 0 && this.parteBloqueada(membro)) return null;
      acao = { id: novoId(), tipo: 'MEMBRO', membroId: membro.membroCorpoConfigId, valor: noMaximo(-toque.membro.dano), nome: membro.nome };
    } else if (toque.vida) acao = { id: novoId(), tipo: 'VIDA', valor: noMaximo(toque.vida) };
    else if (toque.essencia) acao = { id: novoId(), tipo: 'ESSENCIA', valor: noMaximo(toque.essencia) };
    if (!acao) return null;

    this._desfazer.update((p) => [...p, { acao: acao! }].slice(-PILHA));
    this.enfileirar(acao);

    const depois = membro && this.estado()?.membros.find((m) => m.membroCorpoConfigId === membro.membroCorpoConfigId);
    return depois?.perdido && !membro!.perdido ? membro!.nome : null;
  }

  private parteBloqueada(m: MembroEstado): boolean {
    const regras = this._regras();
    return regras.usaDanoPorMembro && !(regras.danoExcedenteContinua && regras.danoMembroAfetaVidaTotal)
      && Math.max(0, m.danoRecebido) >= Math.max(0, m.vida);
  }

  desfazer(): void {
    this.recarregar();
    const topo = this._desfazer().at(-1);
    if (!topo || this._situacao() === 'recusada') return;
    this._desfazer.update((p) => p.slice(0, -1));
    const { id, valor, membroId, itemId, nome } = topo.acao;
    this.enfileirar({ id: novoId(), tipo: 'DESFAZER', alvo: id, valor, membroId, itemId, nome, efeito: topo.efeito });
  }

  definirRegras(regras: RegrasSessao): void {
    const atual = this._regras();
    if (atual.usaDanoPorMembro === regras.usaDanoPorMembro
      && atual.danoMembroAfetaVidaTotal === regras.danoMembroAfetaVidaTotal
      && !!atual.danoExcedenteContinua === !!regras.danoExcedenteContinua) return;
    this._regras.set(regras);
    this.salvar();
  }

  /** Com erro na leitura, vale a última lida */
  lerRegras(jogoId: number): void {
    this.partes.carregar(jogoId).subscribe({
      next: () => this.definirRegras({
        usaDanoPorMembro: this.partes.ligada('DANO_MEMBRO', jogoId),
        danoMembroAfetaVidaTotal: this.partes.danoMembroAfetaVidaTotal(jogoId),
        danoExcedenteContinua: this.partes.danoExcedenteContinua(jogoId),
      }),
      error: () => undefined,
    });
  }

  lerFicha(): Observable<Ficha> {
    return this.http.get<Ficha>(this.url, silencioso()).pipe(timeout(TEMPO_LIMITE));
  }

  definirFicha(ficha: DadosFicha): void {
    this.ficha.set(ficha);
    this.salvar();
  }

  /** Havendo fila, envia; sem ela, lê o servidor. Com um envio já marcado, espera por ele. */
  ler(): void {
    if (this.ocupada || this.encerrada || this.usuarioAtual() !== this.usuarioId) return;
    this.recarregar();
    if (this._pendentes().length && this._situacao() !== 'recusada') {
      if (this.relogio === undefined) this.enviar();
      return;
    }
    this.buscar();
  }

  /**
   * Para depois de gravar por fora da fila: a leitura que vale começa depois deste pedido.
   * Com uma chamada em andamento, sai outra quando ela acaba.
   */
  lerDeNovo(): void {
    if (this.ocupada) this.releitura = true;
    else this.ler();
  }

  private relerSePedido(): void {
    if (!this.releitura || this.ocupada) return;
    this.releitura = false;
    this.ler();
  }

  /** Envia agora: volta da rede, app de volta à tela ou "Tentar agora" */
  tentarAgora(): void {
    this.recarregar();
    if (this.ocupada || !this._pendentes().length || this._situacao() === 'recusada') return;
    this.enviar();
  }

  /** O usuário pede para enviar de novo o que o servidor recusou */
  repetir(): void {
    this.recarregar();
    this._pendentes().filter((a) => a.recusada).forEach((a) => this.guardar({ ...a, recusada: undefined }));
    this.mensagem.set('');
    this._situacao.set('parada');
    this.lote = [];
    this.tentarAgora();
  }

  /** Joga fora o que o servidor recusou */
  descartar(): void {
    const fora = this._pendentes();
    this._desfazer.update((p) => p.filter((d) => !fora.some((a) => a.id === d.acao.id)));
    this.remover(fora.map((a) => a.id));
    this.lote = [];
    this.mensagem.set('');
    this._situacao.set('parada');
    this.salvar();
  }

  entendi(): void {
    this.recusas.set([]);
  }

  /** Só o Mestre: vai junto das pendentes, uma vez só */
  restaurar(aoFalhar?: () => void): void {
    if (this._situacao() === 'recusada') return;
    this.aoRestaurar = { aoFalhar };
    this.restaurando.set(true);
    if (!this.ocupada) this.enviar();
  }

  /** Outra aba mexeu no guardado desta ficha */
  aoMudarGuardado(chave: string | null): void {
    if (chave !== this.chave && !chave?.startsWith(`${this.chave}:`)) return;
    this.recarregar();
    if (this._pendentes().length && this.relogio === undefined && !this.ocupada) this.agendar(ESPERA_DE_OUTRA_ABA);
  }

  private buscar(): void {
    if (this.usuarioAtual() !== this.usuarioId) {
      this.largarNaTroca();
      return;
    }
    this.ocupada = true;
    this.releitura = false;
    const pedidaEm = Date.now();
    this.http.get<FichaEstadoCombate>(`${this.url}/estado-combate`, silencioso())
      .pipe(timeout(TEMPO_LIMITE), exigir<FichaEstadoCombate>(ehEstado)).subscribe({
      next: (estado) => {
        const antes = this._visto();
        this.recarregar();
        // Outra aba gravou depois deste pedido: a resposta é velha
        const salvoEm = this.salvoEm() ?? 0;
        if (salvoEm > pedidaEm && salvoEm <= Date.now()) {
          this.ocupada = false;
          this.buscar();
          return;
        }
        this.ver(estado);
        if (antes && antes.vidaAtual !== estado.vidaAtual && !this._pendentes().length) {
          this.mudancaExterna.set({ de: antes.vidaAtual, para: estado.vidaAtual });
        }
        if (antes && JSON.stringify(antes) !== JSON.stringify(estado)) this.versao.update((v) => v + 1);
        if (this._situacao() !== 'recusada') this._situacao.set('parada');
        this.liberar();
        this.relerSePedido();
      },
      error: (erro: unknown) => {
        const status = statusDe(erro);
        this.ocupada = false;
        this.leituraFalhou.set(true);
        if (!this._visto()) this.erroLeitura.set(true);
        if (status === 401) {
          this.aoExpirar();
          this.desistirDeRestaurar();
        }
        if (this._situacao() !== 'recusada') this._situacao.set(status === 0 ? 'sem-conexao' : 'parada');
        if (this.aoRestaurar) this.enviar();
        else if (this._pendentes().length && this._situacao() !== 'recusada') this.agendar(ESPERA_DO_TOQUE);
        // Sessão vencida: ler de novo seria com outra conta
        if (status !== 401) this.relerSePedido();
      },
    });
  }

  private enviar(): void {
    if (this.ocupada || this.encerrada) return;
    if (this.usuarioAtual() !== this.usuarioId) {
      this.largarNaTroca();
      return;
    }
    this.cancelarEspera();
    const pendentes = this._pendentes();
    const repetido = pendentes.filter((a) => this.lote.includes(a.id));
    const acoes = repetido.length ? repetido : pendentes.slice(0, LOTE);
    const restauracao = this.aoRestaurar && acoes.length === pendentes.length && acoes.length < LOTE
      ? this.aoRestaurar : null;
    if (restauracao) this.aoRestaurar = null;
    if (!acoes.length && !restauracao) return;

    this.ocupada = true;
    this.releitura = false;
    this._situacao.set('salvando');
    this.lote = acoes.map((a) => a.id);
    const corpo = [
      ...acoes.map(paraEnvio),
      ...(restauracao ? [{ id: novoId(), tipo: 'RESTAURAR' as const }] : []),
    ];
    this.http.post<AcoesSessaoResposta>(`${this.url}/sessao/acoes`, { acoes: corpo }, silencioso())
      .pipe(
        timeout(TEMPO_LIMITE),
        exigir<AcoesSessaoResposta>((r) => ehEstado(r?.estado) && Array.isArray(r.resultados)),
      )
      .subscribe({
        next: (resposta) => {
          this.confirmar(resposta, acoes, !!restauracao);
          this.relerSePedido();
        },
        error: (erro: unknown) => {
          this.falhar(erro, restauracao);
          if (statusDe(erro) !== 401) this.relerSePedido();
        },
      });
  }

  private confirmar(resposta: AcoesSessaoResposta, acoes: Acao[], restaurou: boolean): void {
    this.recarregar();
    this.ver(resposta.estado);
    this.salvoEm.set(Date.now());
    this.tentativas = 0;
    this.lote = [];

    const porId = new Map(resposta.resultados.map((r) => [r.id, r]));
    // Restaurado aqui: só continua desfazível o toque que ainda não saiu
    const aindaPendentes = new Set(this._pendentes().map((a) => a.id));
    this._desfazer.update((pilha) => pilha.flatMap((d) => {
      const r = porId.get(d.acao.id);
      if (restaurou && (r || !aindaPendentes.has(d.acao.id))) return [];
      if (!r) return [d];
      const efeito: Efeito = {
        vida: r.vida, essencia: r.essencia, membro: r.membro, nome: d.acao.nome,
        ...guardados(r),
        ...(r.item && { item: r.item, itemId: d.acao.itemId }),
        ...(d.acao.tipo === 'HABILIDADE' && { habilidade: true }),
        ...(d.acao.tipo === 'CURAR_TUDO' && { curarTudo: true }),
      };
      return semEfeito(efeito) ? [] : [{ ...d, efeito, restauracaoId: r.restauracaoId }];
    }));
    this.esquecerRestauradas(resposta.estado);
    const recusas = acoes.flatMap((acao) => {
      const r = porId.get(acao.id);
      if (!r?.motivo) return [];
      const entrou = r.vida || r.essencia || r.vidaGuardada || r.essenciaGuardada || r.membro || r.item
        || r.membroGuardado || r.membros?.length;
      return [{ acao, motivo: r.motivo, parcial: !!entrou }];
    });
    if (recusas.length) this.recusas.update((antes) => [...antes, ...recusas]);

    // Desfazer que ainda não saiu, de um alvo que acabou de ser confirmado: já se sabe o que volta
    this._pendentes().forEach((a) => {
      const r = a.tipo === 'DESFAZER' && porId.get(a.alvo!);
      if (r) {
        this.guardar({ ...a, efeito: {
          vida: r.vida, essencia: r.essencia, membro: r.membro,
          ...guardados(r),
          ...(r.item && { item: r.item, itemId: a.itemId }),
          ...(acoes.some((x) => x.id === a.alvo && x.tipo === 'CURAR_TUDO') && { curarTudo: true }),
        } });
      }
    });

    // O estado vai para o aparelho antes de as ações saírem: outra aba nunca vê o valor velho sem elas
    this.salvar();
    this.remover(acoes.map((a) => a.id));
    if (restaurou) this.restaurando.set(false);
    this._situacao.set('parada');
    this.versao.update((v) => v + 1);
    this.liberar();
  }

  private falhar(erro: unknown, restauracao: { aoFalhar?: () => void } | null): void {
    const status = statusDe(erro);
    this.ocupada = false;
    if (status === 401) this.aoExpirar();
    const passageiro = ehContaPendente(erro) || status === 0 || status === 401 || status === 408 || status === 429 || status >= 500;

    // Qualquer falha solta o restaurar, tenha ele saído ou não: um "Restaurar"
    // que fica à espera curaria todo mundo mais tarde
    this.desistirDeRestaurar(restauracao ?? this.aoRestaurar);

    if (restauracao) {
      this.lote = [];
      this._situacao.set('parada');
      // Sessão vencida: ler de novo seria com outra conta
      if (status === 401) return;
      this.buscar();
      if (this._pendentes().length) this.agendar(ESPERAS[0]);
      return;
    }
    if (passageiro) {
      this._situacao.set(status === 0 ? 'sem-conexao' : 'falhou');
      if (status !== 401) this.agendar(ESPERAS[Math.min(this.tentativas++, ESPERAS.length - 1)]);
    } else {
      const http = erro as HttpErrorResponse;
      this.mensagem.set(http.error?.message ?? `O servidor recusou a mudança (erro ${status}).`);
      this.lote = [];
      this._situacao.set('recusada');
      this._pendentes().forEach((a) => this.guardar({ ...a, recusada: this.mensagem() }));
      this.versao.update((v) => v + 1);
    }
    this.salvar();
    // Recusado: a tela tem de mostrar o número do servidor
    if (!passageiro) this.buscar();
  }

  /** Outra conta no aparelho: o pedido de restaurar não sobrevive à troca */
  private largarNaTroca(): void {
    this.aoRestaurar = null;
    this.restaurando.set(false);
  }

  private desistirDeRestaurar(pedido = this.aoRestaurar): void {
    if (!pedido) return;
    this.aoRestaurar = null;
    this.restaurando.set(false);
    pedido.aoFalhar?.();
  }

  private ver(estado: FichaEstadoCombate): void {
    this._visto.set(estado);
    this.lidoEm.set(Date.now());
    this.erroLeitura.set(false);
    this.leituraFalhou.set(false);
    this.esquecerRestauradas(estado);
  }

  /** Sai da pilha o que entrou antes da última restauração; o que está pendente fica */
  private esquecerRestauradas({ restauracaoId }: FichaEstadoCombate): void {
    if (restauracaoId === undefined) return;
    this._desfazer.update((pilha) => pilha.filter(
      (d) => d.restauracaoId === undefined || (d.restauracaoId ?? 0) >= (restauracaoId ?? 0)));
  }

  private liberar(): void {
    this.ocupada = false;
    this.salvar();
    if (this.aoRestaurar) this.enviar();
    // Toque que chegou durante a chamada
    else if (this._pendentes().length && this._situacao() !== 'recusada') this.agendar(ESPERA_DO_TOQUE);
  }

  private enfileirar(acao: Acao): void {
    this._pendentes.update((p) => [...p, acao]);
    this.guardar(acao);
    this.salvar();
    if (this._situacao() === 'recusada') return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) this._situacao.set('sem-conexao');
    // Entre uma tentativa e outra, o toque novo vai depois: a espera não recomeça
    if (!this.ocupada && !(this.tentativas && this.relogio !== undefined)) this.agendar(ESPERA_DO_TOQUE);
  }

  /** Uma chave por ação: uma aba nunca apaga a da outra */
  private guardar(acao: Acao): void {
    this._pendentes.update((p) => p.map((a) => (a.id === acao.id ? acao : a)));
    try {
      localStorage.setItem(`${this.chave}:acao:${acao.id}`, JSON.stringify(acao));
      this.guardadas.add(acao.id);
    } catch {
      // Sem espaço ou bloqueado: a ação vive só na memória
    }
  }

  private remover(ids: string[]): void {
    this._pendentes.update((p) => p.filter((a) => !ids.includes(a.id)));
    for (const id of ids) {
      this.guardadas.delete(id);
      try {
        localStorage.removeItem(`${this.chave}:acao:${id}`);
      } catch {
        // Bloqueado: já saiu da memória
      }
    }
  }

  private agendar(ms: number): void {
    this.cancelarEspera();
    this.relogio = setTimeout(() => {
      this.relogio = undefined;
      this.ler();
    }, ms);
  }

  private cancelarEspera(): void {
    clearTimeout(this.relogio);
    this.relogio = undefined;
  }

  encerrar(): void {
    this.encerrada = true;
    this.cancelarEspera();
  }

  private salvar(): void {
    const dados: Guardado = {
      desfazer: this._desfazer(),
      visto: this._visto(),
      lidoEm: this.lidoEm(),
      salvoEm: this.salvoEm(),
      regras: this._regras(),
      ficha: this.ficha(),
    };
    try {
      localStorage.setItem(this.chave, JSON.stringify(dados));
      this.persistiu = true;
    } catch {
      this.persistiu = false;
    }
  }

  /** Traz do aparelho o que esta ou outra aba guardou */
  private recarregar(): void {
    let resumo: string | null;
    const brutas: (string | null)[] = [];
    try {
      resumo = localStorage.getItem(this.chave);
      for (let i = 0; i < localStorage.length; i++) {
        const chave = localStorage.key(i);
        if (chave?.startsWith(`${this.chave}:acao:`)) brutas.push(localStorage.getItem(chave));
      }
    } catch {
      return; // Bloqueado: fica o que está na memória
    }

    // Cada um por si: uma entrada ilegível não esconde as outras
    const ler = <T>(texto: string | null): T | null => {
      try {
        return JSON.parse(texto ?? 'null') as T | null;
      } catch {
        return null;
      }
    };
    const dados = ler<Guardado>(resumo);
    const guardado = brutas.map((b) => ler<Acao>(b)).filter((a): a is Acao => !!a?.id);

    if (dados && this.persistiu) {
      if ((dados.lidoEm ?? 0) >= (this.lidoEm() ?? 0)) {
        this._visto.set(dados.visto ?? null);
        this.lidoEm.set(dados.lidoEm ?? null);
        this.salvoEm.set(dados.salvoEm ?? null);
      }
      this._desfazer.set(dados.desfazer ?? []);
      this._regras.set(dados.regras ?? REGRAS_PADRAO);
      if (dados.ficha) this.ficha.set(dados.ficha);
    }

    const ids = new Set(guardado.map((a) => a.id));
    const soNaMemoria = this._pendentes().filter((a) => !ids.has(a.id) && !this.guardadas.has(a.id));
    ids.forEach((id) => this.guardadas.add(id));
    const todas = [...guardado, ...soNaMemoria].sort((a, b) => (a.id < b.id ? -1 : 1));
    if (JSON.stringify(todas) !== JSON.stringify(this._pendentes())) {
      this._pendentes.set(todas);
      this.descartarVencidas();
    }
    // Recusada antes (app reaberto ou outra aba): a faixa volta e nada sai sozinho
    const recusada = this._pendentes().find((a) => a.recusada);
    if (recusada && this._situacao() !== 'recusada') {
      this.lote = [];
      this.mensagem.set(`Na hora do envio: ${recusada.recusada}`);
      this._situacao.set('recusada');
    }
    // Outra aba descartou o que estava recusado: não há mais o que escolher
    if (this._situacao() === 'recusada' && !this._pendentes().length) {
      this.lote = [];
      this.mensagem.set('');
      this._situacao.set('parada');
    }
  }

  private descartarVencidas(): void {
    const vencidas = this._pendentes().filter((a) => Date.now() - tocadoEm(a.id) > VALIDADE);
    if (!vencidas.length) return;
    this.remover(vencidas.map((a) => a.id));
    this.recusas.update((antes) => [...antes, ...vencidas.map((acao) => ({
      acao, parcial: false, motivo: 'Ficou guardado por mais de 25 dias e não foi enviado.',
    }))]);
  }
}

async function gravar(fila: FilaFicha): Promise<boolean | 'recusada'> {
  fila.tentarAgora();
  const limite = Date.now() + TEMPO_LIMITE;
  while (fila.pendentes() || fila.restaurando()) {
    const situacao = fila.situacao();
    if (situacao === 'recusada') return 'recusada';
    if (situacao === 'falhou' || situacao === 'sem-conexao' || Date.now() > limite) {
      return false;
    }
    await new Promise((continuar) => setTimeout(continuar, 100));
    // Havia uma leitura em andamento: o envio sai assim que ela acaba
    if (fila.situacao() === 'parada') fila.tentarAgora();
  }
  return true;
}

@Injectable({ providedIn: 'root' })
export class FilaSessaoService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly partes = inject(PartesJogoService);
  private readonly filas = new Map<string, FilaFicha>();

  constructor() {
    // Também ao esconder o app: o celular bloqueado não espera o relógio
    const retomar = () => this.filas.forEach((fila) => fila.tentarAgora());
    const sairDaRecarga = inject(VersaoNovaService).antesDeSair(() => this.gravarTudo());
    const outraAba = (e: StorageEvent) => this.filas.forEach((fila) => fila.aoMudarGuardado(e.key));
    window.addEventListener('online', retomar);
    window.addEventListener('storage', outraAba);
    document.addEventListener('visibilitychange', retomar);
    inject(DestroyRef).onDestroy(() => {
      sairDaRecarga();
      window.removeEventListener('online', retomar);
      window.removeEventListener('storage', outraAba);
      document.removeEventListener('visibilitychange', retomar);
      this.filas.forEach((fila) => fila.encerrar());
    });
  }

  abrir(fichaId: number): FilaFicha {
    const usuarioId = Number(this.auth.currentUser()?.id ?? 0);
    // Outra aba pode ter entrado com outra conta antes de esta saber: aí daqui nada é enviado
    const usuarioAtual = () => {
      const id = Number(this.auth.currentUser()?.id ?? 0);
      let doAparelho: string | null = null;
      try {
        doAparelho = localStorage.getItem('usuarioId');
      } catch {
        // Armazenamento bloqueado: não há como outra aba ter avisado
      }
      return doAparelho !== null && doAparelho !== String(id) ? 0 : id;
    };
    const chave = `${usuarioId}:${fichaId}`;
    let fila = this.filas.get(chave);
    if (!fila) {
      fila = new FilaFicha(fichaId, usuarioId, this.http, usuarioAtual, () => this.sessaoExpirada(), this.partes);
      this.filas.set(chave, fila);
    }
    return fila;
  }

  /** Envia o que está na fila desta conta e só diz que sim quando o servidor confirmar */
  private async gravarTudo(): Promise<boolean | 'recusada'> {
    const conta = `${Number(this.auth.currentUser()?.id ?? 0)}:`;
    const gravadas = await Promise.all(
      [...this.filas].filter(([chave]) => chave.startsWith(conta)).map(([, fila]) => gravar(fila)));
    return gravadas.includes('recusada') ? 'recusada' : gravadas.every((g) => g === true);
  }

  /** As chamadas daqui não passam pelo interceptor: o 401 é tratado como lá */
  private sessaoExpirada(): void {
    if (this.auth.bloqueada?.()) return;
    this.auth.expirarSessao(this.router.url);
    this.toast.info('Sua sessão expirou. Faça login novamente.');
    this.router.navigate(['/login']);
  }
}
