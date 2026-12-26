import {
  ChangeDetectorRef, Component, computed, effect, inject, OnDestroy, OnInit, signal,
} from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { CardModule } from 'primeng/card';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { AuthService } from '@services/auth.service';
import { ServidorService } from '@core/services/servidor.service';
import { TextoPreservadoService } from '@core/services/texto-preservado.service';
import { TextoNaoSalvoComponent } from '@shared/components/texto-nao-salvo/texto-nao-salvo.component';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CardModule, ButtonModule, MessageModule, TextoNaoSalvoComponent],
  templateUrl: './login.component.html'
})
export class LoginComponent implements OnInit, OnDestroy {
  private authService = inject(AuthService);
  private router = inject(Router);
  private servidor = inject(ServidorService);
  private preservado = inject(TextoPreservadoService);
  private desenho = inject(ChangeDetectorRef);
  /** O que estava sendo escrito quando a conta caiu */
  protected readonly texto = this.preservado.texto.asReadonly();

  private readonly parametros = inject(ActivatedRoute, { optional: true })?.snapshot.queryParamMap;
  /** O servidor devolve aqui o login que não deu certo, sem dizer o motivo */
  private readonly motivo = this.parametros?.get('error') ?? null;
  /** Acha o erro no log do servidor. Vem do endereço, que qualquer um escreve: só letras e números */
  protected readonly codigo =
    this.parametros?.get('codigo')?.match(/^[A-Za-z0-9]{4,16}$/)?.[0] ?? null;
  protected readonly naoEntrou = this.motivo !== null;
  /** O que o endereço diz só escolhe a frase: nunca vai para a tela */
  protected readonly recusa = this.motivo === 'muitas_tentativas'
    ? 'Muitas tentativas de entrar. Espere um minuto e tente de novo.'
    : 'Não foi possível entrar.';
  /** Vem no endereço (login recusado) ou do 401 no meio do uso */
  protected readonly bloqueada = computed(
    () => this.motivo === 'conta_banida' || !!this.authService.bloqueada?.());

  /** Tocou em Entrar antes de o servidor responder. */
  private pediuEntrar = signal(false);
  protected entrando = computed(() => this.pediuEntrar() && this.servidor.estado() === 'aguardando');
  protected falhou = computed(() => this.servidor.estado() === 'falhou');

  constructor() {
    // O endereço do Google passa pelo servidor: navegar antes de ele responder deixa a tela branca
    effect(() => {
      const estado = this.servidor.estado();
      if (!this.pediuEntrar() || estado === 'aguardando') return;
      // Falhou: esquece o toque, para uma releitura sozinha não levar ao Google depois
      this.pediuEntrar.set(false);
      if (estado === 'pronto') this.authService.login();
    });
  }

  /**
   * Ir ao Google congela a página em vez de fechá-la, e o "voltar" a devolve inteira para quem
   * estiver no aparelho. O desenho é refeito na hora: é ele que fica congelado.
   */
  private readonly esquecer = (evento: PageTransitionEvent) => {
    // O pageshow da primeira carga não devolve nada antigo
    if (evento.type === 'pageshow' && !evento.persisted) return;
    this.preservado.texto.set(null);
    this.desenho.detectChanges();
  };

  ngOnInit() {
    window.addEventListener('pagehide', this.esquecer);
    window.addEventListener('pageshow', this.esquecer);
    this.servidor.acordar();
    // Se já estiver autenticado, redireciona para o dashboard
    if (this.authService.isAuthenticated()) {
      this.router.navigate(['/dashboard']);
    }
  }

  ngOnDestroy() {
    window.removeEventListener('pagehide', this.esquecer);
    window.removeEventListener('pageshow', this.esquecer);
    this.preservado.texto.set(null);
  }

  loginWithGoogle() {
    this.pediuEntrar.set(true);
    if (this.falhou()) this.servidor.acordar();
  }
}
