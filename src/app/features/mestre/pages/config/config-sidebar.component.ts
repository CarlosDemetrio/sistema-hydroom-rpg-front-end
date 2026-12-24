import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { Router, RouterLink, RouterLinkActive } from '@angular/router';
import { MessageService } from 'primeng/api';
import { BadgeModule } from 'primeng/badge';
import { EMPTY, Observable, catchError, filter, map, merge, switchMap } from 'rxjs';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { CurrentGameService } from '@core/services/current-game.service';

interface ItemConfig {
  rota: string;
  label: string;
  descricao: string;
  icon: string;
  /** Sem pelo menos um item, nenhuma ficha pode ser criada. */
  obrigatorio?: boolean;
  contar: (jogoId: number) => Observable<number>;
}

/** Menu das configurações, em grupos na ordem em que o Mestre preenche, com a contagem de cada tela. */
@Component({
  selector: 'app-config-sidebar',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, RouterLinkActive, BadgeModule],
  template: `
    <nav class="p-2" aria-label="Menu de configurações">
      @for (grupo of grupos; track grupo.nome) {
        <div role="group" [attr.aria-label]="grupo.nome" class="mb-3">
          <div class="px-3 py-2 text-sm font-semibold text-color-secondary" aria-hidden="true">{{ grupo.nome }}</div>
          @for (item of grupo.itens; track item.rota) {
            @let total = contagens()[item.rota];
            @let falta = item.obrigatorio && total === 0;
            <a
              [routerLink]="'/mestre/config/' + item.rota"
              routerLinkActive="item-ativo"
              ariaCurrentWhenActive="page"
              class="item-menu flex align-items-center gap-3 px-3 py-2 border-round text-color no-underline"
            >
              <i [class]="item.icon + ' text-xl flex-shrink-0'" aria-hidden="true"></i>
              <span class="flex-1 min-w-0">
                <span class="block font-semibold">{{ item.label }}</span>
                <span class="descricao block text-sm">{{ falta ? 'Falta para criar fichas' : item.descricao }}</span>
              </span>
              @if (total || falta) {
                <p-badge [value]="'' + total" [severity]="falta ? 'warn' : 'secondary'" />
              }
            </a>
          }
        </div>
      }
    </nav>
  `,
  styles: [`
    .item-menu {
      min-height: 44px;
    }

    .descricao {
      color: var(--p-text-muted-color);
    }

    .item-menu:hover {
      background: var(--app-surface-100);
    }

    .item-ativo,
    .item-ativo:hover {
      background: var(--p-primary-color);
      color: var(--p-primary-contrast-color) !important;
    }

    .item-ativo .descricao {
      color: inherit;
    }
  `]
})
export class ConfigSidebarComponent {
  private readonly api = inject(ConfigApiService);
  private readonly currentGameService = inject(CurrentGameService);
  private readonly router = inject(Router);

  /** Quantidade por tela; sem valor enquanto não chegou ou se a busca falhou. */
  protected readonly contagens = signal<Partial<Record<string, number>>>({});

