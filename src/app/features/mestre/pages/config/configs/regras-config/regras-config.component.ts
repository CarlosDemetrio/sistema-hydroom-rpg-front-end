import { ChangeDetectionStrategy, Component, Injector, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ConfirmationService } from 'primeng/api';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { RadioButtonModule } from 'primeng/radiobutton';
import { SelectModule } from 'primeng/select';
import { SelectButtonModule } from 'primeng/selectbutton';
import { SkeletonModule } from 'primeng/skeleton';
import { ToggleSwitchModule } from 'primeng/toggleswitch';
import { filter, map, of, switchMap, tap } from 'rxjs';

import type { ModoCusto } from '@core/calculo/calculo-ficha';
import { custosPorNivel } from '@shared/components/detalhe/custo';
import { AtributoConfig } from '@core/models/atributo-config.model';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { CurrentGameService } from '@core/services/current-game.service';
import { EntregaHabilidade } from '@core/models/ficha-habilidade.model';
import { EvolucaoCompanheiro, ModoPegarItem, PartesJogoService, RegrasDoJogo } from '@core/services/regras/partes-jogo.service';
import { ItemCatalogo, PARTES, Parte } from '@core/services/regras/partes.catalogo';
import { comGuardado, peloPacote } from '@core/services/regras/regras-jogo.service';
import { ToastService } from '@services/toast.service';
import { AjudaComponent } from '@shared/ajuda/ajuda.component';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { EmptyStateComponent } from '@shared/components/empty-state.component';
import { FaixaComponent } from '@shared/components/tema/faixa.component';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';
import { EscadaComponent } from './escada.component';
import { FaixasCargaComponent } from './faixas-carga.component';
import { RegrasConflitoComponent } from './regras-conflito.component';

type Lido = { r: RegrasDoJogo; atributos: AtributoConfig[] | null };

const AFETA = 'AFETA';
const EXCEDE = 'EXCEDE';
const RECUPERA = 'RECUPERA';

/** O que o jogador faz sozinho: campo ausente na resposta, o controle não aparece */
const DO_JOGADOR = [
  {
    chave: 'REDISTRIBUI', campo: 'jogadorRedistribuiPontos', nome: 'Jogador redistribui pontos',
    ajuda: 'config.regras.redistribuiPontos',
    frase: 'Desligado, depois de finalizar só o Mestre tira ponto de atributo ou aptidão.',
  },
  {
    chave: 'SOMA', campo: 'jogadorSomaDinheiro', nome: 'Jogador põe dinheiro para si',
    ajuda: 'config.regras.somaDinheiro', frase: 'Desligado, ele só gasta e troca.',
  },
  {
    chave: 'CURA', campo: 'jogadorCuraTudo', nome: 'Jogador pode curar tudo',
    ajuda: 'config.regras.curaTudo', frase: 'Desligado, ele ainda cura um valor por vez.',
  },
  {
    chave: 'ITENS_DO_MESTRE', campo: 'jogadorVeItensDoMestre', nome: 'Mostrar itens que só o Mestre dá',
    ajuda: 'config.regras.itensDoMestre', frase: 'Desligado, eles somem do catálogo dos jogadores.',
  },
  {
    chave: 'SORTE', campo: 'numeroSorteTravado', nome: 'Travar o número da sorte',
    ajuda: 'config.regras.sorteTravada', frase: 'Ligado, depois de escolhido só o Mestre muda.',
  },
] as const;

type DoJogador = (typeof DO_JOGADOR)[number];

/** "desligado", no gênero e número do nome de cada parte */
const DESLIGADA: Record<Parte, string> = {
  ESSENCIA: 'desligada', DANO_MEMBRO: 'desligado', AMEACA: 'desligada', CONDICOES: 'desligadas',
  PROSPECCAO: 'desligados', APTIDOES: 'desligadas', HABILIDADES: 'desligadas',
  PESO_CARGA: 'desligados', DURABILIDADE: 'desligado', ROLAR_DADOS: 'desligado', RENASCIMENTO: 'desligados',
  DADO_TESTE: 'desligado', COMPANHEIROS: 'desligados', INFLUENCIA: 'desligada', BADALARES: 'desligados',
  MESA_ONLINE: 'desligada',
  CONFLITO: 'desligados', ITENS_QUE_DAO: 'desligados',
};

/** Qual atributo entra em cada conta da ficha */
const PAPEIS = [
  {
    chave: 'atributoVidaId', nome: 'Atributo da vida', ajuda: 'config.regras.atributoVida', valor: 'atributoVida',
    aviso: 'A vida dos personagens fica sem a parte do atributo.',
    pergunta: 'Trocar o atributo da vida?',
    efeito: 'A vida e a essência de todas as fichas deste jogo são recalculadas.',
  },
  {
    chave: 'atributoEssenciaId', nome: 'Atributo da essência', ajuda: 'config.regras.atributoEssencia', valor: 'atributoEssencia',
    aviso: 'A essência dos personagens fica sem a parte do atributo.',
    pergunta: 'Trocar o atributo da essência?',
    efeito: 'A essência de todas as fichas deste jogo é recalculada.',
  },
  {
    chave: 'atributoCargaId', nome: 'Atributo da carga', ajuda: 'config.regras.carga', valor: 'atributoCarga',
    aviso: 'Os personagens ficam sem limite de carga: podem levar qualquer peso sem penalidade.',
    pergunta: 'Trocar o atributo da carga?',
    efeito: 'O limite de peso de todas as fichas deste jogo é recalculado.',
  },
] as const;

