import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal, untracked, Injector } from '@angular/core';
import { FichaNumeroSorteComponent } from '../ficha-numero-sorte/ficha-numero-sorte.component';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { dadoDaFicha } from '@shared/components/parcelas/dado-da-ficha';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { ProgressBarModule } from 'primeng/progressbar';
import { SkeletonModule } from 'primeng/skeleton';

import { Ficha, FichaAtributoResponse, FichaResumo, ehCompanheiro, semLimiteDePontos } from '@models/ficha.model';
import { NivelConfig } from '@core/models/config.models';
import { AparenciaResposta } from '@core/models/aparencia.model';
import { AlvosAjuste, FichaAjustesComponent, alvosDoResumo } from '../ficha-ajustes/ficha-ajustes.component';
import { FichaTitulosComponent } from '../ficha-titulos/ficha-titulos.component';
import { FichaHistoricoXpComponent } from '../ficha-historico-xp/ficha-historico-xp.component';
import { FichaQuemEComponent } from '../ficha-quem-e/ficha-quem-e.component';
import { ConfigLoaderService } from '@core/services/business/config-loader.service';
import { ConfigStore } from '@core/stores/config.store';
import { AjudaComponent } from '@shared/ajuda';
import { GavetaDaContaComponent } from '@shared/components/parcelas/gaveta-da-conta.component';
import { NumeroDeTesteComponent } from '@shared/components/parcelas/numero-de-teste.component';
import { contaDoNumero } from '@shared/components/parcelas/parcelas';
import { regraDoBonus } from '../regra-do-bonus';
import { RegrasJogoService } from '@core/services/regras/regras-jogo.service';
import { fraseDaEtapa } from '../../frase-etapa';

const numero = (n: number) => menos(n.toLocaleString('pt-BR'));
const comSinal = (n: number) => (n >= 0 ? `+${numero(n)}` : numero(n));

interface Progresso {
  proximo: number;
  xpProximo: number;
  faltam: number;
  percentual: number;
}
import { FichaBusinessService } from '@core/services/business/ficha-business.service';
import { menos } from '@shared/sinal-de-menos';
import { numeroDoBonus } from '@shared/components/acoes-do-numero/acoes-do-numero.component';

