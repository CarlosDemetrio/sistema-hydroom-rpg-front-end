import { ChangeDetectionStrategy, Component, computed, effect, inject, untracked } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { BadgeModule } from 'primeng/badge';
import { IconeDadoComponent } from '@shared/components/dado/icone-dado.component';
import { AuthService } from '@services/auth.service';
import { ContextService } from '@core/services/context.service';
import { CurrentGameService } from '@core/services/current-game.service';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import type { Parte } from '@core/services/regras/partes.catalogo';
import { InstalarService } from '@core/services/instalar.service';
import { ParticipanteBusinessService } from '@core/services/business/participante-business.service';
import { AdminApiService } from '@core/services/api/admin-api.service';
import { MuralNovosService, avisosNovos } from '@core/services/business/mural-novos.service';

interface ItemMenu {
  label: string;
  /** Classe do PrimeIcons; sem ela, `dado` */
  icon?: string;
  dado?: boolean;
  rota: string;
  /** Destaca só no endereço exato (há outro item que começa igual). */
  exata?: boolean;
  /** Some do menu quando o Mestre desliga a parte. */
  parte?: Parte;
  pendentes?: number;
  /** Como o leitor de tela diz o número. */
  rotuloPendentes?: string;
}

/** Menu do sistema. Um só, definido pelo papel no jogo atual. */
@Component({
  selector: 'app-sidebar',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, RouterLinkActive, BadgeModule, IconeDadoComponent],
  template: `
    <nav class="flex flex-column gap-1 p-2 w-full" aria-label="Menu principal">
      @for (item of itens(); track item.rota) {
        <a
          [routerLink]="item.rota"
          routerLinkActive="item-ativo"
          ariaCurrentWhenActive="page"
          [routerLinkActiveOptions]="{ exact: !!item.exata }"
          class="item-menu flex align-items-center gap-3 px-3 py-2 border-round text-color no-underline"
        >
          @if (item.dado) {
            <app-icone-dado />
          } @else {
            <i [class]="item.icon + ' text-xl'" aria-hidden="true"></i>
          }
          <span class="rotulo font-medium flex-1">{{ item.label }}</span>
          @if (item.pendentes) {
            <p-badge
              [value]="item.pendentes"
              severity="warn"
              [attr.aria-label]="item.rotuloPendentes ?? (item.pendentes === 1 ? '1 pedido pendente' : item.pendentes + ' pedidos pendentes')"
            />
          }
        </a>
      }
      @if (instalar.modo()) {
        <button
          type="button"
          class="item-menu flex align-items-center gap-3 px-3 py-2 border-round text-color border-none bg-transparent cursor-pointer text-left"
          (click)="instalar.instalar()"
        >
          <i class="pi pi-download text-xl" aria-hidden="true"></i>
          <span class="rotulo font-medium flex-1">Instalar no celular</span>
        </button>
      }
    </nav>
    <details class="sobre px-4 pb-3">
      <summary>Sobre</summary>
      <p>
        Ícones: <a href="https://game-icons.net" target="_blank" rel="noopener">game-icons.net</a>
        (Lorc, Delapouite e colaboradores),
        <a href="https://creativecommons.org/licenses/by/3.0/" target="_blank" rel="noopener">CC BY 3.0</a>.
      </p>
    </details>
  `,
  styles: [`
    .sobre { color: var(--app-apagado); font-size: 14px; }
    .sobre summary { min-height: 44px; line-height: 44px; cursor: pointer; }
    .sobre a { color: inherit; }

    button.item-menu { font: inherit; }

    .item-menu {
      min-height: 44px;
    }

    .item-menu:hover {
      background: var(--app-surface-100);
    }

    .item-ativo,
    .item-ativo:hover {
      background: var(--app-apoio);
      color: var(--app-texto) !important;
      font-weight: 600;
    }
  `],
})
export class SidebarComponent {
  protected readonly instalar = inject(InstalarService);
  private readonly auth = inject(AuthService);
  private readonly contexto = inject(ContextService);
  private readonly currentGameService = inject(CurrentGameService);
  private readonly participanteService = inject(ParticipanteBusinessService);
  private readonly partes = inject(PartesJogoService);
  private readonly mural = inject(MuralNovosService);

