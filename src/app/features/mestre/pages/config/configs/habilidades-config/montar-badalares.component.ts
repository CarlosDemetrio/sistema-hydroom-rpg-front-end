import { ChangeDetectionStrategy, Component, computed, input, linkedSignal, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';

import { BadalarConfig } from '@core/models/badalar-config.model';

export interface Montagem {
  nomes: string[];
  /** Soma para ativar; 0 quando nenhum cobra */
  custo: number;
  texto: string;
}

export function montagem(escolhidos: BadalarConfig[], comEssencia: boolean): Montagem & { porTurno: number } {
  const custo = escolhidos.reduce((s, b) => s + (b.custoAtivacao ?? 0), 0);
  const porTurno = escolhidos.reduce((s, b) => s + (b.custoTurno ?? 0), 0);
  // O jogador lê este texto: a contramedida fica só no cadastro, que é do Mestre
  const efeitos = escolhidos.map((b) => {
    const partes = [
      b.bonusConcedido,
      b.efeitoEscala && `Escala: ${b.efeitoEscala}`,
    ].filter(Boolean).join(' · ');
    return `${b.nome}: ${partes || b.descricao || ''}`.trim();
  });
  if (comEssencia && porTurno) efeitos.push(`Essência por turno: ${porTurno}.`);
  return { nomes: escolhidos.map((b) => b.nome), custo, porTurno, texto: efeitos.join('\n') };
}

/** Sugestão para montar uma habilidade: nada muda sem "Usar na habilidade", e tudo segue editável */
@Component({
  selector: 'app-montar-badalares',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, ButtonModule, CheckboxModule],
  template: `
    <div class="flex flex-column gap-2">
      <p-button label="Montar com Badalares" [icon]="aberto() ? 'pi pi-chevron-up' : 'pi pi-chevron-down'" type="button"
        severity="secondary" [outlined]="true" [style]="{ minHeight: '44px' }" [ariaExpanded]="aberto()"
        (onClick)="aberto.set(!aberto())" />
      @if (aberto()) {
        @for (b of badalares(); track b.id) {
          <div class="flex align-items-center gap-2" style="min-height: 44px">
            <p-checkbox [inputId]="'badalar-' + b.id" [binary]="true" [ngModel]="marcados().includes(b.nome)"
              [ngModelOptions]="{ standalone: true }" (ngModelChange)="marcar(b.nome, $event)" />
            <label [for]="'badalar-' + b.id" class="flex-1 cursor-pointer py-2">{{ b.nome }}</label>
          </div>
        } @empty {
          <p class="m-0 text-sm text-color-secondary">Nenhum Badalar cadastrado. Cadastre em Configurações, Badalares.</p>
        }
        @if (soma(); as s) {
          <div class="flex flex-column gap-2 border-top-1 surface-border pt-2" aria-live="polite">
            @if (comEssencia()) {
              <span class="font-semibold">Essência: {{ s.custo }} para ativar · {{ s.porTurno }} por turno</span>
            }
            @if (s.texto) { <span class="text-sm" style="white-space: pre-line">{{ s.texto }}</span> }
          </div>
          <p-button label="Usar na habilidade" type="button" [style]="{ minHeight: '44px' }" (onClick)="usar.emit(s); aberto.set(false)" />
        }
      }
    </div>
  `,
})
export class MontarBadalaresComponent {
  badalares = input<BadalarConfig[]>([]);
  /** Nomes que a habilidade já guarda */
  usados = input<string[]>([]);
  comEssencia = input(true);
  usar = output<Montagem>();

  readonly aberto = signal(false);
  readonly marcados = linkedSignal(() => this.usados());

  /** Nulo sem nada marcado e sem nada guardado para desfazer */
  readonly soma = computed(() => {
    const marcados = this.marcados();
    if (!marcados.length && !this.usados().length) return null;
    const s = montagem(this.badalares().filter((b) => marcados.includes(b.nome)), this.comEssencia());
    // O que foi apagado do cadastro continua guardado enquanto não for desmarcado
    const conhecidos = new Set(this.badalares().map((b) => b.nome));
    return { ...s, nomes: [...s.nomes, ...marcados.filter((n) => !conhecidos.has(n))] };
  });

  marcar(nome: string, marcado: boolean): void {
    this.marcados.update((lista) => (marcado ? [...lista.filter((n) => n !== nome), nome] : lista.filter((n) => n !== nome)));
  }
}
