import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { HttpContext } from '@angular/common/http';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { Router, RouterLink, RouterLinkActive } from '@angular/router';
import { MessageService } from 'primeng/api';
import { BadgeModule } from 'primeng/badge';
import { EMPTY, Observable, catchError, filter, map, merge, switchMap } from 'rxjs';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { IaApiService } from '@core/services/api/ia-api.service';
import { CurrentGameService } from '@core/services/current-game.service';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import type { Parte } from '@core/services/regras/partes.catalogo';
import { SKIP_ERROR_INTERCEPTOR } from '@core/tokens/skip-error.token';

/** São 19 buscas de apoio de uma vez: se falharem, não viram 19 avisos de erro na tela. */
const semAviso = new HttpContext().set(SKIP_ERROR_INTERCEPTOR, true);

interface ItemConfig {
  rota: string;
  /** Endereço inteiro, para a tela que mora fora das configurações. */
  endereco?: string;
  label: string;
  descricao: string;
  icon: string;
  /** Sem pelo menos um item, nenhuma ficha pode ser criada. */
  obrigatorio?: boolean;
  /** Some do menu quando o Mestre desliga a parte. */
  parte?: Parte;
  /** Só com as conexões de IA ligadas. */
  ia?: boolean;
  contar?: (jogoId: number) => Observable<number>;
}

/** Menu das configurações, em grupos na ordem em que o Mestre preenche, com a contagem de cada tela. */
@Component({
  selector: 'app-config-sidebar',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, RouterLinkActive, BadgeModule],
  template: `
    <nav class="p-2" aria-label="Menu de configurações">
      @for (grupo of visiveis(); track grupo.nome) {
        <div role="group" [attr.aria-label]="grupo.nome" class="mb-3">
          <div class="px-3 py-2 text-sm font-semibold text-color-secondary" aria-hidden="true">{{ grupo.nome }}</div>
          @for (item of grupo.itens; track item.rota) {
            @let total = contagens()[item.rota];
            @let falta = item.obrigatorio && total === 0;
            <a
              [routerLink]="item.endereco ?? '/mestre/config/' + item.rota"
              routerLinkActive="item-ativo"
              ariaCurrentWhenActive="page"
              class="item-menu flex align-items-center gap-3 px-3 py-2 border-round text-color no-underline"
            >
              <i [class]="item.icon + ' text-xl flex-shrink-0'" aria-hidden="true"></i>
              <span class="flex-1 min-w-0">
                <span class="block font-semibold">{{ item.label }}</span>
                <span class="descricao block text-sm text-color-secondary">{{ falta ? 'Falta para criar fichas' : item.descricao }}</span>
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

    .item-menu:hover {
      background: var(--app-surface-100);
    }

    .item-ativo,
    .item-ativo:hover {
      background: var(--app-apoio);
      color: var(--app-texto) !important;
      font-weight: 600;
    }

    .item-ativo .descricao {
      color: inherit !important;
    }
  `]
})
export class ConfigSidebarComponent {
  private readonly api = inject(ConfigApiService);
  private readonly currentGameService = inject(CurrentGameService);
  private readonly router = inject(Router);
  private readonly partes = inject(PartesJogoService);
  private readonly ia = inject(IaApiService);

  /** Quantidade por tela; sem valor enquanto não chegou ou se a busca falhou. */
  protected readonly contagens = signal<Partial<Record<string, number>>>({});

