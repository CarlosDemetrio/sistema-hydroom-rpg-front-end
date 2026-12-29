import { ehCompanheiro, PontosDaFicha, semLimiteDePontos } from '@core/models/ficha.model';
import { linhasAMais, PontosNpcComponent } from '@shared/components/pontos-npc/pontos-npc.component';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  Injector,
  OnInit,
  signal,
  untracked,
} from '@angular/core';
import { AuthService } from '@services/auth.service';
import {
  apagarRascunho,
  apagarRascunhos,
  gravarRascunho,
  lerRascunho,
  RascunhoCriacao,
  reporMudancas,
} from '@core/services/rascunho-criacao';
import { Location, NgTemplateOutlet } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { EMPTY, forkJoin, Observable, of, Subject, throwError } from 'rxjs';
import { emSilencio } from '@core/services/tempo-real/leitura-calada';
import { FichaItemService } from '@core/services/api/ficha-item.service';
import { Carga } from '@core/models/carga.model';
import { catchError, concatMap, debounceTime, map, switchMap, tap } from 'rxjs/operators';
import { ButtonDirective, ButtonIcon, ButtonLabel, ButtonModule } from 'primeng/button';
import { CardModule } from 'primeng/card';
import { MenuItem } from 'primeng/api';
import { MenuModule } from 'primeng/menu';
import { ProgressBarModule } from 'primeng/progressbar';
import { DialogModule } from 'primeng/dialog';
import { DrawerModule } from 'primeng/drawer';
import { MessageModule } from 'primeng/message';
import { SkeletonModule } from 'primeng/skeleton';
import { StepperModule } from 'primeng/stepper';

import {
  aplicarDistribuicao,
  comBrutos,
  RegrasCalculo,
  SnapshotFicha,
} from '@core/calculo/calculo-ficha';
import {
  APARENCIA_VAZIA,
  comparavel,
  normalizarAparencia,
  pendenciasDaAparencia,
  ROTULOS_APARENCIA,
  violacoes,
} from '@core/calculo/aparencia';
import { Aparencia, CampoAparencia } from '@core/models/aparencia.model';
import { CreateFichaDto, UpdateFichaDto } from '@core/models/dtos/ficha.dto';
import { ItemDoKit, KitInicial, SalvarKitDto } from '@core/models/kit-inicial.model';
import { soAsCompradas } from '@shared/utils/pelos-itens';
import { itensParaEquipar, dtoDoKit, kitComMudanca, saidaNaTroca, textoDoQueFalta, textoDoQueSaiu } from './kit-inicial';
import { ConfigApiService } from '@core/services/api/config-api.service';
import {
  EscolhaNoKit,
  StepEquipamentosComponent,
} from './steps/step-equipamentos/step-equipamentos.component';
import {
  FichaAptidaoResponse,
  FichaAtributoResponse,
  FichaPreview,
  FichaResumo,
  FichaStatus,
  FichaVantagemResponse,
} from '@core/models/ficha.model';
import { FichasApiService } from '@core/services/api/fichas-api.service';
import { ConfigLoaderService } from '@core/services/business/config-loader.service';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { PARTES } from '@core/services/regras/partes.catalogo';
import { ContextService } from '@core/services/context.service';
import { VersaoNovaService } from '@core/services/versao-nova.service';
import { faltando, travaDe } from '@shared/requisitos/requisitos';
import { VoltarDaTelaDirective } from '@shared/components/instalar/voltar-da-tela';
import { CurrentGameService } from '@core/services/current-game.service';
import { ConfigStore } from '@core/stores/config.store';
import { ToastService } from '@services/toast.service';
import { AcaoBarra } from '@shared/components/barra-acoes/barra-acoes.component';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { Vital } from '@shared/components/barra-saldo/barra-saldo.component';
import { EmptyStateComponent } from '@shared/components/empty-state.component';
import { FaixaComponent } from '@shared/components/tema';
import { ResumoAoVivoComponent } from '@shared/components/resumo-ao-vivo/resumo-ao-vivo.component';
import { WizardRodapeComponent } from '@shared/components/wizard-rodape/wizard-rodape.component';
import {
  EstadoSalvamento,
  FichaAptidaoEditavel,
  FichaAtributoEditavel,
  FormPasso1,
  TipoAptidaoComAptidoes,
} from './ficha-wizard.types';
import { StepAptidoesComponent } from './steps/step-aptidoes/step-aptidoes.component';
import { StepAtributosComponent } from './steps/step-atributos/step-atributos.component';
import { StepIdentificacaoComponent } from './steps/step-identificacao/step-identificacao.component';
import {
  FormPasso1Revisao,
  NumeracaoPassos,
  StepRevisaoComponent,
} from './steps/step-revisao/step-revisao.component';
import { StepVantagensComponent } from './steps/step-vantagens/step-vantagens.component';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';
import { VoltarFechaService } from '@shared/voltar-fecha/voltar-fecha.service';
import { ConfirmationService } from 'primeng/api';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { RecargaDeConta } from '@core/services/dono-da-aba';

type ChavePasso = 'quem' | 'atributos' | 'aptidoes' | 'vantagens' | 'equipamentos' | 'revisao';
const NOMES: Record<ChavePasso, string> = {
  quem: 'Quem é',
  atributos: 'Atributos',
  aptidoes: 'Aptidões',
  vantagens: 'Vantagens',
  equipamentos: 'Equipamentos',
  revisao: 'Revisão',
};
/** Equipamentos só existe com kit inicial */
const SEM_KIT_PASSOS: ChavePasso[] = ['quem', 'atributos', 'aptidoes', 'vantagens', 'revisao'];
const COM_KIT_PASSOS: ChavePasso[] = [
  'quem', 'atributos', 'aptidoes', 'vantagens', 'equipamentos', 'revisao',
];
const SEM_APTIDOES = PARTES.find((p) => p.chave === 'APTIDOES')!.recusa;

interface Falha {
  /** Raça ou classe recusada: oferece desfazer em vez de repetir */
  troca?: boolean;
  mensagem: string;
  /** Erros por campo do 400 ao concluir */
  campos: string[];
  /** Passos onde se resolve o que o concluir recusou */
  corrigir?: ('quem' | 'equipamentos')[];
  repetir: () => void;
}

type ErroHttp = {
  status?: number;
  error?: { message?: string; errors?: Record<string, string> };
  /** O valor gravado, para o campo oferecer a volta */
  voltar?: Partial<Record<CampoAparencia, number | string>>;
};

function mensagemDe(erro: ErroHttp): string {
  if (erro?.status === 0) return 'Sem conexão. O que você fez continua aqui.';
  return erro?.error?.message ?? 'Não foi possível salvar agora.';
}

function juntar(nomes: string[]): string {
  return nomes.length > 1 ? `${nomes.slice(0, -1).join(', ')} e ${nomes.at(-1)}` : nomes[0];
}

/**
 * Pontos de um passo (atributos ou aptidões): o que veio do servidor, o que está
 * na tela e o total do passo, fixado no carregamento (disponíveis + já gastos).
 */
/** O que o passo 1 manda para o servidor */
function escolhasDoPasso1(f: FormPasso1) {
  return {
    nome: f.nome.trim(),
    generoId: f.generoId,
    racaId: f.racaId,
    classeId: f.classeId,
    indoleId: f.indoleId,
    presencaId: f.presencaId,
    descricao: f.descricao ?? '',
  };
}

const marcaDaAparencia = (a: Aparencia | undefined) => JSON.stringify(normalizarAparencia(a));
const SEM_APARENCIA = marcaDaAparencia(APARENCIA_VAZIA);
function porChave<T extends { base: number }>(
  itens: T[],
  chave: (item: T) => number,
): Record<number, number> {
  return Object.fromEntries(itens.map((i) => [chave(i), i.base]));
}

const ESCOLHAS_DO_CATALOGO: (keyof FormPasso1)[] = [
  'generoId',
  'racaId',
  'classeId',
  'indoleId',
  'presencaId',
];

/** Um saldo estourado e o passo (número) em que se retira */
interface Excesso {
  nome: string;
  passo: number;
  texto: string;
}

const SEM_NOME = 'Sem um nome, este personagem não é guardado.';
const NAO_CRIADO = 'Este personagem ainda não foi guardado.';
const NAO_SALVOU = 'O que você fez por último não foi salvo.';
const MUDOU = 'Há alterações que ainda não foram salvas.';

type RespostaDaEdicao = 'salvar' | 'descartar' | 'continuar';

function criarDistribuicao<T extends { base: number; nivel?: number }>() {
  const estado = signal<'vazio' | 'carregando' | 'ok' | 'erro'>('vazio');
  const itens = signal<T[]>([]);
  const salvos = signal<T[]>([]);
  const total = signal(0);
  /** Valores de antes do "Zerar", para o "Desfazer" */
  const antes = signal<number[] | null>(null);
  const gasto = (lista: T[]) => lista.reduce((s, i) => s + i.base + (i.nivel ?? 0), 0);

  return {
    estado,
    itens,
    salvos,
    total,
    antes,
    restantes: computed(() => total() - gasto(itens())),
    mudou: () => itens().some((item, i) => item.base !== salvos()[i]?.base),
    receber(lista: T[], disponiveis: number) {
      itens.set(lista);
      salvos.set(lista);
      total.set(disponiveis + gasto(lista));
      antes.set(null);
      estado.set('ok');
    },
    esquecer() {
      estado.set('vazio');
      itens.set([]);
      salvos.set([]);
      total.set(0);
      antes.set(null);
    },
  };
}

/**
 * Casca da criação de personagem (smart): cinco ou seis passos, gravação do rascunho,
 * retomada, saldo e resumo ao vivo. Cada passo é um componente sem serviço.
 */
const TOQUE_DUPLO_MS = 400;

