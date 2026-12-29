import { DOCUMENT } from '@angular/common';
import { Component, computed, DestroyRef, effect, inject, untracked } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { ignorarRolagemParada } from '@shared/rolagem-parada';
import { manterDentroDaTela } from '@shared/dentro-da-tela';
import { selecionarNumeroAoFocar } from '@shared/selecionar-numero';
import { ToastModule } from 'primeng/toast';
import { AuthService } from '@services/auth.service';
import { TempoRealService } from '@core/services/tempo-real/tempo-real.service';
import { PreferenciasDaContaService } from '@core/services/preferencias-da-conta.service';
import { InstalarService } from '@core/services/instalar.service';
import { PassosInstalarComponent } from '@shared/components/instalar/passos-instalar.component';
import { AvisoVersaoComponent } from '@shared/components/versao-nova/aviso-versao.component';
import { ThemeService } from '@services/theme.service';
import { AvisoAcordandoComponent } from '@shared/components/aviso-acordando/aviso-acordando.component';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, ToastModule, AvisoAcordandoComponent, AvisoVersaoComponent, PassosInstalarComponent],
  templateUrl: './app.html',
  styleUrl: './app.css'
})
export class App {
  protected readonly instalar = inject(InstalarService);

  constructor() {
    // O serviço aplica o tema salvo ao nascer; sem isto, telas sem o botão de tema
    // (configurações, login) abriam sempre no escuro.
    inject(ThemeService);
    inject(PreferenciasDaContaService);
    ignorarRolagemParada();
    manterDentroDaTela();
    inject(DestroyRef).onDestroy(selecionarNumeroAoFocar(inject(DOCUMENT)));
    this.ligarTempoReal();
  }

  /** Canal só com a conta ativa; sair, sessão caída ou conta pendente fecham. */
  private ligarTempoReal(): void {
    const auth = inject(AuthService);
    const canal = inject(TempoRealService);
    const quem = computed(() => {
      const usuario = auth.currentUser();
      return usuario && (usuario.status ?? 'ATIVO') === 'ATIVO' ? (usuario.id ?? usuario.email) : null;
    });
    // Aprovado, banido ou removido: os papéis de quem usa mudam
    canal.doJogo('participantes').subscribe(() => auth.getUserInfo().subscribe({ error: () => {} }));
    effect(() => {
      const id = quem();
      untracked(() => {
        canal.desligar();
        if (id !== null) canal.ligar();
      });
    });
  }
}
