import {
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, afterNextRender, computed, inject, input,
  linkedSignal, signal,
} from '@angular/core';
import { getCategoriaIcone } from '@core/models/ficha-item.model';
import { ImagemCadastro } from '@core/models/imagem-cadastro.model';
import { ICONES_DISPONIVEIS } from './icones-disponiveis';

const NOME_VALIDO = /^[a-z0-9-]+\/[a-z0-9-]+$/;

/** Figura de um item, só decorativa: a foto do Mestre, senão o ícone dele, senão o da categoria. */
@Component({
  selector: 'app-icone-item',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'aria-hidden': 'true' },
  styles: `
    :host { display: inline-flex; flex-shrink: 0; align-items: center; justify-content: center; width: 28px; height: 28px; }
    img { width: 100%; height: 100%; object-fit: cover; border-radius: var(--p-content-border-radius); }
    .desenho {
      width: 100%;
      height: 100%;
      background-color: currentColor;
      -webkit-mask: center / contain no-repeat;
      mask: center / contain no-repeat;
    }
    i { font-size: 1.25rem; }
  `,
  template: `
    @if (foto(); as url) {
      <img [src]="url" alt="" loading="lazy" (error)="falhou.set(true)" />
    } @else if (desenho(); as url) {
      <span class="desenho" [style.visibility]="visto() ? null : 'hidden'"
        [style.-webkit-mask-image]="visto() ? url : null" [style.mask-image]="visto() ? url : null"></span>
    } @else {
      <i [class]="daCategoria()"></i>
    }
  `,
})
export class IconeItemComponent {
  imagem = input<ImagemCadastro | null | undefined>(null);
  icone = input<string | null | undefined>(null);
  categoria = input<string | null | undefined>(null);

  /** Imagem nova tenta de novo */
  protected falhou = linkedSignal({ source: () => this.imagem()?.urlMiniatura, computation: () => false });
  protected foto = computed(() => (this.falhou() ? '' : (this.imagem()?.urlMiniatura ?? '')));
  protected desenho = computed(() => {
    const nome = this.icone();
    return nome && NOME_VALIDO.test(nome) && ICONES_DISPONIVEIS.has(nome) ? `url("/itens-icones/${nome}.svg")` : '';
  });
  protected daCategoria = computed(() => getCategoriaIcone(this.categoria() ?? undefined));

  /** A máscara só é pedida quando aparece na tela: a lista de adicionar tem o catálogo inteiro */
  protected visto = signal(typeof IntersectionObserver === 'undefined');

  constructor() {
    const el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    const destruir = inject(DestroyRef);
    afterNextRender(() => {
      if (this.visto()) return;
      const olho = new IntersectionObserver((entradas) => {
        if (!entradas.some((e) => e.isIntersecting)) return;
        this.visto.set(true);
        olho.disconnect();
      });
      olho.observe(el);
      destruir.onDestroy(() => olho.disconnect());
    });
  }
}
