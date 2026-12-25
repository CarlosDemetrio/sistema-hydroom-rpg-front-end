import { Component, computed, effect, inject, OnDestroy, OnInit, signal } from '@angular/core';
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
  /** O que estava sendo escrito quando a conta caiu */
  protected readonly texto = this.preservado.texto.asReadonly();

  /** O servidor devolve aqui o login que não deu certo, sem dizer o motivo */
  private readonly motivo =
    inject(ActivatedRoute, { optional: true })?.snapshot.queryParamMap.get('error') ?? null;
  protected readonly naoEntrou = this.motivo !== null;
  /** Vem no endereço (login recusado) ou do 401 no meio do uso */
  protected readonly bloqueada = computed(
    () => this.motivo === 'conta_banida' || !!this.authService.bloqueada?.());

  /** Tocou em Entrar antes de o servidor responder. */
  private pediuEntrar = signal(false);
  protected entrando = computed(() => this.pediuEntrar() && this.servidor.estado() === 'aguardando');
  protected falhou = computed(() => this.servidor.estado() === 'falhou');

  constructor() {
    // O endereço do Google passa pelo servidor: navegar antes de ele acordar deixa a tela branca
    effect(() => {
      const estado = this.servidor.estado();
      if (!this.pediuEntrar() || estado === 'aguardando') return;
      // Falhou: esquece o toque, para uma releitura sozinha não levar ao Google depois
      this.pediuEntrar.set(false);
      if (estado === 'pronto') this.authService.login();
    });
  }

  ngOnInit() {
    this.servidor.acordar();
    // Se já estiver autenticado, redireciona para o dashboard
    if (this.authService.isAuthenticated()) {
      this.router.navigate(['/dashboard']);
    }
  }

  ngOnDestroy() {
    this.preservado.texto.set(null);
  }

  loginWithGoogle() {
    this.pediuEntrar.set(true);
    if (this.falhou()) this.servidor.acordar();
  }
}
