import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Location } from '@angular/common';
import { Router } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { InstalarService } from '@core/services/instalar.service';
import { urlAtual } from './url-atual';
import { VOLTAR_DA_TELA } from './voltar-da-tela';

/** Telas alcançadas pelo menu: não têm para onde voltar. */
const DO_MENU = [
  '/dashboard', '/jogador/fichas', '/jogador/jogos', '/jogador/habilidades',
  '/mestre/jogos', '/mestre/dashboard', '/mestre/npcs', '/mestre/prospeccao-pendentes',
];

/** Instalado não há a barra do navegador: o cabeçalho traz o voltar. */
@Component({
  selector: 'app-voltar-instalado',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonModule],
  template: `
    @if (instalar.instalado() && !daTela() && !doMenu.includes(url())) {
      <p-button
        icon="pi pi-arrow-left"
        ariaLabel="Voltar"
        [text]="true"
        [rounded]="true"
        [style]="{ minHeight: '44px', minWidth: '44px' }"
        (onClick)="voltar()"
      />
    }
  `,
})
export class VoltarInstaladoComponent {
  protected readonly instalar = inject(InstalarService);
  private readonly location = inject(Location);
  private readonly router = inject(Router);
  protected readonly url = urlAtual();
  protected readonly daTela = inject(VOLTAR_DA_TELA);
  protected readonly doMenu = DO_MENU;

  protected voltar(): void {
    // Aberto direto nesta tela não há anterior dentro do app
    if ((history.state?.navigationId ?? 1) > 1) this.location.back();
    else void this.router.navigate(['/']);
  }
}
