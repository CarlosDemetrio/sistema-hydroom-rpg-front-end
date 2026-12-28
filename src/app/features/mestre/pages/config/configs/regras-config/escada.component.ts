import { NgTemplateOutlet } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, OnDestroy, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ConfirmationService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { InputNumber, InputNumberModule } from 'primeng/inputnumber';
import { SelectModule } from 'primeng/select';
import { SkeletonModule } from 'primeng/skeleton';
import { ToggleSwitchModule } from 'primeng/toggleswitch';

import { DadoEtapa, Escada, EscadaApiService, Etapa, MudancaEscada } from '@core/services/api/escada-api.service';
import { CurrentGameService } from '@core/services/current-game.service';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { ConfigStore } from '@core/stores/config.store';
import { ToastService } from '@services/toast.service';
import { AjudaComponent } from '@shared/ajuda/ajuda.component';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';
import { ExigirRenascimentoComponent } from './exigir-renascimento.component';

type Lista = 'renascimento' | 'ascensao';
type Parcial = Partial<Escada>;
type CampoNumerico = 'gloriaPorCiclo' | 'gloriaParaAscender'
  | 'renascerDadoBase' | 'renascerPontosVantagem' | 'renascerPontosOutros' | 'renascerXpAMais'
  | 'ameacaPorRenascimento' | 'ameacaPorAscensao' | 'npcAtributosPorRenascimento' | 'npcBonusPorRenascimento';

const AO_RENASCER = [
  { campo: 'renascerDadoBase', padrao: 6, maximo: 100, rotulo: 'Dado da base', zero: 'Não ganha.', ajuda: 'Faces do dado rolado na mesa para cada atributo; o resultado soma na base.' },
  { campo: 'renascerPontosVantagem', padrao: 20, maximo: 999, rotulo: 'Pontos de vantagem', zero: 'Não ganha.', ajuda: 'Somam aos pontos que o personagem já tem.' },
  { campo: 'renascerPontosOutros', padrao: 20, maximo: 999, rotulo: 'Pontos para Outros', zero: 'Não ganha.', ajuda: 'O Mestre distribui entre atributos e bônus.' },
  { campo: 'renascerXpAMais', padrao: 0, maximo: 999, rotulo: 'XP a mais por renascimento (%)', zero: 'Desligado: a XP é a da tabela.',
    ajuda: 'Cada renascimento soma este tanto ao XP de cada nível: com 10, cinco renascimentos pedem 50% a mais. Ascensão não soma, e ninguém perde nível.' },
  { campo: 'ameacaPorRenascimento', padrao: 5, maximo: 99, rotulo: 'Ameaça por renascimento', zero: 'Não soma.', ajuda: 'Soma na ameaça do personagem.' },
  { campo: 'npcAtributosPorRenascimento', padrao: 25, maximo: 999, rotulo: 'Atributos do NPC por renascimento', zero: 'Não ganha.', ajuda: 'Na tabela de NPC. A dificuldade não multiplica esta parte.' },
  { campo: 'npcBonusPorRenascimento', padrao: 20, maximo: 999, rotulo: 'Bônus do NPC por renascimento', zero: 'Não ganha.', ajuda: 'Metade no ataque e metade na melhor defesa.' },
] as const;

/** Fica fora de "Ao renascer", sob as ascensões */
const AMEACA_DA_ASCENSAO = { campo: 'ameacaPorAscensao', padrao: 2, maximo: 99 } as const;

const ESPERA = 600;
const MAX_ETAPAS = 20;
const SEM_DADO = 0;
const SEM_REDE = 'Não foi possível gravar. Confira a conexão.';

const TEXTOS = {
  renascimento: {
    titulo: 'Renascimentos', ordinal: 'º', de: 'do', nome: 'renascimento',
    vazia: 'Sem renascimento neste jogo.', mais: 'Mais um renascimento', tirar: 'Tirar o último',
  },
  ascensao: {
    titulo: 'Ascensões', ordinal: 'ª', de: 'da', nome: 'ascensão',
    vazia: 'Sem ascensão neste jogo.', mais: 'Mais uma ascensão', tirar: 'Tirar a última',
  },
} as const;

