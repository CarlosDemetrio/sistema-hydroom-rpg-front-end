import { ChangeDetectionStrategy, Component, computed, input, linkedSignal } from '@angular/core';
import { Avatar } from '@openng/optimus-ui/avatar';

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
      [size]="tamanho()"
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
  `],
})
export class FotoUsuarioComponent {
  readonly nome = input<string | null | undefined>();
  readonly foto = input<string | null | undefined>();
  readonly tamanho = input<'normal' | 'large' | 'xlarge'>('normal');

  /** Volta a `false` quando a foto muda */
  protected readonly falhou = linkedSignal({ source: this.foto, computation: () => false });
  protected readonly imagem = computed(() => (!this.falhou() && this.foto()) || undefined);

  protected readonly iniciais = computed(() =>
    (this.nome() ?? '').split(' ').map(n => n[0]).join('').toUpperCase().substring(0, 2));

  protected readonly cores = computed(() => this.imagem()
    ? { 'background-color': 'transparent' }
    : { 'background-color': 'var(--app-apoio)', color: 'var(--app-texto)' });
}