  private readonly adminApi = inject(AdminApiService);

  protected readonly itens = computed<ItemMenu[]>(() => {
    const itens = (this.contexto.ehMestreAtivo() ? this.itensMestre() : this.itensJogador())
      .filter((item) => !item.parte || this.partes.ligada(item.parte));
    const administracao: ItemMenu[] = this.auth.currentUser()?.tipoUsuario === 'ADMIN'
      ? [{
        label: 'Administração',
        icon: 'pi pi-shield',
        rota: '/admin/usuarios',
        pendentes: this.adminApi.totalPendentes(),
      }]
      : [];
    // Por último, nos dois papéis e sem jogo
    const dados: ItemMenu[] = this.partes.ligada('ROLAR_DADOS')
      ? [{ label: 'Dados', dado: true, rota: '/dados' }]
      : [];
    return [...itens, ...administracao, ...dados];
  });

  constructor() {
    // Troca de jogo: o menu e as telas passam a valer as regras dele.
    effect(() => {
      const jogoId = this.currentGameService.currentGameId();
      if (jogoId !== null) untracked(() => this.partes.reler(jogoId));
    });

    // A contagem chega depois; o menu não espera por ela nem some se ela falhar.
    effect(() => {
      const jogoId = this.currentGameService.currentGameId();
      if (jogoId === null) return;
      const mestre = this.contexto.ehMestreAtivo();
      untracked(() => {
        if (mestre) this.participanteService.carregarPendentes(jogoId).subscribe({ error: () => undefined });
        // Só quem lê tem avisos novos
        else this.mural.carregar(jogoId);
      });
    });
  }

  private itensMestre(): ItemMenu[] {
    const jogoId = this.currentGameService.currentGameId();
    const doJogo: ItemMenu[] = jogoId === null ? [] : [
      { label: 'Painel', icon: 'pi pi-chart-bar', rota: '/mestre/dashboard' },
      {
        label: 'Jogo e participantes',
        icon: 'pi pi-users',
        rota: `/mestre/jogos/${jogoId}`,
        pendentes: this.participanteService.totalPendentes(jogoId),
      },
      { label: 'NPCs', icon: 'pi pi-id-card', rota: '/mestre/npcs' },
      { label: 'Buscar anotações', icon: 'pi pi-search', rota: '/mestre/anotacoes' },
      { label: 'Mural do grupo', icon: 'pi pi-megaphone', rota: '/mestre/mural' },
      { label: 'Influência', icon: 'pi pi-globe', rota: '/mestre/influencia', parte: 'INFLUENCIA' },
      { label: 'Conflitos', icon: 'pi pi-bolt', rota: '/mestre/conflitos', parte: 'CONFLITO' },
      // Fica no menu até o Painel ganhar o bloco de prospecções.
      { label: 'Prospecções pendentes', icon: 'pi pi-clock', rota: '/mestre/prospeccao-pendentes', parte: 'PROSPECCAO' },
      { label: 'Configurações', icon: 'pi pi-cog', rota: '/mestre/config' },
    ];
    return [...doJogo, { label: 'Meus jogos', icon: 'pi pi-book', rota: '/mestre/jogos', exata: true }];
  }

  private itensJogador(): ItemMenu[] {
    const jogoId = this.currentGameService.currentGameId();
    const novos = jogoId === null ? 0 : this.mural.novos(jogoId);
    return [
      { label: 'Minhas fichas', icon: 'pi pi-id-card', rota: '/jogador/fichas' },
      ...(jogoId === null ? [] : [{
        label: 'Mural do grupo',
        icon: 'pi pi-megaphone',
        rota: '/jogador/mural',
        pendentes: novos,
        rotuloPendentes: avisosNovos(novos),
      }]),
      { label: 'Jogos', icon: 'pi pi-search', rota: '/jogador/jogos' },
    ];
  }
}