type Papel = (typeof PAPEIS)[number];
type Papeis = Record<Papel['chave'], number | null>;
type Chave = Parte | typeof AFETA | typeof EXCEDE | typeof RECUPERA | 'CUSTO' | 'DADO' | 'ENTRADA' | 'PASSAM' | 'ENTREGA' | 'EVOLUCAO' | 'LIMITE' | 'RENASCIDO' | 'PEGAR' | DoJogador['chave'] | Papel['chave'];

/** A mesma fórmula fixa nos dois modos, para comparar */
const comQuatro = (modo: ModoCusto) =>
  `Fórmula 4, três níveis: ${custosPorNivel('4', 3, modo === 'POR_NIVEL')!.at(-1)!.total} pontos.`;

/** "Regras do jogo": o Mestre liga e desliga as partes. Grava no toque; nada é apagado. */
@Component({
  selector: 'app-regras-config',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [ConfirmationService],
  imports: [
    VOLTAR_FECHA,
    FormsModule,
    ConfirmDialogModule,
    SkeletonModule,
    ToggleSwitchModule,
    EmptyStateComponent,
    FaixaComponent,
    FaixasCargaComponent,
    EscadaComponent,
    RegrasConflitoComponent,
    RadioButtonModule,
    AjudaComponent,
    SelectModule,
    SelectButtonModule,
    InputTextModule,
    MessageModule,
  ],
  template: `
    <app-faixa class="block -mx-3 -mt-3 mb-3">
      <div titulo>
        <h1>Regras do jogo</h1>
        <p class="resumo">Desligar esconde a parte de todos. Nada é apagado.</p>
      </div>
    </app-faixa>

    <div [class.colunas]="!erro()" [style.max-width]="erro() ? '38rem' : null">
      @if (carregando()) {
        <div class="flex flex-column gap-3" aria-busy="true">
          @for (i of [1, 2, 3, 4]; track i) {
            <p-skeleton height="4rem" />
          }
        </div>
      } @else if (erro()) {
        <div role="alert">
          <app-empty-state icon="pi pi-exclamation-circle" message="Não foi possível carregar as regras"
            description="Confira a conexão e tente de novo." actionLabel="Tentar novamente" (action)="carregar()" />
        </div>
      } @else {
        @for (grupo of grupos(); track grupo.nome) {
          <section class="mb-4">
            <h2 class="text-2xl font-semibold m-0 mb-2">{{ grupo.nome }}</h2>
            <ul class="list-none p-0 m-0">
              @for (item of grupo.itens; track item.chave) {
                <li class="flex align-items-center gap-3 border-bottom-1 surface-border">
                  <label [for]="'parte-' + item.chave" class="linha flex-1 min-w-0 py-2 cursor-pointer">
                    <span class="text-xl font-semibold">{{ item.nome }}</span>
                    <span class="text-sm text-color-secondary">{{ item.frase }}</span>
                  </label>
                  <p-toggleswitch [inputId]="'parte-' + item.chave" [ngModel]="valores()[item.chave]"
                    (ngModelChange)="trocar(item, $event)" [disabled]="gravando().has(item.chave) || !!perguntando()" />
                </li>
                @if (item.chave === 'PESO_CARGA' && valores().PESO_CARGA && !gravando().has('PESO_CARGA')) {
                  <li class="pl-4 border-bottom-1 surface-border">
                    <app-faixas-carga />
                  </li>
                }
                @if (item.chave === 'RENASCIMENTO' && valores().RENASCIMENTO && !gravando().has('RENASCIMENTO')) {
                  <li class="pl-4 border-bottom-1 surface-border">
                    <app-escada />
                  </li>
                }
                @if (item.chave === 'CONFLITO' && valores().CONFLITO && !gravando().has('CONFLITO')) {
                  <li class="pl-4 border-bottom-1 surface-border">
                    <app-regras-conflito />
                  </li>
                }
                @if (item.chave === 'COMPANHEIROS' && valores().COMPANHEIROS && !gravando().has('COMPANHEIROS')
                    && evolucao(); as modoDoBicho) {
                  <li class="flex flex-column gap-2 pl-4 py-2 border-bottom-1 surface-border">
                    <span id="evolucao-rotulo" class="text-base font-semibold">Como evoluem</span>
                    <p-selectbutton [options]="opcoesDeEvolucao" optionLabel="nome" optionValue="valor"
                      ariaLabelledBy="evolucao-rotulo" [allowEmpty]="false" [ngModel]="modoDoBicho"
                      (ngModelChange)="trocarEvolucao($event)"
                      [disabled]="gravando().has('EVOLUCAO') || !!perguntando()" />
                    <span class="text-sm text-color-secondary">{{ modoDoBicho === 'XP_PROPRIO'
                      ? 'XP próprio: só cresce com o XP que você der.' : 'Junto com o dono: sobe quando ele sobe.' }}</span>
                  </li>
                  <li class="flex flex-column gap-2 pl-4 py-2 border-bottom-1 surface-border">
                    <label for="limite-companheiros" class="text-base font-semibold">Limite por personagem</label>
                    <input pInputText id="limite-companheiros" type="number" inputmode="numeric" min="1" max="20" step="1"
                      class="w-8rem" style="min-height: 44px" aria-describedby="limite-apoio"
                      [attr.aria-invalid]="limiteInvalido()" [value]="limite() ?? ''"
                      (change)="trocarLimite($event)" [disabled]="gravando().has('LIMITE') || !!perguntando()" />
                    <span id="limite-apoio" class="text-sm text-color-secondary">Vazio: sem limite. Mortos não contam.</span>
                    @if (limiteInvalido()) {
                      <small class="p-error" role="alert">Escolha um número de 1 a 20.</small>
                    }
                  </li>
                }
                @if (item.chave === 'HABILIDADES' && valores().HABILIDADES && !gravando().has('HABILIDADES')
                    && entrega(); as quem) {
                  <li class="flex flex-column gap-2 pl-4 py-2 border-bottom-1 surface-border">
                    <span id="entrega-rotulo" class="text-base font-semibold">Quem põe na ficha</span>
                    <p-select class="w-full" [options]="opcoesDeEntrega" optionLabel="nome" optionValue="valor"
                      ariaLabelledBy="entrega-rotulo" appendTo="body" [ngModel]="quem"
                      (ngModelChange)="trocarEntrega($event)" [disabled]="gravando().has('ENTREGA') || !!perguntando()" />
                    <span class="text-sm text-color-secondary">{{ apoioDaEntrega() }}</span>
                  </li>
                }
                @if (item.chave === 'DADO_TESTE' && valores().DADO_TESTE && dadoTeste() !== null) {
                  <li class="flex align-items-center gap-3 pl-4 border-bottom-1 surface-border">
                    <span id="dado-teste-rotulo" class="linha flex-1 min-w-0 py-2 text-base font-semibold">Dado do teste</span>
                    <p-select [options]="opcoesDeDado" optionLabel="nome" optionValue="faces" ariaLabelledBy="dado-teste-rotulo"
                      appendTo="body" [ngModel]="dadoTeste()" (ngModelChange)="trocarDado($event)"
                      [disabled]="gravando().has('DADO') || !!perguntando()" />
                  </li>
                }
                @if (item.chave === 'DANO_MEMBRO' && valores().DANO_MEMBRO) {
                  <li class="flex align-items-center gap-3 pl-4 border-bottom-1 surface-border">
                    <label for="parte-AFETA" class="linha flex-1 min-w-0 py-2 cursor-pointer">
                      <span class="text-base font-semibold">Dano no membro também tira da vida</span>
                      <span class="text-sm text-color-secondary">5 no braço tiram 5 do braço e 5 da vida.</span>
                    </label>
                    <p-toggleswitch inputId="parte-AFETA" [ngModel]="valores().AFETA"
                      (ngModelChange)="trocarAfeta($event)" [disabled]="gravando().has('AFETA') || !!perguntando()" />
                  </li>
                  @if (valores().AFETA && valores().EXCEDE !== undefined) {
                    <li class="flex align-items-center gap-3 pl-4 border-bottom-1 surface-border">
                      <label for="parte-EXCEDE" class="linha flex-1 min-w-0 py-2 cursor-pointer">
                        <span class="text-base font-semibold">O dano que passa do membro continua na vida</span>
                        <span class="text-sm text-color-secondary">Desligado: 100 num braço de 10 tiram 10, e o resto se perde.</span>
                      </label>
                      <p-toggleswitch inputId="parte-EXCEDE" [ngModel]="valores().EXCEDE"
                        (ngModelChange)="trocarExcede($event)" [disabled]="gravando().has('EXCEDE') || !!perguntando()" />
                    </li>
                  }
                }
              }
              @if (grupo.nome === 'Itens' && valores().RENASCIDO !== undefined) {
                <li class="flex align-items-center gap-3 border-bottom-1 surface-border">
                  <div class="flex-1 min-w-0">
                    <span class="flex align-items-center gap-1">
                      <label for="parte-RENASCIDO" class="text-xl font-semibold cursor-pointer">Renascido cumpre o nível do item</label>
                      <app-ajuda chave="config.regras.renascidoCumpreNivelDoItem" />
                    </span>
                    <p class="text-sm text-color-secondary mt-0 mb-2">
                      Ligado, vale o maior nível que o personagem já alcançou. Desligado, vale o nível de agora.
                    </p>
                  </div>
                  <p-toggleswitch inputId="parte-RENASCIDO" [ngModel]="valores().RENASCIDO"
                    (ngModelChange)="trocarRenascido($event)" [disabled]="gravando().has('RENASCIDO') || !!perguntando()" />
                </li>
              }
              @if (grupo.nome === 'Na mesa' && valores().RECUPERA !== undefined) {
                <li class="flex align-items-center gap-3 border-bottom-1 surface-border">
                  <label for="parte-RECUPERA" class="linha flex-1 min-w-0 py-2 cursor-pointer">
                    <span class="text-xl font-semibold">Subir de nível recupera vida e essência</span>
                    <span class="text-sm text-color-secondary">Quem sobe fica cheio. Pontos distribuídos depois da subida somam na vida atual.</span>
                  </label>
                  <p-toggleswitch inputId="parte-RECUPERA" [ngModel]="valores().RECUPERA"
                    (ngModelChange)="trocarRecupera($event)" [disabled]="gravando().has('RECUPERA') || !!perguntando()" />
                </li>
              }
              @if (grupo.nome === 'Na mesa' && valores().PASSAM !== undefined) {
                <li class="flex align-items-center gap-3 border-bottom-1 surface-border">
                  <div class="flex-1 min-w-0 py-2">
                    <span class="flex align-items-center gap-1">
                      <label for="parte-PASSAM" class="text-xl font-semibold cursor-pointer">Jogadores passam itens entre si</label>
                      <app-ajuda chave="config.regras.jogadoresPassamItens" />
                    </span>
                    <span class="text-sm text-color-secondary">Desligado, só o Mestre passa item de uma ficha para outra.</span>
                  </div>
                  <p-toggleswitch inputId="parte-PASSAM" [ngModel]="valores().PASSAM"
                    (ngModelChange)="trocarPassam($event)" [disabled]="gravando().has('PASSAM') || !!perguntando()" />
                </li>
              }
              @if (grupo.nome === 'Na mesa') {
                @for (regra of doJogador(); track regra.chave) {
                  <li class="flex align-items-center gap-3 border-bottom-1 surface-border">
                    <div class="flex-1 min-w-0 py-2">
                      <span class="flex align-items-center gap-1">
                        <label [for]="'parte-' + regra.chave" class="text-xl font-semibold cursor-pointer">{{ regra.nome }}</label>
                        <app-ajuda [chave]="regra.ajuda" />
                      </span>
                      <span class="text-sm text-color-secondary">{{ regra.frase }}</span>
                    </div>
                    <p-toggleswitch [inputId]="'parte-' + regra.chave" [ngModel]="valores()[regra.chave]"
                      (ngModelChange)="trocarDoJogador(regra, $event)"
                      [disabled]="gravando().has(regra.chave) || !!perguntando()" />
                  </li>
                  <!-- O seletor vem logo depois de redistribuir -->
                  @if (regra.chave === 'REDISTRIBUI' && modoPegar(); as pegar) {
                    <li class="border-bottom-1 surface-border py-2">
                      <div class="flex align-items-center gap-1">
                        <span id="pegar-rotulo" class="text-xl font-semibold">Como o jogador pega item</span>
                        <app-ajuda chave="config.regras.modoPegarItem" />
                      </div>
                      <ul class="list-none p-0 m-0" role="radiogroup" aria-labelledby="pegar-rotulo">
                        @for (o of opcoesDePegar; track o.modo) {
                          <li class="flex align-items-center gap-3">
                            <p-radiobutton name="modoPegarItem" [inputId]="'pegar-' + o.modo" [value]="o.modo" [ngModel]="pegar"
                              (ngModelChange)="trocarPegar($event)" [disabled]="gravando().has('PEGAR') || !!perguntando()" />
                            <label [for]="'pegar-' + o.modo" class="opcao flex-1 min-w-0 flex align-items-center cursor-pointer">{{ o.nome }}</label>
                          </li>
                        }
                      </ul>
                    </li>
                  }
                }
              }
            </ul>
          </section>
        }
        @if (valores().ENTRADA !== undefined) {
          <section class="mb-4">
            <h2 class="text-2xl font-semibold m-0 mb-2">Quem entra</h2>
            <div class="flex align-items-center gap-3 border-bottom-1 surface-border">
              <div class="flex-1 min-w-0">
                <span class="flex align-items-center gap-1">
                  <label for="parte-ENTRADA" class="text-xl font-semibold cursor-pointer">Aprovar quem entra</label>
                  <app-ajuda chave="config.regras.entradaComAprovacao" />
                </span>
                <p class="text-sm text-color-secondary mt-0 mb-2">
                  Desligado, qualquer conta liberada pelo administrador entra direto. Para tirar alguém de vez, use Banir.
                </p>
              </div>
              <p-toggleswitch inputId="parte-ENTRADA" [ngModel]="valores().ENTRADA"
                (ngModelChange)="trocarEntrada($event)" [disabled]="gravando().has('ENTRADA') || !!perguntando()" />
            </div>
          </section>
        }
        @if (papeis(); as escolhidos) {
          <section class="mb-4">
            <h2 class="text-2xl font-semibold m-0 mb-2">Cálculos da ficha</h2>
            <div class="flex flex-column gap-3">
              @for (papel of opcoesDePapel(); track papel.chave) {
                <div class="flex flex-column gap-2">
                  <div class="flex align-items-center gap-1">
                    <span [id]="papel.chave + '-rotulo'" class="font-semibold">{{ papel.nome }}</span>
                    <app-ajuda [chave]="papel.ajuda" [valores]="nomesDosPapeis()" />
                  </div>
                  <p-select class="w-full" [options]="atributos()" optionLabel="nome" optionValue="id"
                    [ariaLabelledBy]="papel.chave + '-rotulo'" appendTo="body" placeholder="Escolha um atributo"
                    [ngModel]="escolhidos[papel.chave]" (ngModelChange)="trocarPapel(papel, $event)"
                    [disabled]="gravando().has(papel.chave) || !!perguntando()" />
                  @if (escolhidos[papel.chave] === null) {
                    <p-message severity="warn" icon="pi pi-exclamation-triangle">{{ papel.aviso }}</p-message>
                  }
                </div>
              }
            </div>
          </section>
        }
        @if (modoCusto(); as modo) {
          <section class="mb-4">
            <div class="flex align-items-center gap-1 mb-2">
              <h2 id="custo-titulo" class="text-2xl font-semibold m-0">Custo das vantagens</h2>
              <app-ajuda chave="config.regras.modoCusto" />
            </div>
            <p class="text-sm text-color-secondary mt-0 mb-2">Vale para o que for comprado daqui em diante.</p>
            <ul class="list-none p-0 m-0" role="radiogroup" aria-labelledby="custo-titulo">
              @for (o of opcoesDeCusto; track o.modo) {
                <li class="flex align-items-center gap-3 border-bottom-1 surface-border">
                  <p-radiobutton name="modoCusto" [inputId]="'custo-' + o.modo" [value]="o.modo" [ngModel]="modo"
                    (ngModelChange)="trocarModo($event)" [disabled]="gravando().has('CUSTO') || !!perguntando()" />
                  <label [for]="'custo-' + o.modo" class="linha flex-1 min-w-0 py-2 cursor-pointer">
                    <span class="text-base font-semibold">{{ o.nome }}</span>
                    <span class="text-sm text-color-secondary">{{ o.exemplo }}</span>
                  </label>
                </li>
              }
            </ul>
          </section>
        }
      }
    </div>

    <p-confirmdialog [style]="{ width: '24rem' }" [position]="tela.celular() ? 'bottom' : 'center'" />
  `,
  styles: [`
    /* A ordem de leitura e do teclado é a do documento; numa coluna só fica como no celular */
    .colunas {
      columns: 26rem 3;
      column-gap: 2.5rem;
    }
    .colunas > section,
    .colunas > div[aria-busy] {
      break-inside: avoid;
    }
    .linha {
      display: flex;
      flex-direction: column;
      justify-content: center;
      min-height: 56px;
    }
    .opcao {
      min-height: 44px;
    }
  `],
})
export class RegrasConfigComponent {
  private readonly partes = inject(PartesJogoService);
  private readonly confirmacao = inject(ConfirmationService);
  private readonly toast = inject(ToastService);
  private readonly configApi = inject(ConfigApiService);
  private readonly injetor = inject(Injector);
  protected readonly tela = inject(TelaCelular);
  /** O layout recria a tela quando o jogo muda */
  private readonly jogoId = inject(CurrentGameService).currentGameId()!;

