import { ChangeDetectionStrategy, Component, Input, computed, inject, signal } from '@angular/core';
import { ButtonModule } from 'primeng/button';

import { Lance, Participante } from '@core/models/conflito.model';
import { ConflitoApiService } from '@core/services/api/conflito-api.service';
import { dados, frase, nomesPorLado } from './conflito.textos';

/** O relato golpe a golpe: só busca quando o Mestre abre, 50 lances por vez. */
@Component({
  selector: 'app-relato-conflito',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonModule],
  template: `
    <p-button severity="secondary" [text]="true" [icon]="aberto() ? 'pi pi-chevron-up' : 'pi pi-chevron-down'"
      label="Relato golpe a golpe" [attr.aria-expanded]="aberto()" (onClick)="alternar()" />
    @if (aberto()) {
      @for (r of porRodada(); track r.rodada) {
        <h3 class="text-xl font-semibold mt-3 mb-1">Rodada {{ r.rodada }}</h3>
        <ol class="list-none p-0 m-0">
          @for (l of r.lances; track $index) {
            <li class="py-2 border-bottom-1 surface-border" style="overflow-wrap: anywhere">
              <span class="block">{{ l.frase }}</span>
              @if (l.dados) { <span class="block text-sm text-color-secondary">{{ l.dados }}</span> }
            </li>
          }
        </ol>
      }
      @if (erro()) {
        <p role="alert" style="color: var(--app-perda)">Não foi possível carregar o relato.</p>
        <p-button label="Tentar de novo" severity="secondary" [outlined]="true" (onClick)="carregar()" />
      } @else if (carregando()) {
        <p role="status">Carregando…</p>
      } @else if (lances().length < total()) {
        <p-button class="block mt-3" label="Mostrar mais" severity="secondary" [outlined]="true" (onClick)="carregar()" />
      }
    }
  `,
})
export class RelatoConflitoComponent {
  private readonly api = inject(ConflitoApiService);

  // Decorator: o Vitest compila em JIT e não liga input() pelo template
  @Input({ required: true }) jogoId!: number;
  @Input({ required: true }) conflitoId!: number;
  @Input({ required: true }) set participantes(participantes: Participante[]) {
    this.nomes.set(nomesPorLado(participantes));
  }

  private readonly nomes = signal<string[][]>([]);

  protected readonly aberto = signal(false);
  protected readonly lances = signal<Lance[]>([]);
  protected readonly total = signal(0);
  protected readonly carregando = signal(false);
  protected readonly erro = signal(false);
  private proxima = 0;

  protected readonly porRodada = computed(() => {
    const nomes = this.nomes();
    const grupos: { rodada: number; lances: { frase: string; dados: string }[] }[] = [];
    for (const l of this.lances()) {
      if (grupos.at(-1)?.rodada !== l.rodada) grupos.push({ rodada: l.rodada, lances: [] });
      grupos.at(-1)!.lances.push({ frase: frase(l, nomes), dados: dados(l) });
    }
    return grupos;
  });

  protected alternar(): void {
    this.aberto.update((a) => !a);
    if (this.aberto() && !this.proxima) this.carregar();
  }

  protected carregar(): void {
    if (this.carregando()) return;
    this.carregando.set(true);
    this.erro.set(false);
    this.api.relato(this.jogoId, this.conflitoId, this.proxima).subscribe({
      next: (relato) => {
        this.proxima++;
        this.total.set(relato.total);
        this.lances.update((antes) => [...antes, ...relato.lances]);
        this.carregando.set(false);
      },
      error: () => {
        this.erro.set(true);
        this.carregando.set(false);
      },
    });
  }
}
