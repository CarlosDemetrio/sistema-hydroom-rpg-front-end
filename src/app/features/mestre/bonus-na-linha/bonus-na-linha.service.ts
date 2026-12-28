import { computed, inject, Injectable, Injector, signal } from '@angular/core';
import { catchError, forkJoin, Observable, of, shareReplay, tap } from 'rxjs';

import { FichaResumo, FichaVantagemResponse } from '@core/models/ficha.model';
import { VantagemConfig } from '@core/models/vantagem-config.model';
import { FichaBusinessService } from '@core/services/business/ficha-business.service';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { LeituraDasVantagens, NumeroAberto, VantagemDaLinha } from '@shared/components/parcelas/bonus-da-ficha.component';
import { ContaAberta } from '@shared/components/parcelas/gaveta-da-conta.component';
import { contaDoNumero } from '@shared/components/parcelas/parcelas';
import { dadoDaFicha } from '@shared/components/parcelas/dado-da-ficha';
import { PainelLeituraService } from '../pages/dashboard/painel-leitura.service';
import { pelosItens } from '@shared/utils/pelos-itens';

export interface ResumoDaLinha {
  resumo?: FichaResumo;
  falhou?: boolean;
}

/** O número cuja conta está aberta: guarda o nome, e o valor vem sempre do resumo mais novo */
interface Escolhido {
  jogoId: number;
  fichaId: number;
  de: string;
  /** Bônus e aptidão podem ter o mesmo nome */
  tipo: NumeroAberto['tipo'];
  nome: string;
}

/** Categorias, depois Insólitus, depois Desvantagens: a ordem da aba da ficha */
const PESO = { VANTAGEM: 0, INSOLITUS: 1, DESVANTAGEM: 2 };

/**
 * O "Bônus" de cada linha numa tela do Mestre: o que está aberto, as vantagens lidas e a
 * única gaveta da conta. Cada tela tem o seu.
 */
@Injectable()
export class BonusNaLinhaService {
  // Pedidos só quando usados: a tela que nunca abre uma linha não depende deles
  private readonly injetor = inject(Injector);
  private get leitura() { return this.injetor.get(PainelLeituraService); }
  private get partes() { return this.injetor.get(PartesJogoService); }
  private get fichas() { return this.injetor.get(FichaBusinessService); }

  /** Muda na troca de jogo: resposta atrasada não vale */
  private epoca = 0;
  /** Última leitura de resumo pedida por ficha: resposta vencida não vale */
  private readonly leituras = new Map<number, number>();

  readonly abertas = signal<ReadonlySet<number>>(new Set());
  /** Para as telas que não leem o resumo por conta própria */
  readonly resumos = signal<Record<number, ResumoDaLinha>>({});
  readonly vantagens = signal<Record<number, LeituraDasVantagens>>({});
  private readonly configs = new Map<number, Observable<VantagemConfig[]>>();

  private fonte = (fichaId: number): FichaResumo | undefined => this.resumos()[fichaId]?.resumo;

  private readonly escolhido = signal<Escolhido | null>(null);
  /** A gaveta só entra na tela no primeiro toque */
  readonly jaAbriu = signal(false);
  readonly conta = computed<ContaAberta | null>(() => {
    const escolhido = this.escolhido();
    const resumo = escolhido && this.fonte(escolhido.fichaId);
    if (!escolhido || !resumo) return null;
    const origens = resumo.origens;
    if (escolhido.tipo === 'BONUS') {
      if (!(escolhido.nome in resumo.bonusTotais)) return null;
      return contaDoNumero({
        nome: escolhido.nome,
        total: resumo.bonusTotais[escolhido.nome],
        origens: origens?.bonus?.find((b) => b.nome === escolhido.nome)?.origens ?? [],
      });
    }
    const aptidao = origens?.aptidoes?.find((a) => a.nome === escolhido.nome);
    return aptidao ? contaDoNumero(aptidao) : null;
  });
  readonly de = computed(() => this.escolhido()?.de ?? null);
  readonly jogoId = computed(() => this.escolhido()?.jogoId ?? null);
  /** Do número à regra: a ficha aberta na gaveta decide */
  readonly comLigacao = computed(() => {
    const jogoId = this.jogoId();
    return jogoId !== null && this.fichas.ligaNaConfiguracao(jogoId);
  });
  readonly dado = computed(() => {
    const jogoId = this.escolhido()?.jogoId;
    return jogoId ? this.partes.dadoDosTestes(jogoId) : null;
  });

  /** O que a ficha acrescenta ao dado: ascensão e número da sorte */
  readonly daFicha = computed(() => {
    const escolhido = this.escolhido();
    const resumo = escolhido && this.fonte(escolhido.fichaId);
    return resumo ? dadoDaFicha(resumo, this.partes.ligada('PROSPECCAO', escolhido.jogoId)) : null;
  });

  /** O Painel já lê o resumo de cada linha */
  usarResumos(fonte: (fichaId: number) => FichaResumo | undefined): void {
    this.fonte = fonte;
  }

  /** Devolve se a linha ficou aberta */
  alternar(jogoId: number, fichaId: number): boolean {
    const abrir = !this.abertas().has(fichaId);
    this.abertas.update((abertas) => {
      const novas = new Set(abertas);
      if (!novas.delete(fichaId)) novas.add(fichaId);
      return novas;
    });
    // Lida ao abrir a primeira vez; depois, só quando a tela atualiza
    if (abrir && this.vantagens()[fichaId]?.estado !== 'ok') this.lerVantagens(jogoId, fichaId);
    return abrir;
  }