/** O máximo igual às faces vai nulo: assim ele acompanha a troca do dado */
const paraPedido = ({ padrao: _, renascimento, ascensao, ...campos }: Parcial): MudancaEscada => {
  const etapas = (lista: Etapa[]) => lista.map(({ dado, maximo }) => ({
    dadoId: dado?.id ?? null,
    maximo: !dado || maximo === dado.faces ? null : maximo,
  }));
  return {
    ...campos,
    ...(renascimento ? { renascimento: etapas(renascimento) } : {}),
    ...(ascensao ? { ascensao: etapas(ascensao) } : {}),
  };
};

/** Escada de renascimento e ascensão, prospecção por sessão e Glória, dentro de "Regras do jogo". */
@Component({
  selector: 'app-escada',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [ConfirmationService],
  imports: [
    VOLTAR_FECHA, NgTemplateOutlet, FormsModule, AjudaComponent, ExigirRenascimentoComponent, ButtonModule, ConfirmDialogModule,
    InputNumberModule, SelectModule, SkeletonModule, ToggleSwitchModule,
  ],
  template: `
    <div class="flex flex-column gap-4 py-3">
      @if (escada(); as e) {
        <div class="colunas">
          <ng-container *ngTemplateOutlet="coluna; context: { $implicit: 'renascimento' }" />
          <ng-container *ngTemplateOutlet="coluna; context: { $implicit: 'ascensao' }" />
        </div>

        @if (prospeccao() && e.ganhaCom20 !== undefined) {
          <section aria-labelledby="escada-prospeccao">
            <h3 id="escada-prospeccao" class="text-xl font-semibold m-0 mb-1">Prospecção</h3>
            @for (o of opcoesDeProspeccao; track o.campo) {
              <div class="flex align-items-center gap-3 border-bottom-1 surface-border">
                <label [for]="'escada-' + o.campo" class="linha flex-1 min-w-0 py-2 cursor-pointer">{{ o.rotulo }}</label>
                <p-toggleswitch [inputId]="'escada-' + o.campo" [ngModel]="e[o.campo]"
                  (ngModelChange)="marcar(o.campo, $event)" />
              </div>
            }
          </section>
        }

        @if (e.gloriaPorCiclo !== undefined) {
          <section aria-labelledby="escada-gloria" class="flex flex-column gap-2">
            <h3 id="escada-gloria" class="text-xl font-semibold m-0">Glória</h3>
            <div class="flex align-items-center gap-2">
              <label for="escada-por-ciclo" class="flex-1 min-w-0">Máximo por ciclo</label>
              <p-inputnumber #porCiclo (onBlur)="aoSair(porCiclo, $event.target, 'gloriaPorCiclo')" inputId="escada-por-ciclo" styleClass="numero" [showButtons]="true"
                buttonLayout="horizontal" incrementButtonIcon="pi pi-plus" decrementButtonIcon="pi pi-minus"
                [min]="0" [max]="999" [useGrouping]="false" inputmode="numeric" [ngModel]="e.gloriaPorCiclo"
                (ngModelChange)="numero('gloriaPorCiclo', $event)" (onInput)="numero('gloriaPorCiclo', $event.value)" />
            </div>
            @if (e.ascensao.length) {
              <div class="flex align-items-center gap-2">
                <label for="escada-para-ascender" class="flex-1 min-w-0">Para passar de uma ascensão</label>
                <p-inputnumber #paraAscender (onBlur)="aoSair(paraAscender, $event.target, 'gloriaParaAscender')"
                  inputId="escada-para-ascender" styleClass="numero" [showButtons]="true"
                  buttonLayout="horizontal" incrementButtonIcon="pi pi-plus" decrementButtonIcon="pi pi-minus"
                  [min]="0" [max]="999" [useGrouping]="false" inputmode="numeric" [ngModel]="e.gloriaParaAscender"
                  (ngModelChange)="numero('gloriaParaAscender', $event)"
                  (onInput)="numero('gloriaParaAscender', $event.value)" />
              </div>
              @if (e.gloriaParaAscender === 0) {
                <p class="m-0 text-sm text-color-secondary">A ascensão não exige Glória.</p>
              } @else if (e.gloriaParaAscender > e.gloriaPorCiclo) {
                <p class="m-0 text-sm text-color-secondary" role="status">
                  Com esses números ninguém chega à ascensão sem você passar por cima.
                </p>
              }
            }
          </section>
        }

        @if (e.renascerDadoBase !== undefined && e.renascimento.length) {
          <section aria-labelledby="escada-ao-renascer" class="flex flex-column gap-2">
            <h3 id="escada-ao-renascer" class="text-xl font-semibold m-0">Ao renascer</h3>
            <p class="m-0 text-sm text-color-secondary">Zero desliga. Ascensão não conta.</p>
            @for (o of aoRenascer; track o.campo) {
              @if (e[o.campo] !== undefined) {
              <div class="flex flex-column gap-1">
                <div class="flex align-items-center gap-2">
                  <label [for]="'escada-' + o.campo" class="flex-1 min-w-0">{{ o.rotulo }}</label>
                  <p-inputnumber #campo (onBlur)="aoSair(campo, $event.target, o.campo)" [inputId]="'escada-' + o.campo"
                    styleClass="numero" [showButtons]="true" buttonLayout="horizontal"
                    incrementButtonIcon="pi pi-plus" decrementButtonIcon="pi pi-minus" [min]="0" [max]="o.maximo"
                    [useGrouping]="false" inputmode="numeric" [ngModel]="e[o.campo] ?? o.padrao"
                    (ngModelChange)="numero(o.campo, $event)" (onInput)="numero(o.campo, $event.value)" />
                </div>
                <small class="text-color-secondary">{{ (e[o.campo] ?? o.padrao) === 0 ? o.zero : o.ajuda }}</small>
              </div>
              }
            }
          </section>
        }

        @if (!e.padrao) {
          <p-button class="align-self-start" label="Voltar ao padrão" severity="secondary" [text]="true"
            [disabled]="gravando()" (onClick)="pedirPadrao()" />
        }

        <app-exigir-renascimento />
      } @else if (falhou()) {
        <p class="m-0" role="alert">Não foi possível carregar a escada.</p>
        <p-button label="Tentar novamente" severity="secondary" [outlined]="true" (onClick)="carregar()" />
      } @else {
        <p-skeleton height="12rem" />
      }
    </div>

    <ng-template #coluna let-lista>
      @let t = textos(lista);
      @let etapas = escada()![$any(lista) === 'ascensao' ? 'ascensao' : 'renascimento'];
      @let comAte = lista === 'renascimento' && prospeccao();
      <section [attr.aria-labelledby]="'escada-' + lista" class="flex flex-column gap-2">
        <div class="flex align-items-center gap-2">
          <h3 [id]="'escada-' + lista" class="text-xl font-semibold m-0">{{ t.titulo }}</h3>
          @if (lista === 'renascimento') {
            <app-ajuda chave="config.regras.escada" />
          }
        </div>
        @if (lista === 'ascensao') {
          <p class="m-0 text-sm text-color-secondary">Rola junto do d20 em toda jogada.</p>
        } @else if (prospeccao()) {
          <p class="m-0 text-sm text-color-secondary">Prospecções ganhas por sessão.</p>
        }
        @if (etapas.length) {
          <div class="flex gap-1 text-sm text-color-secondary" aria-hidden="true">
            <span class="ordem"></span>
            <span class="dado">Dado</span>
            @if (comAte) {
              <span>Até</span>
            }
          </div>
          <ol class="list-none p-0 m-0 flex flex-column gap-2">
            @for (etapa of etapas; track $index; let i = $index) {
              <li class="flex align-items-center gap-1">
                <span class="ordem font-semibold">{{ i + 1 }}{{ t.ordinal }}</span>
                <p-select class="dado" styleClass="w-full" [options]="dados()" optionLabel="nome" optionValue="id"
                  appendTo="body" [ariaLabel]="'Dado ' + t.de + ' ' + (i + 1) + t.ordinal + ' ' + t.nome"
                  [ngModel]="etapa.dado?.id ?? 0" (ngModelChange)="trocarDado(lista, i, $event)" />
                @if (comAte) {
                  <p-inputnumber #ate (onBlur)="aoSair(ate, $event.target, i)" styleClass="numero" [showButtons]="true" buttonLayout="horizontal"
                    incrementButtonIcon="pi pi-plus" decrementButtonIcon="pi pi-minus" [min]="0" [max]="100"
                    inputmode="numeric" [ariaLabel]="'Máximo ' + t.de + ' ' + (i + 1) + t.ordinal + ' ' + t.nome"
                    [disabled]="!etapa.dado" [ngModel]="etapa.maximo"
                    (ngModelChange)="trocarMaximo(i, $event)" (onInput)="trocarMaximo(i, $event.value)" />
                }
              </li>
            }
          </ol>
        } @else {
          <p class="m-0">{{ t.vazia }}</p>
        }
        <div class="flex flex-wrap gap-2">
          <p-button [label]="t.mais" icon="pi pi-plus" severity="secondary" [outlined]="true"
            [disabled]="etapas.length >= 20" (onClick)="acrescentar(lista)" />
          @if (etapas.length) {
            <p-button [label]="t.tirar" severity="secondary" [text]="true" (onClick)="tirarUltima(lista)" />
          }
        </div>
        @if (lista === 'ascensao' && etapas.length && escada()!.ameacaPorAscensao !== undefined) {
          <div class="flex align-items-center gap-2">
            <label for="escada-ameacaPorAscensao" class="flex-1 min-w-0">Ameaça por ascensão</label>
            <p-inputnumber #ameaca (onBlur)="aoSair(ameaca, $event.target, 'ameacaPorAscensao')"
              inputId="escada-ameacaPorAscensao" styleClass="numero" [showButtons]="true" buttonLayout="horizontal"
              incrementButtonIcon="pi pi-plus" decrementButtonIcon="pi pi-minus" [min]="0" [max]="99"
              [useGrouping]="false" inputmode="numeric" [ngModel]="escada()!.ameacaPorAscensao ?? 2"
              (ngModelChange)="numero('ameacaPorAscensao', $event)"
              (onInput)="numero('ameacaPorAscensao', $event.value)" />
          </div>
        }
      </section>
    </ng-template>

    <p-confirmdialog [style]="{ width: 'min(24rem, 92vw)' }" [position]="tela.celular() ? 'bottom' : 'center'" />
  `,
  styles: `
    :host { display: block; }
    /* Duas colunas quando cabem: com o menu ao lado, 768 px não bastam */
    .colunas { display: flex; flex-wrap: wrap; gap: 1.5rem 1rem; }
    /* A dos renascimentos leva o "Até" e precisa de mais */
    .colunas > :first-of-type { flex: 3 1 19.5rem; min-width: 0; }
    .colunas > :last-of-type { flex: 2 1 13rem; min-width: 0; }
    .ordem { width: 1.75rem; flex: none; }
    .dado { flex: 1; min-width: 0; }
    .linha { display: flex; align-items: center; min-height: 56px; }
    :host ::ng-deep .p-button { min-height: 44px; }
    :host ::ng-deep .p-select { min-height: 44px; align-items: center; }
    :host ::ng-deep .numero { width: 8.5rem; flex: none; }
    :host ::ng-deep .numero input { width: 100%; min-width: 0; text-align: center; }
    :host ::ng-deep .numero .p-inputnumber-button { min-width: 44px; }
    :host ::ng-deep .numero input { min-height: 44px; padding-inline: 0.25rem; }
    :host ::ng-deep .dado .p-select-label { padding-inline: 0.5rem; }
    :host ::ng-deep .dado .p-select-dropdown { width: 2rem; }
  `,
})
export class EscadaComponent implements OnDestroy {
  private readonly api = inject(EscadaApiService);
  private readonly config = inject(ConfigStore);
  private readonly partes = inject(PartesJogoService);
  private readonly confirmacao = inject(ConfirmationService);
  private readonly toast = inject(ToastService);
  protected readonly tela = inject(TelaCelular);
  /** O layout recria a tela quando o jogo muda */
  private readonly jogoId = inject(CurrentGameService).currentGameId()!;

