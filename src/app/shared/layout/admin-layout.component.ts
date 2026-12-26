import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { filter, map } from 'rxjs';
import { TabsModule } from 'primeng/tabs';
import { ButtonModule } from 'primeng/button';
import { ContextService } from '@core/services/context.service';
import { VoltarDaTelaDirective } from '@shared/components/instalar/voltar-da-tela';
import { HeaderComponent } from '@shared/layout/header.component';

/**
 * AdminLayoutComponent — Layout para área administrativa.
 *
 * Exibe o header padrão da aplicação mais a faixa verde de identificação
 * que deixa claro ao usuário que está no painel de administração.
 */
@Component({
  selector: 'app-admin-layout',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [VoltarDaTelaDirective, RouterLink, RouterOutlet, ButtonModule, TabsModule, HeaderComponent],
  template: `
    <div class="surface-ground" style="min-height: 100dvh">
      <!-- As telas da administração estão nas abas: não há menu para abrir. -->
      <app-header [mostrarMenu]="false"></app-header>

      <div
        class="faixa-admin w-full px-4 py-2 flex align-items-center gap-2"
        role="banner"
        aria-label="Área de administração"
      >
        <i class="pi pi-shield text-sm" aria-hidden="true"></i>
        <span class="text-sm font-semibold">Painel de Administração</span>
        <!-- Única saída no celular, onde não há menu nem botão de início -->
        <p-button
          class="ml-auto flex-shrink-0"
          appVoltarDaTela
          icon="pi pi-arrow-left"
          [label]="contexto.temJogoParaVoltar() ? 'Voltar ao jogo' : 'Ver jogos'"
          [text]="true"
          [style]="{ minHeight: '44px' }"
          (onClick)="contexto.voltarAoJogo()"
        ></p-button>
      </div>

      <p-tabs [value]="telaAberta()">
        <p-tablist>
          @for (tela of telas; track tela.rota) {
            <p-tab [value]="tela.rota" [routerLink]="tela.rota">{{ tela.nome }}</p-tab>
          }
        </p-tablist>
      </p-tabs>

      <main class="p-4">
        <router-outlet></router-outlet>
      </main>
    </div>
  `,
  styles: [`
    /* Faixa verde, como a do topo: tokens do botão de texto, sem repintar o PrimeNG */
    .faixa-admin {
      background: var(--app-faixa);
      color: var(--app-faixa-texto);
      --p-button-text-primary-color: var(--app-faixa-texto);
      --p-button-text-primary-hover-background: rgb(255 255 255 / .1);
      --p-button-text-primary-active-background: rgb(255 255 255 / .16);
      --p-button-primary-focus-ring-color: var(--app-traco);
    }
  `],
})
export class AdminLayoutComponent {
  protected readonly contexto = inject(ContextService);
  private readonly router = inject(Router);

  protected readonly telas = [
    { rota: '/admin/usuarios', nome: 'Usuários' },
    { rota: '/admin/ia', nome: 'Conexões de IA' },
  ];
  protected readonly telaAberta = toSignal(this.router.events.pipe(
    filter((e) => e instanceof NavigationEnd),
    map(() => this.enderecoAtual()),
  ), { initialValue: this.enderecoAtual() });

  private enderecoAtual(): string {
    return this.router.url.split(/[?#]/)[0];
  }
}
