import { Injectable, inject, signal } from '@angular/core';
import { ToastService, avisoCobreATela } from '@services/toast.service';

/**
 * O "Não foi salvo" de quem está numa janela. No celular o toast cairia em cima do campo em edição:
 * ali ele sai dentro da própria janela, em `app-aviso-nao-salvo`.
 */
@Injectable({ providedIn: 'root' })
export class AvisoNaoSalvoService {
  private readonly toast = inject(ToastService);
  private janelas = 0;
  private readonly atual = signal('');
  readonly texto = this.atual.asReadonly();

  /** Devolve como fechar */
  abrirJanela(): () => void {
    this.janelas++;
    return () => {
      if (--this.janelas === 0) this.limpar();
    };
  }

  avisar(texto: string): void {
    if (this.janelas > 0 && avisoCobreATela()) this.atual.set(texto);
    else this.toast.warning(texto, 'Não foi salvo');
  }

  limpar(): void {
    this.atual.set('');
  }
}
