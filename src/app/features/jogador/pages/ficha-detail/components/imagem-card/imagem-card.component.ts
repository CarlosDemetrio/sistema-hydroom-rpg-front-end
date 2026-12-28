import { ChangeDetectionStrategy, Component, input, linkedSignal, output } from '@angular/core';
import { FichaImagem } from '@core/models/ficha-imagem.model';

/** ImagemCardComponent — DUMB: a miniatura inteira é o botão que abre a imagem. */
@Component({
  selector: 'app-imagem-card',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button type="button" (click)="expandir.emit(imagem())">
      @if (falhou()) {
        <span class="quadro flex align-items-center justify-content-center text-sm text-color-secondary">
          Imagem indisponível
        </span>
      } @else {
        <img
          class="quadro"
          loading="lazy"
          width="400"
          height="400"
          [src]="imagem().urlMiniatura"
          [alt]="imagem().titulo || 'Imagem do personagem'"
          (error)="falhou.set(true)"
        />
      }
      @if (imagem().soDoMestre) {
        <span class="block text-sm text-color-secondary mt-2">
          <i class="pi pi-eye-slash mr-1" aria-hidden="true"></i>Só para o Mestre
        </span>
      }
      @if (imagem().titulo) {
        <span class="block text-sm text-color-secondary mt-2">{{ imagem().titulo }}</span>
      }
    </button>
  `,
  styles: [`
    :host { display: block; min-width: 0; }
    button {
      display: block;
      width: 100%;
      min-height: 44px;
      padding: 0;
      border: 0;
      background: none;
      color: inherit;
      font: inherit;
      text-align: center;
      overflow-wrap: anywhere;
      cursor: pointer;
    }
    button:focus-visible { outline: 2px solid var(--p-primary-color); outline-offset: 2px; }
    .quadro {
      width: 100%;
      height: auto;
      aspect-ratio: 1 / 1;
      object-fit: cover;
      border: 1px solid var(--p-content-border-color);
      border-radius: var(--p-content-border-radius);
    }
  `],
})
export class ImagemCardComponent {
  imagem = input.required<FichaImagem>();
  expandir = output<FichaImagem>();

  protected falhou = linkedSignal(() => (this.imagem(), false));
}
