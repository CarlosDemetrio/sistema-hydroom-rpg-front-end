import { ChangeDetectionStrategy, Component, computed, input, linkedSignal } from '@angular/core';
import { ButtonModule } from 'primeng/button';
import { ImagemCadastro } from '@core/models/imagem-cadastro.model';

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
        @if (descricao()) {
          <p class="m-0" [class.recolhida]="longa() && !aberta()">{{ descricao() }}</p>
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
      </div>
    }
  `,
})
export class DetalheCadastroComponent {
  nome = input('');
  imagem = input<ImagemCadastro | null | undefined>(null);
  descricao = input<string | null | undefined>(null);

  protected longa = computed(() => (this.descricao()?.length ?? 0) > 300);
  /** Descrição nova começa recolhida */
  protected aberta = linkedSignal({ source: () => this.descricao(), computation: () => false });

  /** Imagem nova tenta de novo */
  protected falhou = linkedSignal({ source: () => this.imagem()?.url, computation: () => false });
  protected urlVisivel = computed(() => (this.falhou() ? '' : (this.imagem()?.url ?? '')));
}
