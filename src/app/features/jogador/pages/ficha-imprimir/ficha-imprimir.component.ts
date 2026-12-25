import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Title } from '@angular/platform-browser';
import { ActivatedRoute, Router } from '@angular/router';
import { ButtonModule } from '@openng/optimus-ui/button';
import { forkJoin, of, switchMap, throwError } from 'rxjs';

import { npcTravado } from '@core/models/ficha.model';
import { CarteiraApiService } from '@core/services/api/carteira-api.service';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { FichaHabilidadeService } from '@core/services/api/ficha-habilidade.service';
import { FichaItemService } from '@core/services/api/ficha-item.service';
import { FichasApiService } from '@core/services/api/fichas-api.service';
import { ProspeccaoApiService } from '@core/services/api/prospeccao.api.service';
import { FichaBusinessService } from '@core/services/business/ficha-business.service';
import { ContextService } from '@core/services/context.service';
import { Parte, PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { EmptyStateComponent } from '@shared/components/empty-state.component';
import { montarFolha, Leituras } from './folha';

/** A ficha em A4, para a impressão do navegador. Só aparece quando tudo chegou. */
@Component({
  selector: 'app-ficha-imprimir',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonModule, EmptyStateComponent],
  template: `
    <nav class="barra" aria-label="Impressão">
      <p-button label="Voltar para a ficha" icon="pi pi-arrow-left" severity="secondary" [outlined]="true" (onClick)="voltar()" />
      @if (!erro()) {
        <p-button [label]="folha() ? 'Imprimir ou salvar em PDF' : 'Carregando a ficha…'" icon="pi pi-print"
          [disabled]="!folha()" (onClick)="imprimir()" />
      }
    </nav>

    @if (erro(); as falha) {
      <div role="alert" class="aviso">
        @if (falha === 'sem-acesso') {
          <app-empty-state icon="pi pi-lock" message="Ficha indisponível"
            description="Esta ficha não existe ou você não tem acesso." />
        } @else {
          <app-empty-state icon="pi pi-exclamation-circle" message="Não foi possível montar a folha"
            description="Confira sua conexão." actionLabel="Tentar novamente" (action)="carregar()" />
        }
      </div>
    }

    @if (folha(); as f) {
      <main class="folha">
        <section data-bloco="identidade">
          <h1>{{ f.nome }}</h1>
          <dl>
            @for (d of f.dados; track d.rotulo) {
              <div>
                <dt>{{ d.rotulo }}</dt>
                <dd>{{ d.valor }}</dd>
              </div>
            }
          </dl>
          @if (f.condicoes) {
            <p class="condicoes">Condições valendo: {{ f.condicoes }}. Os números desta folha já contam com elas.</p>
          }
        </section>

        <section data-bloco="vida">
          <h2>{{ f.essencia === null ? 'Vida' : 'Vida e essência' }}</h2>
          <p class="anotar">Vida: {{ f.vida }} · Atual: ______</p>
          @if (f.essencia !== null) {
            <p class="anotar">Essência: {{ f.essencia }} · Atual: ______</p>
          }
          @if (f.membros.length) {
            <table class="membros">
              <thead>
                <tr><th scope="col">Membro</th><th scope="col" class="n">Total</th><th scope="col" class="lapis">Anotar</th></tr>
              </thead>
              <tbody>
                @for (m of f.membros; track m.membroCorpoConfigId) {
                  <tr><td>{{ m.nome }}</td><td class="n">{{ m.vida }}</td><td></td></tr>
                }
              </tbody>
            </table>
          }
        </section>

        @if (f.atributos.length) {
          <section data-bloco="atributos">
            <h2>Atributos</h2>
            <table class="numeros">
              <thead>
                <tr>
                  <th scope="col">Atributo</th>
                  <th scope="col" class="n">Base</th>
                  <th scope="col" class="n">Nível</th>
                  <th scope="col" class="n">Outros</th>
                  @if (f.comAjuste) {
                    <th scope="col" class="n">Ajuste</th>
                  }
                  @if (f.comCondicao) {
                    <th scope="col" class="n">Cond.</th>
                  }
                  <th scope="col" class="n">Total</th>
                  <th scope="col" class="n">Ímpeto</th>
                </tr>
              </thead>
              <tbody>
                @for (a of f.atributos; track a.atributoConfigId) {
                  <tr>
                    <td>{{ a.atributoNome }} ({{ a.atributoAbreviacao }})</td>
                    <td class="n">{{ a.base }}</td>
                    <td class="n">{{ a.nivel }}</td>
                    <td class="n">{{ a.outros }}</td>
                    @if (f.comAjuste) {
                      <td class="n">{{ a.ajuste }}</td>
                    }
                    @if (f.comCondicao) {
                      <td class="n">{{ a.condicao }}</td>
                    }
                    <td class="n total">{{ a.total }}</td>
                    <td class="n">{{ a.impetoTexto }}</td>
                  </tr>
                }
              </tbody>
            </table>
          </section>
        }

        @if (f.bonus.length) {
          <section data-bloco="bonus">
            <h2>Bônus</h2>
            <table>
              <thead>
                <tr><th scope="col">Bônus</th><th scope="col">Total</th></tr>
              </thead>
              <tbody>
                @for (b of f.bonus; track b.nome) {
                  <tr><td>{{ b.nome }}</td><td>{{ b.conta }}</td></tr>
                }
              </tbody>
            </table>
          </section>
        }

        @if (f.aptidoes.length) {
          <section data-bloco="aptidoes">
            <h2>Aptidões</h2>
            <div class="colunas">
              @for (grupo of f.aptidoes; track grupo.tipo) {
                <table>
                  <thead>
                    <tr><th scope="col">{{ grupo.tipo }}</th><th scope="col" class="n">Total</th></tr>
                  </thead>
                  <tbody>
                    @for (a of grupo.lista; track a.aptidaoConfigId) {
                      <tr><td>{{ a.aptidaoNome }}</td><td class="n">{{ a.total }}</td></tr>
                    }
                  </tbody>
                </table>
              }
            </div>
          </section>
        }

        @if (f.vantagens.length || f.desvantagens.length || f.habilidades.length) {
          <section data-bloco="vantagens">
            @for (lista of [
              { titulo: 'Vantagens', linhas: f.vantagens },
              { titulo: 'Desvantagens', linhas: f.desvantagens }
            ]; track lista.titulo) {
              @if (lista.linhas.length) {
                <h2>{{ lista.titulo }}</h2>
                <table>
                  <thead>
                    <tr><th scope="col">Nome</th><th scope="col" class="n">Nível</th><th scope="col">O que faz</th></tr>
                  </thead>
                  <tbody>
                    @for (v of lista.linhas; track v.id) {
                      <tr>
                        <td class="nome">{{ v.nome }}</td>
                        <td class="n">{{ v.nivel }}</td>
                        <td>
                          @for (linha of v.faz; track $index) {
                            <div class="texto">{{ linha }}</div>
                          }
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
              }
            }
            @if (f.habilidades.length) {
              <h2>Habilidades</h2>
              <table>
                <thead>
                  <tr>
                    <th scope="col">Nome</th>
                    <th scope="col">Dano ou efeito</th>
                    @if (f.comCusto) {
                      <th scope="col" class="n">Essência</th>
                    }
                    <th scope="col">O que faz</th>
                  </tr>
                </thead>
                <tbody>
                  @for (h of f.habilidades; track h.id) {
                    <tr>
                      <td class="nome">{{ h.nome }}</td>
                      <td>{{ h.danoEfeito }}</td>
                      @if (f.comCusto) {
                        <td class="n">{{ h.custoEssencia ?? 0 }}</td>
                      }
                      <td class="texto">{{ h.descricao }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            }
          </section>
        }

        @if (f.prospeccao.length) {
          <section data-bloco="prospeccao">
            <h2>Dados de prospecção</h2>
            <table class="curta">
              <thead>
                <tr><th scope="col">Dado</th><th scope="col" class="n">Quantidade</th></tr>
              </thead>
              <tbody>
                @for (d of f.prospeccao; track d.id) {
                  <tr><td>{{ d.nome }}</td><td class="n">{{ d.quantidade }}</td></tr>
                }
              </tbody>
            </table>
          </section>
        }

        @if (f.itens.length || f.moedas.length) {
          <section data-bloco="itens">
            @if (f.itens.length) {
              <h2>Itens</h2>
              <table>
                <thead>
                  <tr><th scope="col">Item</th><th scope="col" class="n">Qtd.</th><th scope="col">Situação</th></tr>
                </thead>
                <tbody>
                  @for (i of f.itens; track i.id) {
                    <tr><td>{{ i.nome }}</td><td class="n">{{ i.quantidade }}</td><td>{{ i.equipado ? 'equipado' : 'na mochila' }}</td></tr>
                  }
                </tbody>
              </table>
              @if (f.peso) {
                <p>Peso total: {{ f.peso }}</p>
              }
            }
            @if (f.moedas.length) {
              <h2>Dinheiro</h2>
              <table class="curta">
                <thead>
                  <tr><th scope="col">Moeda</th><th scope="col" class="n">Quantidade</th></tr>
                </thead>
                <tbody>
                  @for (m of f.moedas; track m.id) {
                    <tr><td>{{ m.nome }}</td><td class="n">{{ m.quantidade }}</td></tr>
                  }
                </tbody>
              </table>
            }
          </section>
        }
      </main>
    }
  `,
  styles: `
    /* Exceção aos tokens: a folha é preta no branco, na tela e no papel, em qualquer tema. */
    @page {
      size: A4;
      margin: 12mm;
    }

    :host {
      display: block;
      min-height: 100dvh;
      background: #fff;
    }

    /* color-scheme: sem ele o navegador pinta de escuro a margem do papel quando imprime os fundos */
    ::ng-deep html:has(app-ficha-imprimir),
    ::ng-deep html:has(app-ficha-imprimir) body {
      background: #fff;
      color-scheme: light !important; /* o tema põe o esquema no próprio html */
    }

    /* A barra é da tela, não da folha: segue o tema */
    .barra {
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      gap: 8px;
      padding: max(8px, env(safe-area-inset-top)) 8px 8px;
      background: var(--app-cartao);
      color: var(--app-texto);
    }

    .barra ::ng-deep .p-button {
      min-height: 44px;
    }

    .aviso {
      padding: 12px;
      background: var(--app-cartao);
      color: var(--app-texto);
    }

    .folha {
      max-width: 186mm;
      margin: 0 auto;
      padding: 12px;
      color: #000;
      background: #fff;
      font-size: 11pt;
      line-height: 1.35;
      overflow-wrap: break-word;
    }

    .folha h1,
    .folha h2 {
      color: #000;
      line-height: 1.2;
      break-after: avoid;
      break-inside: avoid;
    }

    .folha h1 {
      font-size: 18pt;
      margin-bottom: 6px;
    }

    .folha h2 {
      font-size: 13pt;
      margin: 14px 0 4px;
      border-bottom: 1.5pt solid #000;
    }

    .folha p {
      line-height: 1.35;
    }

    dl {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(38mm, 1fr));
      gap: 4px 12px;
    }

    dl div {
      min-width: 0;
      break-inside: avoid;
    }

    dt {
      font-size: 9pt;
    }

    dd {
      font-weight: 700;
    }

    .condicoes {
      margin-top: 8px;
      padding: 4px 6px;
      border: 1pt solid #000;
      font-weight: 700;
    }

    .anotar {
      font-size: 13pt;
      font-weight: 700;
      margin: 8px 0;
      break-inside: avoid;
    }

    table {
      width: 100%;
      border-collapse: collapse;
    }

    thead {
      display: table-header-group;
    }

    tr {
      break-inside: avoid;
    }

    th,
    td {
      padding: 2px 4px;
      border-bottom: 0.5pt solid #000;
      text-align: left;
      vertical-align: top;
    }

    th {
      font-size: 9pt;
    }

    .n {
      width: 1%;
      text-align: right;
      white-space: nowrap;
    }

    .total,
    .nome {
      font-weight: 700;
    }

    .lapis {
      width: 40%;
    }

    .curta {
      max-width: 80mm;
    }

    .texto {
      white-space: pre-line;
    }

    .colunas {
      columns: 2;
      column-gap: 8mm;
    }

    .colunas table {
      margin-bottom: 8px;
    }

    @media screen and (max-width: 479px) {
      .colunas {
        columns: 1;
      }

      .numeros th,
      .numeros td {
        padding-inline: 2px;
      }
    }

    @media print {
      .barra,
      .aviso {
        display: none;
      }

      :host {
        min-height: 0;
      }

      .folha {
        max-width: none;
        margin: 0;
        padding: 0;
      }

      /* A altura e o corte do app não podem valer no papel, senão some o que passa da primeira folha */
      ::ng-deep html:has(app-ficha-imprimir) body,
      ::ng-deep html:has(app-ficha-imprimir) app-root {
        min-height: 0;
        height: auto;
        overflow: visible;
      }

      ::ng-deep html:has(app-ficha-imprimir) :is(p-toast, app-aviso-acordando, app-aviso-versao, app-passos-instalar) {
        display: none;
      }
    }
  `,
})
export class FichaImprimirComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly api = inject(FichasApiService);
  private readonly configApi = inject(ConfigApiService);
  private readonly habilidadesApi = inject(FichaHabilidadeService);
  private readonly itensApi = inject(FichaItemService);
  private readonly carteiraApi = inject(CarteiraApiService);
  private readonly prospeccaoApi = inject(ProspeccaoApiService);
  private readonly fichas = inject(FichaBusinessService);
  private readonly contexto = inject(ContextService);
  private readonly partes = inject(PartesJogoService);
  private readonly destroyRef = inject(DestroyRef);

  private readonly id = Number(this.route.snapshot.paramMap.get('id'));
  private readonly lidas = signal<Leituras | null>(null);
  protected readonly erro = signal<'sem-acesso' | 'falha' | null>(null);

  protected readonly folha = computed(() => {
    const l = this.lidas();
    if (!l) return null;
    const jogoId = l.ficha.jogoId;
    const jogo = this.contexto.contextOptions().find((o) => o.jogoId === jogoId)?.label;
    return montarFolha(l, jogo, (parte) => this.partes.ligada(parte, jogoId));
  });

  constructor() {
    // O navegador dá ao PDF o nome da página: aqui, o do personagem
    const titulo = inject(Title);
    const doApp = titulo.getTitle();
    effect(() => titulo.setTitle(this.lidas()?.ficha.nome ?? doApp));
    this.destroyRef.onDestroy(() => titulo.setTitle(doApp));
  }

  ngOnInit(): void {
    this.carregar();
  }

  protected carregar(): void {
    this.erro.set(null);
    this.lidas.set(null);
    this.ler()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (lidas) => this.lidas.set(lidas),
        error: (erro: { status?: number }) =>
          this.erro.set(erro.status === 403 || erro.status === 404 ? 'sem-acesso' : 'falha'),
      });
  }

  /** A ficha primeiro: quem não é dono nem Mestre não pede mais nada */
  private ler() {
    const id = this.id;
    return this.api.getFicha(id).pipe(
      switchMap((ficha) => {
        if (npcTravado(ficha) || !this.fichas.canEdit(ficha)) return throwError(() => ({ status: 403 }));
        const jogoId = ficha.jogoId;
        const ligada = (parte: Parte) => this.partes.ligada(parte, jogoId);
        // As regras antes: parte desligada nem se pede
        return this.partes.carregar(jogoId).pipe(
          switchMap(() =>
            forkJoin({
              ficha: of(ficha),
              resumo: this.api.getFichaResumo(id),
              aparencia: this.api.getAparencia(id),
              atributos: this.api.getAtributos(id),
              aptidoes: ligada('APTIDOES') ? this.api.getAptidoes(id) : of([]),
              tipos: ligada('APTIDOES') ? this.configApi.listAptidoes(jogoId) : of([]),
              estado: this.api.getEstadoCombate(id),
              vantagens: this.api.listVantagens(id),
              configs: this.configApi.listVantagens(jogoId),
              habilidades: ligada('HABILIDADES') ? this.habilidadesApi.listar(id) : of([]),
              inventario: this.itensApi.listarInventario(id),
              carteira: this.carteiraApi.obter(id),
              prospeccao: ligada('PROSPECCAO') ? this.prospeccaoApi.listarSaldo(id) : of([]),
            }),
          ),
        );
      }),
    );
  }

  protected imprimir(): void {
    window.print();
  }

  protected voltar(): void {
    this.router.navigate([this.contexto.ehMestreAtivo() ? '/mestre' : '/jogador', 'fichas', this.id]);
  }
}