  /** Onde a linha não tem o resumo: lê ao abrir, junto com as regras do jogo */
  alternarLendo(jogoId: number, fichaId: number): void {
    if (!this.alternar(jogoId, fichaId)) return;
    this.partes.reler(jogoId);
    this.lerResumo(fichaId);
  }

  lerResumo(fichaId: number): void {
    const epoca = this.epoca;
    const numero = (this.leituras.get(fichaId) ?? 0) + 1;
    this.leituras.set(fichaId, numero);
    const mudar = (mudanca: ResumoDaLinha) => {
      if (epoca === this.epoca && numero === this.leituras.get(fichaId)) this.resumos.update((r) => ({ ...r, [fichaId]: { ...r[fichaId], ...mudanca } }));
    };
    mudar({ falhou: false });
    this.leitura.getFichaResumo(fichaId).subscribe({
      next: (resumo) => mudar({ resumo }),
      // Releitura que falha fica com os números que já estavam
      error: () => mudar({ falhou: true }),
    });
  }

  lerVantagens(jogoId: number, fichaId: number): void {
    const epoca = this.epoca;
    const antes = this.vantagens()[fichaId];
    const guardar = (leitura: LeituraDasVantagens) => {
      if (epoca === this.epoca) this.vantagens.update((v) => ({ ...v, [fichaId]: leitura }));
    };
    if (antes?.estado !== 'ok') guardar({ estado: 'lendo', lista: [] });
    forkJoin([this.leitura.listVantagens(fichaId), this.configDoJogo(jogoId)]).subscribe({
      next: ([minhas, configs]) => guardar({ estado: 'ok', lista: paraLinha(minhas, configs) }),
      error: () => {
        if (antes?.estado !== 'ok') guardar({ estado: 'erro', lista: [] });
      },
    });
  }

  /** "Atualizar": relê as vantagens do que está aberto; do resto, lê de novo quando abrir */
  relerVantagens(jogoId: number): void {
    this.configs.delete(jogoId);
    const abertas = this.abertas();
    this.vantagens.update((v) => Object.fromEntries(Object.entries(v).filter(([id]) => abertas.has(Number(id)))));
    abertas.forEach((id) => this.lerVantagens(jogoId, id));
  }

  abrirConta(jogoId: number, ficha: { id: number; nome: string }, numero: NumeroAberto): void {
    this.jaAbriu.set(true);
    this.escolhido.set({ jogoId, fichaId: ficha.id, de: ficha.nome, tipo: numero.tipo, nome: numero.nome });
  }

  fecharConta(): void {
    this.escolhido.set(null);
  }

  fecharTodas(): void {
    this.abertas.set(new Set());
  }

  /** Quem saiu da lista fecha, e a gaveta dele também */
  manter(ids: ReadonlySet<number>): void {
    this.abertas.update((abertas) => new Set([...abertas].filter((id) => ids.has(id))));
    const escolhido = this.escolhido();
    if (escolhido && !ids.has(escolhido.fichaId)) this.fecharConta();
  }

  limpar(): void {
    this.epoca++;
    this.configs.clear();
    this.fecharTodas();
    this.fecharConta();
    this.resumos.set({});
    this.vantagens.set({});
  }

  /** Uma vez por jogo. Sem ela as vantagens aparecem sem a descrição, e a próxima linha tenta de novo */
  private configDoJogo(jogoId: number): Observable<VantagemConfig[]> {
    let pedido = this.configs.get(jogoId);
    if (!pedido) {
      let falhou = false;
      pedido = this.leitura.listConfigVantagens(jogoId).pipe(
        catchError(() => {
          falhou = true;
          return of<VantagemConfig[]>([]);
        }),
        tap(() => falhou && this.configs.delete(jogoId)),
        shareReplay(1),
      );
      this.configs.set(jogoId, pedido);
    }
    return pedido;
  }
}

function paraLinha(minhas: FichaVantagemResponse[], configs: VantagemConfig[]): VantagemDaLinha[] {
  const porId = new Map(configs.map((c) => [c.id, c]));
  const categorias: string[] = [];
  return minhas
    .flatMap((minha) => {
      const config = porId.get(minha.vantagemConfigId);
      const tipo = config?.tipoVantagem ?? minha.tipoVantagem ?? 'VANTAGEM';
      // Título tem o lugar dele na ficha
      if (tipo === 'TITULO') return [];
      const categoria = config?.categoriaNome ?? 'Outras';
      if (!categorias.includes(categoria)) categorias.push(categoria);
      return [{
        peso: PESO[tipo] * 1000 + (tipo === 'VANTAGEM' ? categorias.indexOf(categoria) : 0),
        linha: {
          id: minha.id,
          nome: minha.nomeVantagem,
          nivel: minha.nivelAtual,
          nivelMaximo: minha.nivelMaximo,
          tipo,
          descricao: [pelosItens(minha.pelosItens), config?.descricaoEfeito, config?.descricao].filter(Boolean).join('\n\n') || null,
        },
      }];
    })
    .sort((a, b) => a.peso - b.peso)
    .map((v) => v.linha);
}