  private readonly confirmada = signal<Escada | null>(null);
  private readonly enviando = signal<Parcial | null>(null);
  private readonly pendente = signal<Parcial | null>(null);
  private espera: ReturnType<typeof setTimeout> | null = null;
  protected readonly falhou = signal(false);

  /** O que está na tela: o gravado, mais o que ainda vai */
  protected readonly escada = computed<Escada | null>(() => {
    const base = this.confirmada();
    return base && { ...base, ...this.enviando(), ...this.pendente() };
  });
  protected readonly gravando = computed(() => !!this.enviando() || !!this.pendente());
  protected readonly prospeccao = computed(() => this.partes.ligada('PROSPECCAO', this.jogoId));
  protected readonly aoRenascer = AO_RENASCER;
  protected readonly opcoesDeProspeccao = [
    { campo: 'ganhaCom20', rotulo: 'Tirar 20 no dado dá uma prospecção' },
    { campo: 'perdeNoFim', rotulo: 'O que sobrar se perde no fim da sessão' },
  ] as const;

  /** Os dados do jogo, mais o que uma etapa usa e a lista ainda não trouxe */
  protected readonly dados = computed(() => {
    const doJogo = this.config.dadosProspeccao().map((d) => ({ id: d.id, nome: d.nome, faces: d.numeroFaces }));
    const e = this.escada();
    for (const { dado } of [...(e?.renascimento ?? []), ...(e?.ascensao ?? [])]) {
      if (dado && !doJogo.some((d) => d.id === dado.id)) doJogo.push(dado);
    }
    return [{ id: SEM_DADO, nome: 'Sem dado', faces: 0 } as DadoEtapa, ...doJogo];
  });

