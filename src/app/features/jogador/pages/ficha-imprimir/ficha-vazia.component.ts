import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked, ViewEncapsulation } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { ToggleSwitchModule } from 'primeng/toggleswitch';
import { forkJoin, of, switchMap } from 'rxjs';

import { MembroEstado } from '@core/models/ficha.model';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { ContextService } from '@core/services/context.service';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { BarraAcoesComponent } from '@shared/components/barra-acoes/barra-acoes.component';
import { formasDoCorpo } from '@shared/components/corpo/corpo.component';
import { EmptyStateComponent } from '@shared/components/empty-state.component';
import { BeiraComponent } from '@shared/components/tema/beira.component';
import { TracoTituloComponent } from '@shared/components/tema/traco-titulo.component';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';
import { CompletaAptidoesComponent, CompletaAtributosComponent, CompletaBonusComponent, CompletaVidaComponent } from './completa.component';
import { ESTILO_DA_COMPLETA } from './completa.estilo';
import { EscolhaDoModeloComponent } from './escolha-do-modelo.component';
import { emBrancoDoJogo, FichaEmBranco, MODELO } from './ficha-em-branco';
import { completarEmBranco } from './folha-completa';
import { ESTILO_DA_FOLHA } from './folha.estilo';
import { ComoImprimirComponent, ESTILO_DA_PREVIA, PreviaImpressao } from './previa-impressao';
import { ESTILO_DA_VAZIA } from './vazia.estilo';

const linhas = (quantas: number) => Array.from({ length: quantas }, (_, i) => i);

/**
 * A ficha para preencher à caneta: o mesmo desenho da preenchida, só com os nomes. Sem jogo no
 * endereço é o modelo, igual para todos; com jogo, traz os nomes que ele cadastrou.
 */