  protected readonly carregando = signal(true);
  protected readonly erro = signal(false);
  protected readonly valores = signal<Partial<Record<Chave, boolean>>>({});
  protected readonly gravando = signal<ReadonlySet<Chave>>(new Set());
  /** Nulo com servidor sem o modo: a seção não aparece */
  protected readonly modoCusto = signal<ModoCusto | null>(null);
  protected readonly opcoesDeCusto = [
    { modo: 'TOTAL' as const, nome: 'O número é o custo total', exemplo: comQuatro('TOTAL') },
    { modo: 'POR_NIVEL' as const, nome: 'Cada nível é pago à parte', exemplo: comQuatro('POR_NIVEL') },
  ];
  /** Nulo com servidor sem o campo: o seletor não aparece */
  protected readonly modoPegar = signal<ModoPegarItem | null>(null);
  protected readonly opcoesDePegar: { modo: ModoPegarItem; nome: string }[] = [
    { modo: 'LIVRE', nome: 'Livre' },
    { modo: 'PAGANDO', nome: 'Pagando' },
    { modo: 'SO_O_MESTRE', nome: 'Só o Mestre' },
  ];
  /** Sem o dado dos testes, o número da sorte não sai em rolagem nenhuma */
  protected readonly doJogador = computed(() => DO_JOGADOR.filter((r) => this.valores()[r.chave] !== undefined
    && (r.chave !== 'SORTE' || this.valores().DADO_TESTE !== false)));
  /** Nulo com servidor sem o campo: a linha não aparece */
  protected readonly dadoTeste = signal<number | null>(null);
  protected readonly opcoesDeDado = [4, 6, 8, 10, 12, 20].map((faces) => ({ faces, nome: `d${faces}` }));
  /** Nulo com servidor sem o campo: a opção não aparece */
  protected readonly entrega = signal<EntregaHabilidade | null>(null);
  protected readonly opcoesDeEntrega: { valor: EntregaHabilidade; nome: string; apoio: string }[] = [
    { valor: 'JOGADOR_ADICIONA', nome: 'O jogador escolhe', apoio: 'Ele vê a que alcançou e adiciona, sem gastar pontos.' },
    { valor: 'SOZINHA', nome: 'Entra sozinha ao subir de nível', apoio: 'Vale a partir do próximo nível de cada personagem.' },
    { valor: 'MESTRE_ENTREGA', nome: 'O Mestre entrega', apoio: 'O jogador vê o que vem, mas só você adiciona.' },
  ];
  protected readonly apoioDaEntrega = computed(() =>
    this.opcoesDeEntrega.find((o) => o.valor === this.entrega())?.apoio ?? '');
  /** Nulo com servidor sem o campo: as duas opções não aparecem */
  protected readonly evolucao = signal<EvolucaoCompanheiro | null>(null);
  protected readonly limite = signal<number | null>(null);
  protected readonly limiteInvalido = signal(false);
  protected readonly opcoesDeEvolucao = [
    { valor: 'NIVEL_DO_DONO', nome: 'Junto com o dono' },
    { valor: 'XP_PROPRIO', nome: 'XP próprio' },
  ];
  /** Sem peso, o atributo da carga não entra em conta nenhuma */
  protected readonly opcoesDePapel = computed(() =>
    PAPEIS.filter((p) => (p.chave !== 'atributoCargaId' || this.valores().PESO_CARGA !== false)
      && (p.chave !== 'atributoEssenciaId' || this.valores().ESSENCIA !== false)));
  /** Nulo com servidor sem os papéis: a seção não aparece */
  protected readonly papeis = signal<Papeis | null>(null);
  protected readonly atributos = signal<AtributoConfig[]>([]);
  protected readonly nomesDosPapeis = computed(() => Object.fromEntries(
    PAPEIS.map((p) => [p.valor, this.atributos().find((a) => a.id === this.papeis()?.[p.chave])?.nome]),
  ));
  /** Chave cujo desligar ou trocar ainda espera o efeito ou a resposta */
  protected readonly perguntando = signal<Chave | null>(null);