  protected readonly grupos: { nome: string; itens: ItemConfig[] }[] = [
    {
      nome: 'Base',
      itens: [
        { rota: 'atributos', label: 'Atributos', descricao: 'Força, Agilidade, Vigor etc.', icon: 'pi pi-chart-bar', obrigatorio: true, contar: id => tamanho(this.api.listAtributos(id)) },
        { rota: 'tipos-aptidao', label: 'Tipos de aptidão', descricao: 'Física, Mental etc.', icon: 'pi pi-tags', contar: id => tamanho(this.api.listTiposAptidao(id)) },
        { rota: 'aptidoes', label: 'Aptidões', descricao: 'Perícias e habilidades', icon: 'pi pi-star', obrigatorio: true, contar: id => tamanho(this.api.listAptidoes(id)) },
        { rota: 'bonus', label: 'Bônus', descricao: 'Valores calculados por fórmula', icon: 'pi pi-plus-circle', contar: id => tamanho(this.api.listBonus(id)) },
        { rota: 'membros-corpo', label: 'Membros do corpo', descricao: 'Cabeça, Braços, Pernas etc.', icon: 'pi pi-android', contar: id => tamanho(this.api.listMembrosCorpo(id)) },
      ],
    },
    {
      nome: 'Personagem',
      itens: [
        { rota: 'generos', label: 'Gêneros', descricao: 'Masculino, Feminino etc.', icon: 'pi pi-user', obrigatorio: true, contar: id => tamanho(this.api.listGeneros(id)) },
        { rota: 'indoles', label: 'Índoles', descricao: 'Alinhamentos de personagem', icon: 'pi pi-heart', obrigatorio: true, contar: id => tamanho(this.api.listIndoles(id)) },
        { rota: 'presencas', label: 'Presenças', descricao: 'Como o personagem se impõe', icon: 'pi pi-sparkles', obrigatorio: true, contar: id => tamanho(this.api.listPresencas(id)) },
        { rota: 'classes', label: 'Classes', descricao: 'Guerreiro, Mago etc.', icon: 'pi pi-shield', obrigatorio: true, contar: id => tamanho(this.api.listClasses(id)) },
        { rota: 'racas', label: 'Raças', descricao: 'Humano, Elfo etc.', icon: 'pi pi-users', obrigatorio: true, contar: id => tamanho(this.api.listRacas(id)) },
      ],
    },
    {
      nome: 'Progressão',
      itens: [
        { rota: 'niveis', label: 'Níveis', descricao: 'Progressão de XP', icon: 'pi pi-arrow-up', obrigatorio: true, contar: id => tamanho(this.api.listNiveis(id)) },
        { rota: 'pontos-vantagem', label: 'Pontos de vantagem', descricao: 'Pontos ganhos por nível', icon: 'pi pi-star', contar: id => tamanho(this.api.listPontosVantagem(id)) },
        { rota: 'categorias-vantagem', label: 'Categorias de vantagem', descricao: 'Combate, Magia, Social etc.', icon: 'pi pi-tag', contar: id => tamanho(this.api.listCategoriasVantagem(id)) },
        { rota: 'vantagens', label: 'Vantagens', descricao: 'Vantagens e insólitus', icon: 'pi pi-star-fill', contar: id => tamanho(this.api.listVantagens(id)) },
      ],
    },
    {
      nome: 'Sessão',
      itens: [
        { rota: 'prospeccao', label: 'Prospecção', descricao: 'Sistema de dados', icon: 'pi pi-box', contar: id => tamanho(this.api.listDadosProspeccao(id)) },
        { rota: 'habilidades', label: 'Habilidades', descricao: 'Ataques, técnicas e manobras', icon: 'pi pi-bolt', contar: id => tamanho(this.api.listHabilidades(id)) },
      ],
    },
    {
      nome: 'Equipamentos',
      itens: [
        { rota: 'raridades-item', label: 'Raridades', descricao: 'Comum, Raro, Épico etc.', icon: 'pi pi-star', contar: id => tamanho(this.api.listRaridadesItem(id)) },
        { rota: 'tipos-item', label: 'Tipos de item', descricao: 'Espada, Armadura, Poção etc.', icon: 'pi pi-tag', contar: id => tamanho(this.api.listTiposItem(id)) },
        // Lista paginada: basta o total.
        { rota: 'itens', label: 'Catálogo de itens', descricao: 'Itens disponíveis no jogo', icon: 'pi pi-box', contar: id => this.api.listItens(id, 0, 1).pipe(map(p => p.totalElements)) },
      ],
    },
  ];

  private readonly itens = this.grupos.flatMap(g => g.itens);

  constructor() {
    toObservable(this.currentGameService.currentGameId).pipe(
      switchMap(jogoId => {
        this.contagens.set({});
        return jogoId === null ? EMPTY : merge(...this.itens.map(item => this.contar(item, jogoId)));
      }),
      takeUntilDestroyed(),
    ).subscribe();

    // As telas avisam "salvo" ou "excluído" por toast de sucesso: é a hora de recontar a aberta.
    inject(MessageService).messageObserver.pipe(
      filter(m => [m].flat().some(aviso => aviso.severity === 'success')),
      switchMap(() => {
        const aberta = this.router.url.split(/[?#]/)[0].split('/').pop();
        const item = this.itens.find(i => i.rota === aberta);
        const jogoId = this.currentGameService.currentGameId();
        return item && jogoId !== null ? this.contar(item, jogoId) : EMPTY;
      }),
      takeUntilDestroyed(),
    ).subscribe();
  }

  /** Falha em uma contagem só deixa aquele item sem número. */
  private contar(item: ItemConfig, jogoId: number): Observable<unknown> {
    return item.contar(jogoId).pipe(
      map(total => this.contagens.update(c => ({ ...c, [item.rota]: total }))),
      catchError(() => EMPTY),
    );
  }
}

function tamanho(lista: Observable<unknown[]>): Observable<number> {
  return lista.pipe(map(itens => itens.length));
}
