import { Directive, ElementRef, inject, Input, OnDestroy, OnInit } from '@angular/core';

/**
 * Quem digita a altura em centímetros (172) num campo em metros vê 1,72, e não o teto do campo.
 * Age na captura, antes de o p-inputnumber ler o texto ao sair do campo, no Enter ou no Tab.
 */
@Directive({ selector: 'p-inputnumber[appAlturaEmCm]', standalone: true })
export class AlturaEmCmDirective implements OnInit, OnDestroy {
  // Decorator: o Vitest compila em JIT e não liga input() pelo template
  @Input() appAlturaEmCm: boolean | '' = '';

  private readonly campo = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  private readonly converter = (evento: Event) => {
    if (this.appAlturaEmCm === false) return;
    if (evento.type === 'keydown' && (evento as KeyboardEvent).key !== 'Enter'
      && (evento as KeyboardEvent).key !== 'Tab') return;
    const texto = evento.target as HTMLInputElement;
    // O próprio campo completa as casas enquanto se digita: "172" aparece como "172,00 m"
    const centimetros = texto.value.match(/^([1-9]\d{2})(,00)?(\s*m)?$/)?.[1];
    if (centimetros) texto.value = (Number(centimetros) / 100).toFixed(2).replace('.', ',');
    // "1.72" que chega de uma vez: o campo lê o ponto como milhar e viraria 172 metros
    else texto.value = texto.value.replace(/^\s*(\d)\.(\d{1,2})(\s*m)?\s*$/, '$1,$2');
  };

  ngOnInit() {
    this.campo.addEventListener('blur', this.converter, true);
    this.campo.addEventListener('keydown', this.converter, true);
  }

  ngOnDestroy() {
    this.campo.removeEventListener('blur', this.converter, true);
    this.campo.removeEventListener('keydown', this.converter, true);
  }
}