@Component({
  selector: 'app-ficha-wizard',
  providers: [ConfirmationService],
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(window:beforeunload)': 'aoFechar($event)' },
  imports: [
    VOLTAR_FECHA,
    ConfirmDialogModule,
    VoltarDaTelaDirective,
    NgTemplateOutlet,
    ButtonDirective,
    ButtonIcon,
    ButtonLabel,
    ButtonModule,
    CardModule,
    DialogModule,
    DrawerModule,
    EmptyStateComponent,
    FaixaComponent,
    PontosNpcComponent,
    MenuModule,
    MessageModule,
    ProgressBarModule,
    SkeletonModule,
    StepperModule,
    ResumoAoVivoComponent,
    StepAptidoesComponent,
    StepAtributosComponent,
    StepEquipamentosComponent,
    StepIdentificacaoComponent,
    StepRevisaoComponent,
    StepVantagensComponent,
    WizardRodapeComponent,
  ],
  styles: `
    :host {
      display: block;
    }

    /* Folga para o quadro não encostar na borda quando a tela rola até ele */
    [data-aviso-troca] {
      display: block;
      scroll-margin: 5rem 0;
    }

    .casca {
      max-width: 1280px;
      margin: 0 auto;
    }

    .passo {
      display: flex;
      align-items: center;
      gap: 8px;
      min-width: 44px;
      min-height: 44px;
      padding: 0;
      justify-content: center;
      border: 0;
      background: transparent;
      color: var(--p-text-color);
      font: inherit;
      cursor: pointer;
    }

    .passo:disabled {
      opacity: 0.5;
      cursor: default;
    }

    .bola {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 32px;
      height: 32px;
      border-radius: 50%;
      border: 1px solid var(--p-content-border-color);
      font-weight: 700;
    }

    .ativo .bola {
      background: var(--p-primary-color);
      border-color: var(--p-primary-color);
      color: var(--p-primary-contrast-color);
    }

    app-step-atributos, app-step-aptidoes, app-step-vantagens {
      --placar-fundo: var(--app-fundo);
    }

    .resumo {
      display: block;
      position: sticky;
      top: 7px;
    }
  `,
  template: `
    <!-- Do passo 2 em diante o rodapé tem o "Voltar": o cabeçalho não põe outro -->
    @if (passo() > 1) {
      <span appVoltarDaTela hidden></span>
    }
    <app-faixa>
      <div titulo>
        <h1>{{ titulo() }}</h1>
        @if (!tela.celular()) {
          <p class="resumo">
            {{ currentGame()?.nome }}
          </p>
        } @else if (!erroFicha() && !carregandoFicha()) {
          <!-- O nome do jogo já está no seletor logo acima: aqui fica o passo -->
          <div class="flex align-items-center gap-3 -mb-2">
            <button
              pButton
              type="button"
              severity="secondary"
              [text]="true"
              aria-haspopup="menu"
              class="-ml-2"
              style="min-height: 44px"
              (click)="menu.toggle($event)"
            >
              <span pButtonLabel>Passo {{ posicao() }} de {{ totalDePassos() }}: {{ nomeDoPasso() }}</span>
              <i pButtonIcon class="pi pi-chevron-down" aria-hidden="true"></i>
            </button>
            <p-progressbar
              class="flex-1"
              [value]="(posicao() * 100) / totalDePassos()"
              [showValue]="false"
              [style]="{ height: '6px' }"
              aria-hidden="true"
            />
            <p-menu #menu [popup]="true" appendTo="body" [model]="menuDePassos()" />
          </div>
        }
      </div>
      @if (!tela.celular()) {
        <p-button
          acoes
          [label]="naEdicao() ? 'Sair' : 'Sair e continuar depois'"
          icon="pi pi-sign-out"
          severity="secondary"
          [text]="true"
          [style]="{ minHeight: '44px' }"
          [disabled]="ocupado() || travado()"
          (onClick)="sair()"
        />
      }
      <!-- Na Revisão o botão principal já é "Salvar alterações" -->
      @if (naEdicao() && chave() !== 'revisao' && !erroFicha() && !carregandoFicha()) {
        <p-button
          acoes
          class="salvar-no-topo"
          label="Salvar"
          icon="pi pi-check"
          severity="secondary"
          [outlined]="true"
          [style]="{ minHeight: '44px' }"
          [disabled]="ocupado() || travado()"
          (onClick)="salvar()"
        />
      }
    </app-faixa>

    <div class="casca p-3 md:p-5" [class.pt-1]="tela.celular()">
      @if (erroFicha()) {
        <div class="flex flex-column align-items-center" role="alert">
          <app-empty-state
            icon="pi pi-exclamation-circle"
            message="Não foi possível abrir este personagem"
            description="Confira a conexão e tente de novo."
            actionLabel="Tentar novamente"
            (action)="abrirFicha()"
          />
          <p-button
            label="Voltar para a lista"
            severity="secondary"
            [text]="true"
            [style]="{ minHeight: '44px' }"
            (onClick)="irParaLista()"
          />
        </div>
      } @else if (carregandoFicha()) {
        <ng-container [ngTemplateOutlet]="esqueleto" />
      } @else {
        @if (!tela.celular()) {
          <p-stepper #stepper [value]="passo()" [linear]="false" (valueChange)="tocarNoPasso($event, stepper)">
            <p-step-list>
              @for (p of passos(); track p.id) {
                <p-step [value]="p.id" [disabled]="!p.liberado">
                  <ng-template #content let-activateCallback="activateCallback">
                    <button
                      type="button"
                      class="passo"
                      [class.ativo]="p.id === passo()"
                      [disabled]="!p.liberado || ocupado() || travado()"
                      [attr.aria-current]="p.id === passo() ? 'step' : null"
                      [attr.aria-label]="p.numero + '. ' + p.nome + (p.feito ? ' (feito)' : '')"
                      (click)="activateCallback()"
                    >
                      <span class="bola" aria-hidden="true">
                        @if (p.feito && p.id !== passo()) {
                          <i class="pi pi-check"></i>
                        } @else {
                          {{ p.numero }}
                        }
                      </span>
                      <span class="rotulo">{{ p.nome }}</span>
                    </button>
                  </ng-template>
                </p-step>
              }
            </p-step-list>
          </p-stepper>
        }

        <div class="grid m-0">
          <div class="col-12 px-0" [class.lg:col-8]="comResumo()" [class.lg:pr-3]="comResumo()">
            @if (avisoDoKit()) {
              <p-message severity="info" icon="pi pi-info-circle" styleClass="w-full mb-3" role="status">
                {{ avisoDoKit() }}
              </p-message>
            }
            @if (chave() === 'quem' && !trocaComPerda() && (textoDaSaida() || pontosDaTroca())) {
              <p-message data-aviso-troca severity="warn" icon="pi pi-exclamation-triangle" styleClass="w-full mb-3" role="status">
                <div class="flex flex-column align-items-start gap-2">
                  @if (textoDaSaida(); as sai) {
                    <span>{{ sai }}</span>
                  }
                  @if (pontosDaTroca(); as troca) {
                    @for (linha of troca.linhas; track linha) {
                      <span>{{ linha }}</span>
                    }
                    @for (r of troca.retirar; track r.nome) {
                      <span>{{ r.texto }}</span>
                      <p-button [label]="'Ir para ' + r.nome" severity="secondary" [outlined]="true"
                        [style]="{ minHeight: '44px' }" (onClick)="irPara(r.passo)" />
                    }
                  }
                </div>
              </p-message>
            }

            <div data-passo [attr.inert]="ocupado() ? '' : null">
            @if (chave() === 'quem') {
              <app-step-identificacao
                [jogoId]="jogoId()"
                [generos]="generos()"
                [racas]="racas()"
                [classesFiltradas]="classes()"
                [indoles]="indoles()"
                [presencas]="presencas()"
                [isMestre]="ehMestre()"
                [dadosIniciais]="formPasso1()"
                [aplicarPadroes]="fichaId() === null"
                [carregando]="carregandoRegras()"
                [erroCarga]="erroRegras()"
                [npcTravado]="fichaId() !== null"
                [nivelFicha]="nivelFicha()"
                [mostrarErros]="mostrarErros()"
                [mostrarErrosAparencia]="mostrarErrosAparencia()"
                [errosAparencia]="errosAparencia()"
                [voltarAparencia]="voltarAparencia()"
                (formChanged)="aoMudarPasso1($event)"
                (padroesAplicados)="aoAplicarPadroes($event)"
                (recarregar)="recarregarRegras()"
              />
            }

            @if (ehNpc() && ehMestre() && fichaId() !== null && (chave() === 'atributos' || chave() === 'aptidoes' || chave() === 'vantagens')) {
              <app-pontos-npc class="block mb-3" [semLimite]="semLimite()" [salvando]="mudandoLimite()" [nivel]="nivelFicha()"
                [linhas]="aMais()" [bonusAMais]="bonusAMais()" (semLimiteMudou)="mudarLimite($event)" />
            }

            @if (chave() === 'atributos') {
              @switch (atributos.estado()) {
                @case ('ok') {
                  <app-step-atributos
                    [atributos]="atributos.itens()"
                    [itensDoKit]="status() === 'RASCUNHO'"
                    [gravados]="gravadosDeAtributo()"
                    [podeVerItens]="!!numeracao().equipamentos"
                    (verItens)="irPara(numeracao().equipamentos!)"
                    [pontosDisponiveis]="atributos.total()"
                    [limitadorAtributo]="limitadorAtributo()"
                    [vitais]="vitais()"
                    [isMestre]="ehMestre()"
                    [semNiveis]="semNiveis()"
                    [semLimite]="semLimite()"
                    [calculo]="calculo()"
                    [formulas]="formulasBonus()"
                    [semConferencia]="semConferencia()"
                    (atributosChanged)="atributos.itens.set($event)"
                  />
                }
                @case ('erro') {
                  <div role="alert">
                    <app-empty-state
                      icon="pi pi-exclamation-circle"
                      message="Não foi possível carregar os atributos"
                      description="Confira a conexão e tente de novo."
                      actionLabel="Tentar novamente"
                      (action)="carregarPasso(passo())"
                    />
                  </div>
                }
                @default {
                  <ng-container [ngTemplateOutlet]="esqueleto" />
                }
              }
            }

            @if (chave() === 'aptidoes') {
              @switch (aptidoes.estado()) {
                @case ('ok') {
                  <app-step-aptidoes
                    [aptidoesAgrupadas]="aptidoesAgrupadas()"
                    [pontosDisponiveis]="aptidoes.total()"
                    [vitais]="vitais()"
                    [isMestre]="ehMestre()"
                    [semNiveis]="semNiveis()"
                    [semLimite]="semLimite()"
                    [salvos]="aptidoesGravadas()"
                    [gravados]="gravadosDeAptidao()"
                    (aptidoesChanged)="aptidoes.itens.set($event)"
                  />
                }
                @case ('erro') {
                  <div role="alert">
                    <app-empty-state
                      icon="pi pi-exclamation-circle"
                      message="Não foi possível carregar as aptidões"
                      description="Confira a conexão e tente de novo."
                      actionLabel="Tentar novamente"
                      (action)="carregarPasso(passo())"
                    />
                  </div>
                }
                @default {
                  <ng-container [ngTemplateOutlet]="esqueleto" />
                }
              }
            }

            @if (chave() === 'vantagens') {
              @if (saldoPronto()) {
                <app-step-vantagens
                  [fichaId]="fichaId()!"
                  [jogoId]="jogoId()"
                  [pontosDisponiveis]="pontosVantagem()"
                  [comAptidoes]="comAptidoes()"
                  (pontosAtualizados)="aoComprar($event)"
                  (comprando)="comprando.set($event)"
                />
              } @else if (erroSaldo()) {
                <div role="alert">
                  <app-empty-state
                    icon="pi pi-exclamation-circle"
                    message="Não foi possível carregar o seu saldo"
                    description="Confira a conexão e tente de novo."
                    actionLabel="Tentar novamente"
                    (action)="carregarPasso(passo())"
                  />
                </div>
              } @else {
                <ng-container [ngTemplateOutlet]="esqueleto" />
              }
            }

            @if (chave() === 'equipamentos') {
              <app-step-equipamentos
                [kit]="kitNaTela()!"
                [jogoId]="jogoId()"
                [jogador]="!ehMestre()"
                [carga]="carga()"
                [vitais]="vitais()"
                [calculo]="calculo()"
                [formulas]="formulasBonus()"
                (escolher)="escolherNoKit($event)"
                (equipar)="equiparNoKit($event)"
                (equiparTudo)="equiparTudoNoKit()"
                (pular)="pularKit($event)"
              />
            }

            @if (chave() === 'revisao') {
              @if (revisaoPronta()) {
                <app-step-revisao
                  [formPasso1]="formRevisao()"
                  [formPasso2]="{ descricao: formPasso1().descricao }"
                  [atributos]="atributos.itens()"
                  [aptidoesAgrupadas]="aptidoesAgrupadas()"
                  [vantagensCompradas]="vantagensCompradas()"
                  [pontosAtributoNaoUsados]="semLimite() ? 0 : atributos.restantes()"
                  [pontosAptidaoNaoUsados]="semLimite() ? 0 : aptidoes.restantes()"
                  [comAptidoes]="comAptidoes()"
                  [pontosVantagemNaoUsados]="semLimite() ? 0 : pontosVantagem()"
                  [criando]="criando()"
                  [vitais]="vitais()"
                  [numeracao]="numeracao()"
                  [kit]="kitNaTela()"
                  [naEdicao]="naEdicao()"
                  [carga]="carga()"
                  [aparencia]="formPasso1().aparencia ?? null"
                  [pendencias]="textoPendencias()"
                  [avisoFinalizar]="status() === 'RASCUNHO' && !ehMestre() && !ehNpc()"
                  [excessos]="excessos()"
                  (preencher)="irParaAparencia()"
                  (escolher)="irParaEscolha()"
                  (abrirMochila)="abrirMochila()"
                  (editarPasso)="irPara($event)"
                  (confirmar)="pedirFinalizacao()"
                />
              } @else if (atributos.estado() === 'erro' || (comAptidoes() && aptidoes.estado() === 'erro')) {
                <div role="alert">
                  <app-empty-state
                    icon="pi pi-exclamation-circle"
                    message="Não foi possível montar a revisão"
                    description="Confira a conexão e tente de novo."
                    actionLabel="Tentar novamente"
                    (action)="carregarPasso(passo())"
                  />
                </div>
              } @else {
                <ng-container [ngTemplateOutlet]="esqueleto" />
              }
            }

            </div>

            @if (faltando(); as texto) {
              <p-message severity="warn" icon="pi pi-exclamation-triangle" data-faltando role="alert">
                {{ texto }}
              </p-message>
            }

            @if (falha(); as f) {
              <p-message severity="error" styleClass="w-full mt-3">
                <div class="flex flex-column align-items-start gap-2" role="alert" data-falha>
                  <span>{{ f.mensagem }}</span>
                  @if (f.campos.length) {
                    <ul class="m-0 pl-3">
                      @for (campo of f.campos; track campo) {
                        <li>{{ campo }}</li>
                      }
                    </ul>
                  }
                  @for (onde of f.corrigir; track onde) {
                    <p-button
                      [label]="onde === 'quem' ? 'Corrigir em Quem é' : 'Corrigir em Equipamentos'"
                      icon="pi pi-pencil"
                      severity="secondary"
                      [outlined]="true"
                      (onClick)="irParaChave(onde)"
                    />
                  }
                  @if (f.troca) {
                    <div class="flex flex-wrap gap-2">
                      <p-button
                        label="Desfazer a troca"
                        icon="pi pi-undo"
                        severity="secondary"
                        [outlined]="true"
                        (onClick)="desfazerTroca()"
                      />
                      <p-button
                        label="Ir para Atributos"
                        icon="pi pi-arrow-right"
                        severity="secondary"
                        [outlined]="true"
                        (onClick)="desfazerTroca(2)"
                      />
                    </div>
                  } @else {
                    <p-button
                      label="Tentar novamente"
                      icon="pi pi-refresh"
                      severity="secondary"
                      [outlined]="true"
                      (onClick)="f.repetir()"
                    />
                  }
                </div>
              </p-message>
            }
          </div>

          <!-- Atributos tem o painel de bônus, vantagens precisam da largura e a revisão já é o resumo -->
          @if (!tela.celular() && comResumo()) {
            <aside class="hidden lg:block lg:col-4 px-0" aria-label="Resumo do personagem">
              <p-card class="resumo">
                <app-resumo-ao-vivo
                  [nome]="formPasso1().nome"
                  [detalhe]="detalheResumo()"
                  [vitais]="vitais()"
                  [indisponivel]="semCalculo()"
                />
              </p-card>
            </aside>
          }
        </div>

        <app-wizard-rodape
          [principal]="principal()"
          [secundaria]="secundaria()"
          [mais]="mais()"
          [estado]="estadoNoRodape()"
        />
      }

      @if (tela.celular()) {
        <p-drawer
          position="bottom"
          header="Resumo do personagem"
          ariaCloseLabel="Fechar"
          appendTo="body"
          [style]="{ height: 'auto', maxHeight: '80dvh' }"
          [(visible)]="resumoAberto"
        >
          <app-resumo-ao-vivo
            [nome]="formPasso1().nome"
            [detalhe]="detalheResumo()"
            [vitais]="vitais()"
            [indisponivel]="semCalculo()"
          />
        </p-drawer>
      }
    </div>

    <p-dialog
      [header]="perguntaDeEdicao() ? 'Salvar as alterações?' : 'Sair da criação?'"
      [visible]="!!confirmacao()"
      (visibleChange)="responder(false)"
      [modal]="true"
      [draggable]="false"
      [resizable]="false"
      [style]="{ width: '38rem' }"
    >
      <p class="m-0">{{ confirmacao() }}</p>
      <ng-template #footer>
        @if (perguntaDeEdicao()) {
          <p-button
            label="Salvar"
            [style]="{ minHeight: '44px' }"
            (onClick)="responderEdicao('salvar')"
          />
        }
        <p-button
          [label]="perguntaDeEdicao() === 'voltar' ? 'Descartar' : 'Sair sem salvar'"
          severity="danger"
          [outlined]="true"
          [style]="{ minHeight: '44px' }"
          (onClick)="responder(true)"
        />
        <p-button
          label="Continuar aqui"
          severity="secondary"
          [outlined]="true"
          [style]="{ minHeight: '44px' }"
          (onClick)="responder(false)"
        />
      </ng-template>
    </p-dialog>

    <p-confirmdialog key="troca" />
    <p-confirmdialog key="finalizar" [style]="{ width: 'min(28rem, 92vw)' }" />

    <ng-template #esqueleto>
      <div class="flex flex-column gap-3" aria-busy="true" aria-label="Carregando">
        @for (linha of [1, 2, 3]; track linha) {
          <p-skeleton height="4rem" />
        }
      </div>
    </ng-template>
  `,
})
export class FichaWizardComponent implements OnInit {
  private readonly recarga = inject(RecargaDeConta);
  private readonly fichasApi = inject(FichasApiService);
  private readonly configLoader = inject(ConfigLoaderService);
  private readonly regras = inject(ConfigStore);
  private readonly currentGameService = inject(CurrentGameService);
  private readonly contexto = inject(ContextService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly location = inject(Location);
  private readonly voltarFecha = inject(VoltarFechaService);
  private readonly toastService = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly elemento = inject<ElementRef<HTMLElement>>(ElementRef, { optional: true });
  protected readonly tela = inject(TelaCelular);
  private readonly auth = inject(AuthService);
  private readonly partes = inject(PartesJogoService);

  protected readonly numeracao = computed<NumeracaoPassos>(() => {
    const numero = (chave: ChavePasso) => this.chaves().indexOf(chave) + 1;
    return {
      identificacao: numero('quem'),
      atributos: numero('atributos'),
      aptidoes: numero('aptidoes'),
      vantagens: numero('vantagens'),
      equipamentos: numero('equipamentos') || undefined,
    };
  });

  readonly currentGame = this.currentGameService.currentGame;
  readonly jogoId = computed(() => this.currentGameService.currentGameId() ?? 0);
  readonly ehMestre = computed(() => this.contexto.ehMestreAtivo());

  private readonly comEssencia = computed(() => this.partes.ligada('ESSENCIA', this.jogoId()));
  private readonly comAmeaca = computed(() => this.partes.ligada('AMEACA', this.jogoId()));
  readonly comAptidoes = computed(() => this.partes.ligada('APTIDOES', this.jogoId()));

  readonly passo = signal(1);
  private readonly kit = signal<KitInicial | null>(null);
  /** O que a pessoa marcou e o servidor ainda não confirmou */
  private readonly desejadoNoKit = signal<SalvarKitDto | null>(null);
  readonly kitNaTela = computed(() => {
    const kit = this.kit();
    return kit && kitComMudanca(kit, this.desejadoNoKit());
  });
  /** No passo 1, o que a raça e a classe marcadas vão dar; null enquanto vale o kit do servidor */
  private readonly previsto = signal<boolean | null>(null);
  private readonly temKit = computed(() =>
    this.status() === 'RASCUNHO' &&
    !!(this.passo() === 1 && this.previsto() !== null ? this.previsto() : this.kit()?.temKit));
  /** Sem raça e classe ainda não se sabe se haverá o passo Equipamentos */
  readonly totalConhecido = computed(
    () => this.status() !== 'RASCUNHO' || this.kit() !== null || this.previsto() !== null);
  private readonly injector = inject(Injector);
  private readonly itensApi = inject(FichaItemService);
  /** Peso e carga do que o kit entregou; o servidor faz a conta */
  readonly carga = signal<Carga | null>(null);
  private leituraDaCarga = 0;
  /** Limites de pontos que a troca de raça ou classe muda, antes de gravar */
  readonly pontosDaTroca = signal<{ linhas: string[]; retirar: Excesso[] } | null>(null);
  /** A última troca não abriu janela: só o quadro conta o que mudou */
  private trocaSemJanela = false;
  /** O formulário de antes da troca que tiraria algo escolhido */
  readonly trocaComPerda = signal<FormPasso1 | null>(null);
  private readonly chaves = computed(() => (this.temKit() ? COM_KIT_PASSOS : SEM_KIT_PASSOS));
  readonly chave = computed<ChavePasso>(() => this.chaves()[this.passo() - 1] ?? 'revisao');
  private readonly pedidosDoKit = signal(0);
  /** Gravação em curso: ninguém troca de passo no meio */
  readonly travado = computed(() => this.comprando() || this.pedidosDoKit() > 0);
  /** Uma falha descarta o que estava na fila atrás dela */
  private geracaoDoKit = 0;
  private readonly filaDoKit$ = new Subject<{ dto?: SalvarKitDto; geracao: number }>();
  /** A raça ou a classe mudou e o kit na tela ainda é o antigo */
  private kitVelho = false;
  readonly avisoDoKit = signal('');
  private avisoVisto = false;
  readonly fichaId = signal<number | null>(null);
  readonly status = signal<FichaStatus>('RASCUNHO');
  readonly nivelFicha = signal(1);
  readonly carregandoFicha = signal(false);
  readonly erroFicha = signal(false);
  readonly estadoSalvamento = signal<EstadoSalvamento>('idle');
  readonly falha = signal<Falha | null>(null);
  readonly mostrarErros = signal(false);
  readonly mostrarErrosAparencia = signal(false);
  /** O que o servidor recusou, com o valor enviado: some quando a pessoa muda o campo */
  private readonly recusados = signal<
    { campo: CampoAparencia; valor: unknown; mensagem: string; voltar?: number | string }[]
  >([]);
  private readonly recusadosNaTela = computed(() => {
    const atual = this.formPasso1().aparencia;
    return this.recusados().filter((r) => atual?.[r.campo] === r.valor);
  });
  readonly errosAparencia = computed<Partial<Record<CampoAparencia, string>>>(() =>
    Object.fromEntries(this.recusadosNaTela().map((r) => [r.campo, r.mensagem])),
  );
  readonly voltarAparencia = computed<Partial<Record<CampoAparencia, number | string>>>(() =>
    Object.fromEntries(
      this.recusadosNaTela().filter((r) => r.voltar != null).map((r) => [r.campo, r.voltar]),
    ),
  );
  readonly criando = signal(false);
  readonly resumoAberto = signal(false);
  private readonly npcRota = signal(false);
  /** Caminho desta tela, sem a query: só ele é "voltar" de passo */
  private caminho = '';
  /** O passo que veio no endereço (recarregar ou retomar) */
  private passoPedido: number | null = null;
  /** "Voltar" do navegador que espera o histórico retornar ao passo para perguntar */
  private voltaAPerguntar: (() => void) | null = null;
  /** Saída pelo histórico recusada: a próxima chegada é o roteador repondo, não um "voltar" */
  private reposicaoDoRoteador = false;
  /** A pessoa já decidiu sair, com ou sem gravar */
  private liberado = false;
  private respostaDaSaida: ((sair: boolean) => void) | null = null;
  /** Pergunta antes de perder o que não está gravado */
  readonly confirmacao = signal<string | null>(null);
  /** Na edição a pergunta também oferece salvar */
  readonly perguntaDeEdicao = signal<'voltar' | 'sair' | null>(null);
  private respostaDaEdicao: ((resposta: RespostaDaEdicao) => void) | null = null;
  /** Personagem já criado: nada é gravado sem a pessoa saber */
  readonly naEdicao = computed(() => this.status() !== 'RASCUNHO');
  protected readonly estadoNoRodape = computed<EstadoSalvamento>(() =>
    // O rodapé diz "Rascunho salvo"; na edição quem avisa é a mensagem
    this.naEdicao() && this.estadoSalvamento() === 'salvo' ? 'idle' : this.estadoSalvamento(),
  );

  /** Quem abriu a tela: se a sessão cair, o guardado continua sendo dessa pessoa */
  private dono: number | null = null;
  /** O que veio do rascunho e ainda não chegou à tela (os pontos só com o passo carregado) */
  private aRecuperar: RascunhoCriacao<FormPasso1> | null = null;
  private readonly guardando = signal(false);
  /** Escolhas vindas do guardado, a conferir quando as regras chegarem */
  private readonly aConferir = signal<(keyof FormPasso1)[]>([]);

  readonly formPasso1 = signal<FormPasso1>({
    nome: '',
    generoId: null,
    racaId: null,
    classeId: null,
    indoleId: null,
    presencaId: null,
    isNpc: false,
    descricao: null,
  });
  /** Raça e classe gravadas: trocar invalida atributos, aptidões e vantagens */
  private perfilSalvo = '';

  readonly atributos = criarDistribuicao<FichaAtributoEditavel>();
  readonly aptidoes = criarDistribuicao<FichaAptidaoEditavel>();

  readonly pontosVantagem = signal(0);
  readonly erroSaldo = signal(false);
  readonly vantagensCompradas = signal<FichaVantagemResponse[]>([]);
  private readonly vantagensProntas = signal(false);
  /** O passo de vantagens só monta com o saldo na mão */
  readonly saldoPronto = signal(false);
  /** Compra em andamento: trocar de passo cancelaria o pedido e perderia a resposta */
  readonly comprando = signal(false);

  private readonly retrato = signal<FichaPreview | null>(null);
  readonly semCalculo = signal(false);
  /** O passo 1 como está no servidor: sem mudança, não há o que mandar */
  private passo1Salvo = '';
  /** Em ficha nova, o que a tela escolheu sozinha */
  private padroes: Partial<FormPasso1> = {};
  private aparenciaSalva = SEM_APARENCIA;
  private readonly pedirRetrato$ = new Subject<number>();
  private readonly conferido = signal<{ chave: string; ficha: FichaPreview | null } | null>(null);
  private readonly pedirConferencia$ = new Subject<Record<number, number>>();

  // ----------------------------------------------------------
  // Regras do jogo (ConfigStore)
  // ----------------------------------------------------------

  private readonly doJogo = computed(() => this.regras.jogoId() === this.jogoId());

  readonly generos = computed(() => (this.doJogo() ? this.regras.generos() : []));
  readonly racas = computed(() => (this.doJogo() ? this.regras.racas() : []));
  readonly classes = computed(() => (this.doJogo() ? this.regras.classes() : []));
  readonly indoles = computed(() => (this.doJogo() ? this.regras.indoles() : []));
  readonly presencas = computed(() => (this.doJogo() ? this.regras.presencas() : []));

  private readonly listasDoPasso1 = computed(() => [
    { nome: 'raças', lista: this.racas() },
    { nome: 'classes', lista: this.classes() },
    { nome: 'gêneros', lista: this.generos() },
    { nome: 'índoles', lista: this.indoles() },
    { nome: 'presenças', lista: this.presencas() },
  ]);

  /** Só com tudo vazio: senão a recarga ao vivo piscaria o esqueleto */
  readonly carregandoRegras = computed(
    () => this.regras.loading() && this.listasDoPasso1().every((l) => !l.lista.length),
  );
  readonly erroRegras = computed(
    () => !!this.regras.error() && this.listasDoPasso1().some((l) => !l.lista.length),
  );

  private readonly regrasProntas = computed(
    () => this.doJogo() && !this.regras.loading() && !this.regras.error(),
  );

  readonly semNiveis = computed(() => this.regrasProntas() && !this.regras.niveis().length);
  /** Do resumo, com os renascimentos somados; indefinido sem resumo ou em servidor antigo */
  private readonly tetoDaFicha = signal<number | null | undefined>(undefined);
  readonly limitadorAtributo = computed(() => {
    if (!this.doJogo()) return null;
    const daFicha = this.tetoDaFicha();
    if (daFicha !== undefined) return daFicha;
    return this.regras.niveis().find((n) => n.nivel === this.nivelFicha())?.limitadorAtributo ?? null;
  });

  private readonly regrasCalculo = computed<RegrasCalculo>(() => {
    const atributos = this.regras.atributos();
    return {
      atributoVidaId: this.regras.atributoVidaId(),
      atributoEssenciaId: this.regras.atributoEssenciaId(),
      formulasImpeto: Object.fromEntries(atributos.map((a) => [a.id, a.formulaImpeto])),
      formulasBonus: Object.fromEntries(this.regras.bonus().map((b) => [b.id, b.formulaBase])),
      porcentagensMembros: Object.fromEntries(
        this.regras.membrosCorpo().map((m) => [m.id, m.porcentagemVida]),
      ),
    };
  });

  // ----------------------------------------------------------
  // O que a tela mostra
  // ----------------------------------------------------------

  readonly ehNpc = computed(() => this.formPasso1().isNpc || this.npcRota());

  /** O NPC liberado pelo Mestre passa do total e do teto */
  private readonly limiteLiberado = signal(false);
  readonly semLimite = computed(() => this.ehNpc() && this.limiteLiberado());
  protected readonly mudandoLimite = signal(false);
  private readonly pontosDoResumo = signal<PontosDaFicha | null>(null);
  /** Quanto o NPC tem a mais que um jogador, com o que está na tela */
  protected readonly aMais = computed(() => {
    const somar = (lista: { base: number; nivel?: number }[]) => lista.reduce((s, i) => s + i.base + (i.nivel ?? 0), 0);
    const pontos = this.pontosDoResumo();
    return linhasAMais(pontos, {
      ...(this.atributos.estado() === 'ok' && { atributo: somar(this.atributos.itens()) }),
      ...(this.aptidoes.estado() === 'ok' && { aptidao: somar(this.aptidoes.itens()) }),
      ...(pontos && this.saldoPronto() && { vantagem: pontos.vantagem.total - this.pontosVantagem() }),
    });
  });
  protected readonly bonusAMais = computed(() => this.pontosDoResumo()?.bonusAMais ?? []);

  protected mudarLimite(semLimite: boolean): void {
    const id = this.fichaId();
    if (id === null || this.mudandoLimite()) return;
    this.mudandoLimite.set(true);
    this.limiteLiberado.set(semLimite);
    this.fichasApi.updateFicha(id, { semLimiteDePontos: semLimite }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => this.mudandoLimite.set(false),
      // O interceptor avisa; o interruptor volta ao que está gravado
      error: () => {
        this.mudandoLimite.set(false);
        this.limiteLiberado.set(!semLimite);
      },
    });
  }