  constructor() {
    this.carregar();
  }

  ngOnDestroy(): void {
    this.pararEspera();
    const falta = this.pendente();
    // Sair da tela não perde o que ainda esperava a vez
    if (falta) this.enviar(falta);
  }

  protected carregar(): void {
    this.falhou.set(false);
    this.api.buscar(this.jogoId).subscribe({
      next: (escada) => this.confirmada.set(escada),
      error: () => this.falhou.set(true),
    });
  }

  protected textos(lista: Lista) {
    return TEXTOS[lista];
  }

  protected trocarDado(lista: Lista, i: number, id: number): void {
    const dado = id === SEM_DADO ? null : (this.dados().find((d) => d.id === id) ?? null);
    this.trocarEtapa(lista, i, (e) => {
      if ((e.dado?.id ?? null) === (dado?.id ?? null)) return e;
      const acompanha = !e.dado || e.maximo === e.dado.faces;
      return { dado, maximo: !dado ? null : acompanha ? dado.faces : e.maximo };
    });
  }

  protected trocarMaximo(i: number, valor: unknown): void {
    const maximo = this.inteiro(valor, 100);
    if (maximo === null) return;
    this.trocarEtapa('renascimento', i, (e) => (e.maximo === maximo ? e : { ...e, maximo }));
  }

