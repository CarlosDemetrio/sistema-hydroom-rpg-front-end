import { ChangeDetectionStrategy, Component, computed, input, linkedSignal } from '@angular/core';
import { ImagemCadastro } from '@core/models/imagem-cadastro.model';

/** Imagem e descrição de um cadastro, só para ler. Sem nenhuma das duas, não ocupa espaço. */
@Component({
  selector: 'app-detalhe-cadastro',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[style.display]': "urlVisivel() || descricao() ? null : 'none'" },
  styles: `
    :host { display: block; }
    img { display: block; max-width: 100%; max-height: 40dvh; object-fit: contain; margin-inline: auto; }
    p { white-space: pre-line; overflow-wrap: anywhere; }
  `,
  template: `
    @if (urlVisivel() || descricao()) {
      <div class="flex flex-column gap-2">
        @if (urlVisivel(); as url) {
          <img [src]="url" [alt]="nome()" loading="lazy" (error)="falhou.set(true)" />
        }
        @if (descricao()) {
          <p class="m-0">{{ descricao() }}</p>
        }
      </div>
    }
  `,
})
export class DetalheCadastroComponent {
  nome = input('');
  imagem = input<ImagemCadastro | null | undefined>(null);
  descricao = input<string | null | undefined>(null);

  /** Imagem nova tenta de novo */
  protected falhou = linkedSignal({ source: () => this.imagem()?.url, computation: () => false });
  protected urlVisivel = computed(() => (this.falhou() ? '' : (this.imagem()?.url ?? '')));
}
