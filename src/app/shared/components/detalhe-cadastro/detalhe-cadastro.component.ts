import { ChangeDetectionStrategy, Component, computed, input, linkedSignal } from '@angular/core';
import { ButtonModule } from 'primeng/button';
import { ImagemCadastro } from '@core/models/imagem-cadastro.model';
import { separarEfeitoEspecial } from '../efeito-especial/efeito-especial';

/** Imagem e descrição de um cadastro, só para ler. Sem nenhuma das duas, não ocupa espaço. */
@Component({
  selector: 'app-detalhe-cadastro',
  standalone: true,
  imports: [ButtonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[style.display]': "urlVisivel() || descricao() ? null : 'none'" },
  styles: `
    :host { display: block; }
    img { display: block; max-width: 100%; max-height: 40dvh; object-fit: contain; margin-inline: auto; }
    p { white-space: pre-line; overflow-wrap: anywhere; }
    .recolhida { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 4; overflow: hidden; }
  `,
  template: `
    @if (urlVisivel() || descricao()) {
      <div class="flex flex-column gap-2">
        @if (urlVisivel(); as url) {
          <img [src]="url" [alt]="nome()" loading="lazy" (error)="falhou.set(true)" />
        }
        @if (partes().texto) {
          <p class="m-0" [class.recolhida]="longa() && !aberta()">{{ partes().texto }}</p>
          @if (longa()) {
            <p-button
              class="align-self-start"
              [label]="aberta() ? 'Ler menos' : 'Ler tudo'"
              [text]="true"
              [style]="{ 'min-height': '44px' }"
              (onClick)="aberta.set(!aberta())"
            />
          }
        }
        @if (partes().especial; as e) {
          <section class="border-1 surface-border border-round p-3 flex flex-column gap-1">
            <span class="text-sm text-color-secondary"><i class="pi pi-star-fill" aria-hidden="true"></i> Efeito especial</span>
            <h3 class="m-0 text-xl font-semibold">{{ e.nome }}</h3>
            <p class="m-0">{{ e.frase }}</p>
            @if (e.contrapartida) {
              <p class="m-0"><strong>Contrapartida:</strong> {{ e.contrapartida }}</p>
            }
          </section>
        }
      </div>
    }
  `,
})
export class DetalheCadastroComponent {
  nome = input('');
  imagem = input<ImagemCadastro | null | undefined>(null);
  descricao = input<string | null | undefined>(null);

  protected partes = computed(() => separarEfeitoEspecial(this.descricao()));
  protected longa = computed(() => (this.partes().texto?.length ?? 0) > 300);
  /** Descrição nova começa recolhida */
  protected aberta = linkedSignal({ source: () => this.descricao(), computation: () => false });

  /** Imagem nova tenta de novo */
  protected falhou = linkedSignal({ source: () => this.imagem()?.url, computation: () => false });
  protected urlVisivel = computed(() => (this.falhou() ? '' : (this.imagem()?.url ?? '')));
}
