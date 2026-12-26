import { HttpContext } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { TagModule } from 'primeng/tag';
import { catchError, forkJoin, map, Observable, of } from 'rxjs';

import { ClassePersonagem, Raca } from '@core/models/config.models';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { SKIP_ERROR_INTERCEPTOR } from '@core/tokens/skip-error.token';
import { menos } from '@shared/sinal-de-menos';

interface PontosNivel {
  nivel: number;
  pontosAtributo: number;
  pontosVantagem: number;
}

interface VantagemNivel {
  nivel: number;
  vantagemConfigId: number;
  vantagemConfigNome: string;
}

interface Extras {
  pontos: PontosNivel[];
  vantagens: VantagemNivel[];
  /** Ids das vantagens que são título */
  titulos: Set<number>;
  falhou: boolean;
}

const comSinal = (n: number) => `${n > 0 ? '+' : ''}${menos(n.toLocaleString('pt-BR'))}`;
const efeito = (valor: number, resto: string) => ({
  texto: `${comSinal(valor)} ${resto}`,
  penalidade: valor < 0,
});
const plural = (n: number) => (n === 1 ? 'ponto' : 'pontos');
/** O servidor não garante ordem: do maior para o menor, empate pelo nome, como no resumo da lista */
const emOrdem = <T>(lista: T[] | undefined, valor: (x: T) => number, nome: (x: T) => string) =>
  [...(lista ?? [])].sort((a, b) => valor(b) - valor(a) || nome(a).localeCompare(nome(b), 'pt-BR'));

/**
 * "Humano dá: ...": o que a raça ou a classe escolhida muda na ficha.
 * Pontos por nível e vantagens iniciais não vêm na lista, são buscados aqui.
 */
@Component({
  selector: 'app-efeitos-escolha',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TagModule],
  template: `
    @if (nome(); as n) {
      <div class="flex flex-wrap align-items-center gap-1 mt-2 text-sm" aria-live="polite">
        @if (efeitos().length) {
          <span class="text-color-secondary mr-1">{{ n }} dá:</span>
          @for (efeito of efeitos(); track $index) {
            <p-tag [severity]="efeito.penalidade ? 'danger' : 'secondary'" [value]="(efeito.penalidade ? 'Penalidade: ' : '') + efeito.texto" />
          }
        } @else if (extras() && !extras()!.falhou) {
          <span class="text-color-secondary">{{ n }} não altera valores.</span>
        }
        @if (extras()?.falhou) {
          <span class="text-color-secondary">Não deu para ver tudo o que {{ n }} dá.</span>
        }
        @if (permitidas()) {
          <span class="w-full">Classes permitidas: {{ permitidas() }}</span>
        }
      </div>
    }
  `,
})
export class EfeitosEscolhaComponent {
  private configApi = inject(ConfigApiService);

  raca = input<Raca | null>(null);
  classe = input<ClassePersonagem | null>(null);
  nivelFicha = input(1);

  /** `null` enquanto busca: não afirma que "não altera" antes da resposta */
  protected readonly extras = signal<Extras | null>(null);
  protected readonly nome = computed(() => (this.raca() ?? this.classe())?.nome ?? null);

  private readonly alvo = computed(() => {
    const raca = this.raca();
    return raca ? `raca:${raca.id}` : this.classe() ? `classe:${this.classe()!.id}` : null;
  });

  protected readonly permitidas = computed(() =>
    (this.raca()?.classesPermitidas ?? []).map((c) => c.classeNome).join(', '),
  );

  protected readonly efeitos = computed<{ texto: string; penalidade: boolean }[]>(() => {
    const raca = this.raca();
    const classe = this.classe();
    const nivel = this.nivelFicha();
    const extras = this.extras();
    const lista: { texto: string; penalidade: boolean }[] = [];
    const ganho = (texto: string) => ({ texto, penalidade: false });

    for (const b of emOrdem(raca?.bonusAtributos, (x) => x.bonus, (x) => x.atributoNome)) {
      if (b.bonus) lista.push(efeito(b.bonus, b.atributoNome));
    }
    for (const b of emOrdem(classe?.bonusConfig, (x) => x.valorPorNivel, (x) => x.bonusNome)) {
      if (b.valorPorNivel) lista.push(efeito(b.valorPorNivel, `${b.bonusNome} por nível`));
    }
    for (const b of emOrdem(classe?.aptidaoBonus, (x) => x.bonus, (x) => x.aptidaoNome)) {
      if (b.bonus) lista.push(efeito(b.bonus, b.aptidaoNome));
    }

    const ateAqui = (extras?.pontos ?? []).filter((p) => p.nivel <= nivel);
    const atributo = ateAqui.reduce((s, p) => s + p.pontosAtributo, 0);
    const vantagem = ateAqui.reduce((s, p) => s + p.pontosVantagem, 0);
    if (atributo) lista.push(ganho(`${atributo} ${plural(atributo)} de atributo`));
    if (vantagem) lista.push(ganho(`${vantagem} ${plural(vantagem)} de vantagem`));

    const iniciais = emOrdem(extras?.vantagens, (v) => -v.nivel, (v) => v.vantagemConfigNome)
      .filter((v) => v.nivel <= nivel);
    const comeca = iniciais.map((v) =>
      extras!.titulos.has(v.vantagemConfigId) ? `o título ${v.vantagemConfigNome}` : v.vantagemConfigNome,
    );
    for (const texto of new Set(comeca)) {
      lista.push(ganho(`começa com ${texto}`));
    }

    return lista;
  });

  constructor() {
    effect((onCleanup) => {
      const alvo = this.alvo();
      this.extras.set(null);
      if (!alvo) return;

      const [tipo, texto] = alvo.split(':');
      const id = Number(texto);
      let falhou = false;
      const vazioSeFalhar = () => {
        falhou = true;
        return of([]);
      };
      // O passo já diz "Não deu para ver tudo": sem um aviso flutuante por chamada
      const contexto = new HttpContext().set(SKIP_ERROR_INTERCEPTOR, true);
      const pontos$: Observable<PontosNivel[]> =
        tipo === 'raca'
          ? this.configApi.listRacaPontosConfig(id, contexto)
          : this.configApi.listClassePontosConfig(id, contexto);
      const vantagens$: Observable<VantagemNivel[]> =
        tipo === 'raca'
          ? this.configApi.listRacaVantagensPreDefinidas(id, contexto)
          : this.configApi.listClasseVantagensPreDefinidas(id, contexto);

      const jogoId = untracked(() => (this.raca() ?? this.classe())!.jogoId);
      // A lista inicial não diz o tipo; sem ele, o texto sai só com o nome
      const titulos$ = this.configApi.listVantagens(jogoId, undefined, contexto).pipe(
        map((lista) => new Set(lista.filter((v) => v.tipoVantagem === 'TITULO').map((v) => v.id))),
        catchError(() => of(new Set<number>())),
      );

      const busca = forkJoin({
        titulos: titulos$,
        pontos: pontos$.pipe(catchError(vazioSeFalhar)),
        vantagens: vantagens$.pipe(catchError(vazioSeFalhar)),
      }).subscribe((r) => this.extras.set({ ...r, falhou }));

      onCleanup(() => busca.unsubscribe());
    });
  }
}