  protected readonly grupos = computed(() => {
    const conhecidas = PARTES.filter((p) => p.chave in this.valores());
    return [...new Set(conhecidas.map((p) => p.grupo))]
      .map((nome) => ({ nome, itens: conhecidas.filter((p) => p.grupo === nome) }));
  });

  /** O conferido que chegou durante uma gravação; com a resposta dela, vale a mais nova */
  private adiado: Lido | null = null;

  private ocupado(): boolean {
    return this.gravando().size > 0 || this.perguntando() !== null;
  }

  constructor() {
    effect(() => {
      if (this.ocupado() || !this.adiado) return;
      const lido = this.adiado;
      this.adiado = null;
      untracked(() => this.mostrar(lido));
    });
    this.carregar();
  }

  protected carregar(): void {
    this.carregando.set(true);
    this.erro.set(false);
    const conferidas = peloPacote<RegrasDoJogo>(this.injetor, this.jogoId, 'regras', () => this.partes.ler(this.jogoId))
      // Menu e ficha acompanham o que esta tela mostra
      .pipe(tap((r) => this.partes.aplicar?.(this.jogoId, r)));
    comGuardado(this.injetor, this.jogoId, 'regras', conferidas).pipe(
      switchMap((r) => 'atributoVidaId' in r
        ? comGuardado(this.injetor, this.jogoId, 'atributos', this.configApi.listAtributos(this.jogoId))
          .pipe(map((atributos) => ({ r, atributos })))
        : of({ r, atributos: null })),
      // O conferido não passa por cima do que o Mestre está gravando: espera
      filter((lido) => {
        if (this.carregando() || !this.ocupado()) return true;
        this.adiado = lido;
        return false;
      }),
    ).subscribe({
      next: (lido) => this.mostrar(lido),
      error: () => {
        this.erro.set(true);
        this.carregando.set(false);
      },
    });
  }

