import { ChangeDetectionStrategy, Component, inject, viewChild } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { CurrentGameService } from '@core/services/current-game.service';
import { TextoPreservadoService } from '@core/services/texto-preservado.service';
import { AuthService } from '@services/auth.service';
import { PageHeaderComponent } from '@shared/components/page-header/page-header.component';
import { MuralComponent } from '@shared/components/mural/mural.component';

/** Mural do jogo atual. O Mestre escreve em `mestre/mural`; `jogador/mural` só lê. */
@Component({
  selector: 'app-mural-pagina',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PageHeaderComponent, MuralComponent],
  template: `
    <div class="p-3 md:p-5" style="max-width: 1280px">
      <app-page-header class="block -mx-3 -mt-3 md:-mx-5 md:-mt-5 mb-3"
        title="Mural do grupo" subtitle="Todos da mesa leem" ajuda="mural.tela" />
      @if (jogoId(); as id) {
        <app-mural [jogoId]="id" [podeEscrever]="podeEscrever" />
      }
    </div>
  `,
})
export class MuralPaginaComponent {
  private readonly auth = inject(AuthService);
  private readonly preservado = inject(TextoPreservadoService);
  private readonly mural = viewChild(MuralComponent);
  protected readonly jogoId = inject(CurrentGameService).currentGameId;
  protected readonly podeEscrever = !!inject(ActivatedRoute).snapshot.data['podeEscrever'];

  /** Guarda da rota */
  podeSair(): boolean | Promise<boolean> {
    // Sem ninguém logado não há a quem perguntar: o texto vai para a tela de entrada
    if (!this.auth.currentUser() && !this.auth.saiu?.()) {
      const texto = this.mural()?.textoNaoSalvo();
      if (texto) this.preservado.texto.set(texto);
      return true;
    }
    return this.mural()?.podeSair() ?? true;
  }
}
