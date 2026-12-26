import {
  afterRenderEffect, ChangeDetectionStrategy, Component, computed, DestroyRef, effect, ElementRef, inject, OnInit, signal,
  untracked, ViewChild, ViewEncapsulation,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Title } from '@angular/platform-browser';
import { ActivatedRoute, Router } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { DrawerModule } from 'primeng/drawer';
import { MessageModule } from 'primeng/message';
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
import { aparelho, InstalarService } from '@core/services/instalar.service';
import { Parte, PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { ThemeService } from '@services/theme.service';
import { BarraAcoesComponent } from '@shared/components/barra-acoes/barra-acoes.component';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { EmptyStateComponent } from '@shared/components/empty-state.component';
import { BeiraComponent } from '@shared/components/tema/beira.component';
import { desenhos } from '@shared/components/tema/desenhos';
import { TracoTituloComponent } from '@shared/components/tema/traco-titulo.component';
import { MarkdownPipe } from '@shared/pipes/markdown.pipe';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';
import { coresDoPapel } from './cores-do-papel';
import { ESTILO_DA_FOLHA } from './folha.estilo';
import { Leituras, montarFolha, ParteDaFolha, partesCom } from './folha';
import { paginar } from './paginar';
import { guardarPreferencias, lerPreferencias } from './preferencias';

/** Largura do A4 em px do CSS */
const LARGURA_DA_FOLHA = 794;
/** Imagem lenta não segura a folha */
const ESPERA_PELO_RETRATO_MS = 3000;
/** Quem abre a janela de impressão avisa bem antes disto */
const ESPERA_PELA_IMPRESSAO_MS = 1500;

const COMO_IMPRIMIR = {
  iphone: {
    pdf: 'Para salvar em PDF: na tela de impressão, toque em Compartilhar e em Salvar em Arquivos.',
    falhou: 'Não abriu? Abra esta página no Safari, toque em Compartilhar e em Imprimir.',
  },
  android: {
    pdf: 'Para salvar em PDF: na tela de impressão, troque a impressora por Salvar como PDF.',
    falhou: 'Não abriu? Abra esta página no Chrome, toque nos três pontos, em Compartilhar e em Imprimir.',
  },
  computador: {
    pdf: 'Para salvar em PDF, escolha Salvar como PDF no lugar da impressora.',
    falhou: 'A janela de impressão não abriu. Use Ctrl+P no Windows ou Cmd+P no Mac.',
  },
};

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
    VOLTAR_FECHA, NgTemplateOutlet, FormsModule, ButtonModule, CheckboxModule, DrawerModule, MessageModule, ToggleSwitchModule,
    BarraAcoesComponent, BeiraComponent, EmptyStateComponent, MarkdownPipe, TracoTituloComponent,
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

    @if (ajuda(); as texto) {
      <div class="recado" role="status">
        <p-message severity="secondary" icon="pi pi-print">
          <span class="block">{{ texto.pdf }}</span>
          <span class="block">{{ texto.falhou }}</span>
          @if (instalado) {
            <p-button [label]="copiado() ? 'Endereço copiado' : 'Copiar o endereço desta página'" icon="pi pi-copy" severity="secondary"
              [text]="true" (onClick)="copiarEndereco()" />
          }
        </p-message>
      </div>
    }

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
      </div>
    </ng-template>

    @if (folha(); as f) {
      <div class="mesa">
        @if (!tela.celular()) {
          <aside class="opcoes" aria-label="Opções de impressão"><ng-container *ngTemplateOutlet="opcoes" /></aside>
        }
        <main #area class="area" aria-label="Prévia da impressão">
          <div #folhas class="folhas papel" [class.tinta]="tinta()" [style]="cores()" [style.zoom]="zoom()"></div>
        </main>
      </div>

      <!-- O título de cada seção e o quadro para o lápis -->
      <ng-template #titulo let-texto><h2>{{ texto }}</h2><app-traco-titulo /></ng-template>

      <div class="molde papel" aria-hidden="true" [class.tinta]="tinta()" [style]="cores()">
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

          @if (f.bonus.length) {
            <section class="bloco" data-bloco="bonus">
              <ng-container *ngTemplateOutlet="titulo; context: { $implicit: 'Bônus' }" />
              <ul class="bonus" data-linhas>
                @for (b of f.bonus; track b.nome) { <li><span>{{ b.nome }}</span>&ngsp;<b>{{ b.total }}</b></li> }
              </ul>
            </section>
          }

          @if (f.armas.length) {
            <section class="bloco" data-bloco="armas">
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
              <section class="bloco" [attr.data-bloco]="grupo.bloco">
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

          @if (sai('aptidoes')) {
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
                        <div class="cabeca" data-nome><strong>{{ v.nome }}</strong>&ngsp;<span class="apoio">nível {{ v.nivel }}</span></div>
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
              <table class="tabela">
                <thead>
                  <tr>
                    <th scope="col">Item</th>
                    <th scope="col" class="n">Qtd.</th>
                    @if (f.comPeso) { <th scope="col" class="n">Peso</th> }
                    <th scope="col" class="onde">Onde está</th>
                  </tr>
                </thead>
                <tbody data-linhas>
                  @for (i of f.itens; track i.id) {
                    <tr>
                      <td><span class="nome">{{ i.nome }}</span>@for (linha of i.apoio; track $index) { <div class="apoio">{{ linha }}</div> }</td>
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
  styles: [ESTILO_DA_FOLHA, `
    /* A folha já traz a própria margem; sem a do navegador, ele também não imprime endereço nem data */
    @page { size: A4; margin: 0; }

    app-ficha-imprimir { display: block; min-height: 100dvh; background: var(--app-fundo); color: var(--app-texto); }
    app-ficha-imprimir .topo-da-tela {
      position: sticky; top: 0; z-index: 2;
      display: flex; flex-wrap: wrap; align-items: center; gap: 8px 14px;
      padding: max(8px, env(safe-area-inset-top)) 14px 8px;
      background: var(--app-cartao); border-bottom: 1px solid var(--app-linha);
    }
    app-ficha-imprimir .topo-da-tela .total { margin-left: auto; color: var(--app-apagado); }
    app-ficha-imprimir .topo-da-tela .p-button { min-height: 44px; }
    app-ficha-imprimir :is(.recado, .aviso) { max-width: 736px; margin: 0 auto; padding: 14px; }
    app-ficha-imprimir .opcao, .p-drawer .opcao { min-height: 44px; cursor: pointer; }
    app-ficha-imprimir .mesa { display: flex; align-items: flex-start; justify-content: center; gap: 21px; padding: 21px 14px; }
    app-ficha-imprimir aside.opcoes {
      flex: 0 0 18rem; position: sticky; top: 82px; padding: 14px;
      background: var(--app-cartao); border-radius: var(--p-content-border-radius);
    }
    app-ficha-imprimir .area { flex: 0 1 794px; min-width: 0; }
    app-ficha-imprimir .folhas .a4 { margin-bottom: 21px; box-shadow: 0 1px 6px rgb(0 0 0 / .3); }
    /* Fora da vista, mas com tamanho: é aqui que se mede o que cabe */
    app-ficha-imprimir .molde { position: absolute; top: 0; left: -300mm; width: 210mm; visibility: hidden; }
    @media (max-width: 767.98px) {
      app-ficha-imprimir .mesa { padding: 14px 14px 96px; }
    }

    @media print {
      app-ficha-imprimir { min-height: 0; background: #fff; }
      app-ficha-imprimir :is(.topo-da-tela, .recado, .aviso, aside, .molde, app-barra-acoes, p-drawer), body > .p-drawer-mask, body > .p-drawer { display: none !important; }
      app-ficha-imprimir .mesa { display: block; padding: 0; }
      app-ficha-imprimir .folhas { zoom: 1 !important; }
      /* Um milímetro a menos: arredondada para cima, a folha abriria outra em branco */
      app-ficha-imprimir .folhas .a4 { height: 296mm; margin: 0; box-shadow: none; break-after: page; break-inside: avoid; }
      app-ficha-imprimir .folhas .a4:last-child { break-after: auto; }

      /* A altura e o corte do app não podem valer no papel, senão some o que passa da primeira folha */
      html:has(app-ficha-imprimir), html:has(app-ficha-imprimir) :is(body, app-root) {
        min-height: 0; height: auto; overflow: visible; background: #fff;
        padding: 0 !important; margin: 0 !important; /* a folga da barra de ações abriria uma folha em branco */
        color-scheme: light !important; /* sem ele a margem do papel sai escura no tema escuro */
      }
      html:has(app-ficha-imprimir) :is(p-toast, app-aviso-acordando, app-aviso-versao, app-passos-instalar) { display: none; }
    }
  `],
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
  private readonly tema = inject(ThemeService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly tela = inject(TelaCelular);
  protected readonly instalado = inject(InstalarService).instalado();
  protected readonly desenho = desenhos;

  @ViewChild('molde') private molde?: ElementRef<HTMLElement>;
  @ViewChild('bancada') private bancada?: ElementRef<HTMLElement>;
  @ViewChild('folhas') private folhas?: ElementRef<HTMLElement>;
  @ViewChild('area') private area?: ElementRef<HTMLElement>;
  @ViewChild('capa') private capa?: ElementRef<HTMLElement>;
  @ViewChild('outra') private outra?: ElementRef<HTMLElement>;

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

  private readonly preferidas = lerPreferencias();
  protected readonly tinta = signal(this.preferidas.tinta);
  protected readonly partesLigadas = signal(this.preferidas.partes);
  protected readonly oferecidas = computed(() => {
    const f = this.folha();
    return f ? partesCom(f) : [];
  });
  private readonly saem = computed(
    () => new Set(this.oferecidas().map((p) => p.chave).filter((chave) => this.partesLigadas()[chave])),
  );
  protected readonly cores = computed(() => {
    this.tema.temaId();
    return coresDoPapel(this.tinta());
  });
  protected readonly recorte = computed(() => `path('${desenhos().forma}')`);
  protected readonly inicial = computed(() => {
    const nome = this.folha()?.nome ?? '';
    return desenhos().letra?.(nome) || nome.trim().charAt(0).toUpperCase();
  });

  /** Quantas folhas a prévia tem; zero enquanto não ficou pronta */
  protected readonly total = signal(0);
  protected readonly pronta = computed(() => !!this.folha() && this.total() > 0);
  protected readonly zoom = signal(1);
  protected readonly opcoesAbertas = signal(false);
  protected readonly ajuda = signal<(typeof COMO_IMPRIMIR)['iphone'] | null>(null);
  protected readonly copiado = signal(false);
  protected readonly acaoImprimir = computed(() => ({
    id: 'imprimir',
    rotulo: 'Imprimir ou salvar em PDF',
    icone: 'pi pi-print',
    carregando: !this.pronta(),
    executar: () => this.imprimir(),
  }));

  private montagem = 0;
  private observador?: ResizeObserver;

  constructor() {
    afterRenderEffect(() => {
      const folha = this.folha();
      this.saem();
      this.cores();
      this.inicial();
      untracked(() => (folha ? void this.montar() : this.desmontar()));
    });
    this.destroyRef.onDestroy(() => this.desmontar());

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
    return total.length > 4 ? 16 : total.length > 3 ? 20 : 25;
  }

  protected mudarTinta(tinta: boolean): void {
    this.tinta.set(tinta);
    this.guardar();
  }

  protected mudarParte(parte: ParteDaFolha, ligada: boolean): void {
    this.partesLigadas.update((partes) => ({ ...partes, [parte]: ligada }));
    this.guardar();
  }

  private guardar(): void {
    guardarPreferencias({ tinta: this.tinta(), partes: this.partesLigadas() });
  }

  /** As medidas só valem com a letra do tema e a imagem já carregadas */
  private async montar(): Promise<void> {
    const montagem = ++this.montagem;
    this.acompanharLargura();
    const esperas: Promise<unknown>[] = [];
    if (document.fonts) esperas.push(document.fonts.ready);
    const retrato = this.capa?.nativeElement.querySelector('img');
    if (retrato && !retrato.complete && retrato.decode) {
      esperas.push(Promise.race([
        retrato.decode().catch(() => undefined),
        new Promise((segue) => setTimeout(segue, ESPERA_PELO_RETRATO_MS)),
      ]));
    }
    if (esperas.length) await Promise.all(esperas);
    if (montagem !== this.montagem || !this.molde || !this.bancada || !this.folhas) return;

    const folhas = paginar(this.molde.nativeElement, this.bancada.nativeElement, (primeira) =>
      (primeira ? this.capa! : this.outra!).nativeElement.cloneNode(true) as HTMLElement);
    this.folhas.nativeElement.replaceChildren(...folhas);
    this.total.set(folhas.length);
  }

  private desmontar(): void {
    this.montagem++;
    this.observador?.disconnect();
    this.observador = undefined;
    this.total.set(0);
  }

  /** No celular a folha inteira aparece, reduzida para a largura da tela */
  private acompanharLargura(): void {
    if (this.observador || !this.area || typeof ResizeObserver === 'undefined') return;
    this.observador = new ResizeObserver(([area]) => {
      if (area.contentRect.width) this.zoom.set(Math.min(1, area.contentRect.width / LARGURA_DA_FOLHA));
    });
    this.observador.observe(this.area.nativeElement);
  }

  protected imprimir(): void {
    const modo = aparelho();
    let abriu = false;
    const avisar = () => (abriu = true);
    window.addEventListener('beforeprint', avisar, { once: true });
    window.print();
    // No celular nem todo navegador avisa que abriu: a explicação fica à vista de qualquer jeito
    if (modo !== 'computador') this.ajuda.set(COMO_IMPRIMIR[modo]);
    const espera = setTimeout(() => {
      window.removeEventListener('beforeprint', avisar);
      if (!abriu) this.ajuda.set(COMO_IMPRIMIR[modo]);
    }, ESPERA_PELA_IMPRESSAO_MS);
    this.destroyRef.onDestroy(() => clearTimeout(espera));
  }

  protected async copiarEndereco(): Promise<void> {
    try {
      await navigator.clipboard.writeText(location.href);
      this.copiado.set(true);
    } catch {
      this.copiado.set(false);
    }
  }

  protected voltar(): void {
    this.router.navigate([this.contexto.ehMestreAtivo() ? '/mestre' : '/jogador', 'fichas', this.id]);
  }
}