  private mostrar({ r, atributos }: Lido): void {
    if (atributos) {
      this.atributos.set(atributos);
      this.papeis.set({
        atributoVidaId: r.atributoVidaId ?? null,
        atributoEssenciaId: r.atributoEssenciaId ?? null,
        atributoCargaId: r.atributoCargaId ?? null,
      });
    }
    this.valores.set({
      ...r.partes,
      AFETA: r.danoMembroAfetaVidaTotal !== false,
      ...(r.danoExcedenteContinua === undefined ? {} : { EXCEDE: r.danoExcedenteContinua === true }),
      // Servidor antigo não tem a regra: o interruptor não aparece
      ...(r.subirNivelRecupera === undefined ? {} : { RECUPERA: r.subirNivelRecupera }),
      // Servidor antigo não manda o campo: a seção não aparece
      ...(r.renascidoCumpreNivelDoItem === undefined ? {} : { RENASCIDO: r.renascidoCumpreNivelDoItem }),
      ...(r.entradaComAprovacao === undefined ? {} : { ENTRADA: r.entradaComAprovacao === true }),
      ...(r.jogadoresPassamItens === undefined ? {} : { PASSAM: r.jogadoresPassamItens }),
      ...Object.fromEntries(DO_JOGADOR.filter((d) => r[d.campo] !== undefined).map((d) => [d.chave, r[d.campo]])),
    });
    this.modoCusto.set(r.modoCustoVantagem ?? null);
    this.modoPegar.set(r.modoPegarItem ?? null);
    this.dadoTeste.set(r.dadoTeste ?? null);
    this.entrega.set(r.entregaHabilidade ?? null);
    this.evolucao.set(r.evolucaoCompanheiro ?? null);
    this.limite.set(r.limiteCompanheiros ?? null);
    this.carregando.set(false);
  }

