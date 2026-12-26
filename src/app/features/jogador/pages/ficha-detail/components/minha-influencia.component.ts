import { ChangeDetectionStrategy, Component, Input, computed, effect, inject, signal, untracked } from '@angular/core';

import { InfluenciaApiService, NivelInfluencia } from '@core/services/api/influencia-api.service';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';

/** O nível de quem joga, só quando o Mestre deixa ver: o servidor não manda nada sem isso. */
@Component({
  selector: 'app-minha-influencia',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (meu(); as p) {
      <section class="mb-4" aria-label="Influência">
        <h2 class="text-2xl font-semibold m-0">Influência {{ p.nivel }}</h2>
        <p class="m-0">{{ p.significado }}</p>
        @for (texto of p.privilegios; track texto) {
          <p class="m-0 text-sm text-color-secondary">{{ texto }}</p>
        }
      </section>
    }
  `,
})
export class MinhaInfluenciaComponent {
  @Input({ required: true }) set fichaId(id: number) {
    this.ficha.set(id);
  }
  @Input({ required: true }) set jogoId(id: number) {
    this.jogo.set(id);
  }

  private readonly api = inject(InfluenciaApiService);
  private readonly partes = inject(PartesJogoService);
  private readonly ficha = signal<number | null>(null);
  private readonly jogo = signal<number | null>(null);
  private readonly lidos = signal<NivelInfluencia[]>([]);
  private readonly ligada = computed(() => {
    const jogoId = this.jogo();
    return !!jogoId && this.partes.ligada('INFLUENCIA', jogoId);
  });
  protected readonly meu = computed(() =>
    this.ligada() ? this.lidos().find((p) => p.fichaId === this.ficha()) ?? null : null);

  constructor() {
    effect(() => {
      const jogoId = this.jogo();
      if (!this.ligada() || !jogoId) return;
      untracked(() => this.api.minha(jogoId).subscribe({
        next: (lista) => this.lidos.set(lista),
        // Sem erro na tela: a ficha não depende disto
        error: () => this.lidos.set([]),
      }));
    });
  }
}