@Component({
  selector: 'app-ficha-vazia',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  imports: [
    VOLTAR_FECHA, NgTemplateOutlet, FormsModule, ButtonModule, ToggleSwitchModule,
    BarraAcoesComponent, BeiraComponent, ComoImprimirComponent, EmptyStateComponent, EscolhaDoModeloComponent,
    CompletaAptidoesComponent, CompletaAtributosComponent, CompletaBonusComponent, CompletaVidaComponent, TracoTituloComponent,
  ],
  template: `
    <header class="topo-da-tela">
      <p-button label="Voltar" icon="pi pi-arrow-left" severity="secondary" [text]="true" (onClick)="voltar()" />
      <label class="opcao flex align-items-center gap-2 ml-auto" for="tinta">
        <p-toggleswitch inputId="tinta" [ngModel]="tinta()" (ngModelChange)="mudarTinta($event)" />
        <span>Economizar tinta</span>
      </label>
      @if (!tela.celular()) {
        <p-button label="Imprimir ou salvar em PDF" icon="pi pi-print" [disabled]="!pronta()" (onClick)="imprimir()" />
      }
    </header>

    <app-como-imprimir [texto]="ajuda()" />

    @if (erro()) {
      <div role="alert" class="aviso">
        <app-empty-state icon="pi pi-exclamation-circle" message="Não foi possível montar a ficha vazia"
          description="Confira sua conexão e se você participa deste jogo." actionLabel="Tentar novamente" (action)="carregar()" />
      </div>
    }

    @if (ficha(); as f) {
      <div class="mesa">
        <main #area class="area" aria-label="Prévia da impressão">
          <app-escolha-do-modelo [completa]="completa()" (mudar)="mudarModelo($event)" />
          <div #folhas class="folhas papel vazia" [class.completa]="completa()" [class.tinta]="tinta()" [style]="cores()" [style.zoom]="zoom()"></div>
        </main>
      </div>

      <ng-template #titulo let-texto><div class="titulo"><h2>{{ texto }}</h2><app-traco-titulo /></div></ng-template>
      <ng-template #campos let-nomes>
        <div class="campos">@for (nome of nomes; track nome) { <div class="campo">{{ nome }}</div> }</div>
      </ng-template>
      <!-- Tabela em branco: a primeira coluna tem o nome da coisa -->
      <ng-template #tabela let-colunas="colunas" let-quantas="quantas" let-classe="classe" let-cresce="cresce">
        <table class="tabela" [class]="classe">
          <thead><tr>@for (c of colunas; track c) { <th scope="col">{{ c }}</th> }</tr></thead>
          <tbody data-linhas [attr.data-cresce]="cresce ? '' : null">@for (l of linhas(quantas); track l) { <tr>@for (c of colunas; track c) { <td></td> }</tr> }</tbody>
        </table>
      </ng-template>

      <div class="molde papel vazia" aria-hidden="true" [class.completa]="completa()" [class.tinta]="tinta()" [style]="cores()">
        <article #capa class="a4">
          <header class="topo capa">
            <div class="caixas">
              <div class="caixa nome">Personagem</div>
              <div class="caixa">Jogador</div>
              <div class="caixa">Título</div>
            </div>
            <div class="caixa nivel-vazio">Nível</div>
          </header>
          <app-beira />
          <div class="corpo" data-corpo></div>
          <footer class="rodape"><span>{{ jogo() }}</span><span data-numero></span></footer>
        </article>
        <article #outra class="a4">
          <header class="topo curto"><div class="caixa">Personagem</div></header>
          <app-beira />
          <div class="corpo" data-corpo></div>
          <footer class="rodape"><span>{{ jogo() }}</span><span data-numero></span></footer>
        </article>

        <div #molde>
          @if (contas(); as c) {
            <section class="bloco" data-bloco="identidade">
              <ng-container *ngTemplateOutlet="campos; context: { $implicit: ['Raça', 'Classe', 'XP'] }" />
            </section>

            <section app-completa-atributos class="bloco" data-bloco="atributos" data-inteiro [dados]="c.atributos" [emBranco]="true">
              <ng-container *ngTemplateOutlet="titulo; context: { $implicit: 'Atributos' }" />
            </section>

            <section app-completa-vida class="bloco saude" data-bloco="vida" data-inteiro [class.com-partes]="c.partes.length"
              [medidas]="c.medidas" [partes]="c.partes" [emBranco]="true"></section>

            <section class="bloco" data-bloco="bonus" data-inteiro>
              <ng-container *ngTemplateOutlet="titulo; context: { $implicit: 'Bônus' }" />
              <ul class="bonus" data-linhas>
                @for (b of f.bonus; track b.nome) { <li><span>{{ b.nome }}</span><div class="lapis"></div></li> }
              </ul>
            </section>

            <section class="bloco" data-bloco="armas" data-inteiro>
              <ng-container *ngTemplateOutlet="titulo; context: { $implicit: 'Armas' }" />
              <ng-container *ngTemplateOutlet="tabela; context: { colunas: ['Arma', 'Dado', 'Efeito'], quantas: 3, classe: 'arma', cresce: true }" />
            </section>

            <section app-completa-bonus class="bloco" data-bloco="conta-bonus" data-nova-folha data-inteiro [dados]="c.bonus">
              <ng-container *ngTemplateOutlet="titulo; context: { $implicit: 'De onde vêm os bônus' }" />
              <p class="legenda" data-uma-vez>Fórmula com resto: arredonde para o inteiro mais perto. Copie o total para o quadro Bônus.</p>
            </section>

            @if (f.moedas.length) {
              <section class="bloco" data-bloco="dinheiro" data-nova-folha>
                <div class="campos"><h2>Dinheiro</h2>@for (m of f.moedas; track m) { <div class="campo">{{ m }}</div> }</div>
              </section>
            }

            <ng-template #itens>
              <section class="bloco" data-bloco="itens" data-nova-folha data-inteiro>
                <ng-container *ngTemplateOutlet="titulo; context: { $implicit: 'Itens' }" />
                @if (f.comPeso) {
                  <ng-container *ngTemplateOutlet="tabela; context: { colunas: ['Item', 'Qtd.', 'Peso', 'Onde está', 'O que dá'], quantas: minimoDeItens(), classe: 'item', cresce: true }" />
                } @else {
                  <ng-container *ngTemplateOutlet="tabela; context: { colunas: ['Item', 'Qtd.', 'Onde está', 'O que dá'], quantas: minimoDeItens(), classe: 'item sem-peso', cresce: true }" />
                }
              </section>
            </ng-template>
            <ng-template #quemE>
              <section class="bloco" data-bloco="quem" data-nova-folha data-inteiro>
                <ng-container *ngTemplateOutlet="titulo; context: { $implicit: 'Quem é' }" />
                <ng-container *ngTemplateOutlet="campos; context: { $implicit: quem }" />
              </section>
            </ng-template>

            <!-- Sem habilidades ou sem aptidões, itens e "Quem é" sobem para não sobrar folha quase vazia -->
            @if (f.comHabilidades) {
              <section class="bloco" data-bloco="habilidades" data-nova-folha data-inteiro>
                <ng-container *ngTemplateOutlet="titulo; context: { $implicit: 'Habilidades' }" />
                @if (f.comEssencia) {
                  <ng-container *ngTemplateOutlet="tabela; context: { colunas: ['Habilidade', 'Custo', 'Dano', 'O que faz: alvo, preparo, duração'], quantas: 5, classe: 'habilidade alta', cresce: true }" />
                } @else {
                  <ng-container *ngTemplateOutlet="tabela; context: { colunas: ['Habilidade', 'Dano', 'O que faz: alvo, preparo, duração'], quantas: 5, classe: 'habilidade sem-custo alta', cresce: true }" />
                }
              </section>
            } @else {
              <ng-container [ngTemplateOutlet]="itens" />
            }

            @if (c.aptidoes.length) {
              <section app-completa-aptidoes class="bloco" data-bloco="aptidoes" data-nova-folha data-inteiro [dados]="c.aptidoes">
                <ng-container *ngTemplateOutlet="titulo; context: { $implicit: 'Aptidões' }" />
              </section>
            }

            @if (f.comHabilidades) { <ng-container [ngTemplateOutlet]="itens" /> }
            @if (!f.comHabilidades || !c.aptidoes.length) { <ng-container [ngTemplateOutlet]="quemE" /> }

            <section class="bloco" data-bloco="vantagens" data-nova-folha data-inteiro>
              <ng-container *ngTemplateOutlet="titulo; context: { $implicit: 'Vantagens' }" />
              <ng-container *ngTemplateOutlet="tabela; context: { colunas: ['Vantagem', 'Nível', 'Custo', 'O que faz'], quantas: 13, classe: 'vantagem alta', cresce: true }" />
            </section>

            @if (f.comHabilidades && c.aptidoes.length) { <ng-container [ngTemplateOutlet]="quemE" /> }

            <section class="bloco" data-bloco="historia" data-nova-folha>
              <ng-container *ngTemplateOutlet="titulo; context: { $implicit: 'História' }" />
              @for (l of linhas(9); track l) { <div class="campo"></div> }
            </section>
          } @else {
          <section class="bloco" data-bloco="identidade">
            <ng-container *ngTemplateOutlet="campos; context: { $implicit: ['Raça', 'Classe', 'XP'] }" />
          </section>

          <section class="bloco" data-bloco="atributos">
            <ng-container *ngTemplateOutlet="titulo; context: { $implicit: 'Atributos' }" />
            <ul class="atributos" data-linhas>
              @for (a of f.atributos; track a.sigla) {
                <li>
                  <svg viewBox="0 0 64 64"><path [attr.d]="desenho().forma" /></svg>
                  <span class="nome">{{ a.nome }}</span>
                  <span class="impeto">{{ a.sigla }} · ímpeto</span>
                  <div class="lapis"></div>
                </li>
              }
            </ul>
          </section>

          <section class="bloco saude" data-bloco="vida" [class.com-partes]="f.partesDoCorpo.length" [class.sem-desenho]="!corpo().length">
            @if (corpo().length) {
              <svg class="corpo-desenho" viewBox="-3 -1 190 308">
                @for (d of corpo(); track d) { <path [attr.d]="d" /> }
              </svg>
            }
            @if (f.partesDoCorpo.length) {
            <table class="partes">
              <thead><tr><th scope="col">Parte do corpo</th><th scope="col">Vida</th><th scope="col">Agora</th></tr></thead>
              <tbody>
                @for (p of f.partesDoCorpo; track p.nome) {
                  <tr>
                    <td>{{ p.nome }}</td>
                    <td class="lapis-celula"><div class="lapis"></div></td>
                    <td class="lapis-celula"><div class="lapis"></div></td>
                  </tr>
                }
              </tbody>
            </table>
            }
            <div class="medidas">
              @for (medida of (f.comEssencia ? ['Vida', 'Essência'] : ['Vida']); track medida) {
                <div class="medida" [class.essencia]="medida === 'Essência'">
                  <h2>{{ medida }}</h2>
                  <div class="lapis">Total</div>
                  <div class="lapis">Agora</div>
                </div>
              }
            </div>
          </section>

          <section class="bloco" data-bloco="bonus">
            <ng-container *ngTemplateOutlet="titulo; context: { $implicit: 'Bônus' }" />
            <ul class="bonus" data-linhas>
              @for (b of f.bonus; track b.nome) { 
                <li><span>{{ b.nome }}@if (b.formula) { <small class="formula">{{ b.formula }}</small> }</span><div class="lapis"></div></li>
              }
            </ul>
          </section>

          <section class="bloco" data-bloco="armas">
            <ng-container *ngTemplateOutlet="titulo; context: { $implicit: 'Armas' }" />
            <ng-container *ngTemplateOutlet="tabela; context: { colunas: ['Arma', 'Dado', 'Efeito'], quantas: 3, classe: 'arma' }" />
          </section>

          @if (f.moedas.length) {
            <section class="bloco" data-bloco="dinheiro">
              <div class="campos"><h2>Dinheiro</h2>@for (m of f.moedas; track m) { <div class="campo">{{ m }}</div> }</div>
            </section>
          }

          @if (f.aptidoes; as grupos) {
            <section class="bloco" data-bloco="aptidoes" data-nova-folha>
              <ng-container *ngTemplateOutlet="titulo; context: { $implicit: 'Aptidões' }" />
              <ul class="aptidoes" data-linhas>
                @for (grupo of grupos; track grupo.tipo) {
                  <li class="tipo" data-prende>{{ grupo.tipo }}</li>
                  @for (nome of grupo.nomes; track nome) { <li><span>{{ nome }}</span><div class="lapis"></div></li> }
                }
                @if (f.aptidoesLivres) {
                  @if (grupos.length) { <li class="tipo" data-prende>Outras</li> }
                  @for (l of linhas(f.aptidoesLivres); track l) { <li><span></span><div class="lapis"></div></li> }
                }
              </ul>
            </section>
          }

          <section class="bloco" data-bloco="vantagens" data-nova-folha>
            <ng-container *ngTemplateOutlet="titulo; context: { $implicit: 'Vantagens' }" />
            <ng-container *ngTemplateOutlet="tabela; context: { colunas: ['Vantagem', 'Nível', 'O que faz'], quantas: 13, classe: 'vantagem' }" />
          </section>

          @if (f.comHabilidades) {
            <section class="bloco" data-bloco="habilidades" data-nova-folha>
              <ng-container *ngTemplateOutlet="titulo; context: { $implicit: 'Habilidades' }" />
              @if (f.comEssencia) {
                <ng-container *ngTemplateOutlet="tabela; context: { colunas: ['Habilidade', 'Custo', 'Dano', 'O que faz'], quantas: 12, classe: 'habilidade' }" />
              } @else {
                <ng-container *ngTemplateOutlet="tabela; context: { colunas: ['Habilidade', 'Dano', 'O que faz'], quantas: 12, classe: 'habilidade sem-custo' }" />
              }
            </section>
          }

          <section class="bloco" data-bloco="itens" data-nova-folha>
            <ng-container *ngTemplateOutlet="titulo; context: { $implicit: 'Itens' }" />
            @if (f.comPeso) {
              <ng-container *ngTemplateOutlet="tabela; context: { colunas: ['Item', 'Qtd.', 'Peso', 'Onde está'], quantas: 12, classe: 'item' }" />
            } @else {
              <ng-container *ngTemplateOutlet="tabela; context: { colunas: ['Item', 'Qtd.', 'Onde está'], quantas: 12, classe: 'item sem-peso' }" />
            }
          </section>

          <section class="bloco" data-bloco="quem" data-nova-folha>
            <ng-container *ngTemplateOutlet="titulo; context: { $implicit: 'Quem é' }" />
            <ng-container *ngTemplateOutlet="campos; context: { $implicit: quem }" />
          </section>

          <section class="bloco" data-bloco="historia" data-nova-folha>
            <ng-container *ngTemplateOutlet="titulo; context: { $implicit: 'História' }" />
            @for (l of linhas(9); track l) { <div class="campo"></div> }
          </section>
          }

          <section class="bloco anotar" data-preenche="sempre"><h2>Anotações</h2></section>
        </div>

        <div #bancada></div>
      </div>
    }

    @if (tela.celular() && !erro()) {
      <app-barra-acoes [principal]="acaoImprimir()" />
    }
  `,
  styles: [ESTILO_DA_FOLHA, ESTILO_DA_PREVIA, ESTILO_DA_VAZIA, ESTILO_DA_COMPLETA],
  host: { class: 'previa-impressao' },
})
export class FichaVaziaComponent extends PreviaImpressao {
  private readonly router = inject(Router);
  private readonly contexto = inject(ContextService);
  private readonly configApi = inject(ConfigApiService);
  private readonly partes = inject(PartesJogoService);
  private readonly jogoId = Number(inject(ActivatedRoute).snapshot.paramMap.get('jogoId')) || null;

