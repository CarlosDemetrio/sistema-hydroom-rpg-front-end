import { ChangeDetectionStrategy, Component, computed, input, linkedSignal } from '@angular/core';
import { Avatar } from 'primeng/avatar';

/**
 * Foto do usuário ou, sem ela (ou se não carregar), as iniciais. O `p-avatar` mostra o texto
 * quando recebe os dois: por isso só um vai para ele.
 */
@Component({
  selector: 'app-foto-usuario',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Avatar],
  template: `
    <p-avatar
      shape="circle"
      [size]="tamanhoDoAvatar()"
      [image]="imagem()"
      [label]="imagem() ? undefined : iniciais()"
      [style]="cores()"
      (onImageError)="falhou.set(true)"
    />
  `,
  styles: [`
    :host {
      display: inline-flex;
    }

    /* Foto de outra proporção não estica */
    :host ::ng-deep img {
      object-fit: cover;
    }
  `],
})
export class FotoUsuarioComponent {
  readonly nome = input<string | null | undefined>();
  readonly foto = input<string | null | undefined>();
  readonly tamanho = input<'normal' | 'large' | 'xlarge' | 'grande'>('normal');

  /** Volta a `false` quando a foto muda */
  protected readonly falhou = linkedSignal({ source: this.foto, computation: () => false });
  protected readonly imagem = computed(() => (!this.falhou() && this.foto()) || undefined);

  protected readonly iniciais = computed(() =>
    (this.nome() ?? '').split(' ').map(n => n[0]).join('').toUpperCase().substring(0, 2));

  /** `grande` é o xlarge do PrimeNG esticado pelo estilo */
  protected readonly tamanhoDoAvatar = computed(() => {
    const tamanho = this.tamanho();
    return tamanho === 'grande' ? 'xlarge' : tamanho;
  });

  protected readonly cores = computed(() => ({
    ...(this.imagem()
      ? { 'background-color': 'transparent' }
      : { 'background-color': 'var(--app-apoio)', color: 'var(--app-texto)' }),
    ...(this.tamanho() === 'grande' && { width: '8rem', height: '8rem', 'font-size': '2.5rem' }),
  }));
}
