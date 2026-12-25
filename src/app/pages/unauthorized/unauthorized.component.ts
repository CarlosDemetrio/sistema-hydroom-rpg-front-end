import { Component, computed, inject, ChangeDetectionStrategy } from '@angular/core';
import { Router } from '@angular/router';
import { ButtonModule } from '@openng/optimus-ui/button';
import { CardModule } from '@openng/optimus-ui/card';
import { AuthService } from '@services/auth.service';

@Component({
  selector: 'app-unauthorized',
  standalone: true,
  imports: [ButtonModule, CardModule],
  changeDetection: ChangeDetectionStrategy.Eager,
  templateUrl: './unauthorized.component.html'
})
export class UnauthorizedComponent {
  private router = inject(Router);
  private auth = inject(AuthService);

  protected readonly alvoDeToque = { minHeight: '44px' };

  /** Conta banida não abre nenhuma tela: só resta sair. */
  protected readonly banido = computed(() => this.auth.currentUser()?.status === 'BANIDO');

  goHome() {
    this.router.navigate(['/dashboard']);
  }

  sair() {
    this.auth.logout().subscribe(() => this.router.navigate(['/login']));
  }

  goBack() {
    window.history.back();
  }
}