  protected readonly linhas = linhas;
  protected readonly quem = ['Gênero', 'Índole', 'Presença', 'Idade', 'Altura', 'Peso', 'Olhos', 'Cabelo', 'Pele', 'Origem'];
  protected readonly ficha = signal<FichaEmBranco | null>(null);
  protected readonly erro = signal(false);
  protected readonly caso = 'vazia';
  protected readonly completa = signal(this.preferidas.completa.vazia);
  /** Nulo na Resumida */
  protected readonly contas = computed(() => {
    const f = this.ficha();
    // Sem jogo é o modelo, com tudo ligado
    return f && this.completa() ? completarEmBranco(f, (parte) => !this.jogoId || this.partes.ligada(parte, this.jogoId)) : null;
  });
  /** Sem aptidões, os itens enchem a folha que seria delas; nos outros casos aproveitam a sobra. Depois crescem até o pé */
  protected readonly minimoDeItens = computed(() => (this.ficha()?.comHabilidades && !this.contas()?.aptidoes.length ? 12 : 3));
  protected readonly jogo = computed(() =>
    (this.jogoId && this.contexto.contextOptions().find((o) => o.jogoId === this.jogoId)?.label) || '');
  protected readonly nomeDoPdf = computed(() => (this.jogo() ? `Ficha vazia · ${this.jogo()}` : 'Ficha vazia'));
  protected readonly corpo = computed(() =>
    formasDoCorpo((this.ficha()?.partesDoCorpo ?? []) as MembroEstado[]).map(({ forma }) => forma.d));