  protected readonly grupos: { nome: string; itens: ItemConfig[] }[] = [
    {
      nome: 'Base',
      itens: [
        { rota: 'regras', label: 'Regras do jogo', descricao: 'O que vale neste jogo', icon: 'pi pi-sliders-h' },
        { rota: 'atributos', label: 'Atributos', descricao: 'Força, Agilidade, Vigor etc.', icon: 'pi pi-chart-bar', obrigatorio: true, contar: id => tamanho(this.api.listAtributos(id, undefined, semAviso)) },
        { rota: 'tipos-aptidao', parte: 'APTIDOES', label: 'Tipos de aptidão', descricao: 'Física, Mental etc.', icon: 'pi pi-tags', contar: id => tamanho(this.api.listTiposAptidao(id, semAviso)) },
        { rota: 'aptidoes', parte: 'APTIDOES', label: 'Aptidões', descricao: 'Perícias e habilidades', icon: 'pi pi-star', obrigatorio: true, contar: id => tamanho(this.api.listAptidoes(id, undefined, semAviso)) },
        { rota: 'bonus', label: 'Bônus', descricao: 'Valores calculados por fórmula', icon: 'pi pi-plus-circle', contar: id => tamanho(this.api.listBonus(id, undefined, semAviso)) },
        { rota: 'membros-corpo', parte: 'DANO_MEMBRO', label: 'Membros do corpo', descricao: 'Cabeça, Braços, Pernas etc.', icon: 'pi pi-android', contar: id => tamanho(this.api.listMembrosCorpo(id, undefined, semAviso)) },
      ],
    },
    {
      nome: 'Personagem',
      itens: [
        { rota: 'generos', label: 'Gêneros', descricao: 'Masculino, Feminino etc.', icon: 'pi pi-user', obrigatorio: true, contar: id => tamanho(this.api.listGeneros(id, undefined, semAviso)) },
        { rota: 'indoles', label: 'Índoles', descricao: 'Alinhamentos de personagem', icon: 'pi pi-heart', obrigatorio: true, contar: id => tamanho(this.api.listIndoles(id, undefined, semAviso)) },
        { rota: 'presencas', label: 'Presenças', descricao: 'Como o personagem se impõe', icon: 'pi pi-sparkles', obrigatorio: true, contar: id => tamanho(this.api.listPresencas(id, undefined, semAviso)) },
        { rota: 'classes', label: 'Classes', descricao: 'Guerreiro, Mago etc.', icon: 'pi pi-shield', obrigatorio: true, contar: id => tamanho(this.api.listClasses(id, undefined, semAviso)) },
        { rota: 'racas', label: 'Raças', descricao: 'Humano, Elfo etc.', icon: 'pi pi-users', obrigatorio: true, contar: id => tamanho(this.api.listRacas(id, undefined, semAviso)) },
      ],
    },
    {
      nome: 'Progressão',
      itens: [
        { rota: 'niveis', label: 'Níveis', descricao: 'Progressão de XP', icon: 'pi pi-arrow-up', obrigatorio: true, contar: id => tamanho(this.api.listNiveis(id, semAviso)) },
        { rota: 'npc-dificuldades', label: 'Dificuldades de NPC', descricao: 'Modelos de atributos para NPC', icon: 'pi pi-gauge', contar: id => tamanho(this.api.listNpcDificuldades(id, semAviso)) },
        { rota: 'pontos-vantagem', label: 'Pontos de vantagem', descricao: 'Pontos ganhos por nível', icon: 'pi pi-star', contar: id => tamanho(this.api.listPontosVantagem(id, semAviso)) },
        { rota: 'categorias-vantagem', label: 'Categorias de vantagem', descricao: 'Combate, Magia, Social etc.', icon: 'pi pi-tag', contar: id => tamanho(this.api.listCategoriasVantagem(id, semAviso)) },
        { rota: 'vantagens', label: 'Vantagens', descricao: 'Vantagens e insólitus', icon: 'pi pi-star-fill', contar: id => tamanho(this.api.listVantagens(id, undefined, semAviso)) },
      ],
    },
    {
      nome: 'Sessão',
      itens: [
        { rota: 'prospeccao', parte: 'PROSPECCAO', label: 'Prospecção', descricao: 'Sistema de dados', icon: 'pi pi-box', contar: id => tamanho(this.api.listDadosProspeccao(id, semAviso)) },
        { rota: 'habilidades', parte: 'HABILIDADES', label: 'Habilidades', descricao: 'Ataques, técnicas e manobras', icon: 'pi pi-bolt', contar: id => tamanho(this.api.listHabilidades(id, semAviso)) },
        { rota: 'condicoes', parte: 'CONDICOES', label: 'Condições', descricao: 'Caído, envenenado etc.', icon: 'pi pi-exclamation-circle', contar: id => tamanho(this.api.listCondicoes(id, semAviso)) },
      ],
    },
    {
      nome: 'Equipamentos',
      itens: [
        { rota: 'moedas', label: 'Moedas', descricao: 'O dinheiro do jogo', icon: 'pi pi-wallet', contar: id => tamanho(this.api.listMoedas(id, semAviso)) },
        { rota: 'raridades-item', label: 'Raridades', descricao: 'Comum, Raro, Épico etc.', icon: 'pi pi-star', contar: id => tamanho(this.api.listRaridadesItem(id, semAviso)) },
        { rota: 'tipos-item', label: 'Tipos de item', descricao: 'Espada, Armadura, Poção etc.', icon: 'pi pi-tag', contar: id => tamanho(this.api.listTiposItem(id, semAviso)) },
        // Lista paginada: basta o total.
        { rota: 'itens', label: 'Catálogo de itens', descricao: 'Itens disponíveis no jogo', icon: 'pi pi-box', contar: id => this.api.listItens(id, 0, 1, undefined, undefined, undefined, semAviso).pipe(map(p => p.totalElements)) },
      ],
    },
    {
      nome: 'Inteligência artificial',
      itens: [
        { rota: 'propostas-ia', endereco: '/ia/propostas', ia: true, label: 'Propostas da IA', descricao: 'Conferir, aplicar e desfazer', icon: 'pi pi-sparkles' },
      ],
    },
  ];

  private readonly itens = this.grupos.flatMap(g => g.itens);

  protected readonly visiveis = computed(() => this.grupos
    .map(g => ({ ...g, itens: g.itens.filter(i => (!i.parte || this.partes.ligada(i.parte)) && (!i.ia || this.ia.ligada())) }))
    .filter(g => g.itens.length));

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
    if (!item.contar) return EMPTY;
    return item.contar(jogoId).pipe(
      map(total => this.contagens.update(c => ({ ...c, [item.rota]: total }))),
      catchError(() => EMPTY),
    );
  }
}

function tamanho(lista: Observable<unknown[]>): Observable<number> {
  return lista.pipe(map(itens => itens.length));
}