@Component({
  selector: 'app-ficha-resumo-tab',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AjudaComponent,
    ButtonModule,
    FichaAjustesComponent,
    FichaHistoricoXpComponent,
    FichaQuemEComponent,
    FichaTitulosComponent,
    GavetaDaContaComponent,
    NumeroDeTesteComponent,
    MessageModule,
    ProgressBarModule,
    RouterLink,
    SkeletonModule,
    FichaNumeroSorteComponent,
  ],
  template: `
    <div class="p-3 flex flex-column gap-3">
      @if (parte() !== 'numeros') {
      @if (identificacao(); as linha) {
        <p class="m-0 identificacao">{{ linha }}</p>
      }
      }

      @if (parte() !== 'personagem') {
      @for (aviso of avisarExcesso() ? pontosAMais() : []; track aviso) {
        <p-message severity="warn">{{ aviso }}</p-message>
      }
      }

      @if (parte() !== 'numeros') {
      <section aria-label="Nível e experiência">
        <div class="flex align-items-center flex-wrap gap-1">
          <span class="font-semibold">Nível {{ resumo().nivel }} · {{ xp() }} XP</span>
          <app-ajuda chave="ficha.nivel" [valores]="valoresXp()" />
        </div>
        @if (etapaEmTexto(); as frase) {
          <p class="m-0">{{ frase }}</p>
        }
        @if (avisoDeRenascer(); as aviso) {
          <p class="m-0 text-sm text-color-secondary">{{ aviso }}</p>
        }

        @if (progresso(); as p) {
          <p-progressbar
            styleClass="barra-xp"
            [value]="p.percentual"
            [showValue]="false"
            [attr.aria-label]="'Progresso de XP para o nível ' + p.proximo"
          />
          <p class="m-0 mt-1 secundario">
            @if (p.faltam > 0) {
              Faltam {{ faltam() }} XP para o nível {{ p.proximo }}
            } @else {
              Você já tem XP para o nível {{ p.proximo }}. Ele sobe na próxima XP recebida.
            }
          </p>
        } @else {
          @switch (situacaoNiveis()) {
            @case ('carregando') {
              <div class="mt-1" aria-busy="true" aria-label="Carregando os níveis do jogo">
                <p-skeleton height="0.5rem" />
                <p-skeleton styleClass="mt-2" width="60%" height="1rem" />
              </div>
            }
            @case ('maximo') {
              <p class="m-0 mt-1 secundario">Nível máximo deste jogo.</p>
            }
            @case ('vazio') {
              <p class="m-0 mt-1 secundario">Este jogo ainda não tem níveis configurados.</p>
              @if (isMestre()) {
                <a class="atalho" routerLink="/mestre/config/niveis" (click)="irParaOJogoDaFicha()">Configurar níveis</a>
              }
            }
            @case ('erro') {
              <p class="m-0 mt-1 mb-2 secundario">Não foi possível carregar os níveis do jogo.</p>
              <p-button
                label="Tentar novamente"
                icon="pi pi-refresh"
                severity="secondary"
                styleClass="tentar"
                (onClick)="carregarRegras()"
              />
            }
          }
        }
      </section>

      @if (isMestre() && !xpDoDono()) {
        <div class="acoes">
          <p-button
            label="Conceder XP"
            icon="pi pi-plus"
            severity="secondary"
            styleClass="w-full"
            (onClick)="abrirDialogXp.emit()"
          />
        </div>
      }

      @if (ficha() && !npcDeOutro()) {
        <app-ficha-historico-xp
          [fichaId]="ficha()!.id"
          [temEtapas]="!!(resumo().renascimento?.renascimentos || resumo().renascimento?.ascensoes)"
          [isMestre]="isMestre() && !xpDoDono()"
          [encerrada]="ficha()!.status === 'MORTA' || ficha()!.status === 'ABANDONADA'"
          [recarregar]="recarregar()"
          (xpCorrigido)="xpCorrigido.emit()"
        />
      }
      }

      @if (parte() !== 'personagem') {
      <div class="grade grade--numeros">
        <div class="quadro">
          <span class="secundario">Vida</span>
          <div class="flex flex-wrap align-items-center justify-content-between">
            <span class="numero">{{ resumo().vidaTotal }}</span>
            <app-ajuda chave="ficha.vida" [valores]="valoresAtributos()" [conta]="contaDaVida()" [comLigacao]="comLigacao()" />
          </div>
        </div>
        @if (resumo().essenciaTotal !== null) {
          <div class="quadro">
            <span class="secundario">Essência</span>
            <div class="flex flex-wrap align-items-center justify-content-between">
              <span class="numero">{{ resumo().essenciaTotal }}</span>
              <app-ajuda chave="ficha.essencia" [valores]="valoresAtributos()" />
            </div>
          </div>
        }
        @if (resumo().ameacaTotal !== null) {
          <div class="quadro">
            <span class="secundario">Ameaça</span>
            <div class="flex flex-wrap align-items-center justify-content-between">
              <span class="numero">{{ menos(resumo().ameacaTotal!) }}</span>
              <app-ajuda chave="ficha.ameaca" />
            </div>
          </div>
        }
      </div>
      }

      @if (parte() !== 'numeros') {
      @if (ficha() && !npcDeOutro()) {
        <app-ficha-ajustes
          [fichaId]="ficha()!.id"
          [isMestre]="isMestre()"
          [alvos]="alvos()"
          [encerrada]="ficha()!.status === 'MORTA' || ficha()!.status === 'ABANDONADA'"
          [recarregar]="recarregar()"
          [gloria]="resumo().gloria ?? null"
          [etapa]="resumo().renascimento ?? null"
          [companheiro]="!!ficha()?.donoFichaId"
          (ajustesAlterados)="ajustesAlterados.emit()"
        />
      }

      @if (ficha(); as f) {
        <app-ficha-titulos
          [fichaId]="f.id"
          [jogoId]="f.jogoId"
          [isMestre]="isMestre()"
          [podeEditar]="podeEditar() && !npcDeOutro()"
          [recarregar]="recarregar()"
          (exibidoMudou)="tituloMudou.emit($event)"
          (titulosMudaram)="ajustesAlterados.emit()"
        />
      }

      @if (ficha(); as f) {
        @if (resumo().numeroSorte !== undefined && (podeEditar() || veNumeroSorte()) && !npcDeOutro()) {
          <app-ficha-numero-sorte [fichaId]="f.id" [jogoId]="f.jogoId" [numero]="resumo().numeroSorte!"
            [encerrada]="f.status === 'MORTA' || f.status === 'ABANDONADA'"
            [podeTravar]="!isMestre() && f.status !== 'RASCUNHO'" (mudou)="ajustesAlterados.emit()" />
        }
      }

      @if (aparencia(); as dados) {
        <app-ficha-quem-e [aparencia]="dados" [podeEditar]="podeEditar()" (editar)="editarAparencia.emit()" />
      }
      }

      @if (parte() !== 'personagem') {
      @if (npcDeOutro()) {
        <section>
          <h3 class="titulo">Atributos</h3>
          <div class="grade">
            @for (item of atributosDoResumo(); track item.nome) {
              <div class="quadro">
                <span class="secundario">{{ item.nome }}</span>
                <span class="numero" [style.color]="item.valor.startsWith('−') ? 'var(--app-perda)' : null">{{ item.valor }}</span>
              </div>
            }
          </div>
        </section>
      }

      <section>
        <div class="flex align-items-center gap-1">
          <h3 class="titulo">Bônus</h3>
          <app-ajuda chave="ficha.bonus" />
        </div>
        @if (bonus().length === 0) {
          <p class="m-0 secundario">Este jogo ainda não tem bônus configurados.</p>
        } @else {
          <div class="grade grade--bonus">
            @for (item of bonus(); track item.nome) {
              <div class="quadro quadro--bonus">
                @if (faces()) {
                  <app-numero-de-teste class="w-full" [nome]="item.nome" [valor]="item.total" [dado]="faces()"
                    (abrir)="aberto.set(item.nome)" />
                } @else if (contas().has(item.nome)) {
                  <button type="button" class="numero tocavel" [style.color]="item.valor.startsWith('−') ? 'var(--app-perda)' : null"
                    [attr.aria-label]="item.nome + ': ' + item.valor + '. Ver de onde vem'"
                    (click)="aberto.set(item.nome)">{{ item.valor }}</button>
                } @else {
                  <span class="numero" [style.color]="item.valor.startsWith('−') ? 'var(--app-perda)' : null">{{ item.valor }}</span>
                }
                <span class="secundario">{{ item.nome }}</span>
              </div>
            }
          </div>
        }
      </section>
      }
    </div>

    <app-gaveta-da-conta [comLigacao]="comLigacao()" [conta]="contaAberta()" [dado]="faces()" [daFicha]="daFicha()" [jogoId]="ficha()?.jogoId ?? null" (fechar)="aberto.set(null)" />
  `,
  styles: `
    .identificacao,
    .quadro span {
      overflow-wrap: break-word;
      min-width: 0;
    }

    .secundario {
      font-size: 0.875rem;
      color: var(--app-text-secondary);
    }

    .titulo {
      margin: 0.5rem 0;
      font-size: 1rem;
    }

    .grade {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 0.5rem;
    }

    /* quem está desligado não deixa coluna vazia */
    .grade--numeros {
      grid-template-columns: none;
      grid-auto-flow: column;
      grid-auto-columns: minmax(0, 1fr);
    }

    .grade--bonus {
      grid-template-columns: repeat(auto-fill, minmax(92px, 1fr));
    }

    .quadro--bonus {
      align-items: center;
      justify-content: flex-start;
      text-align: center;
    }

    .quadro {
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      gap: 0.25rem;
      padding: 0.5rem 0.25rem;
      border-bottom: 1px solid var(--p-content-border-color);
    }

    .tocavel {
      min-width: 44px;
      min-height: 44px;
      padding: 0;
      border: 0;
      background: none;
      color: inherit;
      font-family: inherit;
      text-align: left;
      text-decoration: underline dotted;
      text-underline-offset: 4px;
      cursor: pointer;
    }

    .numero {
      font-size: 1.5rem;
      font-weight: 700;
      line-height: 1.2;
      white-space: nowrap;
    }

    .atalho {
      display: inline-flex;
      align-items: center;
      min-height: 44px;
      color: var(--app-texto);
    }

    :host ::ng-deep .tentar {
      min-height: 44px;
    }

    :host ::ng-deep .barra-xp {
      height: 0.5rem;
    }
  `,
})
export class FichaResumoTabComponent {
  protected readonly menos = menos;
  private readonly configuracao = inject(FichaBusinessService);
  private readonly injector = inject(Injector);
  /** A configuração abre no jogo do topo, que pode não ser o da ficha */
  protected irParaOJogoDaFicha(): void {
    const jogo = this.ficha()?.jogoId;
    if (jogo) this.configuracao.irParaConfiguracaoDoJogo(jogo);
  }