  readonly titulo = computed(() => {
    const verbo = this.status() === 'RASCUNHO' ? 'Criar' : 'Editar';
    return `${verbo} ${this.ehNpc() ? 'NPC' : 'personagem'}`;
  });

  readonly rotaVoltar = computed<(string | number)[]>(() => {
    if (this.ehNpc()) return ['/mestre/npcs'];
    return this.ehMestre() ? ['/mestre/jogos', this.jogoId()] : ['/jogador/fichas'];
  });

  private readonly passo1Completo = computed(() => {
    const f = this.formPasso1();
    return (
      f.nome.trim().length >= 2 &&
      [f.generoId, f.racaId, f.classeId, f.indoleId, f.presencaId].every((id) => id !== null)
    );
  });

  /** O que impede concluir; os outros passos não dependem disto */
  readonly pendenciasAparencia = computed<CampoAparencia[]>(() => {
    // Ficha que já não é rascunho não é travada por isto, como no servidor
    if (this.ehNpc() || this.status() !== 'RASCUNHO') return [];
    const f = this.formPasso1();
    const raca = this.racas().find((r) => r.id === f.racaId) ?? null;
    return pendenciasDaAparencia(raca, f.aparencia ?? APARENCIA_VAZIA);
  });

  /** O preenchido fora da raça não é "falta": cada caso tem a sua frase */
  protected readonly textoPendencias = computed(() => {
    const aparencia = this.formPasso1().aparencia ?? APARENCIA_VAZIA;
    const preenchido = (c: CampoAparencia) => !!String(aparencia[c] ?? '').trim();
    const frase = (inicio: string, campos: CampoAparencia[]) =>
      campos.length ? `${inicio}: ${campos.map((c) => ROTULOS_APARENCIA[c]).join(', ')}.` : '';
    const pendentes = this.pendenciasAparencia();
    return [
      frase('Falta em Quem é', pendentes.filter((c) => !preenchido(c))),
      frase('Fora do que a raça permite', pendentes.filter(preenchido)),
    ]
      .filter(Boolean)
      .join(' ');
  });

  private readonly maiorVisto = signal(1);

  /** Vale para o menu do celular e para o computador: tudo até o passo mais alto alcançado */
  readonly passos = computed(() => {
    const ficha =
      this.fichaId() !== null && (this.passo1Completo() || this.status() !== 'RASCUNHO');
    const lista = this.chaves()
      .map((chave, i) => ({ id: i + 1, nome: NOMES[chave] }))
      .filter((p) => this.existe(p.id));
    return lista
      .map((p, i) => {
        // Quem chegou ao passo antes da Revisão já vai a ela pelo "Próximo": o menu também leva
        const alcancado = i === lista.length - 1 ? lista[i - 1].id : p.id;
        const liberado = p.id === 1 || (ficha && alcancado <= this.maiorVisto());
        return { ...p, numero: i + 1, liberado, feito: liberado && p.id < this.maiorVisto() };
      });
  });

  private existe(passo: number): boolean {
    const chave = this.chaves()[passo - 1];
    return !!chave && (chave !== 'aptidoes' || this.comAptidoes());
  }

  /** O passo ao lado, saltando o que a parte desligada tirou */
  private vizinho(sentido: 1 | -1): number {
    const passo = this.passo() + sentido;
    return this.existe(passo) ? passo : passo + sentido;
  }

  readonly posicao = computed(() => this.passos().findIndex((p) => p.id === this.passo()) + 1);
  /** Antes de raça e classe conta com Equipamentos, que é o caso comum */
  readonly totalDePassos = computed(() => this.passos().length + (this.totalConhecido() ? 0 : 1));

  protected readonly nomeDoPasso = computed(() => NOMES[this.chave()]);

  /** No celular o menu troca as bolinhas, com as mesmas travas */
  readonly menuDePassos = computed<MenuItem[]>(() => {
    const travado = this.ocupado() || this.travado();
    return this.passos().map((p) => ({
      label: `${p.numero}. ${p.nome}`,
      icon: p.id === this.passo() ? 'pi pi-map-marker' : p.feito ? 'pi pi-check' : 'pi pi-circle',
      disabled: travado || p.id === this.passo() || !p.liberado,
      command: () => this.irPara(p.id),
    }));
  });

  readonly aptidoesAgrupadas = computed<TipoAptidaoComAptidoes[]>(() => {
    const grupos = new Map<string, FichaAptidaoEditavel[]>();
    const tipos = new Map(this.regras.aptidoes().map((c) => [c.id, c.tipoAptidaoNome]));
    for (const item of this.aptidoes.itens()) {
      const tipo = tipos.get(item.aptidaoConfigId) ?? 'Sem tipo';
      grupos.set(tipo, [...(grupos.get(tipo) ?? []), { ...item, tipoAptidaoNome: tipo }]);
    }
    return [...grupos].map(([tipoNome, aptidoes]) => ({ tipoNome, aptidoes }));
  });

  readonly formRevisao = computed<FormPasso1Revisao>(() => {
    const f = this.formPasso1();
    const nome = (lista: { id: number; nome: string }[], id: number | null) =>
      lista.find((i) => i.id === id)?.nome ?? null;
    return {
      nome: f.nome,
      generoNome: nome(this.generos(), f.generoId),
      racaNome: nome(this.racas(), f.racaId),
      classeNome: nome(this.classes(), f.classeId),
      indoleNome: nome(this.indoles(), f.indoleId),
      presencaNome: nome(this.presencas(), f.presencaId),
      isNpc: f.isNpc,
    };
  });

  /** Em Equipamentos o lado é do painel de bônus; sem bônus no jogo, fica o resumo */
  protected readonly comResumo = computed(() => {
    const chave = this.chave();
    if (chave === 'equipamentos') return !this.calculo()?.bonus.length;
    return chave === 'quem' || chave === 'aptidoes';
  });

