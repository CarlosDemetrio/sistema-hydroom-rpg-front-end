import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal } from '@angular/core';
import { TagModule } from 'primeng/tag';
import { catchError, forkJoin, Observable, of } from 'rxjs';

import { ClassePersonagem, Raca } from '@core/models/config.models';
import { ConfigApiService } from '@core/services/api/config-api.service';

interface PontosNivel {
  nivel: number;
  pontosAtributo: number;
  pontosVantagem: number;
}

interface VantagemNivel {
  nivel: number;
  vantagemConfigNome: string;
}

interface Extras {
  pontos: PontosNivel[];
  vantagens: VantagemNivel[];
  falhou: boolean;
}

const comSinal = (n: number) => (n > 0 ? `+${n}` : `${n}`);
const plural = (n: number) => (n === 1 ? 'ponto' : 'pontos');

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
            <p-tag severity="secondary" [value]="efeito" />
          }
        } @else if (extras() && !extras()!.falhou) {
          <span class="text-color-secondary">{{ n }} não altera valores.</span>
        }
        @if (extras()?.falhou) {
          <span class="text-color-secondary">Não deu para ver tudo o que {{ n }} dá.</span>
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

  protected readonly efeitos = computed<string[]>(() => {
    const raca = this.raca();
    const classe = this.classe();
    const nivel = this.nivelFicha();
    const extras = this.extras();
    const lista: string[] = [];

    for (const b of raca?.bonusAtributos ?? []) {
      if (b.bonus) lista.push(`${comSinal(b.bonus)} ${b.atributoNome}`);
    }
    for (const b of classe?.bonusConfig ?? []) {
      if (b.valorPorNivel) lista.push(`${comSinal(b.valorPorNivel)} ${b.bonusNome} por nível`);
    }
    for (const b of classe?.aptidaoBonus ?? []) {
      if (b.bonus) lista.push(`${comSinal(b.bonus)} ${b.aptidaoNome}`);
    }

    const ateAqui = (extras?.pontos ?? []).filter((p) => p.nivel <= nivel);
    const atributo = ateAqui.reduce((s, p) => s + p.pontosAtributo, 0);
    const vantagem = ateAqui.reduce((s, p) => s + p.pontosVantagem, 0);
    if (atributo) lista.push(`${atributo} ${plural(atributo)} de atributo`);
    if (vantagem) lista.push(`${vantagem} ${plural(vantagem)} de vantagem`);

    for (const v of extras?.vantagens ?? []) {
      if (v.nivel <= nivel) lista.push(`começa com ${v.vantagemConfigNome}`);
    }

    const permitidas = raca?.classesPermitidas ?? [];
    if (permitidas.length) lista.push(`Classes: ${permitidas.map((c) => c.classeNome).join(', ')}`);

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
      const pontos$: Observable<PontosNivel[]> =
        tipo === 'raca'
          ? this.configApi.listRacaPontosConfig(id)
          : this.configApi.listClassePontosConfig(id);
      const vantagens$: Observable<VantagemNivel[]> =
        tipo === 'raca'
          ? this.configApi.listRacaVantagensPreDefinidas(id)
          : this.configApi.listClasseVantagensPreDefinidas(id);

      const busca = forkJoin({
        pontos: pontos$.pipe(catchError(vazioSeFalhar)),
        vantagens: vantagens$.pipe(catchError(vazioSeFalhar)),
      }).subscribe((r) => this.extras.set({ ...r, falhou }));

      onCleanup(() => busca.unsubscribe());
    });
  }
}