  private store = inject(ConfigStore);
  private loader = inject(ConfigLoaderService);

  resumo = input.required<FichaResumo>();
  /** Na aba Ficha em partes, cada uma mostra só o seu */
  readonly parte = input<'tudo' | 'numeros' | 'personagem'>('tudo');
  /** Identificação do personagem; o jogo dela diz de onde vêm os níveis. */
  ficha = input<Ficha | null>(null);
  /** Os atributos ficam na aba de atributos; mantido enquanto o pai ainda o envia. */
  atributos = input<FichaAtributoResponse[]>([]);
  isMestre = input<boolean>(false);
  /** Parcela que leva à configuração: só a ficha sabe de que jogo é */
  comLigacao = input(false);
  /** false quando a tela já diz, com o botão, que há pontos a retirar */
  avisarExcesso = input(true);
  /** Sem isto, usa os níveis do jogo da ficha. */
  niveis = input<NivelConfig[]>([]);

  abrirDialogXp = output<void>();
  /** Muda quando outra pessoa mexe na ficha */
  readonly recarregar = input(0);
  /** Título que passou a aparecer junto do nome */
  readonly tituloMudou = output<string | null>();
  readonly ajustesAlterados = output<void>();
  readonly xpCorrigido = output<void>();
  readonly aparencia = input<AparenciaResposta | null>(null);
  readonly podeEditar = input(false);
  /** O dono vê o número mesmo com a ficha só para leitura */
  readonly veNumeroSorte = input(false);
  readonly editarAparencia = output<void>();

