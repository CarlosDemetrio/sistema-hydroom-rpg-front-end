import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { AccordionModule } from 'primeng/accordion';
import { InputTextModule } from 'primeng/inputtext';

import { FichaAptidaoResponse } from '@models/ficha.model';
import { ConfigStore } from '@core/stores/config.store';
import { AjudaComponent } from '@shared/ajuda';

const semAcento = (texto: string) =>
  texto.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim();

@Component({
  selector: 'app-ficha-aptidoes-tab',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AccordionModule, AjudaComponent, InputTextModule],
  template: `
    <div class="p-3 flex flex-column gap-2">
      <div class="flex align-items-center gap-1">
        <h3 class="titulo">Aptidões</h3>
        <app-ajuda chave="ficha.aptidoes" />
      </div>

      @if (aptidoes().length === 0) {
        <p class="m-0 py-4 text-center secundario">
          Esta ficha ainda não tem aptidões. O Mestre precisa configurar as aptidões do jogo.
        </p>
      } @else {
        <p-accordion>
          <p-accordion-panel value="aptidoes">
            <p-accordion-header>
              {{ aptidoes().length === 1 ? 'Ver a aptidão' : 'Ver as ' + aptidoes().length + ' aptidões' }}
            </p-accordion-header>
            <p-accordion-content>
              <input
                pInputText
                type="search"
                inputmode="search"
                class="w-full busca"
                placeholder="Buscar aptidão"
                aria-label="Buscar aptidão"
                [value]="busca()"
                (input)="busca.set($any($event.target).value)"
              />
              @for (grupo of grupos(); track grupo.tipo) {
                @if (grupo.tipo) {
                  <h4 class="tipo">{{ grupo.tipo }}</h4>
                }
                <ul class="list-none m-0 p-0">
                  @for (a of grupo.aptidoes; track a.id) {
                    <li class="linha">
                      <div class="flex align-items-center justify-content-between gap-3">
                        <span class="nome font-semibold">{{ a.aptidaoNome }}</span>
                        <span class="total" [attr.aria-label]="'total ' + a.total">{{ a.total }}</span>
                      </div>
                      <div class="secundario">
                        base {{ a.base }} · sorte {{ a.sorte }} · classe {{ a.classe }}
                        @if (a.outros) {
                          · outros {{ a.outros }}
                        }
                      </div>
                    </li>
                  }
                </ul>
              } @empty {
                <p class="m-0 py-3 secundario">Nenhuma aptidão com esse nome.</p>
              }
            </p-accordion-content>
          </p-accordion-panel>
        </p-accordion>
      }
    </div>
  `,
  styles: `
    .titulo {
      margin: 0.5rem 0;
      font-size: 1rem;
    }

    .tipo {
      margin: 1rem 0 0;
      font-size: 0.875rem;
      color: var(--app-text-secondary);
    }

    .busca {
      min-height: 44px;
    }

    .secundario {
      font-size: 0.875rem;
      color: var(--app-text-secondary);
    }

    .linha {
      min-height: 56px;
      padding: 0.5rem 0;
      border-bottom: 1px solid var(--p-content-border-color);
    }

    .nome {
      min-width: 0;
      overflow-wrap: anywhere;
    }

    .total {
      font-size: 1.25rem;
      font-weight: 700;
      color: var(--p-primary-color);
    }
  `,
})
export class FichaAptidoesTabComponent {
  private store = inject(ConfigStore);

  aptidoes = input.required<FichaAptidaoResponse[]>();

  protected busca = signal('');

  protected grupos = computed(() => {
    // A ficha não traz o tipo; vem das regras do jogo, quando já carregadas.
    const tipos = new Map(this.store.aptidoes().map((c) => [c.id, c.tipoAptidaoNome]));
    const temTipo = this.aptidoes().some((a) => tipos.get(a.aptidaoConfigId));
    const termo = semAcento(this.busca());
    const grupos = new Map<string, (FichaAptidaoResponse & { outros: number })[]>();

    for (const a of this.aptidoes()) {
      if (termo && !semAcento(a.aptidaoNome).includes(termo)) continue;
      const tipo = temTipo ? (tipos.get(a.aptidaoConfigId) ?? 'Outras') : '';
      const lista = grupos.get(tipo) ?? [];
      lista.push({ ...a, outros: a.total - a.base - a.sorte - a.classe });
      grupos.set(tipo, lista);
    }
    return [...grupos].map(([tipo, aptidoes]) => ({ tipo, aptidoes }));
  });
}
