import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { HttpErrorResponse } from '@angular/common/http';
import { Router } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { AuthService, UserInfo } from '@services/auth.service';

/** Conta não liberada não pode manter o servidor ligado: sem relógio, e voltar à tela quase nunca consulta. */
const MINIMO_ENTRE_VOLTAS = 5 * 60_000;

/** Espera pela liberação do administrador: é a única tela de uma conta pendente. */
@Component({
  selector: 'app-aguardando',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonModule],
  template: `
    <main
      class="flex flex-column align-items-center justify-content-center text-center gap-3 p-4 surface-ground"
      style="min-height: 100dvh"
    >
      <i class="pi pi-hourglass text-6xl text-color-secondary" aria-hidden="true"></i>
      <h1 class="text-3xl md:text-4xl font-semibold m-0 text-color">Sua conta está aguardando liberação</h1>
      @if (auth.currentUser()?.email; as email) {
        <p class="m-0 text-color" style="overflow-wrap: anywhere; max-width: 100%">
          Você entrou como <strong>{{ email }}</strong>
        </p>
      }
      <p class="text-color-secondary m-0 max-w-30rem">
        O administrador precisa liberar o acesso. Depois, toque em “Verificar de novo”.
      </p>
      <p role="status" class="text-sm text-color-secondary m-0">{{ resposta() }}</p>
      <div class="flex flex-column gap-2 w-full" style="max-width: 20rem">
        <p-button
          label="Verificar de novo"
          icon="pi pi-refresh"
          styleClass="w-full"
          [style]="{ minHeight: '44px' }"
          [loading]="verificando()"
          (onClick)="verificar(true)"
        />
        <p-button
          label="Sair"
          icon="pi pi-sign-out"
          severity="secondary"
          styleClass="w-full"
          [text]="true"
          [style]="{ minHeight: '44px' }"
          (onClick)="sair()"
        />
      </div>
    </main>
  `,
})
export class AguardandoComponent implements OnInit {
  protected readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly verificando = signal(false);
  /** Só o toque recebe resposta escrita; a conferência ao voltar é silenciosa. */
  protected readonly resposta = signal('');

  /** Há uma consulta a caminho */
  private consultando = false;

  private consultadoEm = 0;

  ngOnInit(): void {
    const aoVoltar = () => {
      if (document.visibilityState === 'visible' && Date.now() - this.consultadoEm >= MINIMO_ENTRE_VOLTAS) {
        this.verificar();
      }
    };
    document.addEventListener('visibilitychange', aoVoltar);
    this.destroyRef.onDestroy(() => document.removeEventListener('visibilitychange', aoVoltar));
    this.verificar();
  }

  protected verificar(pedido = false): void {
    if (pedido) {
      this.verificando.set(true);
      this.resposta.set('');
    }
    if (this.consultando) return;
    this.consultando = true;
    this.consultadoEm = Date.now();
    this.auth.getUserInfo().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (usuario) => this.responder(usuario),
      error: (erro: HttpErrorResponse) => {
        const tocou = this.terminar();
        if (erro.status === 401) {
          this.auth.expirarSessao('');
          this.router.navigate(['/login']);
        } else if (tocou) {
          this.resposta.set('Não foi possível conferir agora. Tente de novo.');
        }
      },
    });
  }

  protected sair(): void {
    // A falha já é avisada pelo interceptor, e a pessoa continua aqui
    this.auth.logout().subscribe({
      next: () => this.router.navigate(['/login']),
      error: () => undefined,
    });
  }

  private responder(usuario: UserInfo): void {
    const tocou = this.terminar();
    if (usuario.status === 'PENDENTE') {
      if (tocou) this.resposta.set('Ainda não liberada.');
      return;
    }
    if (usuario.status === 'BANIDO') {
      this.auth.consumirDestino(usuario.id);
      this.router.navigate(['/unauthorized'], { replaceUrl: true });
      return;
    }
    this.router.navigateByUrl(this.auth.consumirDestino(usuario.id) ?? '/dashboard', { replaceUrl: true });
  }

  /** Encerra a consulta e diz se a pessoa estava esperando a resposta. */
  private terminar(): boolean {
    const tocou = this.verificando();
    this.consultando = false;
    this.verificando.set(false);
    return tocou;
  }
}
