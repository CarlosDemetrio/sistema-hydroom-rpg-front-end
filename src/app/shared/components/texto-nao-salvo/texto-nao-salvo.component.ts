import { ChangeDetectionStrategy, Component, Input, inject } from '@angular/core';
import { ButtonModule } from '@openng/optimus-ui/button';
import { ToastService } from '@services/toast.service';

/** O texto que não chegou ao servidor, com o botão de copiar. */
@Component({
  selector: 'app-texto-nao-salvo',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonModule],
  template: `
    <section class="flex flex-column gap-2 mx-auto" style="max-width: 38rem" aria-labelledby="texto-perdido">
      <h2 id="texto-perdido" class="text-xl font-semibold m-0">Este texto não foi salvo</h2>
      <p class="m-0" style="white-space: pre-wrap; overflow-wrap: anywhere">{{ texto }}</p>
      <p-button label="Copiar" icon="pi pi-copy" severity="secondary" [outlined]="true"
        [style]="{ minHeight: '44px' }" [fluid]="true" (onClick)="copiar()" />
    </section>
  `,
})
export class TextoNaoSalvoComponent {
  // Decorator: o Vitest compila em JIT e não liga input() pelo template
  @Input({ required: true }) texto = '';

  private readonly toast = inject(ToastService);

  protected copiar(): void {
    const falhou = () => this.toast.error('Não foi possível copiar. Selecione o texto e copie.');
    // Sem HTTPS o navegador não oferece a área de transferência
    if (!navigator.clipboard) return falhou();
    navigator.clipboard.writeText(this.texto)
      .then(() => this.toast.success('Texto copiado.'), falhou);
  }
}