  constructor() {
    super();
    this.carregar();
    // Quem tocou em "Baixar" já quer o PDF. Só vale na chegada: recarregar a página não imprime de novo
    let imprimirAoChegar = this.router.currentNavigation()?.extras.state?.['imprimir'] === true;
    effect(() => {
      if (!this.pronta() || !imprimirAoChegar) return;
      imprimirAoChegar = false;
      // Depois de a prévia ir para a tela
      const espera = setTimeout(() => untracked(() => this.imprimir()));
      this.destroyRef.onDestroy(() => clearTimeout(espera));
    });
  }

  protected carregar(): void {
    const jogoId = this.jogoId;
    if (!jogoId) {
      this.ficha.set(MODELO);
      return;
    }
    this.erro.set(false);
    const ligada = (parte: Parameters<PartesJogoService['ligada']>[0]) => this.partes.ligada(parte, jogoId);
    // As regras antes: parte desligada nem se pede
    this.partes.ler(jogoId)
      .pipe(
        switchMap((regras) =>
          forkJoin({
            regras: of(regras),
            atributos: this.configApi.listAtributos(jogoId),
            bonus: this.configApi.listBonus(jogoId),
            membros: ligada('DANO_MEMBRO') ? this.configApi.listMembrosCorpo(jogoId) : of([]),
            aptidoes: ligada('APTIDOES') ? this.configApi.listAptidoes(jogoId) : of([]),
            moedas: this.configApi.listMoedas(jogoId),
          })),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({ next: ({ regras, ...config }) => this.ficha.set(emBrancoDoJogo(config, ligada, regras)), error: () => this.erro.set(true) });
  }

  protected conteudo(): unknown {
    return this.ficha();
  }

  protected voltar(): void {
    if (history.length > 1) history.back();
    else this.router.navigate([this.contexto.ehMestreAtivo() ? '/mestre/npcs' : '/jogador/fichas']);
  }
}