  /** O XP dele vem do dono */
  protected companheiro = computed(() => ehCompanheiro(this.ficha()));
  protected xpDoDono = computed(() => this.companheiro()
    && this.injector.get(PartesJogoService).evolucaoCompanheiro(this.ficha()?.jogoId) !== 'XP_PROPRIO');
  /** Jogador vendo NPC liberado: só o resumo, sem pedir mais nada ao servidor. */
  protected npcDeOutro = computed(() => !!this.ficha()?.isNpc && !this.isMestre());

  private regrasDaFicha = computed(() => {
    const ficha = this.ficha();
    return !!ficha && this.store.jogoId() === ficha.jogoId;
  });

  private niveisDoJogo = computed(() => {
    if (this.niveis().length) return this.niveis();
    return this.regrasDaFicha() ? this.store.niveis() : [];
  });

  protected readonly etapaEmTexto = computed(() => fraseDaEtapa(this.resumo().renascimento));

  /** Só quem vê o próprio personagem: falta pouco, ou já pode */
  protected readonly avisoDeRenascer = computed<string | null>(() => {
    const etapa = this.resumo().renascimento;
    if (!etapa?.proximo || this.ficha()?.donoFichaId) return null;
    if (etapa.pode) return this.isMestre() ? null : 'Já pode renascer. Quem faz isso é o Mestre.';
    const abre = etapa.abreNoNivel;
    return abre != null && abre - this.resumo().nivel <= 5 ? `Renasce a partir do nível ${abre}.` : null;
  });

  protected progresso = computed<Progresso | null>(() => {
    const { nivel, xp, xpNivelAtual, xpProximoNivel } = this.resumo();
    const niveis = this.niveisDoJogo();
    const proximo = niveis
      .filter((n) => n.nivel > nivel)
      .sort((a, b) => a.nivel - b.nivel)[0];
    // Companheiro que segue o dono não tem XP próprio: sem barra nem o quanto falta
    if (!proximo || this.xpDoDono()) return null;
    // No nível 1, onde todos nascem, a base é 0: a barra não recua ao passar de nível.
    // O do servidor já conta os renascimentos; a tela não refaz a conta
    const base = nivel > 1 ? (xpNivelAtual ?? niveis.find((n) => n.nivel === nivel)?.xpNecessaria ?? 0) : 0;
    const necessaria = xpProximoNivel ?? proximo.xpNecessaria;
    const faixa = necessaria - base;
    const percentual = faixa > 0 ? Math.round(((xp - base) / faixa) * 100) : 100;
    return {
      proximo: proximo.nivel,
      xpProximo: necessaria,
      faltam: Math.max(0, necessaria - xp),
      percentual: Math.min(100, Math.max(0, percentual)),
    };
  });

  protected situacaoNiveis = computed<'maximo' | 'carregando' | 'vazio' | 'erro' | null>(() => {
    if (this.xpDoDono()) return null;
    if (this.niveisDoJogo().length) return 'maximo';
    if (this.npcDeOutro() || !this.ficha()) return null;
    if (!this.regrasDaFicha() || this.store.loading()) return 'carregando';
    return this.store.error() ? 'erro' : 'vazio';
  });

  protected alvos = computed<AlvosAjuste>(() => alvosDoResumo(this.resumo()));

  protected xp = computed(() => numero(this.resumo().xp));
  protected faltam = computed(() => numero(this.progresso()?.faltam ?? 0));

  protected valoresXp = computed(() => {
    const proximo = this.progresso();
    return { xp: this.xp(), xpProximo: proximo ? numero(proximo.xpProximo) : null };
  });

