import { emSilencio } from '@core/services/tempo-real/leitura-calada';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  DOCUMENT,
  effect,
  ElementRef,
  inject,
  Injector,
  forwardRef,
  linkedSignal,
  OnInit,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { ProgressaoHabilidades } from '@core/models/ficha-habilidade.model';
import { FichaHabilidadeService } from '@core/services/api/ficha-habilidade.service';
import { MesaNaFichaComponent } from './components/mesa-na-ficha/mesa-na-ficha.component';
import { MinhaInfluenciaComponent } from './components/minha-influencia.component';
import { ActivatedRoute, Router } from '@angular/router';
import { ACOES_DO_NUMERO, NumeroTocado } from '@shared/components/acoes-do-numero/acoes-do-numero.component';
import { VoltarFechaService } from '@shared/voltar-fecha/voltar-fecha.service';
import { FormsModule } from '@angular/forms';
import { NgTemplateOutlet, Location } from '@angular/common';
import { ButtonModule } from 'primeng/button';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { Dialog, DialogModule } from 'primeng/dialog';
import { TextareaModule } from 'primeng/textarea';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectButtonModule } from 'primeng/selectbutton';
import { SkeletonModule } from 'primeng/skeleton';
import { TabsModule } from 'primeng/tabs';
import { ConfirmationService } from 'primeng/api';
import {
  Ficha,
  FichaAptidaoResponse,
  FichaAtributoResponse,
  FichaResumo,
  NpcVisibilidadeUpdate,
  npcTravado,
  ehCompanheiro,
  semLimiteDePontos,
  AtoDeRenascimento,
  TipoRenascimento,
} from '@models/ficha.model';
import { TempoRealService } from '@core/services/tempo-real/tempo-real.service';
import { MuralNovosService, avisosNovos } from '@core/services/business/mural-novos.service';
import { MuralComponent } from '@shared/components/mural/mural.component';
import { AvisoMudouForaComponent } from '@shared/components/aviso-mudou-fora/aviso-mudou-fora.component';
import { aoMudarFora } from '@core/services/tempo-real/quando-livre';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { guardarUltimaTela } from '@core/services/ultima-tela';
import { EMPTY, catchError, filter, identity, merge, of, switchMap, map } from 'rxjs';
import { FichaBusinessService } from '@core/services/business/ficha-business.service';
import { ConfigLoaderService } from '@core/services/business/config-loader.service';
import { FichasApiService } from '@core/services/api/fichas-api.service';
import { CurrentGameService } from '@core/services/current-game.service';
import { ContextService } from '@core/services/context.service';
import { FichasStore } from '@core/stores/fichas.store';
import { TextoPreservadoService } from '@core/services/texto-preservado.service';
import { TextoNaoSalvoComponent } from '@shared/components/texto-nao-salvo/texto-nao-salvo.component';
import { AcessoNegadoService } from '@core/services/acesso-negado.service';
import { ParticipanteBusinessService } from '@core/services/business/participante-business.service';
import { ConfigStore } from '@core/stores/config.store';
import { AuthService } from '@services/auth.service';
import { ToastService } from '@services/toast.service';
import { AparenciaResposta } from '@core/models/aparencia.model';
import { DuplicarFichaDto } from '@models/dtos/ficha.dto';
import { AjudaComponent } from '@shared/ajuda/ajuda.component';
import { AcaoBarra, BarraAcoesComponent } from '@shared/components/barra-acoes/barra-acoes.component';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { EmptyStateComponent } from '@shared/components/empty-state.component';
import { FichaAnotacoesTabComponent } from './components/ficha-anotacoes-tab/ficha-anotacoes-tab.component';
import { FichaAptidoesTabComponent } from './components/ficha-aptidoes-tab/ficha-aptidoes-tab.component';
import { linhasAMais, PontosNpcComponent } from '@shared/components/pontos-npc/pontos-npc.component';
import { FichaAtributosTabComponent } from './components/ficha-atributos-tab/ficha-atributos-tab.component';
import {
  alvosDoResumo, FichaAjustesComponent, PedidoDeAjuste,
} from './components/ficha-ajustes/ficha-ajustes.component';
import { FichaEquipamentosTabComponent } from './components/ficha-equipamentos-tab/ficha-equipamentos-tab.component';
import { FichaHabilidadesComponent } from './components/ficha-habilidades/ficha-habilidades.component';
import { FichaGaleriaTabComponent } from './components/ficha-galeria-tab/ficha-galeria-tab.component';
import { FichaHeaderComponent } from './components/ficha-header/ficha-header.component';
import { FichaResumoTabComponent } from './components/ficha-resumo-tab/ficha-resumo-tab.component';
import { FichaSessaoTabComponent, descreverAcao } from './components/ficha-sessao-tab/ficha-sessao-tab.component';
import { FilaFicha, FilaSessaoService } from './components/ficha-sessao-tab/fila-sessao.service';
import { FichaVantagensTabComponent } from './components/ficha-vantagens-tab/ficha-vantagens-tab.component';
import { FichaTravadaComponent } from './components/ficha-travada/ficha-travada.component';
import { NpcTagsComponent } from './components/npc-tags/npc-tags.component';
import { CenaApiService } from '@core/services/api/cena-api.service';
import { erroDaCena } from '../../../mestre/components/cena/erro-da-cena';
import { NpcVisibilidadeComponent } from './components/npc-visibilidade/npc-visibilidade.component';
import { ProspeccaoComponent } from './components/prospeccao/prospeccao.component';
import { AnotarRenascimentoDialogComponent } from './components/anotar-renascimento-dialog/anotar-renascimento-dialog.component';
import { RenascerDialogComponent } from './components/renascer-dialog/renascer-dialog.component';
import { DesfazerRenascimentoDialogComponent } from './components/renascer-dialog/desfazer-renascimento-dialog.component';
import { LevelUpDialogComponent } from './components/level-up-dialog/level-up-dialog.component';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';
import { CompanheiroDialogoComponent } from './components/companheiros/companheiro-dialogo.component';
import { perguntaComCompanheiros } from './components/companheiros/companheiros.textos';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { dadoDaFicha } from '@shared/components/parcelas/dado-da-ficha';
import { RolagensService } from '@core/services/rolagens.service';

type Aba = 'sessao' | 'ficha' | 'vantagens' | 'mochila' | 'diario';
type Parte = 'numeros' | 'aptidoes' | 'personagem';

const PARTES: ReadonlyArray<{ id: Parte; rotulo: string }> = [
  { id: 'numeros', rotulo: 'Números' },
  { id: 'aptidoes', rotulo: 'Aptidões' },
  { id: 'personagem', rotulo: 'Personagem' },
];

const ABAS: ReadonlyArray<{ id: Aba; rotulo: string; icone: string }> = [
  { id: 'sessao', rotulo: 'Sessão', icone: 'pi pi-heart' },
  { id: 'ficha', rotulo: 'Ficha', icone: 'pi pi-id-card' },
  { id: 'vantagens', rotulo: 'Vantagens', icone: 'pi pi-star' },
  { id: 'mochila', rotulo: 'Mochila', icone: 'pi pi-briefcase' },
  { id: 'diario', rotulo: 'Diário', icone: 'pi pi-book' },
];

const SECOES_DO_DIARIO = [
  { id: 'anotacoes', rotulo: 'Anotações' },
  { id: 'imagens', rotulo: 'Imagens' },
  { id: 'mural', rotulo: 'Mural' },
];

const ALVOS_DE_AJUSTE = ['ATRIBUTO', 'APTIDAO', 'BONUS', 'VIDA', 'ESSENCIA', 'AMEACA'] as const;

