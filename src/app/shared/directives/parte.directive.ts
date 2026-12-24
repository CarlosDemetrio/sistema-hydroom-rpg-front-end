import { Directive, TemplateRef, ViewContainerRef, effect, inject, input, untracked } from '@angular/core';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import type { Parte } from '@core/services/regras/partes.catalogo';

/** `*appParte="'PROSPECCAO'"` ou `*appParte="'ESSENCIA'; jogoId: id"`: desligada não renderiza. */
@Directive({ selector: '[appParte]' })
export class ParteDirective {
  private readonly partes = inject(PartesJogoService);
  private readonly molde = inject(TemplateRef);
  private readonly lugar = inject(ViewContainerRef);

  readonly appParte = input.required<Parte>();
  readonly appParteJogoId = input<number | null>();

  constructor() {
    effect(() => {
      const ligada = this.partes.ligada(this.appParte(), this.appParteJogoId());
      untracked(() => {
        if (!ligada) this.lugar.clear();
        else if (!this.lugar.length) this.lugar.createEmbeddedView(this.molde);
      });
    });
  }
}
