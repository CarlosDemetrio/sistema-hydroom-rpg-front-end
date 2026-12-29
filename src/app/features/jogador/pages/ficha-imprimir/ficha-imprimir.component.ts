import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal, ViewEncapsulation } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { DrawerModule } from 'primeng/drawer';
import { ToggleSwitchModule } from 'primeng/toggleswitch';
import { catchError, forkJoin, map, of, switchMap, throwError } from 'rxjs';

import { ehCompanheiro, npcTravado } from '@core/models/ficha.model';
import { CarteiraApiService } from '@core/services/api/carteira-api.service';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { FichaHabilidadeService } from '@core/services/api/ficha-habilidade.service';
import { FichaItemService } from '@core/services/api/ficha-item.service';
import { FichasApiService } from '@core/services/api/fichas-api.service';
import { ProspeccaoApiService } from '@core/services/api/prospeccao.api.service';
import { FichaBusinessService } from '@core/services/business/ficha-business.service';
import { ContextService } from '@core/services/context.service';
import { Parte, PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { BarraAcoesComponent } from '@shared/components/barra-acoes/barra-acoes.component';
import { EmptyStateComponent } from '@shared/components/empty-state.component';
import { BeiraComponent } from '@shared/components/tema/beira.component';
import { desenhos } from '@shared/components/tema/desenhos';
import { TracoTituloComponent } from '@shared/components/tema/traco-titulo.component';
import { MarkdownPipe } from '@shared/pipes/markdown.pipe';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';
import { CompletaAptidoesComponent, CompletaAtributosComponent, CompletaBonusComponent, CompletaVidaComponent, letraDoEmblema } from './completa.component';
import { ESTILO_DA_COMPLETA } from './completa.estilo';
import { EscolhaDoModeloComponent } from './escolha-do-modelo.component';
import { completar } from './folha-completa';
import { ESTILO_DA_FOLHA } from './folha.estilo';
import { Leituras, montarFolha, ParteDaFolha, partesCom } from './folha';
import { guardarPreferencias, lerPreferencias } from './preferencias';
import { ComoImprimirComponent, ESTILO_DA_PREVIA, PreviaImpressao } from './previa-impressao';

/**
 * A ficha em folhas A4: a prévia na tela é o que sai no papel. O molde tem a ficha inteira, fora da
 * vista; `paginar` a reparte em folhas a cada mudança de escolha.
 */
@Component({
  selector: 'app-ficha-imprimir',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  // As folhas são cópias do molde e trazem texto do editor: nada disso recebe o escopo do Angular
  encapsulation: ViewEncapsulation.None,
  imports: [
    VOLTAR_FECHA, NgTemplateOutlet, FormsModule, ButtonModule, CheckboxModule, DrawerModule, ToggleSwitchModule,
    BarraAcoesComponent, BeiraComponent, ComoImprimirComponent, EmptyStateComponent, EscolhaDoModeloComponent,
    CompletaAptidoesComponent, CompletaAtributosComponent, CompletaBonusComponent, CompletaVidaComponent, MarkdownPipe, TracoTituloComponent,
  ],
  template: `
    <header class="topo-da-tela">
      <p-button label="Voltar para a ficha" icon="pi pi-arrow-left" severity="secondary" [text]="true" (onClick)="voltar()" />
      @if (total()) {
        <span class="total" role="status">{{ total() === 1 ? '1 folha' : total() + ' folhas' }}</span>
      }
      @if (!erro()) {
        @if (tela.celular()) {
          <p-button label="Opções" icon="pi pi-sliders-h" severity="secondary" [outlined]="true" [disabled]="!folha()"
            (onClick)="opcoesAbertas.set(true)" />
        } @else {
          <p-button [label]="pronta() ? 'Imprimir ou salvar em PDF' : 'Carregando a ficha…'" icon="pi pi-print"
            [disabled]="!pronta()" (onClick)="imprimir()" />
        }
      }
    </header>

    <app-como-imprimir [texto]="ajuda()" />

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

    <ng-template #opcoes>
      <div class="flex flex-column gap-3">
        <label class="opcao flex align-items-center gap-3" for="tinta">
          <p-toggleswitch inputId="tinta" [ngModel]="tinta()" (ngModelChange)="mudarTinta($event)" />
          <span>
            <span class="block font-semibold">Economizar tinta</span>
            <span class="block text-sm text-color-secondary">Preto e branco, sem fundos</span>
          </span>
        </label>
        <fieldset class="border-none p-0 m-0">
          <legend class="font-semibold p-0">O que imprimir</legend>
          <p class="text-sm text-color-secondary">A primeira folha, a de jogar, sai sempre.</p>
          @for (p of oferecidas(); track p.chave) {
            <label class="opcao flex align-items-center gap-3" [for]="'parte-' + p.chave">
              <p-checkbox [inputId]="'parte-' + p.chave" [binary]="true" [ngModel]="partesLigadas()[p.chave]"
                (ngModelChange)="mudarParte(p.chave, $event)" />
              <span>{{ p.nome }}</span>
            </label>
          }
        </fieldset>
        <p-button label="Baixar ficha vazia" icon="pi pi-file" severity="secondary" [outlined]="true" (onClick)="baixarVazia()" />
      </div>
    </ng-template>

    @if (folha(); as f) {
      <div class="mesa">
        @if (!tela.celular()) {
          <aside class="opcoes" aria-label="Opções de impressão"><ng-container *ngTemplateOutlet="opcoes" /></aside>
        }
        <main #area class="area" aria-label="Prévia da impressão">
          <app-escolha-do-modelo [completa]="completa()" (mudar)="mudarModelo($event)" />
          <div #folhas class="folhas papel" [class.completa]="completa()" [class.tinta]="tinta()" [style]="cores()" [style.zoom]="zoom()"></div>
        </main>
      </div>

      <!-- O título de cada seção e o quadro para o lápis -->
      <ng-template #titulo let-texto><h2>{{ texto }}</h2><app-traco-titulo /></ng-template>

      <div class="molde papel" aria-hidden="true" [class.completa]="completa()" [class.tinta]="tinta()" [style]="cores()">
        <article #capa class="a4">
          <header class="topo capa">
            <div class="retrato">
              <div class="quadro">
                <svg viewBox="0 0 64 64">
                  <path [attr.d]="desenho().forma" />
                  <text x="32" y="33" dy=".32em" text-anchor="middle">{{ inicial() }}</text>
                </svg>
                @if (f.retrato) {
                  <img #retrato [src]="f.retrato" alt="" [style.clip-path]="recorte()" (error)="retrato.remove()" />
                }
              </div>
            </div>
            <div class="quem">
              <h1>{{ f.nome }}</h1>
              @if (f.titulo) { <p class="apelido">{{ f.titulo }}</p> }
              @if (f.origem) { <p class="origem">{{ f.origem }}</p> }
            </div>
            <p class="nivel"><span>Nível</span>&ngsp;<b>{{ f.nivel }}</b></p>
          </header>
          <app-beira />
          <div class="corpo" data-corpo></div>
          <footer class="rodape"><span>{{ f.nome }} · nível {{ f.nivel }}</span><span data-numero></span></footer>
        </article>
        <article #outra class="a4">
          <header class="topo curto">{{ f.nome }}</header>
          <app-beira />
          <div class="corpo" data-corpo></div>
          <footer class="rodape"><span>{{ f.nome }} · nível {{ f.nivel }}</span><span data-numero></span></footer>
        </article>

        <div #molde>
          <section class="bloco" data-bloco="identidade">
            <dl class="identidade">
              @for (d of f.dados; track d.rotulo) {
                <div><dt>{{ d.rotulo }}</dt>&ngsp;<dd>{{ d.valor }}</dd></div>
              }
            </dl>
            @if (f.condicoes) {
              <p class="condicoes">Condições valendo: {{ f.condicoes }}. Os números desta folha já contam com elas.</p>
            }
          </section>

          @if (contas(); as c) {
            @if (f.atributos.length) {
              <section app-completa-atributos class="bloco" data-bloco="atributos" data-inteiro [dados]="c.atributos">
                <ng-container *ngTemplateOutlet="titulo; context: { $implicit: 'Atributos' }" />
              </section>
            }
            <section app-completa-vida class="bloco saude" data-bloco="vida" data-inteiro [class.com-partes]="c.partes.length"
              [medidas]="c.medidas" [partes]="c.partes"></section>
          } @else {
          @if (f.atributos.length) {
            <section class="bloco" data-bloco="atributos">
              <ng-container *ngTemplateOutlet="titulo; context: { $implicit: 'Atributos' }" />
              <ul class="atributos" data-linhas>
                @for (a of f.atributos; track a.atributoConfigId) {
                  <li>
                    <svg viewBox="0 0 64 64">
                      <path [attr.d]="desenho().forma" />
                      <text x="32" y="33" dy=".32em" [attr.font-size]="letraDo(a.total)">{{ a.total }}</text>
                    </svg>
                    <span class="nome">{{ a.atributoNome }}</span>
                    @if (a.impeto !== null && a.impeto !== undefined) {
                      <span class="impeto">{{ a.atributoAbreviacao }} · ímpeto<br /><b>{{ a.impetoTexto }}</b></span>
                    } @else {
                      <span class="impeto">{{ a.atributoAbreviacao }}</span>
                    }
                  </li>
                }
              </ul>
            </section>
          }

          <section class="bloco saude" data-bloco="vida" [class.com-partes]="f.membros.length" [class.sem-desenho]="!f.corpo.length">
            @if (f.corpo.length) {
              <svg class="corpo-desenho" viewBox="-3 -1 190 308">
                @for (p of f.corpo; track p.d) {
                  <path [attr.d]="p.d" />
                  <text [attr.x]="p.cx" [attr.y]="p.cy" dy=".35em" [attr.font-size]="p.vida.length > 4 ? 13 : 17">{{ p.vida }}</text>
                }
              </svg>
            }
            @if (f.membros.length) {
              <table class="partes">
                <thead><tr><th scope="col">Parte do corpo</th><th scope="col" class="n">Vida</th><th scope="col">Agora</th></tr></thead>
                <tbody>
                  @for (m of f.membros; track m.membroCorpoConfigId) {
                    <tr><td>{{ m.nome }}</td><td class="n total">{{ m.vida }}</td><td class="lapis-celula"><div class="lapis"></div></td></tr>
                  }
                </tbody>
              </table>
            }
            <div class="medidas">
              <div class="medida">
                <div class="total"><h2>Vida</h2><b>{{ f.vida }}</b></div>
                <div class="lapis">Agora</div>
              </div>
              @if (f.essencia !== null) {
                <div class="medida essencia">
                  <div class="total"><h2>Essência</h2><b>{{ f.essencia }}</b></div>
                  <div class="lapis">Agora</div>
                </div>
              }
            </div>
          </section>
          }

          @if (f.bonus.length) {
            <section class="bloco" data-bloco="bonus" [attr.data-inteiro]="inteiro()">
              <ng-container *ngTemplateOutlet="titulo; context: { $implicit: 'Bônus' }" />
              <ul class="bonus" data-linhas>
                @for (b of f.bonus; track b.nome) { <li><span>{{ b.nome }}</span>&ngsp;<b>{{ b.total }}</b></li> }
              </ul>
            </section>
          }

          @if (f.armas.length) {
            <section class="bloco" data-bloco="armas" [attr.data-inteiro]="inteiro()">
              <ng-container *ngTemplateOutlet="titulo; context: { $implicit: 'Armas e dados' }" />
              <table class="tabela armas">
                <tbody data-linhas>
                  @for (a of f.armas; track $index) {
                    <tr>
                      <td class="dado">{{ a.dado }}</td>
                      <td>
                        <span class="nome">{{ a.nome }}</span>
                        @for (linha of a.apoio; track $index) { <div>{{ linha }}</div> }
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </section>
          }

          @if (f.equipado.length) {
            <section class="bloco" data-bloco="equipado">
              <ng-container *ngTemplateOutlet="titulo; context: { $implicit: 'Equipado' }" />
              <ul class="pares" data-linhas>
                @for (i of f.equipado; track i.id) {
                  <li><strong>{{ i.nome }}</strong>@if (i.faz) { <div>{{ i.faz }}</div> }</li>
                }
              </ul>
            </section>
          }

          @for (grupo of [
            { bloco: 'gastar', titulo: 'Munição e consumíveis', lista: f.gastar },
            { bloco: 'dinheiro', titulo: 'Dinheiro', lista: f.moedas }
          ]; track grupo.bloco) {
            @if (grupo.lista.length) {
              <section class="bloco" [attr.data-bloco]="grupo.bloco" [attr.data-inteiro]="inteiro()">
                <ng-container *ngTemplateOutlet="titulo; context: { $implicit: grupo.titulo }" />
                <ul class="pares gastar" [class.moedas]="grupo.bloco === 'dinheiro'" data-linhas>
                  @for (g of grupo.lista; track $index) {
                    <li><span>{{ g.nome }}</span>&ngsp;<b>{{ g.quantidade }}</b> <div class="lapis"></div></li>
                  }
                </ul>
              </section>
            }
          }

          <section class="bloco anotar" data-preenche="primeira"><h2>Para anotar</h2></section>

          @if (contas(); as c) {
            @if (f.bonus.length) {
              <section app-completa-bonus class="bloco" data-bloco="conta-bonus" data-nova-folha data-inteiro [dados]="c.bonus">
                <ng-container *ngTemplateOutlet="titulo; context: { $implicit: 'De onde vêm os bônus' }" />
              </section>
            }
            @if (sai('aptidoes')) {
              <section app-completa-aptidoes class="bloco" data-bloco="aptidoes" data-nova-folha data-inteiro="metade" [dados]="c.aptidoes">
                <ng-container *ngTemplateOutlet="titulo; context: { $implicit: 'Aptidões' }" />
              </section>
            }
          }

          @if (!completa() && sai('aptidoes')) {
            <section class="bloco" data-bloco="aptidoes" data-nova-folha>
              <ng-container *ngTemplateOutlet="titulo; context: { $implicit: 'Aptidões' }" />
              <ul class="aptidoes" data-linhas>
                @for (grupo of f.aptidoes; track grupo.tipo) {
                  <li class="tipo" data-prende>{{ grupo.tipo }}</li>
                  @for (a of grupo.lista; track a.aptidaoConfigId) { <li><span>{{ a.aptidaoNome }}</span>&ngsp;<b>{{ a.total }}</b></li> }
                }
              </ul>
            </section>
          }

          @if (sai('vantagens')) {
            @for (grupo of [
              { bloco: 'vantagens', titulo: 'Vantagens', lista: f.vantagens },
              { bloco: 'desvantagens', titulo: 'Desvantagens', lista: f.desvantagens }
            ]; track grupo.bloco) {
              @if (grupo.lista.length) {
                <section class="bloco" [attr.data-bloco]="grupo.bloco" data-nova-folha>
                  <ng-container *ngTemplateOutlet="titulo; context: { $implicit: grupo.titulo }" />
                  <ul class="verbetes" data-linhas>
                    @for (v of grupo.lista; track v.id) {
                      <li data-parte-se>
                        <div class="cabeca" data-nome><strong>{{ v.nome }}</strong>&ngsp;<span class="apoio">nível {{ v.nivel }}</span>@if (completa() && v.custo) {<span class="apoio pelo">&ngsp;· {{ v.custo }}</span>}@if (v.peloItem) {<span class="apoio pelo">&ngsp;· {{ v.peloItem }}</span>}</div>
                        <div class="faz">@for (linha of v.faz; track $index) { <p>{{ linha }}</p> }</div>
                      </li>
                    }
                  </ul>
                </section>
              }
            }
          }

          @if (sai('habilidades')) {
            <section class="bloco" data-bloco="habilidades" data-nova-folha>
              <ng-container *ngTemplateOutlet="titulo; context: { $implicit: 'Habilidades' }" />
              <ul class="verbetes" data-linhas>
                @for (h of f.habilidades; track h.id) {
                  <li data-parte-se>
                    <div class="cabeca" data-nome>
                      <strong>{{ h.nome }}</strong>&ngsp;
                      @if (f.comCusto && h.custoEssencia) { <span class="apoio">{{ h.custoEssencia }} de essência</span> }
                      @if (h.peloItem) { <span class="apoio pelo">{{ f.comCusto && h.custoEssencia ? ' · ' : '' }}{{ h.peloItem }}</span> }
                    </div>
                    <div class="faz">
                      @if (h.danoEfeito) { <p class="destaque">{{ h.danoEfeito }}</p> }
                      @if (h.descricao) { <p>{{ h.descricao }}</p> }
                    </div>
                  </li>
                }
              </ul>
            </section>
          }

          @if (sai('itens')) {
            <section class="bloco" data-bloco="itens" data-nova-folha>
              <ng-container *ngTemplateOutlet="titulo; context: { $implicit: 'Itens' }" />
              @if (f.peso) { <p class="apoio peso" data-uma-vez>Peso total: {{ f.peso }}</p> }
              <table class="tabela" [class.de-itens]="completa()">
                <thead>
                  <tr>
                    <th scope="col">Item</th>
                    @if (completa()) { <th scope="col">O que dá</th> }
                    <th scope="col" class="n">Qtd.</th>
                    @if (f.comPeso) { <th scope="col" class="n">Peso</th> }
                    <th scope="col" class="onde">Onde está</th>
                  </tr>
                </thead>
                <tbody data-linhas>
                  @for (i of f.itens; track i.id) {
                    <tr>
                      <td><span class="nome">{{ i.nome }}</span>@for (linha of i.apoio; track $index) { <div class="apoio">{{ linha }}</div> }</td>
                      @if (completa()) { <td>@for (linha of i.da; track $index) { <div>{{ linha }}</div> }</td> }
                      <td class="n">{{ i.quantidade }}</td>
                      @if (f.comPeso) { <td class="n">{{ i.peso }}</td> }
                      <td class="onde">{{ i.onde }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            </section>
          }

          @if (sai('titulos')) {
            <section class="bloco" data-bloco="titulos" data-nova-folha>
              <ng-container *ngTemplateOutlet="titulo; context: { $implicit: 'Títulos' }" />
              <ul class="verbetes" data-linhas>
                @for (t of f.titulos; track t.tipo + t.id) {
                  <li data-parte-se>
                    <div class="cabeca" data-nome><strong>{{ t.nome }}</strong></div>
                    @if (t.descricao) { <div class="faz"><p>{{ t.descricao }}</p></div> }
                  </li>
                }
              </ul>
            </section>
          }

          @if (sai('quem')) {
            <section class="bloco" data-bloco="quem" data-nova-folha>
              <ng-container *ngTemplateOutlet="titulo; context: { $implicit: 'Quem é' }" />
              <dl class="identidade">
                @for (d of f.quem; track d.rotulo) { <div><dt>{{ d.rotulo }}</dt>&ngsp;<dd>{{ d.valor }}</dd></div> }
              </dl>
            </section>
          }

          @if (sai('historia')) {
            <section class="bloco" data-bloco="historia" data-nova-folha>
              <ng-container *ngTemplateOutlet="titulo; context: { $implicit: 'História' }" />
              <div class="texto" data-linhas>
                @for (p of f.historia; track $index) { <p data-parte-se>{{ p }}</p> }
              </div>
            </section>
          }

          @for (grupo of [
            { bloco: 'anotacoes', titulo: 'Anotações', lista: sai('anotacoes') ? f.anotacoes : [] },
            { bloco: 'segredos', titulo: 'Anotações que o jogador não vê', lista: sai('segredos') ? f.segredos : [] }
          ]; track grupo.bloco) {
            @if (grupo.lista.length) {
              <section class="bloco" [attr.data-bloco]="grupo.bloco" data-nova-folha>
                <ng-container *ngTemplateOutlet="titulo; context: { $implicit: grupo.titulo }" />
                <div data-linhas>
                  @for (n of grupo.lista; track n.id) {
                    <div class="nota" data-parte-se>
                      <div class="cabeca" data-nome><strong>{{ n.titulo }}</strong></div>
                      <div class="texto" [innerHTML]="n.conteudo | markdown"></div>
                    </div>
                  }
                </div>
              </section>
            }
          }

          @if (sai('contas')) {
            @if (f.atributos.length) {
              <section class="bloco" data-bloco="conta-atributos" data-nova-folha>
                <ng-container *ngTemplateOutlet="titulo; context: { $implicit: 'De onde vêm os atributos' }" />
                <table class="tabela">
                  <thead>
                    <tr>
                      <th scope="col">Atributo</th>
                      <th scope="col" class="n">Base</th>
                      <th scope="col" class="n">Nível</th>
                      <th scope="col" class="n">Outros</th>
                      @if (f.comAjuste) { <th scope="col" class="n">Ajuste</th> }
                      @if (f.comCondicao) { <th scope="col" class="n">Condição</th> }
                      <th scope="col" class="n">Total</th>
                    </tr>
                  </thead>
                  <tbody data-linhas>
                    @for (a of f.atributos; track a.atributoConfigId) {
                      <tr>
                        <td>{{ a.atributoNome }} ({{ a.atributoAbreviacao }})</td>
                        <td class="n">{{ a.base }}</td>
                        <td class="n">{{ a.nivel }}</td>
                        <td class="n">{{ a.outros }}</td>
                        @if (f.comAjuste) { <td class="n">{{ a.ajuste }}</td> }
                        @if (f.comCondicao) { <td class="n">{{ a.condicao }}</td> }
                        <td class="n total">{{ a.total }}</td>
                      </tr>
                    }
                  </tbody>
                </table>
              </section>
            }
            @if (f.bonus.length) {
              <section class="bloco" data-bloco="conta-bonus" data-nova-folha>
                <ng-container *ngTemplateOutlet="titulo; context: { $implicit: 'De onde vêm os bônus' }" />
                <table class="tabela">
                  <thead><tr><th scope="col">Bônus</th><th scope="col">Conta</th></tr></thead>
                  <tbody data-linhas>
                    @for (b of f.bonus; track b.nome) { <tr><td class="bonus-nome">{{ b.nome }}</td><td>{{ b.conta }}</td></tr> }
                  </tbody>
                </table>
              </section>
            }
          }

          <section class="bloco anotar" data-preenche><h2>Para anotar</h2></section>
        </div>

        <div #bancada></div>
      </div>
    }

    @if (tela.celular() && !erro()) {
      <app-barra-acoes [principal]="acaoImprimir()" />
      <p-drawer [visible]="opcoesAbertas()" (visibleChange)="opcoesAbertas.set($event)" position="bottom" header="Opções de impressão"
        [style]="{ height: 'auto', maxHeight: '85vh' }">
        <ng-container *ngTemplateOutlet="opcoes" />
      </p-drawer>
    }
  `,
  styles: [ESTILO_DA_FOLHA, ESTILO_DA_PREVIA, ESTILO_DA_COMPLETA],
  host: { class: 'previa-impressao' },
})
export class FichaImprimirComponent extends PreviaImpressao implements OnInit {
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

  protected readonly caso = 'preenchida';
  protected readonly completa = signal(this.preferidas.completa.preenchida);
  /** Nulo na Resumida */
  protected readonly contas = computed(() => {
    const l = this.lidas();
    const f = this.folha();
    return l && f && this.completa() ? completar(l, f, (parte) => this.partes.ligada(parte, l.ficha.jogoId)) : null;
  });
  /** Na Completa os totais dos bônus não se partem entre duas folhas */
  protected readonly inteiro = computed(() => (this.completa() ? '' : null));

  protected readonly partesLigadas = signal(this.preferidas.partes);
  protected readonly oferecidas = computed(() => {
    const f = this.folha();
    // Na Completa cada número já traz a própria conta
    return f ? partesCom(f).filter((p) => p.chave !== 'contas' || !this.completa()) : [];
  });
  private readonly saem = computed(
    () => new Set(this.oferecidas().map((p) => p.chave).filter((chave) => this.partesLigadas()[chave])),
  );
  protected readonly inicial = computed(() => {
    const nome = this.folha()?.nome ?? '';
    return desenhos().letra?.(nome) || nome.trim().charAt(0).toUpperCase();
  });

  protected readonly nomeDoPdf = computed(() => this.lidas()?.ficha.nome ?? null);

  protected conteudo(): unknown {
    this.saem();
    this.inicial();
    return this.folha();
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
        return this.partes.ler(jogoId).pipe(
          switchMap((regras) =>
            forkJoin({
              ficha: of(ficha),
              regras: of(regras),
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
              // Só enfeitam a Completa: sem elas a folha sai do mesmo jeito
              bonus: this.configApi.listBonus(jogoId).pipe(catchError(() => of([]))),
              membros: ligada('DANO_MEMBRO') ? this.configApi.listMembrosCorpo(jogoId).pipe(catchError(() => of([]))) : of([]),
              titulos: ehCompanheiro(ficha) ? of([]) : this.api.getTitulos(id),
              anotacoes: this.api.getAnotacoes(id),
              // Sem a imagem a folha sai com a letra do nome
              retrato: this.api.getImagens(id).pipe(
                map((imagens) => imagens.find((i) => i.tipoImagem === 'AVATAR')?.url ?? null),
                catchError(() => of(null)),
              ),
            }),
          ),
        );
      }),
    );
  }

  protected sai(parte: ParteDaFolha): boolean {
    return this.saem().has(parte);
  }

  /** O número grande cabe no emblema até com quatro algarismos ou mais */
  protected letraDo(total: string): number {
    return letraDoEmblema(total);
  }

  protected mudarParte(parte: ParteDaFolha, ligada: boolean): void {
    this.partesLigadas.update((partes) => ({ ...partes, [parte]: ligada }));
    guardarPreferencias({ ...lerPreferencias(), partes: this.partesLigadas() });
  }

  protected baixarVazia(): void {
    this.router.navigate(['/fichas/vazia'], { state: { imprimir: true } });
  }

  protected voltar(): void {
    this.router.navigate([this.contexto.ehMestreAtivo() ? '/mestre' : '/jogador', 'fichas', this.id]);
  }
}