  protected acrescentar(lista: Lista): void {
    const etapas = this.escada()![lista];
    if (etapas.length >= MAX_ETAPAS) return;
    this.mudar({ [lista]: [...etapas, { ...(etapas.at(-1) ?? { dado: null, maximo: null }) }] });
  }

  protected tirarUltima(lista: Lista): void {
    this.mudar({ [lista]: this.escada()![lista].slice(0, -1) });
  }

  protected marcar(campo: 'ganhaCom20' | 'perdeNoFim', valor: boolean): void {
    if (this.escada()![campo] !== valor) this.mudar({ [campo]: valor });
  }

  protected numero(campo: CampoNumerico, valor: unknown): void {
    const n = this.inteiro(valor, [...AO_RENASCER, AMEACA_DA_ASCENSAO].find((o) => o.campo === campo)?.maximo ?? 999);
    if (n !== null && this.escada()![campo] !== n) this.mudar({ [campo]: n });
  }

  /** Campo apagado e abandonado: volta o gravado, e o que foi digitado no caminho não vai */
  protected aoSair(campo: InputNumber, alvo: EventTarget | null, qual: CampoNumerico | number): void {
    if ((alvo as HTMLInputElement).value.trim()) return;
    const base: Escada = { ...this.confirmada()!, ...this.enviando() };
    const parte: Parcial = { ...this.pendente() };
    if (typeof qual !== 'number') {
      delete parte[qual];
    } else if (parte.renascimento) {
      const gravada = base.renascimento[qual];
      parte.renascimento = parte.renascimento.map((e, i) =>
        i === qual && gravada?.dado?.id === e.dado?.id ? { ...e, maximo: gravada.maximo } : e);
      // Se a lista voltou a ser a gravada, não há o que mandar
      if (JSON.stringify(parte.renascimento) === JSON.stringify(base.renascimento)) delete parte.renascimento;
    }
    const resta = Object.keys(parte).length ? parte : null;
    this.pendente.set(resta);
    if (!resta) this.pararEspera();
    const escada = this.escada()!;
    campo.writeValue((typeof qual === 'number' ? escada.renascimento[qual]?.maximo : escada[qual]) ?? null);
    // O PrimeNG escreve no campo por fora do template: a ligação não o repinta sozinha
    (alvo as HTMLInputElement).value = campo.formattedValue() ?? '';
  }