  protected trocar(item: ItemCatalogo, ligar: boolean): void {
    const { chave } = item;
    if (!this.comecar(chave, ligar)) return;
    const gravar = () => {
      this.perguntando.set(null);
      this.gravar(chave, ligar, { partes: { [chave]: ligar } });
    };
    if (ligar) {
      gravar();
      return;
    }
    // Só há um diálogo na tela: uma segunda pergunta apagaria a primeira sem resposta
    this.perguntando.set(chave);
    this.partes.efeito(this.jogoId, chave).subscribe({
      next: (efeito) => {
        if (!efeito.personagens) {
          // Sem pergunta, o toque não mostraria que gravou
          this.perguntando.set(null);
          this.gravar(chave, ligar, { partes: { [chave]: ligar } },
            `${item.nome} ${DESLIGADA[chave]}.`);
          return;
        }
        this.confirmacao.confirm({
          header: `Desligar ${item.nome}?`,
          message: efeito.mensagem,
          acceptLabel: 'Desligar',
          rejectLabel: 'Manter ligada',
          rejectButtonProps: { severity: 'secondary', outlined: true },
          closable: false,
          closeOnEscape: false,
          accept: gravar,
          reject: () => {
            this.perguntando.set(null);
            this.desfazer(chave, ligar);
          },
        });
      },
      error: (e) => {
        this.perguntando.set(null);
        this.falhar(chave, ligar, e);
      },
    });
  }