@Component({
  selector: 'app-ficha-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [ConfirmationService, { provide: ACOES_DO_NUMERO, useExisting: forwardRef(() => FichaDetailComponent) }],
  host: { '(document:keydown.escape)': 'aoApertarEscape()' },
  imports: [
    VOLTAR_FECHA,
    FichaAjustesComponent,
    AvisoMudouForaComponent,
    FormsModule,
    NgTemplateOutlet,
    ButtonModule,
    ConfirmDialogModule,
    DialogModule,
    TextareaModule,
    InputNumberModule,
    InputTextModule,
    MessageModule,
    SelectButtonModule,
    SkeletonModule,
    TabsModule,
    AjudaComponent,
    TextoNaoSalvoComponent,
    BarraAcoesComponent,
    CompanheiroDialogoComponent,
    MuralComponent,
    EmptyStateComponent,
    // Sub-components
    FichaAnotacoesTabComponent,
    FichaAptidoesTabComponent,
    FichaAtributosTabComponent,
    PontosNpcComponent,
    FichaEquipamentosTabComponent,
    FichaGaleriaTabComponent,
    FichaHabilidadesComponent,
    FichaHeaderComponent,
    FichaResumoTabComponent,
    MinhaInfluenciaComponent,
    MesaNaFichaComponent,
    FichaSessaoTabComponent,
    FichaVantagensTabComponent,
    NpcVisibilidadeComponent,
    NpcTagsComponent,
    FichaTravadaComponent,
    ProspeccaoComponent,
    LevelUpDialogComponent,
    AnotarRenascimentoDialogComponent,
    RenascerDialogComponent,
    DesfazerRenascimentoDialogComponent,
  ],
  template: `
    <p-confirmdialog />

    @if (loading()) {
      <div class="p-3 flex flex-column gap-3" aria-busy="true" aria-label="Carregando ficha">
        <p-skeleton height="4rem" />
        @for (_ of [1, 2, 3]; track $index) {
          <p-skeleton height="7rem" />
        }
      </div>
    } @else if (erro(); as falha) {
      <div role="alert" class="p-3">
        @if (falha === 'saiu') {
          <app-empty-state icon="pi pi-lock"
            [message]="aguardandoMestre() ? 'Aguardando o Mestre' : 'Você não participa mais deste jogo'"
            [description]="textoDeQuemSaiu()"
            actionLabel="Meus jogos" (action)="irParaMeusJogos()" />
          @if (textoPerdido(); as texto) {
            <app-texto-nao-salvo [texto]="texto" />
          }
        } @else if (falha === 'sem-acesso') {
          <app-empty-state icon="pi pi-lock" message="Ficha indisponível"
            description="Esta ficha não existe ou você não tem acesso."
            actionLabel="Voltar para as fichas" (action)="voltar()" />
          @if (textoPerdido(); as texto) {
            <app-texto-nao-salvo [texto]="texto" />
          }
        } @else {
          <app-empty-state icon="pi pi-exclamation-circle" message="Não foi possível abrir a ficha"
            description="Confira sua conexão." actionLabel="Tentar novamente" (action)="recarregar()" />
        }
      </div>
    } @else if (travada()) {
      <app-ficha-travada [ficha]="ficha()!" (voltar)="voltar()" />
    } @else if (ficha() && resumo()) {
      <div class="px-3">
        <app-aviso-mudou-fora [visivel]="deFora.pendente()" (atualizar)="deFora.atualizar()" />
      </div>
      @if (ajusteAberto(); as pedido) {
        <app-ficha-ajustes [pedido]="pedido" [fichaId]="pedido.fichaId" [isMestre]="true" [alvos]="alvosAjuste()!"
          [gloria]="resumo()!.gloria ?? null" [etapa]="resumo()!.renascimento ?? null" [companheiro]="companheiro()"
          (ajustesAlterados)="aoAjustarPeloDetalhe()" (painelFechado)="aoFecharAjuste()" />
      }

      <div class="ficha-e-mesa" [class.lado-a-lado]="mesaAoLado()">
        @if (comMesa() || mesaEmUso()) {
          @defer (on immediate) {
            <app-mesa-na-ficha [jogoId]="ficha()!.jogoId" [fichaId]="ficha()!.id" [resumo]="resumo()!" [aba]="nomeDaAba()"
              (emUso)="mesaEmUso.set($event)" (faixa)="faixaDaMesa.set($event)"
              (aoLado)="mesaAoLado.set($event)" />
          }
        }
        <app-ficha-header
          [ficha]="ficha()!"
          [resumo]="resumoDoCabecalho()!"
          [mostrarVida]="abaAtiva() !== 'sessao' && !somenteResumo()"
          [podeEditar]="podeEditar()"
          [mexe]="mexeNaFicha()"
          [podeDeletar]="podeDeletar()"
          [podeDuplicar]="podeDuplicar()"
          [mostrarBotaoVisibilidade]="mostrarPainelNpc() && !tela.painelAoLado()"
          [podeResetar]="podeResetar()"
          [podeConcederXp]="isMestre()"
          [xpProprio]="xpProprio()"
          [podeMarcar]="podeMarcar()"
          [resetando]="resetando()"
          [area]="area()"
          [animandoLevelUp]="fichaHeaderAnimando()"
          (voltarClick)="voltar()"
          (gloriaClick)="gloriaDe.set(ficha()!.id)"
          (vidaClick)="onTabChange('sessao')"
          (editarClick)="irParaEdicao()"
          (retratoClick)="abrirImagens()"
          [podeReabrir]="podeReabrir()"
          (reabrirClick)="abrirReabertura()"
          (deletarClick)="abrirConfirmacaoDeletar()"
          (duplicarClick)="abrirDuplicar()"
          [podeCriarCompanheiro]="podeCriarCompanheiro()"
          (novoCompanheiroClick)="dialogoCompanheiro.set('novo')"
          (visibilidadeClick)="drawerVisibilidadeAberto.set(true)"
          (tagsClick)="dialogTagsAberto.set(true)"
          [emCena]="emCena()"
          (cenaClick)="alternarCena()"
          (resetarClick)="abrirConfirmacaoReset()"
          (concederXpClick)="dialogXpVisivel.set(true)"
          (renascimentoClick)="dialogEtapaVisivel.set(true)"
          [atoDesfazivel]="atoDesfazivel()"
          (renascerClick)="dialogRenascerVisivel.set(true)"
          (desfazerClick)="atoADesfazer.set(atoDesfazivel())"
          (marcarClick)="abrirConfirmacaoStatus($event)"
        />

        @if (gloriaDe() === ficha()!.id) {
          <app-ficha-ajustes [painelGloria]="true" [fichaId]="ficha()!.id" [isMestre]="isMestre()" [alvos]="alvosAjuste()!"
            [encerrada]="ficha()!.status === 'MORTA' || ficha()!.status === 'ABANDONADA'"
            [gloria]="resumo()!.gloria ?? null" [etapa]="resumo()!.renascimento ?? null" [recarregar]="estadoMudou()"
            (ajustesAlterados)="aoMudarEstado()" (painelFechado)="gloriaDe.set(null)" />
        }

        <div class="corpo" [class.corpo--com-painel]="mostrarPainelNpc()"
          [style.--faixa-topo]="faixaDaMesa() && !tela.celular() ? '56px' : null">
          <div class="min-w-0">
            @if (ficha()!.status === 'RASCUNHO' && !somenteResumo()) {
              <div class="faixa-estado">
                <p-message severity="warn" icon="pi pi-pencil">Rascunho: falta finalizar a criação do personagem.</p-message>
                <app-ajuda chave="ficha.status" />
                @if (podeEditar() && !tela.celular()) {
                  <p-button label="Continuar no assistente" (onClick)="continuarNoAssistente()" />
                }
              </div>
            } @else if (ficha()!.status === 'MORTA' || ficha()!.status === 'ABANDONADA') {
              <div class="faixa-estado">
                <p-message severity="secondary" icon="pi pi-info-circle">
                  Este personagem está marcado como {{ ficha()!.status === 'MORTA' ? 'morto' : 'abandonado' }}.@if (!isMestre()) {&ngsp;A ficha é só para leitura; o Diário continua aberto.}
                </p-message>
              </div>
            }

            @if (somenteResumo()) {
              <app-minha-influencia [fichaId]="ficha()!.id" [jogoId]="ficha()!.jogoId" />
              <app-ficha-resumo-tab [resumo]="resumo()!" [ficha]="ficha()" [isMestre]="false" [recarregar]="estadoMudou()"
                (tituloMudou)="aoMudarTitulo($event)" />
            } @else {
              <p-tabs class="abas" [class.abas--embaixo]="abasEmbaixo()" [lazy]="true"
                [value]="abaAtiva()" (valueChange)="onTabChange($event)">
                <p-tablist (click)="mesaOnline()?.voltarAFicha()">
                  @for (aba of abas; track aba.id) {
                    <p-tab [value]="aba.id">
                      <i [class]="aba.icone" aria-hidden="true"></i>
                      <span>{{ aba.rotulo }}</span>
                      @if (aba.id === 'diario' && avisosDoMural()) {
                        <span class="ponto-novo" aria-hidden="true"></span>
                        <span class="p-hidden-accessible">, {{ rotuloDoMural(avisosDoMural()) }} no mural</span>
                      }
                    </p-tab>
                  }
                </p-tablist>

                <p-tabpanels>
                  <p-tabpanel value="sessao" class="px-3">
                    <ng-template #content>
                      @for (g of [geracao()]; track g) {
                        @if (visitadas().has('sessao')) {
                          <app-ficha-sessao-tab
                            [comLigacao]="comLigacao()"
                            [fichaId]="fichaId()!"
                            [jogoId]="ficha()!.jogoId"
                            [resumo]="resumo()!"
                            [isMestre]="isMestre()"
                            [companheiro]="companheiro()"
                            [ativa]="abaAtiva() === 'sessao'"
                            (estadoAlterado)="aoMudarEstado()"
                          />
                          @if (comProspeccao()) {
                            @defer (on immediate) {
                              <app-prospeccao [fichaId]="fichaId()!" [jogoId]="ficha()!.jogoId"
                                [isMestre]="isMestre()" [recarregar]="estadoMudou()" [nome]="ficha()!.nome"
                                [renascimento]="resumo()!.renascimento ?? null" [status]="ficha()!.status"
                                [companheiro]="!!ficha()!.donoFichaId" />
                            } @placeholder {
                              <p-skeleton height="4rem" />
                            }
                          }
                        }
                      }
                    </ng-template>
                  </p-tabpanel>

                  <p-tabpanel value="ficha">
                    <ng-template #content>
                      @if (visitadas().has('ficha')) {
                        @if (numerosSoDoMestre()) {
                          <p class="m-0 px-3 pt-3 text-sm text-color-secondary">Os números do companheiro são do Mestre.</p>
                        }
                        @if (mostrarAvisoDePontos()) {
                          <div class="faixa-estado">
                            <p-message severity="warn" icon="pi pi-exclamation-triangle">{{ textoDosPontos() }}</p-message>
                            <app-ajuda chave="ficha.pontos" [valores]="valoresPontos()" />
                            @if (!tela.celular()) {
                              <p-button [label]="rotuloDoBotao()" (onClick)="levelUpDialogVisivel.set(true)" />
                            }
                          </div>
                        }
                        @if (avisoDeHabilidade(); as aviso) {
                          <div class="faixa-estado">
                            <p-message severity="info" icon="pi pi-bolt">{{ aviso }}</p-message>
                            <p-button label="Ver habilidades" severity="secondary" [outlined]="true" (onClick)="verHabilidades()" />
                          </div>
                        }
                        <div #topoDaFicha></div>
                        <ng-template #seletorDeParte>
                          <div class="seletor-parte px-3 pt-3" [class.seletor-preso]="tela.celular()">
                            <p-selectbutton
                              [options]="opcoesDeParte()" optionLabel="rotulo" optionValue="id"
                              [allowEmpty]="false" [fluid]="true" ariaLabel="Parte da ficha"
                              [ngModel]="parteAberta()" (ngModelChange)="trocarParte($event)"
                            />
                          </div>
                        </ng-template>
                        @if (!emColunas()) {
                          <ng-container [ngTemplateOutlet]="seletorDeParte" />
                        }
                        <div [class.colunas]="emColunas()">
                          <!-- parte já aberta fica montada e só some: trocar não repete pedidos -->
                          @if (emColunas() || partesVistas().has('numeros')) {
                            <div class="min-w-0 parte-numeros" [hidden]="!emColunas() && parteAberta() !== 'numeros'">
                              <app-ficha-resumo-tab
                                [comLigacao]="comLigacao()"
                                parte="numeros"
                                [resumo]="resumo()!"
                                [ficha]="ficha()"
                                [isMestre]="isMestre()"
                                [avisarExcesso]="!mostrarAvisoDePontos()"
                                [recarregar]="estadoMudou()"
                              />
                              @if (loadingAtributos()) {
                                <div class="p-3"><p-skeleton height="10rem" /></div>
                              } @else if (erroAtributos() && !atributos().length) {
                                <div role="alert" class="p-3">
                                  <app-empty-state icon="pi pi-exclamation-circle" message="Não foi possível carregar os atributos"
                                    description="Confira sua conexão." actionLabel="Tentar novamente" (action)="carregarListas(fichaId()!)" />
                                </div>
                              } @else {
                                @if (ehNpcDoMestre()) {
                                  <app-pontos-npc class="block px-3 pt-3" [semLimite]="semLimite()" [salvando]="mudandoLimite()"
                                    [nivel]="ficha()!.nivel" [companheiro]="companheiro()" [linhas]="aMais()"
                                    [bonusAMais]="resumo()!.pontos?.bonusAMais ?? []" (semLimiteMudou)="mudarLimite($event)" />
                                }
                                <app-ficha-atributos-tab
                                  [comLigacao]="comLigacao()"
                                  [isMestre]="isMestre()"
                                  [atributos]="atributos()"
                                  [origens]="resumo()!.origens?.atributos"
                                  [limitadorAtributo]="tetoDeAtributo()"
                                  [pontosAtributoTotal]="pontosAtributo().total"
                                  [pontosAtributoUsados]="pontosAtributo().usados"
                                  [semLimite]="semLimite()"
                                />
                              }
                            </div>
                          }
                          <div class="min-w-0" [hidden]="parteAberta() === 'numeros'">
                            @if (emColunas() && comAptidoes()) {
                              <ng-container [ngTemplateOutlet]="seletorDeParte" />
                            }
                            @if (comAptidoes() && partesVistas().has('aptidoes')) {
                              <div class="parte-aptidoes" [hidden]="parteAberta() !== 'aptidoes'">
                                @if (loadingAptidoes()) {
                                  <div class="p-3"><p-skeleton height="10rem" /></div>
                                } @else if (erroAptidoes() && !aptidoes().length) {
                                  <div role="alert" class="p-3">
                                    <app-empty-state icon="pi pi-exclamation-circle" message="Não foi possível carregar as aptidões"
                                      description="Confira sua conexão." actionLabel="Tentar novamente" (action)="carregarListas(fichaId()!)" />
                                  </div>
                                } @else {
                                  <app-ficha-aptidoes-tab
                                    [comLigacao]="comLigacao()"
                                    [aptidoes]="aptidoes()"
                                    [origens]="resumo()?.origens?.aptidoes"
                                    [jogoId]="ficha()!.jogoId"
                                    [daFicha]="daFicha()"
                                    [fichaId]="fichaId()!"
                                    [isMestre]="isMestre()"
                                    [podeDarSorte]="isMestre() && ficha()!.status !== 'MORTA' && ficha()!.status !== 'ABANDONADA'"
                                    (aptidoesAlteradas)="aoMudarNumeros()"
                                  />
                                }
                              </div>
                            }
                            @if (partesVistas().has('personagem')) {
                              <div class="parte-personagem" [hidden]="parteAberta() !== 'personagem'">
                                @if (!isMestre()) {
                                  <app-minha-influencia [fichaId]="ficha()!.id" [jogoId]="ficha()!.jogoId" />
                                }
                                <app-ficha-resumo-tab
                                  [comLigacao]="comLigacao()"
                                  parte="personagem"
                                  [resumo]="resumo()!"
                                  [ficha]="ficha()"
                                  [isMestre]="isMestre()"
                                  [aparencia]="aparencia()"
                                  [podeEditar]="mexeNaFicha()"
                                  [veNumeroSorte]="podeEditar()"
                                  (editarAparencia)="editarAparencia()"
                                  (abrirDialogXp)="dialogXpVisivel.set(true)"
                                  [recarregar]="estadoMudou()"
                                  (ajustesAlterados)="aoMudarNumeros()"
                                  (xpCorrigido)="aoCorrigirXp()"
                                  (tituloMudou)="aoMudarTitulo($event)"
                                />
                                <div #habilidades>
                                @defer (on immediate) {
                                  <app-ficha-habilidades
                                    [fichaId]="fichaId()!"
                                    [jogoId]="ficha()!.jogoId"
                                    [nome]="ficha()!.nome"
                                    [podeEditar]="mexeNaFicha() && ficha()!.status !== 'MORTA' && ficha()!.status !== 'ABANDONADA'"
                                    [recarregar]="estadoMudou()"
                                    [progressao]="progressao()"
                                    [classe]="ficha()!.classeNome ?? ''"
                                    [classeId]="ficha()!.classeId"
                                    [nivel]="ficha()!.nivel"
                                    [isMestre]="isMestre()"
                                    (mudou)="relerProgressao()"
                                  />
                                } @placeholder {
                                  <p-skeleton height="7rem" />
                                }
                                </div>
                              </div>
                            }
                          </div>
                        </div>
                      }
                    </ng-template>
                  </p-tabpanel>

                  <p-tabpanel value="vantagens" class="px-3">
                    <ng-template #content>
                      @if (numerosSoDoMestre()) {
                        <p class="m-0 pt-3 text-sm text-color-secondary">Os números do companheiro são do Mestre.</p>
                      }
                      @for (g of [geracao()]; track g) {
                        @if (visitadas().has('vantagens')) {
                          <app-ficha-vantagens-tab
                            [fichaId]="fichaId()!"
                            [jogoId]="ficha()!.jogoId"
                            [podeAumentarNivel]="mexeNaFicha() && !numerosSoDoMestre()"
                            [isMestre]="isMestre()"
                            [ativa]="abaAtiva() === 'vantagens'"
                            (vantagensAlteradas)="relerResumo()"
                            (verItem)="verNaMochila()"
                          />
                        }
                      }
                    </ng-template>
                  </p-tabpanel>

                  <p-tabpanel value="mochila" class="px-3">
                    <ng-template #content>
                      @for (g of [geracao()]; track g) {
                        @if (visitadas().has('mochila')) {
                          @defer (on immediate) {
                            <app-ficha-equipamentos-tab
                              [fichaId]="fichaId()!"
                              [jogoId]="ficha()!.jogoId"
                              [podeEditar]="mexeNaFicha()"
                              [isMestre]="isMestre()"
                              [ehDono]="ficha()!.jogadorId === userIdNumber()"
                              [ativa]="abaAtiva() === 'mochila'"
                              [rascunho]="ficha()!.status === 'RASCUNHO'"
                              [encerrada]="ficha()!.status === 'MORTA' || ficha()!.status === 'ABANDONADA'"
                              [alvos]="alvosAjuste()!"
                              (inventarioAlterado)="aoMudarInventario()"
                            />
                          } @placeholder {
                            <p-skeleton height="10rem" />
                          }
                        }
                      }
                    </ng-template>
                  </p-tabpanel>

                  <p-tabpanel value="diario" class="px-3">
                    <ng-template #content>
                      @if (visitadas().has('diario')) {
                        <div class="pt-3">
                          <p-selectbutton
                            [options]="secoesDoDiario()" optionLabel="rotulo" optionValue="id"
                            [allowEmpty]="false" [fluid]="true" ariaLabel="Parte do diário"
                            [ngModel]="secaoDoDiario()" (ngModelChange)="secaoDoDiario.set($event)"
                          />
                        </div>
                        @if (secaoDoDiario() === 'anotacoes') {
                          @defer (on immediate) {
                            <app-ficha-anotacoes-tab [fichaId]="fichaId()!" [userRole]="userRole()" [userId]="userIdNumber()"
                              [pedida]="anotacaoPedida()" [descricaoDaFicha]="ficha()!.descricao"
                              (pedidaAtendida)="anotacaoPedida.set(null)" />
                          } @placeholder {
                            <p-skeleton height="10rem" />
                          }
                        } @else if (secaoDoDiario() === 'mural') {
                          @defer (on immediate) {
                            <div class="pt-3">
                              <app-mural [jogoId]="ficha()!.jogoId" [ativo]="abaAtiva() === 'diario'" />
                            </div>
                          } @placeholder {
                            <p-skeleton height="10rem" />
                          }
                        } @else {
                          @defer (on immediate) {
                            <app-ficha-galeria-tab
                              [fichaId]="fichaId()!" [userRole]="userRole()" [userId]="userIdNumber()"
                              [fichaJogadorId]="ficha()!.jogadorId ?? null" [npc]="ficha()!.isNpc"
                            />
                          } @placeholder {
                            <p-skeleton height="10rem" />
                          }
                        }
                      }
                    </ng-template>
                  </p-tabpanel>
                </p-tabpanels>
              </p-tabs>
            }
          </div>

          @if (mostrarPainelNpc()) {
            <aside class="painel-npc p-3">
              <app-npc-tags class="mb-4" inputId="npc-tags-painel" [fichaId]="fichaId()!" [jogoId]="ficha()!.jogoId"
                [tags]="ficha()!.tags" (mudou)="aoMudarTags($event)" [entregarDepois]="tagsChegaram" />
              @for (v of [versaoVisibilidade()]; track v) {
                <app-npc-visibilidade
                  [fichaId]="fichaId()!"
                  [jogoId]="ficha()!.jogoId"
                  [visivelGlobalmente]="ficha()!.visivelGlobalmente ?? false"
                  (visibilidadeAtualizada)="onVisibilidadeAtualizada($event)"
                />
              }
            </aside>
          }
        </div>
      </div>

      @if (tela.celular() && acaoDaTela(); as acao) {
        <app-barra-acoes [principal]="acao" />
      }
    }

    @if (mostrarPainelNpc()) {
      <p-dialog
        header="Tags do NPC"
        [visible]="dialogTagsAberto()"
        (visibleChange)="dialogTagsAberto.set($event)"
        [modal]="true"
        [draggable]="false"
        [resizable]="false"
        [style]="{ width: '30rem', maxWidth: '95vw' }"
      >
        @if (dialogTagsAberto()) {
          <app-npc-tags inputId="npc-tags-dialogo" [fichaId]="fichaId()!" [jogoId]="ficha()!.jogoId"
            [tags]="ficha()!.tags" (mudou)="aoMudarTags($event)" [entregarDepois]="tagsChegaram" />
        }
      </p-dialog>

      <p-dialog
        [visible]="drawerVisibilidadeAberto()"
        (visibleChange)="drawerVisibilidadeAberto.set($event)"
        [modal]="true"
        [draggable]="false"
        [resizable]="false"
        [style]="{ width: '30rem', maxWidth: '95vw' }"
        [closable]="!painelDoDialogo()?.salvando()"
        [closeOnEscape]="false"
      >
        <ng-template #header let-ariaLabelledBy="ariaLabelledBy">
          <div class="flex align-items-center gap-1">
            <h2 [id]="ariaLabelledBy" class="text-2xl font-semibold m-0">Visibilidade do NPC</h2>
            <app-ajuda chave="ficha.visibilidade" />
          </div>
        </ng-template>
        @if (drawerVisibilidadeAberto()) {
          <app-npc-visibilidade
            #painelDoDialogo
            [comBotao]="false"
            [fichaId]="fichaId()!"
            [jogoId]="ficha()!.jogoId"
            [visivelGlobalmente]="ficha()!.visivelGlobalmente ?? false"
            (visibilidadeAtualizada)="onVisibilidadeAtualizada($event)"
          />
        }
        <ng-template #footer>
          <p-button label="Fechar" severity="secondary" [text]="true" [disabled]="!!painelDoDialogo()?.salvando()"
            (onClick)="drawerVisibilidadeAberto.set(false)" />
          <p-button
            label="Salvar visibilidade"
            [disabled]="!painelDoDialogo()?.podeSalvar()"
            [loading]="!!painelDoDialogo()?.salvando()"
            (onClick)="painelDoDialogo()?.salvar()"
          />
        </ng-template>
      </p-dialog>
    }

    @if (isMestre()) {
      <p-dialog
        #dialogoXp
        header="Conceder XP"
        [visible]="dialogXpVisivel()"
        (visibleChange)="aoMudarVisivelXp($event)"
        [modal]="true"
        [draggable]="false"
        [resizable]="false"
        [style]="{ width: '26rem', maxWidth: '95vw' }"
      >
        <div class="flex flex-column gap-2">
          <label for="qtdXp" class="font-semibold">Quantidade de XP</label>
          <p-inputnumber
            inputId="qtdXp"
            inputmode="numeric"
            [ngModel]="quantidadeXp()"
            (ngModelChange)="quantidadeXp.set($event)"
            [min]="1"
            placeholder="Ex: 500"
            [fluid]="true"
          />
          <label for="motivoXp" class="font-semibold mt-2">Motivo</label>
          <textarea id="motivoXp" pTextarea class="w-full" rows="3" maxlength="500"
            aria-describedby="motivoXpAjuda" [disabled]="salvandoXp()" [ngModel]="motivoXp()" (ngModelChange)="motivoXp.set($event)"></textarea>
          <small id="motivoXpAjuda" class="text-color-secondary">Aparece no histórico do jogador.</small>
          @if (recuperaAoSubir()) {
            <p class="m-0 mt-2">Quem subir de nível recupera vida e essência.</p>
          }
        </div>
        <ng-template #footer>
          <p-button label="Cancelar" severity="secondary" [text]="true" (onClick)="fecharDialogXp()" />
          <p-button
            label="Conceder XP"
            [loading]="salvandoXp()"
            [disabled]="!quantidadeXp() || quantidadeXp()! < 1"
            (onClick)="concederXp()"
          />
        </ng-template>
      </p-dialog>
    }

    @if (dialogEtapaVisivel() && resumo()) {
      <app-anotar-renascimento-dialog
        [fichaId]="fichaId()!"
        [jogoId]="ficha()!.jogoId"
        [nome]="ficha()!.nome"
        [resumo]="resumo()!"
        (fechado)="dialogEtapaVisivel.set(false)"
        (salvo)="aoAnotarEtapa()"
        (acertar)="acertarAnteriores($event)"
      />
    }
    @if (dialogRenascerVisivel() && ficha() && resumo()) {
      <app-renascer-dialog
        [fichaId]="fichaId()!"
        [nome]="ficha()!.nome"
        [resumo]="resumo()!"
        [isNpc]="ficha()!.isNpc"
        (fechado)="dialogRenascerVisivel.set(false)"
        (fichaMudou)="relerResumo(true)"
        (feito)="aoRenascer($event)"
      />
    }
    @if (atoADesfazer(); as ato) {
      <app-desfazer-renascimento-dialog
        [fichaId]="fichaId()!"
        [ato]="ato"
        (fechado)="atoADesfazer.set(null)"
        (feito)="aoDesfazer()"
      />
    }
    @if (levelUpDialogVisivel() && ficha()) {
      @defer (on immediate) {
        <app-level-up-dialog
          [fichaId]="fichaId()!"
          [nivelNovo]="ficha()!.nivel"
          [fichaNome]="ficha()!.nome"
          [ajuste]="rotuloDosPontos() === 'Ajustar pontos'"
          [ehMestre]="isMestre()"
          (fechado)="levelUpDialogVisivel.set(false)"
          (distribuicaoSalva)="atualizarTudo()"
          (navegarParaVantagens)="onTabChange('vantagens')"
        />
      }
    }

    <p-dialog
      header="Duplicar ficha"
      [visible]="showDuplicarDialog()"
      (visibleChange)="showDuplicarDialog.set($event)"
      [modal]="true"
      [draggable]="false"
      [resizable]="false"
      [style]="{ width: '30rem', maxWidth: '95vw' }"
    >
      <div class="flex flex-column gap-3">
        @if (companheiro()) {
          <p class="text-color-secondary m-0">Cria outro companheiro igual, do mesmo dono.</p>
        } @else {
          <p class="m-0">A cópia começa como rascunho e leva:</p>
          <ul class="m-0 pl-4">
            <li>nível, XP{{ comRenascimento() ? ', renascimentos e ascensões' : '' }}</li>
            <li>atributos{{ comAptidoes() ? ', aptidões' : '' }}, vantagens e habilidades</li>
            <li>itens, dinheiro, títulos e dados de prospecção</li>
            <li>aparência e descrição</li>
          </ul>
          <p class="m-0 text-color-secondary">Não vão: imagens, anotações{{ companheirosFicamDeFora() ? ' e companheiros' : '' }}.</p>
          @if (!isMestre()) {
            <p class="m-0 text-color-secondary">Itens que só o Mestre entrega também não vão.</p>
          }
        }
        <div class="flex flex-column gap-2">
          <label for="novoNomeDuplicar" class="font-semibold">Nome da nova ficha</label>
          <input
            pInputText
            id="novoNomeDuplicar"
            type="text"
            class="w-full"
            autocomplete="off"
            [ngModel]="novoNomeDuplicar()"
            (ngModelChange)="novoNomeDuplicar.set($event)"
          />
        </div>
      </div>
      <ng-template #footer>
        <p-button label="Cancelar" severity="secondary" [text]="true" (onClick)="showDuplicarDialog.set(false)" />
        <p-button
          label="Duplicar ficha"
          [disabled]="!novoNomeDuplicar().trim()"
          [loading]="duplicando()"
          (onClick)="confirmarDuplicar()"
        />
      </ng-template>
    </p-dialog>

    @if (dialogoCompanheiro() && ficha()) {
      <app-companheiro-dialogo
        [jogoId]="ficha()!.jogoId"
        [donoId]="ficha()!.id"
        [donoNome]="ficha()!.nome"
        [nivel]="ficha()!.nivel"
        [ficha]="dialogoCompanheiro() === 'editar' ? ficha() : null"
        [mestre]="isMestre()"
        (criado)="companheiroCriado($event)"
        (salvo)="companheiroSalvo()"
        (fechou)="dialogoCompanheiro.set(null)"
      />
    }
  `,
  styles: [`
    :host {
      display: block;
    }

    .corpo {
      max-width: 75rem;
      margin: 0 auto;
    }

    .painel-npc {
      display: none;
    }

    @media (min-width: 992px) {
      .corpo--com-painel {
        display: grid;
        grid-template-columns: minmax(0, 2fr) minmax(0, 1fr);
        gap: 14px;
      }

      .painel-npc {
        display: block;
      }
    }

    /* o cabeçalho rola junto: preso no topo, nada fica por cima do seletor */
    .seletor-preso {
      position: sticky;
      top: 0;
      z-index: 2;
      padding-bottom: 7px;
      background: var(--app-fundo);
    }

    :host ::ng-deep .seletor-parte .p-togglebutton {
      min-height: 44px;
    }

    app-ficha-atributos-tab, app-ficha-vantagens-tab {
      --placar-fundo: var(--app-fundo);
      /* com a faixa da mesa presa no topo, o placar para logo abaixo dela */
      --placar-topo: var(--faixa-topo, 0px);
    }

    /* o placar de pontos para embaixo do seletor preso, que mede 44 + 7 + o respiro de cima */
    @media (max-width: 767px) {
      app-ficha-atributos-tab {
        --placar-topo: calc(51px + 1rem);
      }
    }

    /* a sobra vai para a última linha: sem isso a coluna alta esticaria o cabeçalho */
    .lado-a-lado { display: grid; grid-template-columns: minmax(0, 1fr) 366px; grid-template-rows: auto auto 1fr; }
    .lado-a-lado > * { grid-column: 1; min-width: 0; }
    .lado-a-lado > app-ficha-header { grid-row: 1; }
    .lado-a-lado > app-ficha-ajustes { grid-row: 2; }
    .lado-a-lado > .corpo { grid-row: 3; width: 100%; }
    .lado-a-lado > app-mesa-na-ficha { grid-column: 2; grid-row: 1 / -1; }

    .colunas {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 14px;
      align-items: start;
    }

    .faixa-estado {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 7px;
      padding: 14px 14px 0;
    }

    .faixa-estado p-message {
      flex: 1 1 12rem;
    }

    .abas {
      --p-tabs-tabpanel-background: transparent;
      --p-tabs-tabpanel-padding: 0;
    }

    /* o painel nasce em linha, e aí o recuo não vale para o conteúdo */
    :host ::ng-deep .abas p-tabpanel:not([hidden]) {
      display: block;
    }

    /* no celular as abas ficam embaixo: só posição */
    :host ::ng-deep .abas--embaixo .p-tablist {
      position: fixed;
      left: 0;
      right: 0;
      bottom: 0;
      z-index: 901;
      padding-bottom: env(safe-area-inset-bottom);
      background: var(--p-tabs-tablist-background);
      border-top: 1px solid var(--p-content-border-color);
    }

    .ponto-novo { width: 8px; height: 8px; border-radius: 50%; background: var(--p-primary-color); }

    :host ::ng-deep .abas p-tab {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 7px;
      min-height: 44px;
    }

    :host ::ng-deep .abas--embaixo p-tab {
      flex: 1 1 0;
      min-width: 0;
      min-height: 56px;
      flex-direction: column;
      gap: 2px;
      padding: 4px 0;
      font-size: 14px;
    }
  `],
})
export class FichaDetailComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private readonly voltarFecha = inject(VoltarFechaService);
  private fichaBusinessService = inject(FichaBusinessService);
  private fichasApiService = inject(FichasApiService);
  private configLoader = inject(ConfigLoaderService);
  private configStore = inject(ConfigStore);
  private fichasStore = inject(FichasStore);
  private authService = inject(AuthService);
  private contextService = inject(ContextService);
  private currentGameService = inject(CurrentGameService);
  private toastService = inject(ToastService);
  private confirmationService = inject(ConfirmationService);
  private destroyRef = inject(DestroyRef);
  private readonly injetorDaTela = inject(Injector);
  private readonly habilidadesApi = inject(FichaHabilidadeService);
  private documento = inject(DOCUMENT);
  protected readonly tela = inject(TelaCelular);
  protected readonly mesaOnline = viewChild(MesaNaFichaComponent);
  private readonly diario = viewChild(FichaAnotacoesTabComponent);
  private readonly abaVantagens = viewChild(FichaVantagensTabComponent);
  private readonly abaSessao = viewChild(FichaSessaoTabComponent);
  private readonly abaItens = viewChild(FichaEquipamentosTabComponent);
  private readonly abaGaleria = viewChild(FichaGaleriaTabComponent);
  private tempo = inject(TempoRealService);
  protected readonly painelDoDialogo = viewChild<NpcVisibilidadeComponent>('painelDoDialogo');

  protected readonly abas = ABAS;
  private readonly partes = inject(PartesJogoService);
  /** O que a ficha acrescenta à tabela do dado */
  protected readonly daFicha = computed(() => {
    const jogoId = this.ficha()?.jogoId;
    return dadoDaFicha(this.resumo(), !!jogoId && this.partes.ligada('PROSPECCAO', jogoId));
  });
  private readonly rolagens = inject(RolagensService);
  /** O que um efeito próprio de item pode mudar */
  protected readonly alvosAjuste = computed(() => {
    const resumo = this.resumo();
    return resumo ? alvosDoResumo(resumo) : undefined;
  });
  protected readonly comProspeccao = computed(() => this.partes.ligada('PROSPECCAO', this.ficha()?.jogoId));
  protected readonly recuperaAoSubir = computed(() => this.partes.subirRecupera(this.ficha()?.jogoId));
  protected readonly comRenascimento = computed(() => this.partes.ligada('RENASCIMENTO', this.ficha()?.jogoId));
  protected readonly comAptidoes = computed(() => this.partes.ligada('APTIDOES', this.ficha()?.jogoId));
  protected readonly valoresPontos = computed(() => ({
    pontos: this.comAptidoes() ? '3 de atributo, 3 de aptidão e 2 de vantagem' : '3 de atributo e 2 de vantagem',
  }));
  private readonly mural = inject(MuralNovosService);
  protected readonly rotuloDoMural = avisosNovos;
  /** Do jogo DA FICHA, que pode não ser o aberto no topo */
  protected readonly avisosDoMural = computed(() => {
    const jogoId = this.ficha()?.jogoId;
    return jogoId ? this.mural.novos(jogoId) : 0;
  });
  protected readonly secoesDoDiario = computed(() => {
    const novos = this.avisosDoMural();
    return SECOES_DO_DIARIO.map((s) => (s.id === 'mural' && novos ? { ...s, rotulo: `Mural (${novos})` } : s));
  });

  protected fichaId = signal<number | null>(null);

  // Dados
  protected ficha = signal<Ficha | null>(null);
  protected resumo = signal<FichaResumo | null>(null);
  /** Com toque ainda por enviar, ou sem rede, o topo mostra a mesma vida da aba Sessão */
  protected readonly resumoDoCabecalho = computed<FichaResumo | null>(() => {
    const resumo = this.resumo();
    const fila = this.filaDaFicha();
    const estado = fila?.estado();
    if (!resumo || !estado || (!fila!.pendentes() && fila!.situacao() === 'parada')) return resumo;
    return {
      ...resumo,
      vidaAtual: estado.vidaAtual,
      vidaTotal: estado.vidaTotal,
      essenciaAtual: resumo.essenciaTotal === null ? null : estado.essenciaAtual,
      essenciaTotal: resumo.essenciaTotal === null ? null : estado.essenciaTotal,
    };
  });
  private readonly filaDaFicha = signal<FilaFicha | null>(null);
  protected atributos = signal<FichaAtributoResponse[]>([]);
  protected aptidoes = signal<FichaAptidaoResponse[]>([]);

  // Tela
  protected loading = signal(true);
  protected loadingAtributos = signal(false);
  protected loadingAptidoes = signal(false);
  protected erro = signal<'sem-acesso' | 'falha' | 'saiu' | null>(null);
  protected aguardandoMestre = signal(false);
  private textoPreservado = inject(TextoPreservadoService);
  /** O que estava no editor do Diário quando o acesso caiu */
  protected textoPerdido = signal<string | null>(null);
  /** A fila da ficha de quem saiu: o que ficou sem salvar não some junto com a tela */
  private filaDeQuemSaiu = signal<FilaFicha | null>(null);
  protected textoDeQuemSaiu = computed(() => {
    const naoSalvas = this.filaDeQuemSaiu()?.naoSalvas() ?? [];
    return [
      this.aguardandoMestre() ? 'Quando o Mestre aprovar sua entrada, a ficha volta a abrir.' : '',
      naoSalvas.length ? `Não foi salvo: ${naoSalvas.map(descreverAcao).join(', ')}.` : '',
    ].filter(Boolean).join(' ');
  });
  protected erroAtributos = signal(false);
  protected erroAptidoes = signal(false);
  protected abaAtiva = signal<Aba>('sessao');
  /** Abas já abertas: só elas existem e só elas pedem dados */
  protected visitadas = signal<ReadonlySet<Aba>>(new Set());
  private readonly parte = signal<Parte>('numeros');
  private readonly topoDaFicha = viewChild<ElementRef<HTMLElement>>('topoDaFicha');
  /** Muda quando o conteúdo das abas abertas ficou velho */
  protected geracao = signal(0);
  /** A prospecção relê a cada valor novo */
  protected estadoMudou = signal(0);
  private readonly blocoDeHabilidades = viewChild<ElementRef<HTMLElement>>('habilidades');
  protected readonly progressao = signal<ProgressaoHabilidades | null>(null);
  private pedidoDeProgressao = 0;
  private fichaDaProgressao: number | null = null;
  /** O que faz a progressão ficar velha */
  private readonly chaveDaProgressao = computed(() => {
    const f = this.ficha();
    if (!f || this.somenteResumo() || !this.partes.ligada('HABILIDADES', f.jogoId)) return null;
    return `${f.id}:${f.nivel}:${f.classeId}:${this.estadoMudou()}`;
  });
  protected readonly avisoDeHabilidade = computed(() => {
    const p = this.progressao();
    if (!p?.podeAdicionar || !p.disponiveis.length || !this.podeEditar() || this.ficha()?.status !== 'ATIVA') return '';
    return p.disponiveis.length === 1
      ? `Habilidade nova disponível: ${p.disponiveis[0].nome}.`
      : `${p.disponiveis.length} habilidades novas disponíveis.`;
  });
  /** Muda quando o diálogo salva a visibilidade: o painel lateral se refaz */
  protected versaoVisibilidade = signal(0);
  protected secaoDoDiario = signal<'anotacoes' | 'imagens' | 'mural'>('anotacoes');
  /** Vindo da busca de anotações: o que abrir, e que o "Voltar" é para lá */
  private readonly location = inject(Location);
  protected readonly anotacaoPedida = signal<number | 'descricao' | null>(null);
  private veioDaBusca = false;

  // Diálogos
  protected drawerVisibilidadeAberto = signal(false);
  protected dialogTagsAberto = signal(false);
  protected showDuplicarDialog = signal(false);
  protected companheirosFicamDeFora = signal(false);
  protected dialogoCompanheiro = signal<'novo' | 'editar' | null>(null);
  private conferindoCompanheiros = false;
  protected novoNomeDuplicar = signal('');
  protected duplicando = signal(false);
  protected resetando = signal(false);
  protected fichaHeaderAnimando = signal(false);
  protected dialogXpVisivel = signal(false);
  protected dialogEtapaVisivel = signal(false);
  protected levelUpDialogVisivel = signal(false);
  /** O do resumo já acumula os renascimentos; 0 não mostra limite */
  protected tetoDeAtributo(): number {
    const daFicha = this.resumo()?.limitadorAtributo;
    return (daFicha === undefined ? this.nivelAtual()?.limitadorAtributo : daFicha) ?? 0;
  }
  protected dialogRenascerVisivel = signal(false);
  protected atoADesfazer = signal<AtoDeRenascimento | null>(null);
  protected atoDesfazivel = signal<AtoDeRenascimento | null>(null);
  protected quantidadeXp = signal<number | null>(null);
  protected motivoXp = signal('');
  private readonly dialogoXp = viewChild<Dialog>('dialogoXp');
  protected salvandoXp = signal(false);

  /** Papel no jogo DA FICHA, que pode não ser o jogo aberto no topo */
  protected isMestre = computed(() => {
    const f = this.ficha();
    return !!f && this.fichaBusinessService.ehMestreNoJogo(f.jogoId);
  });
  protected comLigacao = computed(() => {
    const f = this.ficha();
    return !!f && this.fichaBusinessService.ligaNaConfiguracao(f.jogoId);
  });
  protected userIdNumber = computed(() => Number(this.authService.currentUser()?.id ?? 0));
  protected userRole = computed<'MESTRE' | 'JOGADOR'>(() => (this.isMestre() ? 'MESTRE' : 'JOGADOR'));

  protected podeEditar = computed(() => {
    const f = this.ficha();
    return !!f && this.fichaBusinessService.canEdit(f);
  });
  /** Ficha morta ou abandonada é só leitura para o jogador; o Mestre segue mexendo */
  protected readonly mexeNaFicha = computed(() => this.podeEditar() && (this.isMestre() || !this.encerrada()));
  protected companheiro = computed(() => ehCompanheiro(this.ficha()));
  /** Ficha cujos feitos de Glória estão abertos */
  protected readonly gloriaDe = signal<number | null>(null);
  /** O Mestre devolve a rascunho a ficha ativa que ainda não renasceu */
  protected podeReabrir = computed(() => {
    const f = this.ficha();
    const vidas = this.resumo()?.renascimento;
    return !!f && this.isMestre() && f.status === 'ATIVA' && !f.isNpc && !this.companheiro()
      && !vidas?.renascimentos && !vidas?.ascensoes;
  });
  /** Sem saldo de pontos, o jogador daria ao companheiro o que quisesse */
  protected numerosSoDoMestre = computed(() => this.companheiro() && !this.isMestre());
  /** O servidor só apaga NPC */
  protected podeDeletar = computed(() => this.isMestre() && !!this.ficha()?.isNpc);
  /** Companheiro, só o Mestre duplica */
  protected podeDuplicar = computed(() => this.companheiro()
    ? this.isMestre() && this.partes.ligada('COMPANHEIROS', this.ficha()?.jogoId)
    : this.isMestre() || this.podeEditar());
  protected xpProprio = computed(() => this.companheiro()
    && this.partes.evolucaoCompanheiro(this.ficha()?.jogoId) === 'XP_PROPRIO');
  protected podeCriarCompanheiro = computed(
    () => this.isMestre() && this.ficha()?.status === 'ATIVA' && !this.companheiro()
      && this.partes.ligada('COMPANHEIROS', this.ficha()?.jogoId));
  protected podeResetar = computed(() => this.isMestre());
  protected podeMarcar = computed(() => this.isMestre() && this.ficha()?.status === 'ATIVA');
  protected mostrarPainelNpc = computed(() => !!this.ficha()?.isNpc && this.isMestre());
  private readonly cenaApi = inject(CenaApiService);
  /** Nulo: ainda lendo, falhou ou não é o Mestre olhando um NPC */
  protected readonly emCena = signal<boolean | null>(null);
  /** Só ficha e jogo: releitura da ficha não repete o pedido */
  private readonly npcDaCena = computed(() =>
    this.mostrarPainelNpc() ? `${this.ficha()!.jogoId}:${this.ficha()!.id}` : '');
  protected readonly lerCena = effect((aoLimpar) => {
    const chave = this.npcDaCena();
    this.emCena.set(null);
    if (!chave) return;
    const [jogoId, fichaId] = chave.split(':').map(Number);
    const pedido = untracked(() => this.cenaApi.ler(jogoId).subscribe({
      next: (cena) => this.emCena.set(cena.npcs.some((n) => n.fichaId === fichaId)),
      error: () => {},
    }));
    aoLimpar(() => pedido.unsubscribe());
  });

  protected alternarCena(): void {
    const ficha = this.ficha()!;
    const entra = !this.emCena();
    this.cenaApi.porNpcs(ficha.jogoId, [ficha.id], entra).subscribe({
      next: () => {
        if (this.ficha()?.id !== ficha.id) return;
        this.emCena.set(entra);
        this.toastService.success(`${ficha.nome} ${entra ? 'entrou em cena' : 'saiu de cena'}.`);
      },
      error: (falha) => this.toastService.error(erroDaCena(falha)),
    });
  }

  /** Jogador olhando um NPC: só o resumo (só o ADMIN com liberação chega a vê-lo) */
  protected somenteResumo = linkedSignal<boolean, boolean>({
    source: () => !!this.ficha()?.isNpc && !this.isMestre(),
    // sessão caída não é troca de papel: a tela (e o texto aberto) fica como estava até o login
    computation: (novo, anterior) => (this.authService.currentUser() ? novo : (anterior?.value ?? novo)),
  });
  /** Do jogador, com a própria ficha em jogo: o Mestre usa o Painel */
  protected readonly comMesa = computed(() => {
    const f = this.ficha();
    return !!f && !this.isMestre() && !this.somenteResumo() && f.status === 'ATIVA'
      && f.jogadorId === this.userIdNumber() && this.partes.mesaAberta(f.jogoId);
  });
  /** A tela da mesa ou a janela de rolar aberta: fica até fechar, mesmo com a mesa encerrada */
  protected readonly mesaEmUso = linkedSignal({ source: () => this.ficha()?.id, computation: () => false });
  /** Um valor só: como fonte solta, o linkedSignal voltaria a falso a cada abrir e fechar da mesa */
  private readonly mesaMontada = computed(() => this.comMesa() || this.mesaEmUso());
  /** Some junto com a mesa, que é destruída sem avisar */
  protected readonly faixaDaMesa = linkedSignal({ source: this.mesaMontada, computation: () => false });
  /** A mesa numa coluna à direita da ficha; some junto com ela, como a faixa */
  protected readonly mesaAoLado = linkedSignal({ source: this.mesaMontada, computation: () => false });
  /** Do NPC o Jogador tem só o nome e as imagens: nada mais se pede */
  protected travada = computed(() => {
    const f = this.ficha();
    return !!f && npcTravado(f);
  });
  /** Com a mesa ao lado, as duas colunas da aba Ficha só cabem na tela larga */
  protected emColunas = computed(() => this.tela.fichaEmColunas() && !this.mostrarPainelNpc()
    && (!this.mesaAoLado() || this.tela.larga()));
  /** Em colunas, Números está sempre à esquerda e a parte aberta é a da direita */
  protected parteAberta = computed<Parte>(() => {
    const parte = this.parte();
    const aptidoes = this.comAptidoes();
    if (this.emColunas()) return parte === 'personagem' || !aptidoes ? 'personagem' : 'aptidoes';
    return parte === 'aptidoes' && !aptidoes ? 'numeros' : parte;
  });
  protected opcoesDeParte = computed(() =>
    PARTES.filter((p) => (p.id !== 'numeros' || !this.emColunas()) && (p.id !== 'aptidoes' || this.comAptidoes())),
  );
  /** Partes já abertas desta ficha */
  protected partesVistas = linkedSignal<{ ficha: number | null; aberta: Parte }, ReadonlySet<Parte>>({
    source: () => ({ ficha: this.fichaId(), aberta: this.parteAberta() }),
    computation: ({ ficha, aberta }, antes) =>
      new Set([...(antes?.source.ficha === ficha ? antes.value : []), aberta]),
  });

  protected nomeDaAba = computed(() => ABAS.find((a) => a.id === this.abaAtiva())?.rotulo ?? '');
  protected abasEmbaixo = computed(() => this.tela.celular() && !this.tela.deitado());

  protected nivelAtual = computed(() => {
    const f = this.ficha();
    if (!f || this.configStore.jogoId() !== f.jogoId) return null;
    return this.configStore.niveis().find((n) => n.nivel === f.nivel) ?? null;
  });

  protected pontosAtributo = computed(() => {
    const usados = this.atributos().reduce((soma, a) => soma + a.base + a.nivel, 0);
    // De NPC e companheiro, os pontos são do Mestre
    const total = (this.ficha()?.isNpc || this.companheiro()) && !this.isMestre()
      ? 0 : usados + (this.resumo()?.pontosAtributoDisponiveis ?? 0);
    return { usados, total };
  });

  /** O que o Mestre acabou de tocar, até o servidor responder */
  private limitePedido = signal<boolean | null>(null);
  protected semLimite = computed(() => this.limitePedido() ?? semLimiteDePontos(this.ficha()));
  protected ehNpcDoMestre = computed(() => this.isMestre() && (!!this.ficha()?.isNpc || this.companheiro()));
  protected aMais = computed(() => linhasAMais(this.resumo()?.pontos));
  protected mudandoLimite = computed(() => this.limitePedido() !== null);

  protected mudarLimite(semLimite: boolean): void {
    const id = this.fichaId();
    if (!id || this.mudandoLimite()) return;
    this.limitePedido.set(semLimite);
    this.fichasApiService.updateFicha(id, { semLimiteDePontos: semLimite }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.limitePedido.set(null);
        if (id !== this.fichaId()) return;
        this.ficha.update((f) => f && { ...f, semLimiteDePontos: semLimite });
        this.atualizarTudo();
      },
      // O interceptor avisa; o interruptor volta ao que está gravado
      error: () => this.limitePedido.set(null),
    });
  }

  private pontos = computed(() => {
    const r = this.resumo();
    return [
      { quantos: r?.pontosAtributoDisponiveis ?? 0, de: 'atributo' },
      { quantos: r?.pontosAptidaoDisponiveis ?? 0, de: 'aptidão' },
      { quantos: r?.pontosVantagemDisponiveis ?? 0, de: 'vantagem' },
    // Sem limite, passar do total não é dívida
    ].filter((p) => (this.semLimite() ? p.quantos > 0 : p.quantos !== 0));
  });
  protected mostrarAvisoDePontos = computed(
    () => !this.companheiro() && this.pontos().length > 0 && this.podeEditar() && this.ficha()?.status === 'ATIVA',
  );
  protected textoDosPontos = computed(() => {
    const frase = (verbo: string, lista: { quantos: number; de: string }[]) => {
      const partes = lista.map((p, i) => {
        const n = Math.abs(p.quantos);
        return `${n} ${i === 0 ? (n === 1 ? 'ponto ' : 'pontos ') : ''}de ${p.de}`;
      });
      const ultima = partes.pop();
      return ultima ? `${verbo} ${partes.length ? `${partes.join(', ')} e ${ultima}` : ultima}` : '';
    };
    const sobra = frase(this.isMestre() ? 'O personagem tem' : 'Você tem', this.pontos().filter((p) => p.quantos > 0));
    const falta = frase('Retire', this.pontos().filter((p) => p.quantos < 0));
    return [sobra && `${sobra} para usar.`, falta && `${falta}.`].filter(Boolean).join(' ');
  });

  /** Com saldo negativo o que se faz é retirar: "Distribuir" contradiz o aviso */
  protected rotuloDosPontos = computed(() =>
    this.pontos().some((p) => p.quantos < 0) ? 'Ajustar pontos' : 'Distribuir pontos',
  );

  /** Pontos de tipos diferentes não se somam: a faixa diz quantos há de cada */
  protected rotuloDoBotao = computed(() => {
    const [primeiro, ...outros] = this.pontos();
    const nome = this.rotuloDosPontos();
    return nome === 'Distribuir pontos' && primeiro && !outros.length ? `${nome} (${primeiro.quantos})` : nome;
  });

  /** A ação fixa no celular; as outras abas têm a própria */
  protected acaoDaTela = computed<AcaoBarra | null>(() => {
    const aba = this.abaAtiva();
    if (this.ficha()?.status === 'RASCUNHO') {
      return this.podeEditar() && (aba === 'ficha' || aba === 'sessao')
        ? { id: 'continuar', rotulo: 'Continuar no assistente', icone: 'pi pi-pencil', executar: () => this.continuarNoAssistente() }
        : null;
    }
    if (aba !== 'ficha' || !this.mostrarAvisoDePontos()) return null;
    return { id: 'distribuir', rotulo: this.rotuloDoBotao(), icone: 'pi pi-arrow-circle-up', executar: () => this.levelUpDialogVisivel.set(true) };
  });

  protected readonly aparencia = signal<AparenciaResposta | null>(null);

  /** Sem resposta, o bloco não aparece: o resto da ficha não depende dele */
  private carregarAparencia(id: number, calado = false): void {
    // Companheiro não tem aparência
    if (this.companheiro()) return;
    this.fichasApiService.getAparencia(id).pipe(calado ? emSilencio() : identity).subscribe({
      next: (aparencia) => {
        if (id === this.fichaId()) this.aparencia.set(aparencia);
      },
      // o interceptor avisa
      error: () => {},
    });
  }

  protected editarAparencia(): void {
    const id = this.fichaId();
    if (id) this.router.navigate([this.area(), 'fichas', id, 'edit'], { queryParams: { passo: 1 } });
  }

  private readonly filas = inject(FilaSessaoService);
  private readonly participantes = inject(ParticipanteBusinessService);
  private conferenciaDeSumico: { id: number; avisos: (() => void)[] } | null = null;
  /** Avisos de 403 à espera de saber se a pessoa saiu do jogo */
  private avisosSegurados: (() => void)[] = [];
  private sondando = false;

  /** Muda só quando é outra ficha ou outro jogo */
  private noCanal = computed(() => {
    const f = this.ficha();
    return f ? `${f.id}:${f.jogoId}` : null;
  });
  private noCanal$ = toObservable(this.noCanal).pipe(
    map((chave) => chave?.split(':').map(Number) ?? null),
  );

  /** Vida, essência e dados não têm texto digitado: relê na hora */
  private ouvirEstado(): void {
    this.noCanal$
      .pipe(
        switchMap((c) => (c ? this.tempo.ficha(c[0]) : EMPTY)),
        filter((parte) => parte === 'estado' || parte === 'prospeccao'),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((parte) => {
        // Na Sessão, a leitura da própria aba já avisa quando o valor muda
        if (parte === 'estado' && this.abaAtiva() === 'sessao' && !this.somenteResumo()) return;
        this.estadoMudou.update((n) => n + 1);
        this.relerResumo(true);
      });
  }

  /** O resto espera a pessoa terminar o que está digitando */
  protected readonly deFora = aoMudarFora(
    this.noCanal$.pipe(
      switchMap((c) =>
        c
          ? merge(
              this.tempo.ficha(c[0]).pipe(filter((parte) => parte !== 'estado' && parte !== 'prospeccao')),
              this.tempo.doJogo('fichas', c[1]),
              this.tempo.doJogo('participantes', c[1]),
              // Sem o 'tudo': na reconexão o serviço de regras já confere o pacote
              this.tempo.versoesDasRegras().pipe(
                filter((e) => e !== 'tudo' && e.jogoId === c[1]),
                map(() => 'regras' as const),
              ),
            )
          : EMPTY,
      ),
    ),
    (mudancas) => this.relerDeFora(mudancas.includes('regras')),
  );

  /** Só a resposta do último pedido de resumo vale */
  private pedidoResumo = 0;

  /** Banido, removido ou pendente não espera o diálogo fechar: pergunta na hora se ainda participa */
  private ouvirParticipacao(): void {
    this.noCanal$
      .pipe(
        switchMap((c) => (c ? this.tempo.doJogo('participantes', c[1]) : EMPTY)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(() => this.conferirAcesso(() => {}));
  }

  /** A aba Dados não conhece ficha: o personagem aberto deixa lá o dado dele */
  private anotarAtalhoDosDados(): void {
    effect(() => {
      const ficha = this.ficha();
      if (!ficha) return;
      const daFicha = this.daFicha();
      const dado = this.partes.dadoDosTestes(ficha.jogoId);
      const personagem = !ficha.isNpc && !this.companheiro();
      untracked(() => (personagem && daFicha && dado
        ? this.rolagens.guardarAtalho({ fichaId: ficha.id, nome: ficha.nome, dado, daFicha })
        : this.rolagens.soltarAtalho(ficha.id)));
    });
  }

  constructor() {
    this.ouvirEstado();
    this.ouvirParticipacao();
    this.anotarAtalhoDosDados();
    effect(() => {
      this.chaveDaProgressao();
      untracked(() => this.relerProgressao());
    });
    const jogoDaFicha = computed(() => this.ficha()?.jogoId);
    effect(() => {
      const jogoId = jogoDaFicha();
      if (jogoId) untracked(() => this.mural.carregar(jogoId));
    });
    // A barra de abas avisa a altura: a barra de ações senta em cima e a página reserva o fim
    effect(() => {
      const pronta = !this.loading() && !this.erro() && !this.somenteResumo();
      const abas = this.abasEmbaixo() && pronta ? 56 : 0;
      const faixa = this.tela.celular() && pronta && this.faixaDaMesa() ? 56 : 0;
      this.alturaDasAbas(abas + faixa);
    });
    this.destroyRef.onDestroy(() => this.alturaDasAbas(0));
    // O Mestre desligou as aptidões com elas abertas: volta para Números, no endereço também
    effect(() => {
      if (this.comAptidoes() || this.parte() !== 'aptidoes' || !this.ficha()) return;
      this.parte.set('numeros');
      untracked(() => {
        if (this.abaAtiva() === 'ficha') this.gravarNoEndereco('ficha');
      });
    });
    const acesso = inject(AcessoNegadoService);
    this.destroyRef.onDestroy(acesso.ouvir((avisar) => this.conferirAcesso(avisar)));
    this.destroyRef.onDestroy(acesso.ouvirSumico(() => this.conferirSumico()));
    this.destroyRef.onDestroy(acesso.ouvirFichaNaoAchada(
      (fichaId, avisar) => (fichaId === this.fichaId() ? this.conferirSumico(avisar) : avisar())));
  }

  ngOnInit(): void {
    let primeira = true;
    // paramMap, e não snapshot: duplicar troca de ficha sem recriar a tela
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((parametros) => {
      const id = Number(parametros.get('id'));
      const pedida = primeira ? this.route.snapshot.queryParamMap.get('aba') : null;
      const parte = primeira ? this.route.snapshot.queryParamMap.get('parte') : null;
      this.parte.set(PARTES.find((p) => p.id === parte)?.id ?? 'numeros');
      const primeiraDaRota = primeira;
      // O convite do retrato, ao terminar a criação, cai direto em Imagens
      if (primeira && pedida === 'diario' && this.route.snapshot.queryParamMap.get('secao') === 'imagens') {
        this.secaoDoDiario.set('imagens');
      }
      // Quem veio de "Já renasceu antes" para dar o XP do ciclo atual
      const conceder = primeira && !!this.route.snapshot.queryParamMap.get('conceder');
      if (primeira) {
        const anotacao = this.route.snapshot.queryParamMap.get('anotacao');
        this.anotacaoPedida.set(anotacao === 'descricao' ? anotacao : Number(anotacao) || null);
        this.veioDaBusca = !!this.route.snapshot.queryParamMap.get('daBusca');
      } else {
        this.anotacaoPedida.set(null);
        this.veioDaBusca = false;
      }
      primeira = false;
      if (!Number.isInteger(id) || id <= 0) {
        this.erro.set('sem-acesso');
        this.loading.set(false);
        return;
      }
      this.fichaId.set(id);
      this.limpar();
      this.pedidoDeAjuste.set(null);
      if (primeiraDaRota) this.lerPedidoDoEndereco(id);
      this.carregarFicha(id, pedida);
      if (conceder) this.dialogXpVisivel.set(true);
    });
  }

  /** O texto de quem perdeu o acesso só existe nesta tela: o layout não a recria */
  seguraTela(): boolean {
    return this.textoPerdido() !== null;
  }

  /** Guarda da rota: o voltar do aparelho não pode levar a anotação em andamento */
  podeSair(): boolean | Promise<boolean> {
    // Conta bloqueada ou sessão vencida: perguntar "Descartar?" seguraria a ficha na tela
    // sem ninguém logado. Sai já, e o texto vai para a tela de entrada.
    if (!this.authService.currentUser() && !this.authService.saiu?.()) {
      const texto = this.diario()?.textoNaoSalvo() ?? this.textoPerdido();
      if (texto) this.textoPreservado.texto.set(texto);
      return true;
    }
    return this.diario()?.podeSair() ?? true;
  }

  private limpar(): void {
    this.ficha.set(null);
    this.resumo.set(null);
    this.atributos.set([]);
    this.aptidoes.set([]);
    this.aparencia.set(null);
    this.visitadas.set(new Set());
    this.geracao.update((g) => g + 1);
    this.levelUpDialogVisivel.set(false);
    this.dialogXpVisivel.set(false);
    this.dialogEtapaVisivel.set(false);
    this.dialogRenascerVisivel.set(false);
    this.atoADesfazer.set(null);
    this.motivoXp.set('');
    this.drawerVisibilidadeAberto.set(false);
    this.dialogTagsAberto.set(false);
    this.showDuplicarDialog.set(false);
    this.dialogoCompanheiro.set(null);
    this.conferindoCompanheiros = false;
    this.duplicando.set(false);
    this.novoNomeDuplicar.set('');
  }

  /** Onde fica anotado, no aparelho, o jogo de uma ficha já aberta por inteiro */
  private chaveDaFichaCompleta(id: number): string {
    return `ficha-completa:${this.authService.currentUser()?.id ?? 0}:${id}`;
  }

  /**
   * Jogo cujas regras dá para pedir junto com a ficha, ou `null`. Só quando já se sabe que
   * a ficha não vai aparecer em modo só resumo.
   */
  private jogoEsperado(id: number): number | null {
    const naLista = this.fichasStore.fichas().find((f) => f.id === id);
    if (this.contextService.ehMestreAtivo()) return naLista?.jogoId ?? this.currentGameService.currentGameId();
    if (naLista) return naLista.isNpc ? null : naLista.jogoId;
    return this.jaAbertaPorInteiro(id);
  }

  /** Jogo anotado de quando a ficha foi aberta por inteiro neste aparelho */
  private jaAbertaPorInteiro(id: number): number | null {
    try {
      return Number(localStorage.getItem(this.chaveDaFichaCompleta(id))) || null;
    } catch {
      return null;
    }
  }

  private anotarFichaCompleta(id: number, jogoId: number | null): void {
    try {
      if (jogoId === null) localStorage.removeItem(this.chaveDaFichaCompleta(id));
      else localStorage.setItem(this.chaveDaFichaCompleta(id), String(jogoId));
    } catch {
      // Sem armazenamento: só não adianta da próxima vez
    }
  }

  /** Um 403 com a ficha aberta: pergunta ao servidor se ainda se participa do jogo dela */
  private conferirAcesso(avisar: () => void): void {
    const id = this.fichaId();
    if (this.erro() === 'saiu') return;
    if (!id) return avisar();
    this.avisosSegurados.push(avisar);
    if (this.sondando) return;
    this.sondando = true;
    const soltar = () => {
      this.sondando = false;
      this.avisosSegurados.splice(0).forEach((a) => a());
    };
    this.fichasApiService.sondarFicha(id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: soltar,
      error: (erro: { status?: number; error?: { message?: string } }) => {
        if (id !== this.fichaId() || erro.status !== 403 || !erro.error?.message?.includes('não participa')) {
          return soltar();
        }
        this.sondando = false;
        this.avisosSegurados = [];
        this.perderAcesso(id);
      },
    });
  }

  /**
   * Gravação ou leitura da ficha voltou 404: se ela deixou de existir, a tela é a de quem abre o
   * endereço, e os avisos de "não encontrada" não saem por cima. Se existe, saem como sempre.
   */
  private conferirSumico(avisar?: () => void): void {
    const id = this.fichaId();
    // A tela já diz que ela não está disponível
    if (this.erro() === 'sem-acesso') return;
    if (!id || this.erro()) return avisar?.();
    const noAr = this.conferenciaDeSumico?.id === id;
    const conferencia = noAr ? this.conferenciaDeSumico! : { id, avisos: [] as (() => void)[] };
    if (avisar) conferencia.avisos.push(avisar);
    if (noAr) return;
    this.conferenciaDeSumico = conferencia;
    const soltar = () => {
      this.conferenciaDeSumico = null;
      conferencia.avisos.splice(0).forEach((a) => a());
    };
    // Saindo da tela a conferência é cortada sem resposta: o que esperava por ela sai
    const esquecer = this.destroyRef.onDestroy(soltar);
    this.fichasApiService.sondarFicha(id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        esquecer();
        soltar();
      },
      error: (erro: { status?: number }) => {
        esquecer();
        if (id !== this.fichaId() || erro.status !== 404) return soltar();
        this.conferenciaDeSumico = null;
        // A própria abertura da ficha pode já ter mostrado a tela
        if (this.erro()) return;
        // O que esperava envio não tem mais onde entrar; as filas das outras fichas ficam
        this.filas.abrir(id).descartar();
        this.textoPerdido.set(this.diario()?.textoNaoSalvo() ?? null);
        this.limpar();
        this.loading.set(false);
        this.erro.set('sem-acesso');
      },
    });
  }

  /** Tira da tela tudo o que era da ficha; sobra o que explica e a saída */
  private perderAcesso(id: number): void {
    const fila = this.filas.abrir(id);
    const jogoId = this.ficha()?.jogoId ?? fila.ficha()?.jogoId;
    this.filaDeQuemSaiu.set(fila);
    // Antes de limpar: o editor vai junto com a tela
    this.textoPerdido.set(this.diario()?.textoNaoSalvo() ?? null);
    this.limpar();
    this.loading.set(false);
    this.erro.set('saiu');
    // O jogo do topo também deixa de valer
    this.authService.getUserInfo().subscribe({ error: () => {} });
    if (!jogoId) return;
    this.participantes.meuStatus(jogoId).subscribe({
      next: (p) => {
        if (id === this.fichaId()) this.aguardandoMestre.set(p?.status === 'PENDENTE');
      },
      error: () => {},
    });
  }

  protected irParaMeusJogos(): void {
    this.router.navigate(['/jogador/jogos']);
  }

  /** Ficha já aberta por inteiro pede ficha e resumo juntos, mesmo sem estar em nenhuma lista */
  private lerFicha(id: number) {
    return this.jaAbertaPorInteiro(id)
      ? this.fichaBusinessService.loadFichaCompleta(id, true)
      : this.fichaBusinessService.loadFichaCompleta(id);
  }

  private carregarFicha(id: number, abaPedida: string | null): void {
    this.filaDaFicha.set(this.filas.abrir(id));
    this.loading.set(true);
    this.erro.set(null);
    this.aparencia.set(null);
    this.aguardandoMestre.set(false);
    this.textoPerdido.set(null);
    // O que foi adiantado para a ficha anterior não serve a esta
    this.configLoader.descartarAdiantado();
    const esperado = this.jogoEsperado(id);
    if (esperado) this.configLoader.adiantar(esperado);
    // Sem tela, a resposta não pode trocar o seletor de quem já foi para outra
    this.lerFicha(id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: ({ ficha, resumo }) => {
        if (id !== this.fichaId()) return;
        // Antes de mostrar: o resto da tela já vale para o jogo e o papel da ficha
        this.mudarParaOJogo(ficha.jogoId);
        // Só agora se sabe o jogo: é sob ele que "Voltar ao jogo" acha esta tela
        guardarUltimaTela(ficha.jogoId, this.router.url);
        this.ficha.set(ficha);
        this.resumo.set(resumo);
        this.loading.set(false);
        if (this.somenteResumo()) {
          this.configLoader.descartarAdiantado();
          this.anotarFichaCompleta(id, null);
          return;
        }
        this.anotarFichaCompleta(id, ficha.jogoId);
        this.carregarAparencia(id);
        this.configLoader.carregar(ficha.jogoId).subscribe();
        this.configLoader.descartarAdiantado();
        // As regras são as do jogo da ficha, não as do jogo do topo
        this.partes.reler(ficha.jogoId);
        const fora = ficha.status === 'RASCUNHO' || ficha.status === 'MORTA' || ficha.status === 'ABANDONADA';
        this.abrirAba(ABAS.find((a) => a.id === abaPedida)?.id ?? (fora ? 'ficha' : 'sessao'));
      },
      error: (err: { status?: number }) => {
        if (id !== this.fichaId()) return;
        this.configLoader.descartarAdiantado();
        if (this.erro() === 'saiu') return;
        this.erro.set(err.status === 404 || err.status === 403 ? 'sem-acesso' : 'falha');
        this.loading.set(false);
      },
    });
  }

  /** Para o layout: o seletor pode passar para este jogo sem recriar a tela */
  jogoDaTela(): number | null {
    return this.ficha()?.jogoId ?? null;
  }

  /** A ficha é de outro jogo: o seletor passa para ele, com o papel que a pessoa tem lá. */
  private mudarParaOJogo(jogoId: number): void {
    if (jogoId === this.currentGameService.currentGameId()) return;
    const area = this.router.url.startsWith('/mestre/') ? 'MESTRE' : 'JOGADOR';
    const doJogo = this.contextService.contextOptions().filter((o) => o.jogoId === jogoId);
    const opcao = doJogo.find((o) => o.type === area) ?? doJogo[0];
    if (opcao && this.currentGameService.availableGames().some((j) => j.id === jogoId)) {
      this.contextService.selecionar(opcao);
    }
  }

  protected recarregar(): void {
    const id = this.fichaId();
    if (id) this.carregarFicha(id, this.abaAtiva());
  }

  /** Depois de uma mudança grande: relê ficha e resumo sem sumir com a tela */
  protected atualizarTudo(): void {
    const id = this.fichaId();
    if (!id) return;
    this.lerFicha(id).subscribe({
      next: ({ ficha, resumo }) => {
        if (id !== this.fichaId()) return;
        this.ficha.set(ficha);
        this.pedidoResumo++;
        this.resumo.set(resumo);
        this.visitadas.set(new Set([this.abaAtiva()]));
        this.geracao.update((g) => g + 1);
        this.carregarAparencia(id);
        if (this.abaAtiva() === 'ficha') this.carregarListas(id);
      },
      // o interceptor avisa
      error: () => {},
    });
  }

  /** Outra pessoa mexeu: relê o que está na tela sem recriar nada */
  private relerDeFora(regrasMudaram: boolean): void {
    const id = this.fichaId();
    const atual = this.ficha();
    if (!id || !atual) return;
    if (regrasMudaram && !this.somenteResumo()) {
      this.configLoader.recarregar(atual.jogoId).subscribe(() => this.relerDeFora(false));
      return;
    }
    this.lerFicha(id).pipe(emSilencio()).subscribe({
      next: ({ ficha, resumo }) => {
        if (id !== this.fichaId()) return;
        this.avisarQueRenasceu(resumo);
        this.ficha.set(ficha);
        this.pedidoResumo++;
        this.resumo.set(resumo);
        this.estadoMudou.update((n) => n + 1);
        if (this.somenteResumo()) return;
        this.carregarAparencia(id, true);
        if (this.visitadas().has('ficha')) this.carregarListas(id, true);
        this.abaSessao()?.atualizarFicha(ficha);
        this.abaVantagens()?.relerDeFora(ficha, resumo!);
        this.abaItens()?.reler();
        this.abaGaleria()?.reler();
        this.diario()?.reler();
      },
      error: (erro: { status?: number; error?: { message?: string } }) => {
        if (id !== this.fichaId() || (erro.status !== 403 && erro.status !== 404)) return;
        // Quem saiu do jogo (ou voltou a pendente) é com a sonda, que precisa da ficha em tela
        if (erro.status === 403 && erro.error?.message?.includes('não participa')) return;
        this.ficha.set(null);
        this.erro.set('sem-acesso');
      },
    });
  }

  /** Item equipado empresta vantagem, condição e habilidade: o que já está montado relê */
  protected aoMudarInventario(): void {
    this.estadoMudou.update((n) => n + 1);
    this.relerResumo(false, (resumo) => this.abaVantagens()?.relerDeFora(this.ficha()!, resumo));
  }

  protected relerResumo(calado = false, depois?: (resumo: FichaResumo) => void): void {
    const id = this.fichaId();
    if (!id || this.travada()) return;
    const n = ++this.pedidoResumo;
    this.fichasApiService.getFichaResumo(id).pipe(emSilencio(calado)).subscribe({
      next: (resumo) => {
        if (id !== this.fichaId() || n !== this.pedidoResumo) return;
        this.resumo.set(resumo);
        depois?.(resumo);
      },
      error: () => {},
    });
  }

  /** Da gaveta da vantagem: ela tem entrada no histórico e sai antes de o endereço mudar */
  protected verNaMochila(): void {
    afterNextRender(() => this.voltarFecha.depois(() => this.onTabChange('mochila')), { injector: this.injetorDaTela });
  }

  /** Ajuste ou Sorte: resumo, atributos e aptidões mudam juntos */
  protected aoMudarNumeros(): void {
    const id = this.fichaId();
    if (!id) return;
    this.relerResumo();
    this.carregarListas(id, true);
  }

  /** O topo muda na hora, sem reler a ficha */
  protected aoMudarTitulo(titulo: string | null): void {
    this.ficha.update((f) => (f && (f.titulo ?? null) !== titulo ? { ...f, titulo } : f));
  }

  protected aoAnotarEtapa(): void {
    this.dialogEtapaVisivel.set(false);
    this.atualizarTudo();
  }

  protected acertarAnteriores(vezes: { r: number; a: number }): void {
    this.dialogEtapaVisivel.set(false);
    void this.router.navigate(['/mestre/fichas', this.fichaId(), 'renascimentos-anteriores'], { queryParams: vezes });
  }

  protected aoRenascer(tipo: TipoRenascimento): void {
    this.dialogRenascerVisivel.set(false);
    this.toastService.success(`${this.ficha()!.nome} ${tipo === 'ASCENSAO' ? 'ascendeu' : 'renasceu'}.`);
    this.atualizarTudo();
  }

  protected aoDesfazer(): void {
    this.atoADesfazer.set(null);
    this.atoDesfazivel.set(null);
    this.toastService.success('Desfeito.');
    this.atualizarTudo();
  }

  /** Quem olha a própria ficha fica sabendo quando o Mestre faz o ato */
  private avisarQueRenasceu(novo: FichaResumo | null): void {
    const antes = this.resumo()?.renascimento;
    const depois = novo?.renascimento;
    if (this.isMestre() || !antes || !depois) return;
    const ascendeu = depois.ascensoes > antes.ascensoes;
    if (!ascendeu && depois.renascimentos <= antes.renascimentos) return;
    const cheio = novo!.vidaAtual >= novo!.vidaTotal;
    const oque = novo!.essenciaTotal === null ? ' Vida cheia.' : ' Vida e essência cheias.';
    this.toastService.success(`${this.ficha()!.nome} ${ascendeu ? 'ascendeu' : 'renasceu'}.${cheio ? oque : ''}`);
  }

  /** Só o Mestre, e só em quem já renasceu ou ascendeu: ficha nova não pede nada */
  protected readonly lerAtosDaFicha = effect(() => {
    const id = this.fichaId();
    const etapa = this.resumo()?.renascimento;
    const feitos = (etapa?.renascimentos ?? 0) + (etapa?.ascensoes ?? 0);
    const chave = id && this.isMestre() && etapa && feitos > 0 ? `${id}:${etapa.renascimentos}:${etapa.ascensoes}` : '';
    untracked(() => {
      if (chave === this.chaveDosAtos) return;
      this.chaveDosAtos = chave;
      this.atoDesfazivel.set(null);
      if (!chave) return;
      // Sem cancelar na releitura do resumo: a chave não muda e o pedido não seria refeito
      this.fichasApiService.renascimentos(id!).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: (atos) => {
          if (chave === this.chaveDosAtos) this.atoDesfazivel.set(atos.find((a) => a.podeDesfazer) ?? null);
        },
        // Servidor antigo não tem a rota
        error: () => {},
      });
    });
  });
  private chaveDosAtos = '';

  protected relerProgressao(): void {
    const id = this.chaveDaProgressao() === null ? null : this.ficha()!.id;
    const pedido = ++this.pedidoDeProgressao;
    if (id !== this.fichaDaProgressao) this.progressao.set(null);
    this.fichaDaProgressao = id;
    if (id === null) return;
    this.habilidadesApi.progressao(id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (p) => {
        // Servidor antigo pode responder outra coisa: sem as listas, a tela fica como era
        if (pedido === this.pedidoDeProgressao) this.progressao.set(p?.disponiveis && p.proximas ? p : null);
      },
      // Numa releitura, o que está na tela continua valendo
      error: () => {},
    });
  }

  protected verHabilidades(): void {
    this.trocarParte('personagem');
    afterNextRender(() => this.blocoDeHabilidades()?.nativeElement.scrollIntoView({ block: 'start' }),
      { injector: this.injetorDaTela });
  }

  /** Dar ajuste aberto pelo detalhe de um número ou por `?ajustar=` (o Painel do Mestre) */
  protected readonly pedidoDeAjuste = signal<(PedidoDeAjuste & { fichaId: number }) | null>(null);
  /** O pedido só vale para o Mestre, na ficha em que foi feito e com o personagem em jogo */
  protected readonly ajusteAberto = computed(() => {
    const pedido = this.pedidoDeAjuste();
    return pedido && pedido.fichaId === this.ficha()?.id && this.isMestre() && !this.encerrada() && this.resumo()
      ? pedido : null;
  });
  private readonly encerrada = computed(() => ['MORTA', 'ABANDONADA'].includes(this.ficha()?.status ?? ''));

  acoesDoNumero({ alvo, configId, nome }: NumeroTocado) {
    const ficha = this.ficha();
    if (!ficha || !this.isMestre()) return null;
    const tela = alvo === 'BONUS' ? 'bonus' : alvo === 'ATRIBUTO' ? 'atributos' : 'regras';
    return {
      ajustar: this.encerrada() ? null
        : () => this.pedidoDeAjuste.set({ fichaId: ficha.id, alvo, alvoConfigId: configId ?? null }),
      regra: this.comLigacao()
        ? () => void this.router.navigate(['/mestre/config', tela], tela === 'regras' ? {} : { queryParams: { busca: nome } })
        : null,
    };
  }

  protected aoAjustarPeloDetalhe(): void {
    this.estadoMudou.update((n) => n + 1);
    this.aoMudarNumeros();
  }

  protected aoFecharAjuste(): void {
    this.pedidoDeAjuste.set(null);
  }

  private lerPedidoDoEndereco(id: number): void {
    const query = this.route.snapshot.queryParamMap;
    const alvo = ALVOS_DE_AJUSTE.find((a) => a === query.get('ajustar'));
    if (!alvo) return;
    this.pedidoDeAjuste.set({ fichaId: id, alvo, alvoConfigId: Number(query.get('config')) || null });
    // Sai do endereço já na leitura: limpar só ao fechar se perdia no "voltar", e recarregar reabria
    void this.router.navigate([], {
      relativeTo: this.route, queryParams: { ajustar: null, config: null }, queryParamsHandling: 'merge', replaceUrl: true,
    });
  }

  protected aoMudarEstado(): void {
    this.estadoMudou.update((n) => n + 1);
    // Item usado na Sessão muda a mochila que já está montada
    this.abaItens()?.reler();
    this.relerResumo();
  }

  protected onTabChange(valor: unknown): void {
    const aba = ABAS.find((a) => a.id === valor)?.id;
    if (!aba || aba === this.abaAtiva()) return;
    if (!this.mesaOnline()?.voltarAFicha()) return this.abrirAba(aba);
    // A gaveta tem uma entrada no histórico: primeiro ela sai, depois o endereço muda.
    // `depois` só espera essa saída se a gaveta já tiver sido desmontada
    afterNextRender(() => this.voltarFecha.depois(() => this.abrirAba(aba)), { injector: this.injetorDaTela });
  }

  protected abrirImagens(): void {
    this.secaoDoDiario.set('imagens');
    this.onTabChange('diario');
  }

  protected trocarParte(parte: Parte): void {
    if (parte === this.parteAberta()) return;
    this.parte.set(parte);
    this.gravarNoEndereco('ficha');
    // Volta ao começo do conteúdo, se a pessoa já tinha descido
    const topo = this.topoDaFicha()?.nativeElement;
    if (topo && topo.getBoundingClientRect().top < 0) topo.scrollIntoView({ block: 'start' });
  }

  /** replaceUrl: o voltar do aparelho sai da ficha e o F5 fica onde estava */
  private gravarNoEndereco(aba: Aba): void {
    const parte = this.parte() === 'numeros' ? null : this.parte();
    // Fora da aba Ficha a parte sai do endereço
    const queryParams = aba === 'ficha' ? { aba, parte } : parte ? { aba, parte: null } : { aba };
    this.router.navigate([], { relativeTo: this.route, queryParams, queryParamsHandling: 'merge', replaceUrl: true });
  }

  private abrirAba(aba: Aba): void {
    this.abaAtiva.set(aba);
    this.visitadas.update((v) => new Set(v).add(aba));
    const id = this.fichaId();
    // Relê a cada visita: XP, pontos, vantagens e itens mudam estes números
    if (aba === 'ficha' && id) this.carregarListas(id);
    this.gravarNoEndereco(aba);
  }

  protected carregarListas(id: number, calada = false): void {
    if (!calada) {
      this.erroAtributos.set(false);
      this.erroAptidoes.set(false);
    }
    this.loadingAtributos.set(this.atributos().length === 0);
    this.fichaBusinessService.loadAtributos(id).pipe(emSilencio(calada)).subscribe({
      next: (atributos) => {
        if (id !== this.fichaId()) return;
        this.atributos.set(atributos);
        this.loadingAtributos.set(false);
      },
      error: () => {
        if (id !== this.fichaId()) return;
        // Na releitura de fora, o que está na tela continua valendo
        if (!calada) this.erroAtributos.set(true);
        this.loadingAtributos.set(false);
      },
    });
    this.loadingAptidoes.set(this.aptidoes().length === 0);
    this.fichaBusinessService.loadAptidoes(id).pipe(emSilencio(calada)).subscribe({
      next: (aptidoes) => {
        if (id !== this.fichaId()) return;
        this.aptidoes.set(aptidoes);
        this.loadingAptidoes.set(false);
      },
      error: () => {
        if (id !== this.fichaId()) return;
        // Na releitura de fora, o que está na tela continua valendo
        if (!calada) this.erroAptidoes.set(true);
        this.loadingAptidoes.set(false);
      },
    });
  }

  /** O que está fixo embaixo: as abas e, no celular, a faixa da mesa */
  private alturaDasAbas(px: number): void {
    const raiz = this.documento.documentElement;
    if (px) raiz.style.setProperty('--barra-abas-altura', `calc(${px}px + env(safe-area-inset-bottom))`);
    else raiz.style.removeProperty('--barra-abas-altura');
  }

  /** O PrimeNG só lê closeOnEscape ao abrir e fecha por conta própria: o Escape é tratado aqui */
  protected aoApertarEscape(): void {
    if (!this.painelDoDialogo()?.salvando()) this.drawerVisibilidadeAberto.set(false);
  }

  protected aoMudarTags(tags: string[]): void {
    this.ficha.update((f) => (f ? { ...f, tags } : f));
    this.toastService.success('Tags salvas.');
  }

  protected readonly tagsChegaram = (fichaId: number, tags: string[]): void => {
    if (this.ficha()?.id === fichaId) this.aoMudarTags(tags);
    else this.toastService.success('Tags salvas.');
  };

  protected onVisibilidadeAtualizada(update: NpcVisibilidadeUpdate): void {
    this.ficha.update((f) => (f ? { ...f, visivelGlobalmente: update.visivelGlobalmente } : f));
    // Senão o painel continua com a lista antiga e, ao salvar, apaga o que o diálogo gravou.
    // Quando é o próprio painel que salva, não se refaz: o aviso dele sumiria junto
    if (this.drawerVisibilidadeAberto()) this.versaoVisibilidade.update((v) => v + 1);
  }

  protected concederXp(): void {
    const fichaId = this.fichaId();
    const ficha = this.ficha();
    const qtd = this.quantidadeXp();
    if (!fichaId || !ficha || !qtd || qtd < 1 || this.salvandoXp()) return;
    const nivelAntes = ficha.nivel;
    const motivo = this.motivoXp().trim();
    this.salvandoXp.set(true);
    this.fichasApiService.concederXp(fichaId, qtd, ...(motivo ? [motivo] as const : [])).subscribe({
      next: (atualizada) => {
        this.dialogXpVisivel.set(false);
        this.quantidadeXp.set(null);
        this.motivoXp.set('');
        this.salvandoXp.set(false);
        this.toastService.success('XP concedido.');
        if (atualizada.nivel > nivelAntes) this.onLevelUp(atualizada.nivel, atualizada.nome);
        this.atualizarTudo();
      },
      error: () => this.salvandoXp.set(false),
    });
  }

  /** O motivo escrito não some calado */
  protected fecharDialogXp(): void {
    if (!this.motivoXp().trim()) return this.dialogXpVisivel.set(false);
    // Enviando, "Descartar" enganaria: o XP chega do mesmo jeito
    const enviando = this.salvandoXp();
    this.confirmationService.confirm({
      header: enviando ? 'Ainda salvando' : 'Descartar o motivo?',
      message: enviando
        ? 'O XP ainda pode ser concedido. Se sair e o envio falhar, o texto se perde.'
        : 'O que você escreveu ainda não foi salvo.',
      acceptButtonProps: { label: enviando ? 'Sair' : 'Descartar' },
      rejectButtonProps: { label: enviando ? 'Esperar' : 'Continuar editando', severity: 'secondary', outlined: true },
      accept: () => {
        this.dialogXpVisivel.set(false);
        this.motivoXp.set('');
      },
    });
  }

  protected aoMudarVisivelXp(visivel: boolean): void {
    if (visivel || !this.dialogXpVisivel()) return;
    this.fecharDialogXp();
    // o p-dialog já se escondeu sozinho: mostra de novo enquanto pergunta
    const dialogo = this.dialogoXp();
    if (this.dialogXpVisivel() && dialogo) dialogo.visible = true;
  }

  /** XP corrigido pode baixar o nível: relê tudo sem recriar as abas */
  protected aoCorrigirXp(): void {
    this.relerDeFora(false);
  }

  private onLevelUp(nivelNovo: number, nome: string): void {
    this.toastService.levelUp(nivelNovo, nome);
    this.fichaHeaderAnimando.set(true);
    setTimeout(() => this.fichaHeaderAnimando.set(false), 1500);
    // O companheiro sobe junto com o dono e não distribui pontos
    if (!this.companheiro()) this.levelUpDialogVisivel.set(true);
  }

  /** As telas de navegação seguem o papel no jogo do topo, que é o que as rotas liberam */
  protected area(): '/mestre' | '/jogador' {
    return this.contextService.ehMestreAtivo() ? '/mestre' : '/jogador';
  }

  protected voltar(): void {
    // A busca guarda o que foi procurado no endereço: voltar no histórico a traz como estava
    if (this.veioDaBusca) {
      this.location.back();
      return;
    }
    const area = this.area();
    if (this.companheiro()) {
      this.router.navigate([area, 'fichas', this.ficha()!.donoFichaId]);
      return;
    }
    this.router.navigate([area, area === '/mestre' && this.ficha()?.isNpc ? 'npcs' : area === '/mestre' ? 'dashboard' : 'fichas']);
  }

  protected irParaEdicao(): void {
    // O assistente pede raça e classe: companheiro se edita no diálogo
    if (this.companheiro()) {
      this.dialogoCompanheiro.set('editar');
      return;
    }
    const id = this.fichaId();
    if (id) this.router.navigate([this.area(), 'fichas', id, 'edit']);
  }

  protected companheiroCriado(id: number): void {
    this.dialogoCompanheiro.set(null);
    this.router.navigate([this.area(), 'fichas', id]);
  }

  protected companheiroSalvo(): void {
    this.dialogoCompanheiro.set(null);
    this.atualizarTudo();
  }

  protected abrirDuplicar(): void {
    this.companheirosFicamDeFora.set(false);
    if (this.companheiro()) this.novoNomeDuplicar.set(`${this.ficha()?.nome} 2`);
    this.showDuplicarDialog.set(true);
    this.lerCompanheirosDaFicha((lista) => this.companheirosFicamDeFora.set(!!lista?.length));
  }

  /** `null`: não deu para saber. Um companheiro não tem os seus. */
  private lerCompanheirosDaFicha(usar: (lista: Ficha[] | null) => void): void {
    const ficha = this.ficha();
    if (!ficha) return;
    if (ehCompanheiro(ficha)) {
      usar([]);
      return;
    }
    // Um segundo toque enquanto a lista vem repetiria a pergunta
    if (this.conferindoCompanheiros) return;
    this.conferindoCompanheiros = true;
    this.fichasApiService
      .listCompanheiros(ficha.jogoId, ficha.id)
      .pipe(catchError(() => of(null)), takeUntilDestroyed(this.destroyRef))
      .subscribe((lista) => {
        this.conferindoCompanheiros = false;
        if (ficha.id === this.fichaId()) usar(lista);
      });
  }

  protected continuarNoAssistente(): void {
    const id = this.fichaId();
    if (!id) return;
    if (this.area() === '/jogador') this.router.navigate(['/jogador/fichas/criar'], { queryParams: { fichaId: id } });
    else this.irParaEdicao();
  }

  protected abrirConfirmacaoDeletar(): void {
    this.lerCompanheirosDaFicha((lista) => {
      const nome = this.ficha()?.nome ?? '';
      this.perguntarExclusao(
        perguntaComCompanheiros(nome, lista?.map((c) => c.nome) ?? null)
          ?? `Excluir a ficha "${nome}"? Não dá para desfazer.`);
    });
  }

  protected abrirReabertura(): void {
    const ficha = this.ficha();
    if (!ficha) return;
    this.confirmationService.confirm({
      header: 'Reabrir criação',
      message: `Reabrir a criação de ${ficha.nome}? A ficha volta a rascunho e o jogador pode refazer as compras até finalizar de novo.`,
      acceptButtonProps: { label: 'Reabrir criação' },
      rejectButtonProps: { label: 'Cancelar', severity: 'secondary', outlined: true },
      accept: () => this.fichasApiService
        .reabrirCriacao(ficha.id)
        .pipe(takeUntilDestroyed(this.destroyRef))
        // o interceptor avisa a recusa
        .subscribe({ next: () => this.atualizarTudo(), error: () => {} }),
    });
  }

  private perguntarExclusao(message: string): void {
    this.confirmationService.confirm({
      header: 'Excluir ficha',
      message,
      icon: 'pi pi-exclamation-triangle',
      acceptButtonProps: { label: 'Excluir ficha', severity: 'danger' },
      rejectButtonProps: { label: 'Cancelar', severity: 'secondary', outlined: true },
      accept: () => this.deletarFicha(),
    });
  }

  private textoDoReset(): { header: string; message: string } {
    const essencia = this.resumo()?.essenciaTotal !== null;
    const membros = this.partes.ligada('DANO_MEMBRO', this.ficha()?.jogoId);
    const partes = ['Vida', ...(essencia ? ['essência'] : []), ...(membros ? ['dano dos membros'] : [])];
    const lista = partes.length > 1 ? `${partes.slice(0, -1).join(', ')} e ${partes.at(-1)}` : partes[0];
    return {
      header: essencia ? 'Restaurar vida e essência' : 'Restaurar vida',
      message: `${lista} ${partes.length > 1 ? 'voltam' : 'volta'} ao total. Não dá para desfazer.`,
    };
  }

  protected abrirConfirmacaoReset(): void {
    this.confirmationService.confirm({
      ...this.textoDoReset(),
      icon: 'pi pi-refresh',
      acceptButtonProps: { label: 'Restaurar' },
      rejectButtonProps: { label: 'Cancelar', severity: 'secondary', outlined: true },
      accept: () => this.executarResetarEstado(),
    });
  }

  protected abrirConfirmacaoStatus(status: 'MORTA' | 'ABANDONADA'): void {
    if (status === 'ABANDONADA') {
      this.perguntarStatus(status, '');
      return;
    }
    this.lerCompanheirosDaFicha((lista) => this.perguntarStatus(status,
      lista?.some((c) => c.status === 'ATIVA') ? ' Os companheiros dele continuam em jogo.' : ''));
  }

  private perguntarStatus(status: 'MORTA' | 'ABANDONADA', aviso: string): void {
    const palavra = status === 'MORTA' ? 'morto' : 'abandonado';
    this.confirmationService.confirm({
      header: `Marcar como ${palavra}`,
      message: `Marcar "${this.ficha()?.nome}" como ${palavra}? A ficha continua guardada.${aviso}`,
      icon: 'pi pi-exclamation-triangle',
      acceptButtonProps: { label: `Marcar como ${palavra}`, severity: 'danger' },
      rejectButtonProps: { label: 'Cancelar', severity: 'secondary', outlined: true },
      accept: () => this.marcarStatus(status),
    });
  }

  private marcarStatus(status: 'MORTA' | 'ABANDONADA'): void {
    const id = this.fichaId();
    if (!id) return;
    this.fichasApiService.atualizarStatus(id, status).subscribe({
      next: () => {
        this.toastService.success('Situação do personagem atualizada.');
        this.atualizarTudo();
      },
      error: () => {},
    });
  }

  protected executarResetarEstado(): void {
    const id = this.fichaId();
    if (!id) return;
    this.resetando.set(true);
    this.fichasApiService.resetarEstado(id).subscribe({
      next: (resumo) => {
        this.resetando.set(false);
        if (id !== this.fichaId()) return;
        this.pedidoResumo++;
        // Restaurar não muda os atributos, e esta resposta vem sem as origens
        this.resumo.update((antes) => ({ ...resumo, origens: resumo.origens ?? antes?.origens }));
        this.geracao.update((g) => g + 1);
        this.toastService.success('Vida e essência restauradas.');
      },
      error: () => this.resetando.set(false),
    });
  }

  private deletarFicha(): void {
    const id = this.fichaId();
    if (!id) return;
    this.fichaBusinessService.deleteFicha(id).subscribe({
      next: () => {
        this.toastService.success('Ficha excluída.');
        this.voltar();
      },
      error: () => {},
    });
  }

  protected confirmarDuplicar(): void {
    const id = this.fichaId();
    const nome = this.novoNomeDuplicar().trim();
    if (!id || !nome || this.duplicando()) return;
    const dto: DuplicarFichaDto = { novoNome: nome, manterJogador: false };
    this.duplicando.set(true);
    this.fichaBusinessService.duplicarFicha(id, dto).subscribe({
      next: (copia) => {
        this.toastService.success(this.companheiro()
          ? `${copia.nome} criado.`
          : `Ficha "${copia.nome}" criada como rascunho.`);
        this.showDuplicarDialog.set(false);
        this.novoNomeDuplicar.set('');
        this.duplicando.set(false);
        this.router.navigate([this.area(), 'fichas', copia.fichaId]);
      },
      error: () => this.duplicando.set(false),
    });
  }
}