  readonly detalheResumo = computed(() => {
    const f = this.formRevisao();
    return [f.racaNome, f.classeNome].filter(Boolean).join(' · ');
  });

  readonly revisaoPronta = computed(
    () =>
      this.atributos.estado() === 'ok' &&
      (!this.comAptidoes() || this.aptidoes.estado() === 'ok') &&
      this.vantagensProntas(),
  );

  /** Pontos de atributo que estão na tela, pela chave do preview */
  private readonly atributoBase = computed<Record<number, number>>(() =>
    Object.fromEntries(
      this.atributos
        .itens()
        .filter((a) => a.id !== undefined)
        .map((a) => [a.id!, a.base]),
    ),
  );

  /** A ficha com o que está na tela: calculada no aparelho na hora, conferida pelo servidor depois */
  readonly calculo = computed<FichaPreview | null>(() => {
    const retrato = this.retrato();
    if (!retrato) return null;

    const conferido = this.conferido();
    if (conferido?.chave === JSON.stringify(this.atributoBase()) && conferido.ficha) {
      return conferido.ficha;
    }
    const base: SnapshotFicha = { ...retrato, aptidoes: [], rascunho: this.status() === 'RASCUNHO' };
    const atributos = Object.fromEntries(
      Object.entries(this.atributoBase()).map(([id, valor]) => [id, { base: valor }]),
    );
    const agora = aplicarDistribuicao(base, { atributos, aptidoes: {} }, this.regrasCalculo());
    // Os nomes e siglas são os do preview; o cálculo local só mexe nos números
    return { ...retrato, ...agora, nivel: retrato.nivel, xp: retrato.xp } as FichaPreview;
  });

  /** O servidor não respondeu para o que está na tela */
  readonly semConferencia = computed(() => {
    const conferido = this.conferido();
    return !!conferido && !conferido.ficha && conferido.chave === JSON.stringify(this.atributoBase());
  });

  readonly formulasBonus = computed(() => this.regrasCalculo().formulasBonus);

  /** Vida, essência e ameaça: o salvo (antes) e o que está na tela (depois), sem gravar */
  readonly vitais = computed<Vital[]>(() => {
    const retrato = this.retrato();
    const agora = this.calculo();
    if (!retrato || !agora) return [];
    return [
      { nome: 'Vida', antes: retrato.vida.vidaTotal, depois: agora.vida.vidaTotal },
      // parte desligada no jogo vem nula e não ganha linha
      ...(this.comEssencia() && retrato.essencia && agora.essencia
        ? [{ nome: 'Essência', antes: retrato.essencia.total, depois: agora.essencia.total }]
        : []),
      ...(this.comAmeaca() && retrato.ameaca && agora.ameaca
        ? [{ nome: 'Ameaça', antes: retrato.ameaca.total, depois: agora.ameaca.total }]
        : []),
    ];
  });

  readonly ocupado = computed(() => this.estadoSalvamento() === 'salvando' || this.criando());

  /** Pontos gastos acima do limite: a Revisão diz antes do toque e não deixa concluir */
  readonly excessos = computed<Excesso[]>(() => {
    if (this.semLimite()) return [];
    const sobras: [string, ChavePasso, string, number][] = [
      ['Atributos', 'atributos', 'atributo', this.atributos.restantes()],
      ['Aptidões', 'aptidoes', 'aptidão', this.comAptidoes() ? this.aptidoes.restantes() : 0],
      ['Vantagens', 'vantagens', 'vantagem', this.pontosVantagem()],
    ];
    return sobras
      .filter(([, , , sobra]) => sobra < 0)
      .map(([nome, passo, tipo, sobra]) => ({
        nome,
        passo: this.chaves().indexOf(passo) + 1,
        texto: this.pontosPresos() && passo !== 'vantagens'
          ? `Passou ${-sobra} ${sobra === -1 ? 'ponto' : 'pontos'} de ${tipo}. O que já estava salvo, só o Mestre tira.`
          : `Retire ${-sobra} ${sobra === -1 ? 'ponto' : 'pontos'} de ${tipo}.`,
      }));
  });

  /** Por que não dá para seguir. Campo faltando não entra aqui: mostra erro ao tocar. */
  /** Só enquanto se espera o botão fica desligado */
  private readonly espera = computed<string | undefined>(() => {
    if (this.comprando()) return 'Aguarde a compra terminar.';
    if (this.pedidosDoKit() > 0) return 'Salvando…';
    const passo = this.chave();
    if (passo === 'quem' && this.carregandoRegras()) return 'Carregando as opções do jogo.';
    if (passo === 'atributos' && this.atributos.estado() === 'carregando') return 'Carregando os atributos.';
    if (passo === 'aptidoes' && this.aptidoes.estado() === 'carregando') return 'Carregando as aptidões.';
    if (passo === 'revisao' && !this.revisaoPronta()) return 'A revisão ainda não carregou.';
    if (passo === 'revisao' && this.excessos().length) return this.excessos()[0].texto;
    // O NPC conclui mesmo sem escolher
    if (passo === 'revisao' && !this.ehNpc() && !this.naEdicao()) return textoDoQueFalta(this.kitNaTela()) || undefined;
    return undefined;
  });

  /** O que falta: o botão segue ligado e o toque mostra */
  private readonly falta = computed<string | undefined>(() => {
    const passo = this.chave();
    if (passo === 'quem') {
      if (this.erroRegras()) return 'As opções do jogo não carregaram.';
      const faltam = this.listasDoPasso1()
        .filter((l) => !l.lista.length)
        .map((l) => l.nome);
      return faltam.length ? `Falta cadastrar: ${juntar(faltam)}.` : undefined;
    }
    const exigencia = passo === 'aptidoes' || passo === 'revisao' ? this.exigenciaNaoCumprida() : undefined;
    if (exigencia) return exigencia;
    const excesso = this.excessos().find((e) => e.passo === this.passo());
    return excesso && this.daParaRetirarAqui(passo) ? excesso.texto : undefined;
  });

  /** Só segura quem consegue resolver ali: o que veio do Mestre ou de vantagem não sai neste passo */
  private daParaRetirarAqui(passo: ChavePasso): boolean {
    const distribuido = (itens: { base: number }[]) => itens.reduce((soma, i) => soma + i.base, 0);
    if (passo === 'atributos') return distribuido(this.atributos.itens()) >= -this.atributos.restantes();
    if (passo === 'aptidoes') return distribuido(this.aptidoes.itens()) >= -this.aptidoes.restantes();
    return false;
  }

  /** Base gravada por aptidão */
  readonly aptidoesGravadas = computed<ReadonlyMap<number, number>>(
    () => new Map(this.aptidoes.salvos().map((a) => [a.aptidaoConfigId, a.base])),
  );

  /** Regra do jogo: fora do rascunho, só o Mestre tira ponto já distribuído */
  private readonly pontosPresos = computed(() =>
    !this.ehMestre() && this.status() !== 'RASCUNHO' && !this.partes.redistribui(this.jogoId()));
  readonly gravadosDeAtributo = computed(() => this.pontosPresos()
    ? new Map(this.atributos.salvos().map((a) => [a.atributoConfigId, a.base]))
    : null);
  readonly gravadosDeAptidao = computed(() => (this.pontosPresos() ? this.aptidoesGravadas() : null));

  private readonly basesDeAptidao = computed<ReadonlyMap<number, number>>(
    () => new Map(this.aptidoes.itens().map((a) => [a.aptidaoConfigId, a.base])),
  );

  /** Só o jogador, e só no que ele aumentou */
  private exigenciaNaoCumprida(): string | undefined {
    if (this.ehMestre() || !this.comAptidoes()) return undefined;
    const gravadas = this.aptidoesGravadas();
    const bases = this.basesDeAptidao();
    for (const a of this.aptidoes.itens()) {
      if (a.base <= (gravadas.get(a.aptidaoConfigId) ?? 0)) continue;
      const [frase] = faltando(a.requisitos, bases);
      if (frase) {
        return `${a.aptidaoNome}: ${frase.charAt(0).toLowerCase()}${frase.slice(1)}. Tire os pontos ou cumpra a exigência.`;
      }
    }
    return undefined;
  }

  private readonly tocouSemPoder = signal(false);
  readonly faltando = computed(() => (this.tocouSemPoder() ? this.falta() : undefined));

  private trocouDePassoEm = 0;

  readonly principal = computed<AcaoBarra>(() => {
    const ultimo = this.chave() === 'revisao';
    const rascunho = this.status() === 'RASCUNHO';
    const concluir = rascunho ? `Finalizar ${this.ehNpc() ? 'NPC' : 'personagem'}` : 'Salvar alterações';
    const proximo = ultimo ? '' : `Próximo: ${NOMES[this.chaves()[this.vizinho(1) - 1]]}`;
    // No celular o texto longo quebrava a barra: fica só o verbo, e o nome inteiro para o leitor de tela
    const curto = this.tela.celular();
    const completo = ultimo ? concluir : proximo;
    const verbo = !ultimo ? 'Próximo' : rascunho ? 'Finalizar' : 'Salvar';
    return {
      id: 'principal',
      rotulo: curto ? verbo : completo,
      descricao: curto ? completo : undefined,
      icone: ultimo ? 'pi pi-check' : 'pi pi-arrow-right',
      executar: () => this.tocar(() => this.avancar()),
      desabilitada: this.espera(),
      carregando: this.ocupado(),
    };
  });

  readonly secundaria = computed<AcaoBarra | null>(() =>
    this.passo() === 1
      ? null
      : {
          id: 'voltar',
          rotulo: 'Voltar',
          icone: 'pi pi-arrow-left',
          executar: () => this.tocar(() => this.voltar()),
          desabilitada: this.motivoDaTrava(),
        },
  );

  /** O toque que chega logo depois da troca de passo era o segundo de um toque duplo */
  private tocar(acao: () => void): void {
    if (Date.now() - this.trocouDePassoEm >= TOQUE_DUPLO_MS) acao();
  }

  private motivoDaTrava(): string | undefined {
    if (this.comprando()) return 'Aguarde a compra terminar.';
    return this.ocupado() || this.travado() ? 'Salvando…' : undefined;
  }

  readonly mais = computed<AcaoBarra[]>(() => {
    const acoes: AcaoBarra[] = [];
    if (this.chave() === 'atributos' && this.atributos.estado() === 'ok') {
      acoes.push(...this.atalhos(this.atributos, this.semNiveis() ? null : this.limitadorAtributo()));
    }
    if (this.chave() === 'aptidoes' && this.aptidoes.estado() === 'ok') {
      acoes.push(...this.atalhos(this.aptidoes, null, (a) =>
        travaDe(a, this.aptidoesGravadas().get(a.aptidaoConfigId) ?? 0, this.basesDeAptidao(), this.ehMestre()).teto));
    }
    // Gravando, os pontos não mudam
    if (this.ocupado()) acoes.forEach((a) => (a.desabilitada = 'Salvando…'));
    if (this.chave() !== 'revisao') {
      acoes.push({
        id: 'resumo',
        rotulo: 'Ver resumo',
        icone: 'pi pi-id-card',
        executar: () => this.resumoAberto.set(true),
      });
    }
    if (this.naEdicao() && this.chave() !== 'revisao') {
      acoes.push({
        id: 'salvar',
        rotulo: 'Salvar',
        icone: 'pi pi-check',
        executar: () => this.salvar(),
        desabilitada: this.motivoDaTrava(),
      });
    }
    acoes.push(
      {
        id: 'sair',
        rotulo: this.naEdicao() ? 'Sair' : 'Sair e continuar depois',
        icone: 'pi pi-sign-out',
        executar: () => this.sair(),
        desabilitada: this.motivoDaTrava(),
      },
    );
    return acoes;
  });