  protected trocarAfeta(ligar: boolean): void {
    if (this.comecar(AFETA, ligar)) this.gravar(AFETA, ligar, { danoMembroAfetaVidaTotal: ligar });
  }

  protected trocarExcede(ligar: boolean): void {
    if (this.comecar(EXCEDE, ligar)) this.gravar(EXCEDE, ligar, { danoExcedenteContinua: ligar });
  }

  protected trocarRecupera(ligar: boolean): void {
    if (this.comecar(RECUPERA, ligar)) this.gravar(RECUPERA, ligar, { subirNivelRecupera: ligar });
  }

  protected trocarDoJogador({ chave, campo }: DoJogador, ligar: boolean): void {
    if (this.comecar(chave, ligar)) this.gravar(chave, ligar, { [campo]: ligar });
  }

  /** Não mexe em ficha nenhuma: grava sem perguntar */
  protected trocarPegar(modo: ModoPegarItem): void {
    const antes = this.modoPegar();
    if (modo === antes || this.perguntando() || this.gravando().has('PEGAR')) return;
    this.modoPegar.set(modo);
    this.gravando.update((g) => new Set(g).add('PEGAR'));
    this.partes.salvar(this.jogoId, { modoPegarItem: modo }).subscribe({
      next: (r) => this.terminar('PEGAR', r),
      error: (e: { error?: { message?: string } }) => {
        this.modoPegar.set(antes);
        this.terminar('PEGAR');
        this.toast.error(e.error?.message ?? 'Não foi possível gravar. Confira a conexão.');
      },
    });
  }

  protected trocarPassam(ligar: boolean): void {
    if (this.comecar('PASSAM', ligar)) this.gravar('PASSAM', ligar, { jogadoresPassamItens: ligar });
  }

  protected trocarRenascido(ligar: boolean): void {
    if (this.comecar('RENASCIDO', ligar)) this.gravar('RENASCIDO', ligar, { renascidoCumpreNivelDoItem: ligar });
  }

  protected trocarEntrada(ligar: boolean): void {
    if (this.comecar('ENTRADA', ligar)) this.gravar('ENTRADA', ligar, { entradaComAprovacao: ligar });
  }

  protected trocarModo(modo: ModoCusto): void {
    const antes = this.modoCusto();
    if (modo === antes || this.perguntando() || this.gravando().has('CUSTO')) return;
    this.modoCusto.set(modo);
    this.gravando.update((g) => new Set(g).add('CUSTO'));
    this.partes.salvar(this.jogoId, { modoCustoVantagem: modo }).subscribe({
      next: (r) => this.terminar('CUSTO', r),
      error: (e: { error?: { message?: string } }) => {
        this.modoCusto.set(antes);
        this.terminar('CUSTO');
        this.toast.error(e.error?.message ?? 'Não foi possível gravar. Confira a conexão.');
      },
    });
  }

  protected trocarDado(faces: number): void {
    const antes = this.dadoTeste();
    if (faces === antes || this.perguntando() || this.gravando().has('DADO')) return;
    this.dadoTeste.set(faces);
    this.gravando.update((g) => new Set(g).add('DADO'));
    this.partes.salvar(this.jogoId, { dadoTeste: faces }).subscribe({
      next: (r) => this.terminar('DADO', r),
      error: (e: { error?: { message?: string } }) => {
        this.dadoTeste.set(antes);
        this.terminar('DADO');
        this.toast.error(e.error?.message ?? 'Não foi possível gravar. Confira a conexão.');
      },
    });
  }

  /** Não mexe em ficha nenhuma: grava sem perguntar */
  protected trocarEntrega(modo: EntregaHabilidade): void {
    const antes = this.entrega();
    if (modo === antes || this.perguntando() || this.gravando().has('ENTREGA')) return;
    this.entrega.set(modo);
    this.gravando.update((g) => new Set(g).add('ENTREGA'));
    this.partes.salvar(this.jogoId, { entregaHabilidade: modo }).subscribe({
      next: (r) => this.terminar('ENTREGA', r),
      error: (e: { error?: { message?: string } }) => {
        this.entrega.set(antes);
        this.terminar('ENTREGA');
        this.toast.error(e.error?.message ?? 'Não foi possível gravar. Confira a conexão.');
      },
    });
  }