  protected valoresAtributos = computed(() => {
    const atributos = this.regrasDaFicha() ? this.store.atributos() : [];
    const nome = (id: number | null) => atributos.find((a) => a.id === id)?.nome;
    return {
      atributoVida: nome(this.store.atributoVidaId()),
      atributoEssencia: nome(this.store.atributoEssenciaId()),
    };
  });

  protected identificacao = computed(() => {
    const ficha = this.ficha();
    const resumo = this.resumo();
    return [
      ficha?.racaNome ?? resumo.racaNome,
      ficha?.classeNome ?? resumo.classeNome,
      ficha?.indoleNome ? `Índole ${ficha.indoleNome}` : null,
      ficha?.presencaNome ? `Presença ${ficha.presencaNome}` : null,
    ]
      .filter(Boolean)
      .join(' · ');
  });

  protected bonus = computed(() =>
    Object.entries(this.resumo().bonusTotais).map(([nome, total]) => ({
      nome,
      total,
      valor: comSinal(total),
    })),
  );

  private readonly origensDosBonus = computed(
    () => new Map((this.resumo().origens?.bonus ?? []).map((b) => [b.nome, b])),
  );
  /** Jogador vendo NPC não tem a conta: o servidor manda as parcelas vazias */
  protected readonly contas = computed(() => (this.npcDeOutro() ? new Map() : this.origensDosBonus()));
  protected readonly aberto = signal<string | null>(null);
  /** Jogador vendo NPC não tem dado: o número dele não se toca */
  protected readonly faces = computed(() => {
    const jogoId = this.ficha()?.jogoId;
    return jogoId && !this.npcDeOutro() ? this.injector.get(PartesJogoService).dadoDosTestes(jogoId) : null;
  });
  protected readonly contaAberta = computed(() => {
    // O total é o que está no botão, nunca outro
    const tocado = this.bonus().find((b) => b.nome === this.aberto());
    if (!tocado || this.npcDeOutro()) return null;
    const bonus = this.contas().get(tocado.nome);
    if (bonus) {
      const conta = contaDoNumero({ ...bonus, total: tocado.total },
        () => regraDoBonus(this.injector.get(RegrasJogoService), this.ficha()?.jogoId, bonus.configId, this.resumo()));
      return { ...conta, numero: numeroDoBonus(bonus) };
    }
    // Sem origem no servidor só há o que mostrar com o dado
    return this.faces() ? { nome: tocado.nome, total: tocado.total, parcelas: null } : null;
  });
  protected readonly daFicha = computed(() => {
    const resumo = this.resumo();
    const jogoId = this.ficha()?.jogoId;
    // Buscado só com ascensão: sem ela não há o que perguntar às regras
    const comProspeccao = !!resumo.renascimento?.dadoAscensao && !!jogoId
      && this.injector.get(PartesJogoService).ligada('PROSPECCAO', jogoId);
    return dadoDaFicha(resumo, comProspeccao);
  });
  protected readonly contaDaVida = computed(() => {
    const vida = this.resumo().origens?.vida;
    return vida?.origens.length && !this.npcDeOutro() ? contaDoNumero(vida) : null;
  });

  protected atributosDoResumo = computed(() =>
    Object.entries(this.resumo().atributosTotais).map(([nome, valor]) => ({
      nome,
      valor: numero(valor),
    })),
  );

  protected pontosAMais = computed(() => {
    // Sem limite, o saldo negativo do servidor não é excesso
    if (semLimiteDePontos(this.ficha())) return [];
    const resumo = this.resumo();
    return [
      { saldo: resumo.pontosAtributoDisponiveis, de: 'atributo' },
      { saldo: resumo.pontosAptidaoDisponiveis, de: 'aptidão' },
    ]
      .filter((p) => p.saldo < 0)
      .map((p) => `Você distribuiu ${-p.saldo} ${p.saldo === -1 ? 'ponto' : 'pontos'} de ${p.de} a mais.`);
  });

  constructor() {
    effect(() => {
      const ficha = this.ficha();
      if (!ficha || this.npcDeOutro()) return;
      // O estado do store fica fora do rastreio: senão uma carga com erro se repetiria sem fim.
      untracked(() => {
        const falhou = !!this.store.error() && !this.store.loading();
        if (this.store.jogoId() !== ficha.jogoId || falhou) {
          this.carregarRegras();
        }
      });
    });
  }

  protected carregarRegras(): void {
    const ficha = this.ficha();
    if (ficha) this.loader.carregar(ficha.jogoId).subscribe();
  }
}