  protected pedirPadrao(): void {
    const regras = this.escada()!.ameacaPorRenascimento === undefined
      ? 'de prospecção e Glória' : 'de prospecção, Glória, ameaça e NPC';
    this.confirmacao.confirm({
      header: 'Voltar ao padrão',
      message: `As etapas voltam a d4, d6, d8, d10 e d12, e as regras ${regras}, ao padrão.`,
      acceptButtonProps: { label: 'Voltar ao padrão' },
      rejectButtonProps: { label: 'Cancelar', severity: 'secondary', outlined: true },
      accept: () => {
        if (!this.gravando()) this.enviar({}, { voltarAoPadrao: true });
      },
    });
  }

  /** Vazio, quebrado ou fora da faixa não grava: o campo corrige ao perder o foco */
  private inteiro(valor: unknown, maximo: number): number | null {
    return typeof valor === 'number' && Number.isInteger(valor) && valor >= 0 && valor <= maximo ? valor : null;
  }

  private trocarEtapa(lista: Lista, i: number, troca: (e: Etapa) => Etapa): void {
    const etapas = this.escada()![lista];
    const nova = troca(etapas[i]);
    if (nova !== etapas[i]) this.mudar({ [lista]: etapas.map((e, j) => (j === i ? nova : e)) });
  }

  private mudar(parte: Parcial): void {
    this.pendente.update((p) => ({ ...p, ...parte }));
    this.pararEspera();
    this.espera = setTimeout(() => {
      this.espera = null;
      this.enviarPendente();
    }, ESPERA);
  }

  /** Um pedido por vez: o que mudar no caminho vai no seguinte */
  private enviarPendente(): void {
    const parte = this.pendente();
    if (parte && !this.enviando()) this.enviar(parte);
  }

  private enviar(parte: Parcial, pedido: MudancaEscada = paraPedido(parte)): void {
    this.enviando.set(parte);
    this.pendente.set(null);
    this.api.salvar(this.jogoId, pedido).subscribe({
      next: (gravada) => {
        this.confirmada.set(gravada);
        this.enviando.set(null);
        if (!this.espera) this.enviarPendente();
      },
      error: (erro: HttpErrorResponse) => {
        this.pararEspera();
        this.enviando.set(null);
        this.pendente.set(null);
        this.toast.error(erro.error?.message ?? SEM_REDE);
      },
    });
  }

  private pararEspera(): void {
    if (this.espera) clearTimeout(this.espera);
    this.espera = null;
  }
}
