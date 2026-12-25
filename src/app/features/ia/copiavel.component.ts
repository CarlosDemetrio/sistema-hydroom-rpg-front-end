import { ChangeDetectionStrategy, Component, Input, OnDestroy, inject, signal } from '@angular/core';
import { ButtonModule } from 'primeng/button';
import { ToastService } from '@services/toast.service';

/** Um texto para levar a outro lugar, inteiro à vista, com o botão de copiar. */
@Component({
  selector: 'app-copiavel',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonModule],
  template: `
    <div class="flex flex-column md:flex-row md:align-items-center gap-2">
      <code class="flex-1 min-w-0 p-2 border-1 surface-border border-round text-base"
        style="white-space: pre-wrap; overflow-wrap: anywhere">{{ texto }}</code>
      <p-button class="flex-shrink-0" [label]="copiado() ? 'Copiado' : 'Copiar'" [icon]="copiado() ? 'pi pi-check' : 'pi pi-copy'"
        severity="secondary" [outlined]="true" [fluid]="true" [style]="{ minHeight: '44px' }"
        [ariaLabel]="(copiado() ? 'Copiado: ' : 'Copiar ') + rotulo" (onClick)="copiar()" />
    </div>
  `,
})
export class CopiavelComponent implements OnDestroy {
  // Decorator: o Vitest compila em JIT e não liga input() pelo template
  @Input({ required: true }) texto = '';
  @Input() rotulo = 'texto';

  private readonly toast = inject(ToastService);
  protected readonly copiado = signal(false);
  private volta?: ReturnType<typeof setTimeout>;

  protected copiar(): void {
    const falhou = () => this.toast.error('Não foi possível copiar. Selecione o texto e copie.');
    // Sem HTTPS o navegador não oferece a área de transferência
    if (!navigator.clipboard) return falhou();
    navigator.clipboard.writeText(this.texto).then(() => {
      this.copiado.set(true);
      clearTimeout(this.volta);
      this.volta = setTimeout(() => this.copiado.set(false), 2500);
    }, falhou);
  }

  ngOnDestroy(): void {
    clearTimeout(this.volta);
  }
}