  /** Voltar ao nível do dono apaga o XP próprio: pergunta antes */
  protected trocarEvolucao(modo: EvolucaoCompanheiro): void {
    const antes = this.evolucao();
    if (modo === antes || this.perguntando() || this.gravando().has('EVOLUCAO')) return;
    this.evolucao.set(modo);
    const gravar = () => {
      this.perguntando.set(null);
      this.gravando.update((g) => new Set(g).add('EVOLUCAO'));
      this.partes.salvar(this.jogoId, { evolucaoCompanheiro: modo }).subscribe({
        next: (r) => this.terminar('EVOLUCAO', r),
        error: (e: { error?: { message?: string } }) => {
          this.evolucao.set(antes);
          this.terminar('EVOLUCAO');
          this.toast.error(e.error?.message ?? 'Não foi possível gravar. Confira a conexão.');
        },
      });
    };
    if (modo === 'XP_PROPRIO') {
      gravar();
      return;
    }
    this.perguntando.set('EVOLUCAO');
    this.confirmacao.confirm({
      header: 'Junto com o dono?',
      message: 'Os companheiros voltam ao nível do dono e perdem o XP próprio. Não dá para desfazer.',
      acceptLabel: 'Voltar ao nível do dono',
      rejectLabel: 'Manter XP próprio',
      rejectButtonProps: { severity: 'secondary', outlined: true },
      closable: false,
      closeOnEscape: false,
      accept: gravar,
      reject: () => {
        this.perguntando.set(null);
        this.evolucao.set(antes);
      },
    });
  }

  /** Vazio tira o limite (vai 0); fora de 1 a 20 não sai da tela */
  protected trocarLimite(evento: Event): void {
    const campo = evento.target as HTMLInputElement;
    const numero = campo.value === '' ? null : Number(campo.value);
    const invalido = campo.validity.badInput
      || (numero !== null && !(Number.isInteger(numero) && numero >= 1 && numero <= 20));
    this.limiteInvalido.set(invalido);
    const antes = this.limite();
    if (invalido || numero === antes || this.perguntando()) return;
    this.limite.set(numero);
    this.gravando.update((g) => new Set(g).add('LIMITE'));
    this.partes.salvar(this.jogoId, { limiteCompanheiros: numero ?? 0 }).subscribe({
      next: (r) => this.terminar('LIMITE', r),
      error: (e: { error?: { message?: string } }) => {
        this.limite.set(antes);
        campo.value = String(antes ?? '');
        this.terminar('LIMITE');
        this.toast.error(e.error?.message ?? 'Não foi possível gravar. Confira a conexão.');
      },
    });
  }

  /** Trocar recalcula as fichas: pergunta antes */
  protected trocarPapel({ chave, pergunta, efeito }: Papel, id: number): void {
    const antes = this.papeis()![chave];
    if (id === antes || this.perguntando() || this.gravando().has(chave)) return;
    const mostrar = (valor: number | null) => this.papeis.update((p) => ({ ...p!, [chave]: valor }));
    mostrar(id);
    this.perguntando.set(chave);
    this.confirmacao.confirm({
      header: pergunta,
      message: efeito,
      acceptLabel: 'Trocar atributo',
      rejectLabel: 'Manter como está',
      rejectButtonProps: { severity: 'secondary', outlined: true },
      closable: false,
      closeOnEscape: false,
      accept: () => {
        this.perguntando.set(null);
        this.gravando.update((g) => new Set(g).add(chave));
        this.partes.salvar(this.jogoId, { [chave]: id }).subscribe({
          next: (r) => this.terminar(chave, r),
          error: (e: { error?: { message?: string } }) => {
            mostrar(antes);
            this.terminar(chave);
            this.toast.error(e.error?.message ?? 'Não foi possível gravar. Confira a conexão.');
          },
        });
      },
      reject: () => {
        this.perguntando.set(null);
        mostrar(antes);
      },
    });
  }

  private comecar(chave: Chave, ligar: boolean): boolean {
    if (this.perguntando() || this.gravando().has(chave)) return false;
    this.valores.update((v) => ({ ...v, [chave]: ligar }));
    this.gravando.update((g) => new Set(g).add(chave));
    return true;
  }

  private gravar(chave: Chave, ligar: boolean, mudanca: RegrasDoJogo, confirmar?: string): void {
    this.partes.salvar(this.jogoId, mudanca).subscribe({
      next: (r) => {
        this.terminar(chave, r);
        if (confirmar) this.toast.success(confirmar);
      },
      error: (e) => this.falhar(chave, ligar, e),
    });
  }

  private falhar(chave: Chave, ligar: boolean, erro: { error?: { message?: string } }): void {
    this.desfazer(chave, ligar);
    this.toast.error(erro.error?.message ?? 'Não foi possível gravar. Confira a conexão.');
  }

  private desfazer(chave: Chave, ligar: boolean): void {
    this.valores.update((v) => ({ ...v, [chave]: !ligar }));
    this.terminar(chave);
  }

  private terminar(chave: Chave, gravadas?: RegrasDoJogo): void {
    if (this.adiado && gravadas) this.adiado = { ...this.adiado, r: gravadas };
    this.gravando.update((g) => new Set([...g].filter((c) => c !== chave)));
  }
}