  constructor() {
    effect(() => this.guardarNaAba());
    effect(() => this.esvaziarOQueNaoExiste());
    // Recarga por versão nova: antes, grava o que está na tela
    this.destroyRef.onDestroy(inject(VersaoNovaService).antesDeSair(() => this.gravarAntesDaRecarga()));

    this.filaDoKit$
      .pipe(
        concatMap((pedido) => this.executarNoKit(pedido)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((kit) => {
        this.pedidosDoKit.update((n) => n - 1);
        this.receberKit(kit);
        if (!this.pedidosDoKit()) this.desejadoNoKit.set(null);
        this.atualizarRetrato();
      });

    // O Mestre mexeu em classe ou raça: o kit pode ter mudado
    let vistas: unknown[] = [];
    effect(() => {
      const listas = [this.regras.classes(), this.regras.racas()];
      // A primeira carga das regras não é mudança: o kit veio junto com a ficha
      const mudou = !!vistas.length && listas.some((l, i) => l !== vistas[i]);
      vistas = listas[0].length ? listas : [];
      untracked(() => {
        if (mudou && this.kit() && this.status() === 'RASCUNHO') this.enfileirarNoKit();
      });
    });

    this.pedirRetrato$
      .pipe(
        switchMap((id) =>
          this.fichasApi.previewFicha(id, {}).pipe(
            // Total cortado em zero: a conta local precisa do bruto, que só o resumo manda
            switchMap((previa) =>
              previa && (previa.vida.vidaTotal === 0 || previa.essencia?.total === 0)
                ? this.fichasApi.getFichaResumo(id).pipe(
                    map((resumo) => comBrutos(previa, resumo)),
                    catchError(() => of(previa)),
                  )
                : of(previa),
            ),
            catchError(() => of(null)),
          ),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((retrato) => {
        this.retrato.set(retrato);
        this.semCalculo.set(!retrato);
      });

    this.pedirConferencia$
      .pipe(
        debounceTime(400),
        switchMap((atributoBase) =>
          this.fichasApi.previewFicha(this.fichaId()!, { atributoBase }).pipe(
            catchError(() => of(null)),
            map((ficha) => ({ chave: JSON.stringify(atributoBase), ficha })),
          ),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((conferido) => this.conferido.set(conferido));

    // Um toque muda a tela na hora; o servidor confere quando a pessoa parar
    effect(() => {
      const atributoBase = this.atributoBase();
      untracked(() => {
        if (this.chave() === 'atributos' && this.atributos.mudou()) this.pedirConferencia$.next(atributoBase);
      });
    });

    // O passo de vantagens sumiu no meio de uma compra: ele não vai avisar o fim,
    // e o servidor pode já ter gravado
    effect(() => {
      const montado = this.chave() === 'vantagens' && this.saldoPronto();
      if (montado) return;
      untracked(() => {
        if (!this.comprando()) return;
        this.comprando.set(false);
        this.carregarSaldo(this.fichaId()!);
        this.atualizarRetrato();
      });
    });

    // Mestre desligou com o passo aberto: segue para o seguinte, sem apagar o que foi marcado
    effect(() => {
      if (this.existe(this.passo()) || this.ocupado()) return;
      untracked(() => this.mostrar(this.passo()));
    });

    // Religada: o que veio vazio enquanto estava desligada é pedido de novo
    effect(() => {
      if (!this.comAptidoes()) return;
      untracked(() => {
        if (this.aptidoes.estado() === 'ok' && !this.aptidoes.itens().length) this.aptidoes.esquecer();
        const id = this.fichaId();
        if (id !== null && this.chave() === 'revisao') this.carregarAptidoes(id);
      });
    });

    // O Mestre mexeu nas aptidões: a exigência pode ser outra
    effect(() => {
      this.regras.aptidoes();
      untracked(() => {
        const id = this.fichaId();
        if (id !== null && this.aptidoes.estado() === 'ok') this.relerRequisitos(id);
      });
    });

    // Regra mudada pelo Mestre no meio da criação: o cálculo do servidor é outro
    effect(() => {
      this.regras.atributos();
      this.regras.bonus();
      this.regras.membrosCorpo();
      this.regras.niveis();
      this.comEssencia();
      this.comAmeaca();
      this.comAptidoes();
      untracked(() => {
        if (this.passo() > 1) this.atualizarRetrato();
      });
    });
  }

  ngOnInit(): void {
    if (this.route.snapshot.data['npc'] === true) {
      this.npcRota.set(true);
      this.formPasso1.update((f) => ({ ...f, isNpc: true }));
    }

    if (!this.currentGameService.hasCurrentGame()) {
      this.toastService.warning('Escolha um jogo antes de criar um personagem.', 'Atenção');
      this.router.navigate([this.ehMestre() ? '/mestre/jogos' : '/jogador/fichas']);
      return;
    }

    // Sem esperar: até a resposta vale o que o aparelho já sabe
    this.partes.reler(this.jogoId());
    this.caminho = this.location.path().split('?')[0];
    this.passoPedido = Number(this.route.snapshot.queryParamMap.get('passo')) || null;
    const historico = this.location.subscribe((e) => this.aoNavegarNoHistorico(e.url ?? ''));
    this.destroyRef.onDestroy(() => (historico as { unsubscribe(): void }).unsubscribe());

    // /fichas/:id/edit usa o caminho; a retomada de rascunho, a query
    const id =
      this.route.snapshot.paramMap.get('id') ?? this.route.snapshot.queryParamMap.get('fichaId');
    if (id) this.fichaId.set(+id);
    this.procurarRascunho();

    this.configLoader
      .carregar(this.jogoId())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe();
    if (id) this.abrirFicha();
    else {
      const guardado = this.aRecuperar?.passo1;
      if (guardado) {
        this.formPasso1.set({ ...guardado, isNpc: guardado.isNpc || this.npcRota() });
        this.aConferir.set(ESCOLHAS_DO_CATALOGO);
        this.avisarRecuperacao();
      }
      this.aRecuperar = null;
      this.registrarPasso(1);
    }
    this.guardando.set(true);
  }

  private procurarRascunho(): void {
    this.dono = this.auth.currentUser()?.id ?? null;
    apagarRascunhos(this.dono);
    this.aRecuperar = lerRascunho<FormPasso1>(this.estaTela());
  }

  private estaTela() {
    return { jogo: this.jogoId(), npc: this.npcRota(), fichaId: this.fichaId() };
  }

  /** Raça, classe e afins que saíram do jogo voltam vazios, para o campo ser cobrado */
  private esvaziarOQueNaoExiste(): void {
    const campos = this.aConferir();
    if (!campos.length || !this.regrasProntas()) return;
    const listas = {
      generoId: this.generos(),
      racaId: this.racas(),
      classeId: this.classes(),
      indoleId: this.indoles(),
      presencaId: this.presencas(),
    };
    untracked(() => {
      this.aConferir.set([]);
      this.formPasso1.update((f) => {
        const novo = { ...f };
        for (const campo of campos as (keyof typeof listas)[]) {
          if (!listas[campo].some((i) => i.id === novo[campo])) novo[campo] = null;
        }
        return novo;
      });
    });
  }

  private avisarRecuperacao(mudouNoServidor = false): void {
    this.toastService.info(
      mudouNoServidor
        ? 'Recuperamos o que você tinha preenchido, mas algo mudou no servidor: nisso vale o gravado.'
        : 'Recuperamos o que você tinha preenchido',
    );
  }

  aoAplicarPadroes(novos: Partial<FormPasso1>): void {
    this.padroes = { ...this.padroes, ...novos };
  }

  /** Ficha nova: algo que a pessoa escreveu ou escolheu diferente do que a tela já traz */
  private preencheuAlgo(): boolean {
    const f = this.formPasso1();
    return !!(
      f.nome.trim() ||
      f.descricao ||
      f.isNpc !== this.npcRota() ||
      this.mudouAparencia() ||
      ESCOLHAS_DO_CATALOGO.some((c) => f[c as keyof FormPasso1] && f[c as keyof FormPasso1] !== this.padroes[c as keyof FormPasso1])
    );
  }

  /** Só o que ainda não está no servidor; sem nada pendente, apaga */
  private guardarNaAba(): void {
    if (!this.guardando() || this.liberado || this.carregandoFicha() || this.erroFicha()) return;
    this.estadoSalvamento();
    const id = this.fichaId();
    const f = this.formPasso1();
    const mudouPasso1 =
      id === null
        ? this.preencheuAlgo()
        : JSON.stringify(escolhasDoPasso1(f)) !== this.passo1Salvo || this.mudouAparencia();
    const pontos = <T extends { base: number; nivel?: number }>(
      lista: ReturnType<typeof criarDistribuicao<T>>,
      chave: (item: T) => number,
    ) =>
      lista.estado() === 'ok' && lista.mudou() ? porChave(lista.itens(), chave) : undefined;
    const passo1 = mudouPasso1 ? f : undefined;
    const passo1Partida =
      passo1 && id !== null
        ? {
            ...(JSON.parse(this.passo1Salvo) as Partial<FormPasso1>),
            aparencia: JSON.parse(this.aparenciaSalva) as Aparencia,
          }
        : undefined;
    const meusAtributos = pontos(this.atributos, (a) => a.atributoConfigId);
    const minhasAptidoes = pontos(this.aptidoes, (a) => a.aptidaoConfigId);
    // O que ainda não chegou à tela segue com a partida de quando foi guardado
    const atributos = meusAtributos ?? this.aRecuperar?.atributos;
    const atributosPartida = meusAtributos
      ? porChave(this.atributos.salvos(), (a) => a.atributoConfigId)
      : this.aRecuperar?.atributosPartida;
    const aptidoes = minhasAptidoes ?? this.aRecuperar?.aptidoes;
    const aptidoesPartida = minhasAptidoes
      ? porChave(this.aptidoes.salvos(), (a) => a.aptidaoConfigId)
      : this.aRecuperar?.aptidoesPartida;
    const passo = this.passo();

    if (!passo1 && !atributos && !aptidoes) {
      apagarRascunho(this.estaTela());
      return;
    }
    gravarRascunho({
      usuario: this.dono,
      jogo: this.jogoId(),
      npc: this.npcRota(),
      fichaId: id,
      passo,
      passo1,
      passo1Partida,
      atributos,
      atributosPartida,
      aptidoes,
      aptidoesPartida,
    });
  }

  private recuperarPontos<T extends { base: number; nivel?: number }>(
    campo: 'atributos' | 'aptidoes',
    lista: ReturnType<typeof criarDistribuicao<T>>,
    chave: (item: T) => number,
  ): void {
    const bases = this.aRecuperar?.[campo];
    // Lista vazia é parte desligada no servidor: o guardado espera ela voltar
    if (!bases || !lista.itens().length) return;
    const { valor, conflito } = reporMudancas(
      porChave(lista.itens(), chave),
      bases,
      this.aRecuperar?.[`${campo}Partida`],
    );
    lista.itens.update((itens) => itens.map((i) => ({ ...i, base: valor[chave(i)] })));
    if (conflito) this.avisarRecuperacao(true);
    this.aRecuperar = { ...this.aRecuperar!, [campo]: undefined };
  }

  recarregarRegras(): void {
    this.configLoader
      .recarregar(this.jogoId())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe();
  }

  private encerradaParaJogador(ficha: { status: FichaStatus }): boolean {
    return !this.ehMestre() && (ficha.status === 'MORTA' || ficha.status === 'ABANDONADA');
  }

  abrirFicha(): void {
    this.carregandoFicha.set(true);
    this.erroFicha.set(false);
    forkJoin({
      ficha: this.fichasApi.getFicha(this.fichaId()!).pipe(
        // O assistente pede raça e classe: companheiro volta para a ficha dele
        tap((ficha) => {
          const encerrada = this.encerradaParaJogador(ficha);
          if (encerrada) this.toastService.warning('Este personagem não recebe mais mudanças.', 'Atenção');
          if (!encerrada && !ehCompanheiro(ficha)) return;
          const area = this.ehMestre() ? '/mestre' : '/jogador';
          void this.router.navigate([area, 'fichas', ficha.id], { replaceUrl: true });
        }),
      ),
      aparencia: this.fichasApi.getAparencia(this.fichaId()!),
      kit: this.fichasApi.getKitInicial(this.fichaId()!),
      // Só quando não se sabe onde a pessoa parou
      resumo: (this.passoPedido ?? this.aRecuperar?.passo)
        ? of(null)
        : this.fichasApi.getFichaResumo(this.fichaId()!).pipe(catchError(() => of(null))),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ ficha, aparencia, kit, resumo }) => {
          if (ehCompanheiro(ficha) || this.encerradaParaJogador(ficha)) return;
          this.kit.set(kit);
          const gravada = normalizarAparencia(aparencia);
          this.aparenciaSalva = JSON.stringify(gravada);
          this.formPasso1.set({
            nome: ficha.nome,
            generoId: ficha.generoId,
            racaId: ficha.racaId,
            classeId: ficha.classeId,
            indoleId: ficha.indoleId,
            presencaId: ficha.presencaId,
            isNpc: ficha.isNpc,
            descricao: ficha.descricao ?? null,
            aparencia: gravada,
          });
          this.limiteLiberado.set(semLimiteDePontos(ficha));
          this.status.set(ficha.status);
          this.nivelFicha.set(ficha.nivel ?? 1);
          this.perfilSalvo = `${ficha.racaId}/${ficha.classeId}`;
          this.pontosDaTroca.set(null);
          this.passo1Salvo = JSON.stringify(escolhasDoPasso1(this.formPasso1()));
          const guardado = this.aRecuperar;
          let conflito = false;
          if (guardado?.passo1) {
            const juntos = reporMudancas(
              escolhasDoPasso1(this.formPasso1()),
              escolhasDoPasso1(guardado.passo1),
              guardado.passo1Partida as Partial<ReturnType<typeof escolhasDoPasso1>>,
            );
            // Aparência campo a campo, como o resto
            const minha = guardado.passo1.aparencia;
            const aparencia = minha
              ? reporMudancas(gravada, normalizarAparencia(minha), guardado.passo1Partida?.aparencia)
              : null;
            this.formPasso1.update((f) => ({
              ...f,
              ...juntos.valor,
              aparencia: aparencia?.valor ?? gravada,
            }));
            this.aConferir.set(ESCOLHAS_DO_CATALOGO.filter((c) => juntos.repostos.some((r) => r === c)));
            conflito = juntos.conflito || !!aparencia?.conflito;
          }
          if (guardado) this.avisarRecuperacao(conflito);
          this.carregandoFicha.set(false);
          // Retomada: só o "Quem é" tem campo obrigatório, então o gravado já libera o resto
          if (ficha.status !== 'RASCUNHO' || this.passo1Completo()) this.maiorVisto.set(this.chaves().length);
          const pedido = Math.min(
            this.chaves().length,
            Math.max(1, this.passoPedido ?? guardado?.passo ?? this.ondeParou(resumo)),
          );
          this.lerCarga();
          if (this.passo1Completo() && pedido > 1) this.mostrar(pedido);
          else this.registrarPasso(1);
        },
        error: () => {
          this.carregandoFicha.set(false);
          this.erroFicha.set(true);
        },
      });
  }

  /** O primeiro passo com algo por fazer; com tudo pronto, a Revisão */
  private ondeParou(resumo: FichaResumo | null): number {
    // Só o rascunho é retomado. Ficha concluída abre em "Quem é" para o jogador;
    // a do Mestre e o NPC, nos atributos
    if (this.ehNpc()) return 2;
    if (this.status() !== 'RASCUNHO') return this.ehMestre() ? 2 : 1;
    if (!resumo || this.pendenciasAparencia().length) return 1;
    const sobra: Partial<Record<ChavePasso, number>> = this.semLimite()
      ? {}
      : {
          atributos: resumo.pontosAtributoDisponiveis,
          aptidoes: this.comAptidoes() ? resumo.pontosAptidaoDisponiveis : 0,
          // Ponto de vantagem se guarda de propósito: não é pendência
        };
    const indice = this.chaves().findIndex((c) =>
      // Ponto a mais também é coisa por fazer
      c === 'equipamentos' ? !!textoDoQueFalta(this.kitNaTela()) : !!sobra[c],
    );
    return indice < 0 ? this.chaves().length : indice + 1;
  }

  /** Relida a cada kit novo: equipar e escolher mudam o peso ou a penalidade */
  private lerCarga(): void {
    const id = this.fichaId();
    const vez = ++this.leituraDaCarga;
    if (id === null || !this.kit()?.temKit || !this.partes.ligada('PESO_CARGA', this.jogoId())) {
      this.carga.set(null);
      return;
    }
    this.itensApi
      .listarInventario(id)
      .pipe(emSilencio(true), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (r) => vez === this.leituraDaCarga && this.carga.set(r.carga ?? null),
        error: () => vez === this.leituraDaCarga && this.carga.set(null),
      });
  }

  // ----------------------------------------------------------
  // Navegação
  // ----------------------------------------------------------

  avancar(): void {
    if (this.ocupado() || this.espera()) return;
    const incompleto = this.chave() === 'quem' && !this.passo1Completo();
    if (incompleto) this.mostrarErros.set(true);
    if (this.falta()) {
      this.tocouSemPoder.set(true);
      this.rolarAte(incompleto ? '[data-erro]' : '[data-faltando]');
      return;
    }
    if (incompleto) {
      this.rolarAte('[data-erro]');
      return;
    }
    if (this.chave() === 'revisao') {
      this.pedirFinalizacao();
      return;
    }
    // Falta algo obrigatório da aparência: grava o que há e leva até o campo, sem avançar
    if (this.chave() === 'quem' && this.pendenciasAparencia().length) {
      this.salvarEntao(() => this.irParaAparencia());
      return;
    }
    this.irPara(this.vizinho(1));
  }

  voltar(): void {
    const destino = this.vizinho(-1);
    if (destino < 1 || this.ocupado() || this.travado()) return;
    const onde = this.chaves()[destino - 1];
    if (this.mudouNaEdicao()) {
      this.perguntarAntes('voltar', () => this.mostrarChave(onde));
      return;
    }
    // Sem rede também volta: o que não gravou continua na tela
    this.salvarEntao(
      () => this.mostrarChave(onde),
      () => this.mostrarChave(onde),
    );
  }

  /** Grava o passo atual antes de trocar, seja qual for o caminho */
  irPara(destino: number): void {
    if (this.ocupado() || this.travado() || destino === this.passo()) return;
    // Gravar pode criar o passo Equipamentos: o destino é o passo, não o número
    const onde = this.chaves()[destino - 1];
    const ir = () => this.mostrarChave(onde);
    // Aptidão recusada por exigência só se conserta no passo dela
    const recusado = () =>
      this.exigenciaNaoCumprida() && this.chave() !== 'aptidoes' && this.mostrarChave('aptidoes');
    if (!this.mudouNaEdicao()) this.salvarEntao(ir, recusado);
    else if (destino < this.passo()) this.perguntarAntes('voltar', ir);
    else this.gravarEdicao(ir, recusado);
  }

  /** O "Salvar" da edição: grava e fica no passo */
  salvar(): void {
    if (this.ocupado() || this.travado()) return;
    if (!this.mudouNaEdicao()) {
      this.toastService.info('Nada para salvar.');
      return;
    }
    this.gravarEdicao(() => undefined);
  }

  /** Já criado, o personagem não tem mais o kit: o que se troca é na Mochila dele */
  abrirMochila(): void {
    const area = this.ehMestre() || this.ehNpc() ? '/mestre/fichas' : '/jogador/fichas';
    void this.router.navigate([area, this.fichaId()], { queryParams: { aba: 'mochila' } });
  }

  private mudouNaEdicao(): boolean {
    if (!this.naEdicao() || this.fichaId() === null) return false;
    return (
      JSON.stringify(escolhasDoPasso1(this.formPasso1())) !== this.passo1Salvo ||
      this.mudouAparencia() ||
      (this.atributos.estado() === 'ok' && this.atributos.mudou()) ||
      (this.comAptidoes() && this.aptidoes.estado() === 'ok' && this.aptidoes.mudou())
    );
  }

  /** `false` quando não há como gravar: sem nome, o campo é cobrado */
  private gravarEdicao(depois: () => void, aoFalhar?: (erro: ErroHttp) => void): boolean {
    if (this.formPasso1().nome.trim().length < 2) {
      if (this.chave() !== 'quem') this.mostrarChave('quem');
      this.mostrarErros.set(true);
      this.rolarAte('[data-erro]');
      return false;
    }
    this.salvarEntao(() => {
      this.toastService.success('Alterações salvas.');
      depois();
    }, aoFalhar);
    return true;
  }

  private perguntarAntes(
    tipo: 'voltar' | 'sair',
    seguir: () => void,
    ficar: () => void = () => undefined,
  ): void {
    this.confirmacao.set(MUDOU);
    this.perguntaDeEdicao.set(tipo);
    // A pergunta ainda tem a entrada dela no histórico: o passo só muda depois de devolvida
    const andar = tipo === 'voltar' ? () => this.voltarFecha.depois(seguir) : seguir;
    this.respostaDaEdicao = (resposta) => {
      if (resposta === 'continuar') ficar();
      else if (resposta === 'descartar') {
        this.descartar();
        andar();
      } else {
        const gravando = this.gravarEdicao(andar, (erro) => {
          // Sem sessão não há como gravar, e ficar prenderia o caminho do login
          if (erro.status === 401) andar();
          else ficar();
        });
        if (!gravando) ficar();
      }
    };
  }

  responderEdicao(resposta: RespostaDaEdicao): void {
    const responder = this.respostaDaEdicao;
    this.respostaDaEdicao = null;
    this.confirmacao.set(null);
    this.perguntaDeEdicao.set(null);
    responder?.(resposta);
  }

  /** Volta tudo ao que está no servidor */
  private descartar(): void {
    this.formPasso1.update((f) => ({
      ...f,
      ...(JSON.parse(this.passo1Salvo) as Partial<FormPasso1>),
      aparencia: JSON.parse(this.aparenciaSalva) as Aparencia,
    }));
    this.atributos.itens.set(this.atributos.salvos());
    this.aptidoes.itens.set(this.aptidoes.salvos());
    this.atributos.antes.set(null);
    this.aptidoes.antes.set(null);
    this.pontosDaTroca.set(null);
    this.recusados.set([]);
    this.falha.set(null);
    this.estadoSalvamento.set('idle');
    this.aRecuperar = null;
  }

  irParaChave(chave: ChavePasso): void {
    this.irPara(this.chaves().indexOf(chave) + 1);
  }

  private mostrarChave(chave: ChavePasso): void {
    const indice = this.chaves().indexOf(chave);
    // Sem kit, o que era Equipamentos segue para a revisão
    this.mostrar(indice < 0 ? this.chaves().length : indice + 1);
  }

  tocarNoPasso(destino: number | undefined, stepper: { value: { set(v: number): void } }): void {
    // O stepper já se moveu sozinho: só anda depois que o passo atual estiver gravado
    stepper.value.set(this.passo());
    if (destino) this.irPara(destino);
  }

  sair(): void {
    if (this.ocupado() || this.travado()) return;
    // Na edição quem pergunta é a saída da tela
    if (this.naEdicao()) {
      this.irParaLista();
      return;
    }
    if (this.semNomeParaGuardar()) {
      this.perguntar(SEM_NOME);
      return;
    }
    this.salvarEntao(
      () => this.irParaLista(),
      () => this.perguntar(NAO_SALVOU),
    );
  }

  /** Chamado ao deixar a tela por menu, troca de jogo ou "voltar" do primeiro passo */
  podeSair(): boolean | Promise<boolean> {
    if (this.liberado) return true;
    // Com a pergunta aberta, outro "voltar" só a fecha; o roteador devolve o histórico
    const peloHistorico = this.router.currentNavigation?.()?.trigger === 'popstate';
    if (peloHistorico && this.confirmacao() !== null) {
      this.reposicaoDoRoteador = this.naEdicao();
      this.fecharPergunta();
      return false;
    }
    // A compra não pode ser abandonada: o passo seria destruído no meio do pedido
    if (this.travado()) return false;
    if (this.naEdicao()) {
      if (!this.mudouNaEdicao()) return true;
      return new Promise((resolver) =>
        this.perguntarAntes('sair', () => resolver(true), () => {
          this.reposicaoDoRoteador = peloHistorico;
          resolver(false);
        }),
      );
    }
    // Sem ficha ainda, não grava sozinho: a troca de jogo já mudou o destino
    if (this.fichaId() === null) {
      return this.temAlgoEscrito() ? this.perguntarEEsperar(this.motivoDePerder()) : true;
    }
    if (!this.temPendencia()) return true;
    return new Promise((resolver) =>
      this.salvarEntao(
        () => resolver(true),
        (erro) => {
          // Sem sessão não há como gravar, e a pergunta prenderia o caminho do login
          if (erro.status === 401) resolver(true);
          else void this.perguntarEEsperar(NAO_SALVOU).then(resolver);
        },
      ),
    );
  }

  aoFechar(evento: Event): void {
    const pendente = this.temPendencia() || this.semNomeParaGuardar() || this.mudouNaEdicao();
    if (!this.recarga.emCurso && !this.liberado && pendente) {
      evento.preventDefault();
    }
  }

  responder(sair: boolean): void {
    if (this.perguntaDeEdicao()) {
      this.responderEdicao(sair ? 'descartar' : 'continuar');
      return;
    }
    this.confirmacao.set(null);
    const resposta = this.respostaDaSaida;
    this.respostaDaSaida = null;
    if (sair) {
      this.liberado = true;
      apagarRascunho(this.estaTela());
    }
    if (resposta) {
      resposta(sair);
    } else if (sair) {
      this.irParaLista();
    }
  }

  /** Fecha sem sair; quem esperava a resposta fica sabendo que não */
  private fecharPergunta(): void {
    if (this.perguntaDeEdicao()) {
      this.responderEdicao('continuar');
      return;
    }
    this.confirmacao.set(null);
    this.respostaDaSaida?.(false);
    this.respostaDaSaida = null;
  }

  private perguntar(motivo: string): void {
    this.confirmacao.set(motivo);
  }

  private perguntarEEsperar(motivo: string): Promise<boolean> {
    this.perguntar(motivo);
    return new Promise((resolver) => (this.respostaDaSaida = resolver));
  }

  private temAlgoEscrito(): boolean {
    const f = this.formPasso1();
    return !!(f.nome.trim() || f.racaId || f.classeId || f.descricao) || this.mudouAparencia();
  }

  private mudouAparencia(): boolean {
    const aparencia = this.formPasso1().aparencia;
    // Ausente não é "apagada": nada a gravar
    return !!aparencia && marcaDaAparencia(aparencia) !== this.aparenciaSalva;
  }

  private semNomeParaGuardar(): boolean {
    return this.fichaId() === null && this.formPasso1().nome.trim().length < 2 && this.temAlgoEscrito();
  }

  private motivoDePerder(): string {
    return this.formPasso1().nome.trim().length < 2 ? SEM_NOME : NAO_CRIADO;
  }

  private temPendencia(): boolean {
    const f = this.formPasso1();
    const passo1 =
      f.nome.trim().length >= 2 &&
      (this.fichaId() === null ||
        JSON.stringify(escolhasDoPasso1(f)) !== this.passo1Salvo ||
        this.mudouAparencia());
    return (
      passo1 ||
      (this.atributos.estado() === 'ok' && this.atributos.mudou()) ||
      (this.comAptidoes() && this.aptidoes.estado() === 'ok' && this.aptidoes.mudou())
    );
  }

  /**
   * Cada passo é uma entrada no histórico, de 1 até o atual: o "voltar" do
   * navegador e do celular recua um de cada vez.
   */
  private registrarPasso(passo: number): void {
    const estado = (this.location.getState() ?? {}) as { passoCriacao?: number };
    const atual = estado.passoCriacao ?? 1;
    // A entrada atual ganha o número da ficha assim que ela existe
    this.location.replaceState(this.endereco(atual), '', { ...estado, passoCriacao: atual });
    if (passo < atual) {
      this.location.historyGo(passo - atual);
      return;
    }
    for (let n = atual + 1; n <= passo; n++) {
      // O número da página do roteador vai junto: é por ele que uma saída recusada volta ao lugar
      this.location.go(this.endereco(n), '', { ...estado, passoCriacao: n });
    }
  }

  private endereco(passo: number): string {
    // Na edição o número já está no caminho
    const id = this.route.snapshot.paramMap.get('id') ? null : this.fichaId();
    const ficha = id === null ? '' : `fichaId=${id}&`;
    return `${this.caminho}?${ficha}passo=${passo}`;
  }

  private aoNavegarNoHistorico(url: string): void {
    const [caminho, query] = url.split('?');
    if (this.liberado) return;
    if (caminho !== this.caminho) {
      // Saindo da tela, a pergunta é a da saída
      this.voltaAPerguntar = null;
      return;
    }
    const pedido = Number(new URLSearchParams(query).get('passo')) || 1;
    const atual = this.passo();
    if (this.reposicaoDoRoteador) {
      // Os passos têm o mesmo número de página, e o roteador pode parar em outro
      this.reposicaoDoRoteador = false;
      if (pedido !== atual) this.location.historyGo(atual - pedido);
      return;
    }
    if (pedido === atual) {
      const ir = this.voltaAPerguntar;
      this.voltaAPerguntar = null;
      // Outro "voltar" pode já ter aberto a pergunta de saída
      if (ir && this.confirmacao() === null) this.perguntarAntes('voltar', ir);
      return;
    }
    // Entrada de um passo que sumiu: segue mais uma no mesmo sentido
    if (!this.existe(pedido)) {
      this.location.historyGo(pedido < atual ? -1 : 1);
      return;
    }
    if (this.confirmacao() !== null) {
      this.fecharPergunta();
      this.location.historyGo(atual - pedido);
      return;
    }
    if (this.ocupado() || this.travado()) {
      this.location.historyGo(atual - pedido);
      return;
    }
    const destino = this.passos().find((p) => p.id === pedido)?.liberado ? pedido : 1;
    const ir = () => this.mostrar(destino);
    const recusado = () => {
      // Para trás vai mesmo sem gravar; para a frente fica onde está
      if (destino < atual) this.mostrar(destino);
      else this.location.historyGo(atual - destino);
    };
    if (!this.mudouNaEdicao()) this.salvarEntao(ir, recusado);
    else if (destino < atual) {
      // O histórico volta ao lugar até a resposta; aberta antes disso, a pergunta
      // tomaria essa volta por outro "voltar" e fecharia sozinha
      this.voltaAPerguntar = ir;
      this.location.historyGo(atual - pedido);
    } else if (!this.gravarEdicao(ir, recusado)) this.location.historyGo(atual - destino);
  }

  /** Os passos saem do histórico: o "voltar" da ficha não reabre o assistente */
  private abrirNoLugarDaCriacao(rota: (string | number)[], queryParams?: Record<string, string>): void {
    const abrir = () => void this.router.navigate(rota, { replaceUrl: true, ...(queryParams && { queryParams }) });
    const estado = this.location.getState() as { passoCriacao?: number } | null;
    const recuo = (estado?.passoCriacao ?? 1) - 1;
    if (!recuo) {
      abrir();
      return;
    }
    const volta = this.location.subscribe(() => {
      (volta as { unsubscribe(): void }).unsubscribe();
      // Depois da navegação que o próprio roteador agenda para esse "voltar"
      setTimeout(abrir);
    });
    this.location.historyGo(-recuo);
  }

  irParaLista(): void {
    this.router.navigate(this.rotaVoltar());
  }

  private mostrar(pedido: number): void {
    let passo = Math.min(pedido, this.chaves().length);
    if (!this.existe(passo)) {
      this.toastService.warning(SEM_APTIDOES);
      passo++;
    }
    this.partes.reler(this.jogoId());
    if (passo !== this.passo()) this.trocouDePassoEm = Date.now();
    this.passo.set(passo);
    this.maiorVisto.update((maior) => Math.max(maior, passo));
    this.falha.set(null);
    this.tocouSemPoder.set(false);
    // O aviso do kit vale para o primeiro passo em que aparece
    if (this.avisoVisto) this.avisoDoKit.set('');
    this.avisoVisto = !!this.avisoDoKit();
    this.carregarPasso(passo);
    this.registrarPasso(passo);
    setTimeout(() => this.elemento?.nativeElement.scrollIntoView?.({ block: 'start' }));
  }

  // ----------------------------------------------------------
  // Carga de cada passo
  // ----------------------------------------------------------

  /** Carregada, a lista não é pedida de novo, mesmo vazia. Nada aqui repete sozinho. */
  carregarPasso(passo: number): void {
    const id = this.fichaId();
    const chave = this.chaves()[passo - 1];
    if (id === null || chave === 'quem') return;
    this.atualizarRetrato();

    const revisao = chave === 'revisao';
    if (chave === 'atributos' || revisao) this.carregarAtributos(id);
    if (chave === 'aptidoes' || (revisao && this.comAptidoes())) this.carregarAptidoes(id);
    if (chave === 'vantagens') {
      this.saldoPronto.set(false);
      this.carregarSaldo(id);
    }
    if (chave === 'equipamentos') this.enfileirarNoKit();
    if (revisao) {
      this.carregarSaldo(id);
      this.carregarVantagens(id);
      // Quem chega sem passar pelos Equipamentos pode ter mudado a Força
      this.lerCarga();
    }
  }

  private carregarAtributos(id: number): void {
    const estado = this.atributos.estado();
    if (estado === 'ok' || estado === 'carregando') return;
    this.atributos.estado.set('carregando');
    forkJoin({
      lista: this.fichasApi.getAtributos(id),
      resumo: this.fichasApi.getFichaResumo(id),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ lista, resumo }) => {
          this.nivelFicha.set(resumo.nivel ?? this.nivelFicha());
          this.tetoDaFicha.set(resumo.limitadorAtributo);
          this.pontosDoResumo.set(resumo.pontos ?? null);
          this.atributos.receber(lista.map(paraAtributo), resumo.pontosAtributoDisponiveis ?? 0);
          this.recuperarPontos('atributos', this.atributos, (a) => a.atributoConfigId);
        },
        error: () => this.atributos.estado.set('erro'),
      });
  }

  private carregarAptidoes(id: number): void {
    const estado = this.aptidoes.estado();
    if (estado === 'ok') this.relerRequisitos(id);
    if (estado === 'ok' || estado === 'carregando') return;
    this.aptidoes.estado.set('carregando');
    forkJoin({
      lista: this.fichasApi.getAptidoes(id),
      resumo: this.fichasApi.getFichaResumo(id),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ lista, resumo }) => {
          this.pontosDoResumo.set(resumo.pontos ?? null);
          this.aptidoes.receber(lista.map(paraAptidao), resumo.pontosAptidaoDisponiveis ?? 0);
          this.recuperarPontos('aptidoes', this.aptidoes, (a) => a.aptidaoConfigId);
        },
        error: () => this.aptidoes.estado.set('erro'),
      });
  }

  /**
   * Atributo, vantagem e nível mudam o que falta. Só a exigência é trocada: a base é o que a
   * pessoa está distribuindo. Falha fica calada: o servidor recusa o que não puder.
   */
  private relerRequisitos(id: number): void {
    this.fichasApi
      .getAptidoes(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (lista) => {
          if (this.fichaId() !== id) return;
          const novos = new Map(lista.map((a) => [a.aptidaoConfigId, a.requisitos]));
          this.aptidoes.itens.update((itens) =>
            itens.map((i) => (novos.has(i.aptidaoConfigId) ? { ...i, requisitos: novos.get(i.aptidaoConfigId) } : i)),
          );
        },
        error: () => undefined,
      });
  }

  private carregarSaldo(id: number): void {
    this.erroSaldo.set(false);
    this.fichasApi
      .getFichaResumo(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (resumo) => {
          this.pontosVantagem.set(resumo.pontosVantagemDisponiveis ?? 0);
          this.pontosDoResumo.set(resumo.pontos ?? null);
          this.saldoPronto.set(true);
        },
        error: () => this.erroSaldo.set(true),
      });
  }

  private carregarVantagens(id: number): void {
    this.vantagensProntas.set(false);
    this.fichasApi
      .listVantagens(id)
      .pipe(
        catchError(() => of([] as FichaVantagemResponse[])),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((lista) => {
        this.vantagensCompradas.set(soAsCompradas(lista).filter((v) => v.tipoVantagem !== 'TITULO'));
        this.vantagensProntas.set(true);
      });
  }

  private atualizarRetrato(): void {
    // O que o servidor conferiu antes não vale sobre o retrato que vem agora
    this.conferido.set(null);
    const id = this.fichaId();
    if (id !== null) this.pedirRetrato$.next(id);
  }

  // ----------------------------------------------------------
  // Kit inicial
  // ----------------------------------------------------------

  escolherNoKit({ origem, grupo, equipamentoId }: EscolhaNoKit): void {
    this.mudarKit((kit) => ({
      ...kit,
      grupos: kit.grupos.map((g) =>
        g.origem === origem && g.grupo === grupo ? { ...g, escolhidoId: equipamentoId } : g,
      ),
    }));
  }

  equiparNoKit({ item, equipado }: { item: ItemDoKit; equipado: boolean }): void {
    const marcar = (i: ItemDoKit) =>
      i.origem === item.origem && i.equipamentoId === item.equipamentoId ? { ...i, equipado } : i;
    this.mudarKit((kit) => ({
      ...kit,
      fixos: kit.fixos.map(marcar),
      grupos: kit.grupos.map((g) => ({ ...g, opcoes: g.opcoes.map(marcar) })),
    }));
  }

  /** Um pedido só: o servidor decide, e o que ele recusar volta desligado com o motivo */
  equiparTudoNoKit(): void {
    const chaves = new Set(itensParaEquipar(this.kitNaTela()!).map((i) => `${i.origem}/${i.equipamentoId}`));
    const marcar = (i: ItemDoKit) =>
      chaves.has(`${i.origem}/${i.equipamentoId}`) ? { ...i, equipado: true } : i;
    this.mudarKit((kit) => ({
      ...kit,
      fixos: kit.fixos.map(marcar),
      grupos: kit.grupos.map((g) => ({ ...g, opcoes: g.opcoes.map(marcar) })),
    }));
  }

  pularKit(pular: boolean): void {
    this.desejadoNoKit.set({ ...this.desejadoNoKit(), pular });
    this.enfileirarNoKit({ pular });
  }

  private mudarKit(mudanca: (kit: KitInicial) => KitInicial): void {
    const dto = dtoDoKit(mudanca(this.kitNaTela()!));
    this.desejadoNoKit.set(dto);
    this.enfileirarNoKit(dto);
  }

  /** Sem `dto`: relê o kit e pede a entrega do que ainda não veio */
  private enfileirarNoKit(dto?: SalvarKitDto): void {
    this.falha.set(null);
    this.pedidosDoKit.update((n) => n + 1);
    this.filaDoKit$.next({ dto, geracao: this.geracaoDoKit });
  }

  private executarNoKit({ dto, geracao }: { dto?: SalvarKitDto; geracao: number }) {
    if (geracao !== this.geracaoDoKit) return EMPTY;
    const id = this.fichaId()!;
    const pedido = dto
      ? this.fichasApi.salvarKitInicial(id, dto)
      : this.fichasApi.getKitInicial(id).pipe(
          concatMap((kit) =>
            kit.editavel && !kit.pulado && kit.fixos.some((i) => i.fichaItemId === null)
              ? this.fichasApi.salvarKitInicial(id, {})
              : of(kit),
          ),
        );
    return pedido.pipe(
      catchError((erro: ErroHttp) => {
        this.geracaoDoKit++;
        this.pedidosDoKit.set(0);
        this.desejadoNoKit.set(null);
        this.mostrarFalha({
          mensagem: mensagemDe(erro),
          campos: [],
          repetir: () => {
            this.desejadoNoKit.set(dto ?? null);
            this.enfileirarNoKit(dto);
          },
        });
        return EMPTY;
      }),
    );
  }

  /** Kit novo do servidor: avisa o que saiu e mantém a pessoa no mesmo passo */
  private receberKit(kit: KitInicial): void {
    const atual = this.chave();
    // O kit do servidor, sem a previsão: é por ele que o "mais alto alcançado" foi contado
    const antes = this.status() === 'RASCUNHO' && !!this.kit()?.temKit;
    const saiu = textoDoQueSaiu(this.kit(), kit);
    this.kit.set(kit);
    this.previsto.set(null);
    this.lerCarga();
    if (saiu) {
      this.avisoDoKit.set(saiu);
      this.avisoVisto = false;
    }
    if (antes === this.temKit()) return;
    // A revisão anda uma casa quando o passo entra ou sai
    const revisao = SEM_KIT_PASSOS.length;
    this.maiorVisto.update((maior) =>
      this.temKit() ? (maior >= revisao ? maior + 1 : maior) : Math.min(maior, revisao),
    );
    const indice = this.chaves().indexOf(atual);
    const passo = indice < 0 ? this.chaves().length : indice + 1;
    if (passo !== this.passo()) {
      this.passo.set(passo);
      this.carregarPasso(passo);
      this.registrarPasso(passo);
    }
  }

  private pedidoKit(): Observable<unknown> {
    if (!this.kitVelho || this.status() !== 'RASCUNHO') return of(null);
    return this.fichasApi.getKitInicial(this.fichaId()!).pipe(
      tap((kit) => {
        this.kitVelho = false;
        this.receberKit(kit);
      }),
    );
  }

  aoComprar(pontos: number): void {
    this.pontosVantagem.set(pontos);
    this.atualizarRetrato();
  }

  // ----------------------------------------------------------
  // Gravação
  // ----------------------------------------------------------

  private salvarEntao(depois: () => void, aoFalhar?: (erro: ErroHttp) => void): void {
    const pedido = this.pedidoPendente();
    if (!pedido) {
      this.guardarNaAba();
      depois();
      return;
    }

    this.estadoSalvamento.set('salvando');
    this.falha.set(null);
    pedido.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.estadoSalvamento.set('salvo');
        // Confere o que mudou enquanto gravava, antes de seguir
        this.salvarEntao(depois, aoFalhar);
      },
      error: (erro: ErroHttp) => {
        // Antes da mensagem: trocar de passo a apaga
        aoFalhar?.(erro);
        this.estadoSalvamento.set('erro');
        // Aparência recusada numa ficha que já não é rascunho: diz campo a campo
        const porCampo = Object.entries(erro.error?.errors ?? {}).filter(([campo]) =>
          campo.startsWith('aparencia.'),
        );
        const recusados = porCampo.map(([, mensagem]) => mensagem);
        if (recusados.length) {
          this.recusados.set(
            porCampo.map(([chave, mensagem]) => {
              const campo = chave.slice('aparencia.'.length) as CampoAparencia;
              const valor = this.formPasso1().aparencia?.[campo];
              return { campo, valor, mensagem, voltar: erro.voltar?.[campo] };
            }),
          );
          this.mostrarFalha({
            mensagem: mensagemDe(erro),
            campos: recusados,
            corrigir: ['quem'],
            repetir: () => this.salvarEntao(depois, aoFalhar),
          });
          return;
        }
        if (erro.status === 422 && this.trocouPerfil()) {
          this.mostrarFalha({
            mensagem:
              'A nova raça ou classe dá menos pontos do que você já gastou. Desfaça a troca e retire pontos nos Atributos antes de trocar.',
            campos: [],
            troca: true,
            repetir: () => this.salvarEntao(depois, aoFalhar),
          });
          return;
        }
        this.mostrarFalha({
          mensagem: mensagemDe(erro),
          campos: [],
          repetir: () => this.salvarEntao(depois, aoFalhar),
        });
      },
    });
  }

  /** A mensagem fica no fim do passo: numa lista longa, a tela vai até ela */
  private mostrarFalha(falha: Falha): void {
    this.falha.set(falha);
    this.rolarAte('[data-falha]');
  }

  /** Rola só se o quadro estiver fora da tela; o foco fica no campo */
  private mostrarAvisoDaTroca(): void {
    this.rolarAte('[data-aviso-troca]', 'nearest');
  }

  private rolarAte(seletor: string, bloco: ScrollLogicalPosition = 'center'): void {
    // Depois da animação de abertura da mensagem: antes disso ela ainda não tem altura
    setTimeout(
      () =>
        this.elemento?.nativeElement
          .querySelector(seletor)
          ?.scrollIntoView?.({ block: bloco }),
      350,
    );
  }

  /** `false` quando há algo na tela que não deu para gravar */
  private gravarAntesDaRecarga(): Promise<boolean> {
    // Quem escolheu sair sem gravar já respondeu
    if (this.liberado) return Promise.resolve(true);
    if (this.ocupado() || this.travado() || this.semNomeParaGuardar()) return Promise.resolve(false);
    return new Promise((resolver) =>
      this.salvarEntao(
        () => resolver(true),
        () => resolver(false),
      ),
    );
  }

  /** O primeiro que falta gravar; null quando está tudo no servidor */
  private pedidoPendente(): Observable<unknown> | null {
    return this.pedidoPasso1() ?? this.pedidoAtributos() ?? this.pedidoAptidoes();
  }

  private trocouPerfil(): boolean {
    const f = this.formPasso1();
    return !!this.perfilSalvo && this.perfilSalvo !== `${f.racaId}/${f.classeId}`;
  }

  /** Volta a raça e a classe gravadas e, se pedido, vai para onde os pontos são retirados */
  desfazerTroca(destino?: number): void {
    const [racaId, classeId] = this.perfilSalvo.split('/').map(Number);
    const { foraDaRacaLiberado } = JSON.parse(this.aparenciaSalva) as Aparencia;
    this.formPasso1.update((f) => ({
      ...f,
      racaId,
      classeId,
      aparencia: { ...(f.aparencia ?? APARENCIA_VAZIA), foraDaRacaLiberado },
    }));
    this.falha.set(null);
    this.estadoSalvamento.set('idle');
    if (destino) this.irPara(destino);
  }

  private pedidoPasso1(): Observable<unknown> | null {
    const f = this.formPasso1();
    const id = this.fichaId();
    // Para criar, o back só exige o nome: sair no meio não perde o que foi escolhido
    if (f.nome.trim().length < 2) return null;

    const enviado = escolhasDoPasso1(f);
    const marca = JSON.stringify(enviado);
    const mudouFicha = id === null || marca !== this.passo1Salvo;
    if (!mudouFicha && !this.mudouAparencia()) {
      // Só o kit ficou para trás (a busca dele falhou)
      return this.kitVelho && id !== null ? this.pedidoKit() : null;
    }
    const { descricao, ...escolhas } = enviado;

    let ficha$: Observable<unknown> = of(null);
    if (id === null) {
      const dto: CreateFichaDto = { jogoId: this.jogoId(), ...escolhas, isNpc: f.isNpc };
      ficha$ = this.fichasApi.createFicha(this.jogoId(), dto).pipe(
        switchMap((ficha) => {
          // A ficha passou a existir: a entrada "sem ficha" não vale mais
          apagarRascunho(this.estaTela());
          // O que o servidor já tem: a descrição só vai no pedido seguinte, que pode falhar
          this.passo1Salvo = JSON.stringify({ ...enviado, descricao: '' });
          this.fichaId.set(ficha.id);
          this.nivelFicha.set(ficha.nivel ?? 1);
          // Recarregar daqui em diante não abre um formulário em branco
          this.registrarPasso(this.passo());
          return descricao
            ? this.fichasApi.updateFicha(ficha.id, { descricao })
            : of(ficha);
        }),
      );
    } else if (mudouFicha) {
      const dto: UpdateFichaDto = { ...escolhas, descricao };
      ficha$ = this.fichasApi.updateFicha(id, dto);
    }

    return ficha$.pipe(
      map(() => {
        if (!mudouFicha) return;
        // Raça trocada: o servidor derrubou a exceção do Mestre
        if (this.trocouRaca(f.racaId)) this.esquecerExcecaoSalva();
        this.passo1Salvo = marca;
        // Fora do rascunho o kit não é refeito: marcado, a gravação se repetiria sem fim
        this.kitVelho = this.status() === 'RASCUNHO';
        this.conferirPerfil(`${f.racaId}/${f.classeId}`);
      }),
      // Depois da ficha: a raça nova já vale, e uma falha aqui repete só isto
      switchMap(() => this.pedidoAparencia()),
      switchMap(() => this.pedidoKit()),
    );
  }

  private pedidoAparencia(): Observable<unknown> {
    if (!this.mudouAparencia()) return of(null);
    const enviada = normalizarAparencia(this.formPasso1().aparencia);
    const presos = this.liberadosMudados(enviada);
    return presos.length ? this.gravarSemOsPresos(enviada, presos) : this.gravarAparencia(enviada);
  }

  /**
   * Valor que o Mestre liberou e que o jogador trocou por outro fora da raça: o servidor
   * recusaria o pedido inteiro. Em ficha já concluída, como lá.
   */
  private liberadosMudados(enviada: Aparencia): CampoAparencia[] {
    const salva = JSON.parse(this.aparenciaSalva) as Aparencia;
    if (this.ehMestre() || this.status() === 'RASCUNHO' || !salva.foraDaRacaLiberado) return [];
    const raca = this.racas().find((r) => r.id === this.formPasso1().racaId) ?? null;
    const antes = violacoes(raca, salva).map((v) => v.campo);
    const mesmo = (c: CampoAparencia) => comparavel(String(salva[c])) === comparavel(String(enviada[c]));
    return violacoes(raca, enviada).map((v) => v.campo).filter((c) => antes.includes(c) && !mesmo(c));
  }

  /** Grava o resto com o valor liberado no lugar e recusa só o campo */
  private gravarSemOsPresos(enviada: Aparencia, presos: CampoAparencia[]): Observable<unknown> {
    const salva = JSON.parse(this.aparenciaSalva) as Aparencia;
    const voltar = Object.fromEntries(presos.map((c) => [c, salva[c]!]));
    const resto: Aparencia = { ...enviada, ...voltar, foraDaRacaLiberado: true };
    const recusa: ErroHttp = {
      error: {
        message: 'Um valor liberado pelo Mestre não foi gravado.',
        errors: Object.fromEntries(
          presos.map((c) => [`aparencia.${c}`, 'Só o Mestre pode mudar este valor liberado.']),
        ),
      },
      voltar,
    };
    const gravaResto =
      marcaDaAparencia(resto) === this.aparenciaSalva ? of(null) : this.gravarAparencia(resto);
    return gravaResto.pipe(switchMap(() => throwError(() => recusa)));
  }

  private gravarAparencia(enviada: Aparencia): Observable<unknown> {
    return this.fichasApi.salvarAparencia(this.fichaId()!, enviada).pipe(
      map((resposta) => {
        this.recusados.set([]);
        const liberado = resposta.foraDaRacaLiberado;
        this.aparenciaSalva = JSON.stringify({ ...enviada, foraDaRacaLiberado: liberado });
        // Quem decide a exceção é o servidor
        if (liberado !== enviada.foraDaRacaLiberado) {
          this.formPasso1.update((atual) => ({
            ...atual,
            aparencia: { ...atual.aparencia!, foraDaRacaLiberado: liberado },
          }));
        }
      }),
    );
  }

  private trocouRaca(racaId: number | null): boolean {
    return !!this.perfilSalvo && this.perfilSalvo.split('/')[0] !== String(racaId);
  }

  private esquecerExcecaoSalva(): void {
    const salva = JSON.parse(this.aparenciaSalva) as Aparencia;
    this.aparenciaSalva = JSON.stringify({ ...salva, foraDaRacaLiberado: false });
  }

  private conferirPerfil(perfil: string): void {
    if (this.perfilSalvo && this.perfilSalvo !== perfil) {
      this.atributos.esquecer();
      this.aptidoes.esquecer();
      this.aRecuperar = null;
      // A prévia da troca já foi gravada: o que sobrar a mais, a Revisão cobra
      this.pontosDaTroca.set(null);
    }
    this.perfilSalvo = perfil;
  }

  private pedidoAtributos(): Observable<unknown> | null {
    if (this.atributos.estado() !== 'ok' || !this.atributos.mudou()) return null;
    const itens = this.atributos.itens();
    return this.fichasApi
      .atualizarAtributos(
        this.fichaId()!,
        itens.map((a) => ({ atributoConfigId: a.atributoConfigId, base: a.base, nivel: a.nivel })),
      )
      .pipe(map(() => this.gravado(this.atributos.salvos, itens)));
  }

  private pedidoAptidoes(): Observable<unknown> | null {
    if (!this.comAptidoes() || this.aptidoes.estado() !== 'ok' || !this.aptidoes.mudou()) return null;
    const itens = this.aptidoes.itens();
    return this.fichasApi
      .atualizarAptidoes(
        this.fichaId()!,
        itens.map((a) => ({ aptidaoConfigId: a.aptidaoConfigId, base: a.base })),
      )
      .pipe(
        map(() => this.gravado(this.aptidoes.salvos, itens)),
        // O Mestre pode ter acabado de desligar: aí não há o que gravar, e a pessoa segue
        catchError((erro: ErroHttp) =>
          erro.status !== 422
            ? throwError(() => erro)
            : this.partes.carregar(this.jogoId()).pipe(
                catchError(() => of(undefined)),
                // O aviso da recusa já saiu pelo interceptor
                switchMap(() => (this.comAptidoes() ? throwError(() => erro) : of(null))),
              ),
        ),
      );
  }

  private gravado<T>(salvos: { set(v: T[]): void }, itens: T[]): void {
    salvos.set(itens);
    this.atualizarRetrato();
  }

  /** Finalizar um rascunho é definitivo para o jogador: pergunta antes. O resto só salva. */
  pedirFinalizacao(): void {
    if (this.status() !== 'RASCUNHO') {
      this.concluir();
      return;
    }
    if (this.fichaId() === null || this.ocupado() || this.espera() || this.falta()) return;
    if (this.pendenciasAparencia().length) {
      this.irParaAparencia();
      return;
    }
    const sobra = this.semLimite() ? 0 : this.pontosVantagem();
    const aviso = this.ehMestre() || this.ehNpc()
      ? 'O personagem sai do rascunho.'
      : 'Depois de finalizar, só o Mestre desfaz compras de vantagens.';
    const guardados = sobra <= 0 ? ''
      : sobra === 1 ? ' Ainda sobra 1 ponto de vantagem. Fica guardado.'
      : ` Ainda sobram ${sobra} pontos de vantagem. Ficam guardados.`;
    this.injector.get(ConfirmationService).confirm({
      key: 'finalizar',
      header: `Finalizar ${this.formPasso1().nome.trim()}?`,
      message: aviso + guardados,
      acceptLabel: 'Finalizar',
      rejectLabel: 'Continuar montando',
      rejectButtonProps: { severity: 'secondary', outlined: true },
      accept: () => this.concluir(),
    });
  }

  concluir(): void {
    const id = this.fichaId();
    if (id === null || this.ocupado() || this.espera() || this.falta()) return;
    if (this.pedidoPendente()) {
      this.salvarEntao(() => this.concluir());
      return;
    }

    if (this.pendenciasAparencia().length) {
      this.irParaAparencia();
      return;
    }

    this.criando.set(true);
    this.falha.set(null);
    this.fichasApi
      .completar(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.criando.set(false);
          const nome = this.formPasso1().nome.trim();
          this.toastService.success(
            this.status() === 'RASCUNHO' ? `${nome}: criação finalizada.` : `${nome}: alterações salvas.`,
          );
          const area = this.ehMestre() || this.ehNpc() ? '/mestre/fichas' : '/jogador/fichas';
          this.liberado = true;
          apagarRascunho(this.estaTela());
          if (this.status() === 'RASCUNHO' && !this.ehNpc()) this.convidarParaRetrato(nome, [area, id]);
          else this.abrirNoLugarDaCriacao([area, id]);
        },
        error: (erro: ErroHttp) => {
          this.criando.set(false);
          const campos = Object.values(erro.error?.errors ?? {});
          const chaves = Object.keys(erro.error?.errors ?? {});
          if (chaves.some((c) => c.startsWith('aparencia.'))) {
            this.mostrarErrosAparencia.set(true);
          }
          const doKit = chaves.some((c) => c.startsWith('kit.'));
          // O servidor pede uma escolha que a tela não conhece
          if (doKit) this.enfileirarNoKit();
          this.mostrarFalha({
            mensagem: campos.length ? 'Ainda falta:' : mensagemDe(erro),
            campos,
            corrigir: [
              ...(chaves.some((c) => !c.startsWith('kit.')) ? (['quem'] as const) : []),
              ...(doKit ? (['equipamentos'] as const) : []),
            ],
            repetir: () => this.concluir(),
          });
        },
      });
  }

  private convidarParaRetrato(nome: string, rota: (string | number)[]): void {
    // A janela devolve a entrada dela no histórico antes de a ficha abrir
    const abrir = (queryParams?: Record<string, string>) =>
      this.voltarFecha.depois(() => this.abrirNoLugarDaCriacao(rota, queryParams));
    this.injector.get(ConfirmationService).confirm({
      key: 'finalizar',
      header: `${nome} está pronto`,
      message: 'Quer pôr um retrato agora? Dá para fazer isso depois, em Diário, Imagens.',
      acceptLabel: 'Pôr retrato',
      rejectLabel: 'Agora não',
      rejectButtonProps: { severity: 'secondary', outlined: true },
      accept: () => abrir({ aba: 'diario', secao: 'imagens' }),
      reject: () => abrir(),
    });
  }

  private saida(f: { racaId: number | null; classeId: number | null }) {
    const [raca, classe] = this.perfilSalvo.split('/');
    return saidaNaTroca(this.kitNaTela(), {
      RACA: !!this.perfilSalvo && raca !== String(f.racaId),
      CLASSE: !!this.perfilSalvo && classe !== String(f.classeId),
    });
  }

  readonly textoDaSaida = computed(() => (this.status() === 'RASCUNHO' ? this.saida(this.formPasso1()).texto : ''));

  aoMudarPasso1(novo: FormPasso1): void {
    const antes = this.formPasso1();
    const mudou = antes.racaId !== novo.racaId || antes.classeId !== novo.classeId;
    this.formPasso1.set(novo);
    if (!mudou || this.status() !== 'RASCUNHO') return;
    const perde = this.saida(novo);
    this.trocaSemJanela = !(perde.perdeEscolha && perde.texto !== this.saida(antes).texto);
    if (!this.trocaSemJanela) {
      if (!this.trocaComPerda()) {
        this.trocaComPerda.set(antes);
        this.perguntarTroca(perde.texto);
      }
    } else if (perde.texto && perde.texto !== this.saida(antes).texto) {
      this.mostrarAvisoDaTroca();
    }
    this.preverKit(novo);
    this.preverPontos(novo);
  }

  private perguntarTroca(sai: string): void {
    this.injector.get(ConfirmationService).confirm({
      key: 'troca',
      header: 'Trocar mesmo assim?',
      message: `${sai} Você tinha escolhido ou equipado isso.`,
      acceptLabel: 'Trocar',
      rejectLabel: 'Manter como estava',
      acceptButtonProps: { severity: 'danger', outlined: true },
      rejectButtonProps: { severity: 'secondary', outlined: true },
      accept: () => this.responderTroca(true),
      reject: () => this.responderTroca(false),
    });
  }

  responderTroca(trocar: boolean): void {
    const antes = this.trocaComPerda();
    if (!antes) return;
    this.trocaComPerda.set(null);
    if (trocar) return;
    this.formPasso1.set({ ...antes });
    this.preverKit(antes);
    this.preverPontos(antes);
  }

  /** Só para o contador: com falha na consulta vale o que o servidor disser ao gravar */
  private preverPontos({ racaId, classeId }: FormPasso1): void {
    this.pontosDaTroca.set(null);
    const id = this.fichaId();
    if (id === null || this.semLimite() || racaId === null || classeId === null) return;
    if (!this.perfilSalvo || this.perfilSalvo === `${racaId}/${classeId}`) return;
    const [raca, classe] = this.perfilSalvo.split('/').map(Number);
    const api = this.injector.get(ConfigApiService);
    const pontos = (r: number, c: number) => forkJoin([api.listRacaPontosConfig(r), api.listClassePontosConfig(c)]);
    forkJoin({
      resumo: this.fichasApi.getFichaResumo(id),
      atributos: this.fichasApi.getAtributos(id),
      vantagens: this.fichasApi.listVantagens(id),
      antes: pontos(raca, classe),
      depois: pontos(racaId, classeId),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ resumo, atributos, vantagens, antes, depois }) => {
          const f = this.formPasso1();
          if (f.racaId !== racaId || f.classeId !== classeId || !this.trocouPerfil()) return;
          const nivel = resumo.nivel ?? this.nivelFicha();
          const soma = (listas: typeof antes, campo: 'pontosAtributo' | 'pontosVantagem') =>
            listas.flat().filter((p) => p.nivel <= nivel).reduce((s, p) => s + (p[campo] ?? 0), 0);
          const linhas: string[] = [];
          const retirar: Excesso[] = [];
          const comparar = (
            tipo: string, nome: string, passo: ChavePasso, sobra: number, gasto: number,
            campo: 'pontosAtributo' | 'pontosVantagem',
          ) => {
            const muda = soma(depois, campo) - soma(antes, campo);
            if (!muda) return;
            linhas.push(`Pontos de ${tipo}: ${sobra + gasto} → ${sobra + gasto + muda}`);
            const n = -(sobra + muda);
            if (n > 0) {
              const texto = `Retire ${n} ${n === 1 ? 'ponto' : 'pontos'} de ${tipo}.`;
              retirar.push({ texto, nome, passo: this.chaves().indexOf(passo) + 1 });
            }
          };
          comparar('atributo', 'Atributos', 'atributos', resumo.pontosAtributoDisponiveis ?? 0,
            atributos.reduce((s, a) => s + a.base + (a.nivel ?? 0), 0), 'pontosAtributo');
          comparar('vantagem', 'Vantagens', 'vantagens', resumo.pontosVantagemDisponiveis ?? 0,
            soAsCompradas(vantagens).reduce((s, v) => s + v.custoPago, 0), 'pontosVantagem');
          if (!linhas.length) return;
          this.pontosDaTroca.set({ linhas, retirar });
          if (this.trocaSemJanela) this.mostrarAvisoDaTroca();
        },
        // Sem a prévia, a recusa ao gravar continua valendo
        error: () => undefined,
      });
  }

  private preverKit({ racaId, classeId }: FormPasso1): void {
    this.previsto.set(null);
    if (racaId === null || classeId === null || this.perfilSalvo === `${racaId}/${classeId}`) return;
    const api = this.injector.get(ConfigApiService);
    forkJoin([
      api.listEquipamentosIniciais('raca', racaId),
      api.listEquipamentosIniciais('classe', classeId),
      api.getDinheiroInicial('raca', racaId),
      api.getDinheiroInicial('classe', classeId),
    ])
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (listas) => {
          const f = this.formPasso1();
          if (f.racaId === racaId && f.classeId === classeId) this.previsto.set(listas.some((l) => l.length > 0));
        },
        error: () => undefined,
      });
  }

  /** Abre Equipamentos já no grupo que falta escolher */
  irParaEscolha(): void {
    this.irPara(this.numeracao().equipamentos!);
    // Espera o passo pintar antes de rolar e focar
    setTimeout(() => {
      const grupo = document.querySelector('[data-grupo-pendente]');
      grupo?.scrollIntoView({ block: 'center' });
      grupo?.querySelector('input')?.focus({ preventScroll: true });
    }, 350);
  }

  /** Abre "Quem é" no primeiro campo que falta, com os avisos ligados */
  irParaAparencia(): void {
    const campo = this.pendenciasAparencia()[0];
    this.mostrarErrosAparencia.set(true);
    this.irPara(1);
    if (!campo) return;
    // Depois da rolagem para o topo do passo
    setTimeout(() => {
      const alvo = this.elemento?.nativeElement.querySelector<HTMLElement>(`#aparencia-${campo}`);
      alvo?.focus({ preventScroll: true });
      alvo?.scrollIntoView?.({ block: 'center' });
    }, 350);
  }

  // ----------------------------------------------------------
  // Atalhos da barra (celular)
  // ----------------------------------------------------------

  private atalhos<T extends { base: number; nivel?: number }>(
    pontos: ReturnType<typeof criarDistribuicao<T>>,
    teto: number | null,
    tetoDoItem: (item: T) => number | undefined = () => undefined,
  ): AcaoBarra[] {
    const acoes: AcaoBarra[] = [];
    if (!pontos.itens().length) return acoes;
    const semLimite = this.semLimite();
    const limite = semLimite ? null : teto;
    const noLimite = (i: T) => limite !== null && i.base + (i.nivel ?? 0) >= limite;
    // Calculado uma vez, como no botão da lista
    const travas = new Map(pontos.itens().map((i, n) => [n, tetoDoItem(i)]));
    const cabe = (i: T, n: number) => !noLimite(i) && i.base < (travas.get(n) ?? Number.MAX_SAFE_INTEGER);

    acoes.push({
      id: 'dividir',
      rotulo: 'Dividir o que sobra por igual',
      icone: 'pi pi-share-alt',
      desabilitada:
        pontos.restantes() <= 0
          ? 'Não há pontos sobrando para dividir.'
          : pontos.itens().some(cabe)
            ? undefined
            : pontos.itens().every(noLimite)
              ? 'Todos já estão no limite.'
              : 'As que faltam têm exigência não cumprida.',
      executar: () => {
        const lista = pontos.itens().map((i) => ({ ...i }));
        let sobra = pontos.restantes();
        while (sobra > 0 && lista.some(cabe)) {
          for (const [n, item] of lista.entries()) {
            if (sobra > 0 && cabe(item, n)) {
              item.base++;
              sobra--;
            }
          }
        }
        pontos.itens.set(lista);
      },
    });
    acoes.push({
      id: 'zerar',
      rotulo: 'Zerar',
      icone: 'pi pi-refresh',
      desabilitada: pontos.itens().some((i) => i.base > 0) ? undefined : 'Nada para zerar.',
      executar: () => {
        pontos.antes.set(pontos.itens().map((i) => i.base));
        pontos.itens.update((lista) => lista.map((i) => ({ ...i, base: 0 })));
      },
    });
    const antes = pontos.antes();
    if (antes) {
      acoes.push({
        id: 'desfazer',
        rotulo: 'Desfazer o zerar',
        icone: 'pi pi-undo',
        executar: () => {
          pontos.itens.update((lista) => lista.map((i, n) => ({ ...i, base: antes[n] })));
          pontos.antes.set(null);
        },
      });
    }
    return acoes;
  }
}

function paraAtributo(a: FichaAtributoResponse): FichaAtributoEditavel {
  return {
    id: a.id,
    nivel: a.nivel,
    atributoConfigId: a.atributoConfigId,
    atributoNome: a.atributoNome,
    atributoAbreviacao: a.atributoAbreviacao,
    base: a.base,
    outros: a.outros,
  };
}

/** O nome do tipo entra na hora de agrupar, com as regras que estiverem valendo */
function paraAptidao(a: FichaAptidaoResponse): FichaAptidaoEditavel {
  return {
    id: a.id,
    aptidaoConfigId: a.aptidaoConfigId,
    aptidaoNome: a.aptidaoNome,
    tipoAptidaoNome: '',
    base: a.base,
    sorte: a.sorte,
    classe: a.classe,
    requisitos: a.requisitos,
  };
}
