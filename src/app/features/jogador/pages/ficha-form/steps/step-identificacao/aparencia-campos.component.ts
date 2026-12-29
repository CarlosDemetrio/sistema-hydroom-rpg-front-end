import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  input,
  linkedSignal,
  output,
  signal,
  untracked,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { FieldsetModule } from 'primeng/fieldset';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { ToggleSwitchModule } from 'primeng/toggleswitch';

import {
  CAMPOS_OBRIGATORIOS,
  comparavel,
  escrever,
  faixaEmTexto,
  ROTULOS_APARENCIA,
  sugerirAparencia,
  violacoes,
} from '@core/calculo/aparencia';
import { Aparencia, CampoAparencia } from '@core/models/aparencia.model';
import { Raca } from '@core/models/config.models';
import { AjudaComponent } from '@shared/ajuda/ajuda.component';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';
import { AlturaEmCmDirective } from '@shared/altura/altura-em-cm.directive';

type Cor = 'olhos' | 'cabelo' | 'pele';

interface CampoCor {
  campo: Cor;
  rotulo: string;
}

/** Obrigatórias ficam à vista; a pele vai no bloco opcional */
const CORES: CampoCor[] = [
  { campo: 'olhos', rotulo: 'Olhos' },
  { campo: 'cabelo', rotulo: 'Cabelo' },
];
const PELE: CampoCor = { campo: 'pele', rotulo: 'Pele' };

const LISTAS = { olhos: 'coresOlhos', cabelo: 'coresCabelo', pele: 'coresPele' } as const;

const FALTA: Partial<Record<CampoAparencia, string>> = {
  altura: 'Informe a altura.',
  idade: 'Informe a idade.',
  olhos: 'Informe a cor dos olhos.',
  cabelo: 'Informe o cabelo.',
};

/**
 * Aparência e origem em "Quem é" (dumb): o valor vem de fora e cada mudança sai
 * inteira. A raça só diz a faixa, as cores e o que avisar; nada é apagado.
 */
@Component({
  selector: 'app-aparencia-campos',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    VOLTAR_FECHA,
    AlturaEmCmDirective,
    NgTemplateOutlet,
    ButtonModule,
    FieldsetModule,
    FormsModule,
    InputNumberModule,
    InputTextModule,
    MessageModule,
    SelectModule,
    ToggleSwitchModule,
    AjudaComponent,
  ],
  styles: `
    :host {
      display: block;
    }

    :host ::ng-deep .p-inputtext,
    :host ::ng-deep .p-select {
      min-height: 44px;
      font-size: 16px;
    }

    :host ::ng-deep .p-select .p-inputtext {
      min-height: 0;
    }

    :host ::ng-deep .p-fieldset-toggle-button {
      min-height: 44px;
    }

    /* Duas colunas também no celular: a mensagem quebra dentro da coluna */
    .grid > * {
      min-width: 0;
      overflow-wrap: break-word;
    }
  `,
  template: `
    <ng-template #voltar let-campo="campo">
      @if (textoDeVolta(campo); as texto) {
        <button pButton type="button" class="block mb-1" severity="secondary" [outlined]="true"
          style="min-height: 44px" (click)="voltarAoLiberado(campo)">
          {{ texto }}
        </button>
      }
    </ng-template>

    <ng-template #campoCor let-contexto="cor">
      @let cor = daCor(contexto);
      <label [for]="'aparencia-' + cor.campo" class="block font-semibold mb-2">
        {{ cor.rotulo }}{{ cor.campo === 'pele' ? '' : marca() }}
      </label>
      @if (temLista(cor.campo)) {
        <p-select
          [inputId]="'aparencia-' + cor.campo"
          placeholder="Escolha"
          appendTo="body"
          [fluid]="true"
          [showClear]="true"
          [editable]="isMestre()"
          [options]="opcoes(cor.campo)"
          [ngModel]="valor()[cor.campo]"
          (ngModelChange)="mudarTexto(cor.campo, $event, 100)"
        />
      } @else {
        <input
          pInputText
          type="text"
          class="w-full"
          maxlength="100"
          autocomplete="off"
          [id]="'aparencia-' + cor.campo"
          [ngModel]="valor()[cor.campo]"
          (ngModelChange)="mudarTexto(cor.campo, $event, 100)"
        />
      }
      @if (falta(cor.campo); as texto) {
        <p-message severity="error" variant="simple" size="small">{{ texto }}</p-message>
      }
      @if (errosServidor()[cor.campo]) {
        <p-message severity="error" variant="simple" size="small">{{ errosServidor()[cor.campo] }}</p-message>
      }
      <ng-container *ngTemplateOutlet="voltar; context: { campo: cor.campo }" />
      @if (fora()[cor.campo]) {
        <p-message severity="warn" styleClass="w-full mt-1" size="small">{{ fora()[cor.campo] }}</p-message>
      }
    </ng-template>

    <div class="flex align-items-center flex-wrap column-gap-1">
      <h3 class="text-lg font-bold my-2">Aparência e origem</h3>
      <app-ajuda chave="criacao.aparencia" />
      @if (podePreencher()) {
        <p-button
          class="ml-auto"
          [label]="sorteou() ? 'Sortear de novo' : 'Sortear pela raça'"
          severity="secondary"
          [outlined]="true"
          [style]="{ 'min-height': '44px' }"
          (onClick)="preencher()"
        />
      }
    </div>
    <p class="text-sm text-color-secondary m-0" [class.mb-2]="preenchido()" role="status">{{ preenchido() }}</p>

    @if (avisoDaTroca(); as aviso) {
      <p-message severity="warn" styleClass="w-full mb-2">{{ aviso }}</p-message>
    }

    <div class="grid">
      <div class="col-6">
        <label for="aparencia-altura" class="block font-semibold mb-2">Altura{{ marca() }}</label>
        <p-inputnumber
          inputId="aparencia-altura"
          appAlturaEmCm
          locale="pt-BR"
          suffix=" m"
          [minFractionDigits]="2"
          [maxFractionDigits]="2"
          [min]="0.01"
          [max]="20"
          [fluid]="true"
          [ngModel]="alturaEmMetros()"
          (ngModelChange)="mudarAltura($event)"
        />
        @if (faixas().altura) {
          <small class="block mt-1 text-color-secondary">{{ faixas().altura }}</small>
        }
        @if (falta('altura'); as texto) {
          <p-message severity="error" variant="simple" size="small">{{ texto }}</p-message>
        }
        @if (errosServidor().altura) {
          <p-message severity="error" variant="simple" size="small">{{ errosServidor().altura }}</p-message>
        }
        <ng-container *ngTemplateOutlet="voltar; context: { campo: 'altura' }" />
        @if (fora().altura) {
          <p-message severity="warn" styleClass="w-full mt-1" size="small">{{ fora().altura }}</p-message>
        }
      </div>

      <div class="col-6">
        <label for="aparencia-idade" class="block font-semibold mb-2">Idade{{ marca() }}</label>
        <p-inputnumber
          inputId="aparencia-idade"
          locale="pt-BR"
          suffix=" anos"
          [pt]="tecladoInteiro"
          [useGrouping]="false"
          [maxFractionDigits]="0"
          [min]="0"
          [max]="100000"
          [fluid]="true"
          [ngModel]="valor().idade"
          (ngModelChange)="mudar('idade', $event)"
        />
        @if (faixas().idade) {
          <small class="block mt-1 text-color-secondary">{{ faixas().idade }}</small>
        }
        @if (falta('idade'); as texto) {
          <p-message severity="error" variant="simple" size="small">{{ texto }}</p-message>
        }
        @if (errosServidor().idade) {
          <p-message severity="error" variant="simple" size="small">{{ errosServidor().idade }}</p-message>
        }
        <ng-container *ngTemplateOutlet="voltar; context: { campo: 'idade' }" />
        @if (fora().idade) {
          <p-message severity="warn" styleClass="w-full mt-1" size="small">{{ fora().idade }}</p-message>
        }
      </div>

      @for (cor of cores; track cor.campo) {
        <div class="col-6">
          <ng-container *ngTemplateOutlet="campoCor; context: { cor: cor }" />
        </div>
      }
      @if (!isMestre() && (temLista('olhos') || temLista('cabelo'))) {
        <small class="col-12 pt-0 text-color-secondary">Só aparecem as cores da raça. Quer outra? Peça ao Mestre.</small>
      }
    </div>

    <p-fieldset
      class="block"
      legend="Peso, pele e origem (opcional)"
      [toggleable]="true"
      [collapsed]="!opcionaisAbertos()"
      (collapsedChange)="opcionaisAbertos.set(!$event)"
    >
      <div class="grid">
        <div class="col-12 md:col-6">
          <label for="aparencia-peso" class="block font-semibold mb-2">Peso</label>
          <p-inputnumber
            inputId="aparencia-peso"
            locale="pt-BR"
            suffix=" kg"
            [useGrouping]="false"
            [maxFractionDigits]="2"
            [min]="0.01"
            [max]="999.99"
            [fluid]="true"
            [ngModel]="valor().peso"
            (ngModelChange)="mudar('peso', $event)"
          />
          @if (faixas().peso) {
            <small class="block mt-1 text-color-secondary">{{ faixas().peso }}</small>
          }
          @if (errosServidor().peso) {
            <p-message severity="error" variant="simple" size="small">{{ errosServidor().peso }}</p-message>
          }
          <ng-container *ngTemplateOutlet="voltar; context: { campo: 'peso' }" />
          @if (fora().peso) {
            <p-message severity="warn" styleClass="w-full mt-1" size="small">{{ fora().peso }}</p-message>
          }
        </div>

        <div class="col-12 md:col-6">
          <ng-container *ngTemplateOutlet="campoCor; context: { cor: pele }" />
        </div>

        <div class="col-12">
          <label for="aparencia-origem" class="block font-semibold mb-2">Origem</label>
          <input
            pInputText
            id="aparencia-origem"
            type="text"
            class="w-full"
            maxlength="200"
            autocomplete="off"
            placeholder="De onde o personagem veio"
            [ngModel]="valor().origem"
            (ngModelChange)="mudarTexto('origem', $event, 200)"
          />
        </div>
      </div>
    </p-fieldset>

    @if (temViolacao()) {
      @if (isMestre()) {
        <div class="flex align-items-center gap-2" style="min-height: 44px">
          <p-toggleswitch
            inputId="aparencia-excecao"
            class="flex-shrink-0"
            [ngModel]="valor().foraDaRacaLiberado"
            (ngModelChange)="liberar($event)"
          />
          <label for="aparencia-excecao" class="font-semibold flex-1">
            Aceitar mesmo assim (exceção do Mestre)
          </label>
        </div>
      } @else if (valor().foraDaRacaLiberado) {
        <p class="m-0 text-color-secondary">O Mestre liberou estes valores.</p>
      } @else {
        <p class="m-0 text-color-secondary">Ajuste o valor ou peça uma exceção ao Mestre.</p>
      }
    }
  `,
})
export class AparenciaCamposComponent {
  readonly valor = input.required<Aparencia>();
  readonly raca = input<Raca | null>(null);
  readonly isMestre = input(false);
  readonly mostrarErros = input(false);
  readonly isNpc = input(false);
  /** Motivo do servidor, mostrado no próprio campo */
  readonly errosServidor = input<Partial<Record<CampoAparencia, string>>>({});

  /** O valor liberado de um campo recusado */
  readonly voltarPara = input<Partial<Record<CampoAparencia, number | string>>>({});

  readonly mudou = output<Aparencia>();

  protected readonly cores = CORES;
  protected readonly pele = PELE;
  /** O p-inputnumber fixa o teclado decimal; a idade é inteira */
  protected readonly tecladoInteiro = { pcInputText: { root: { inputmode: 'numeric' } } };

  /** Uma mudança se soma à anterior mesmo antes de o pai devolver o valor */
  private readonly atual = linkedSignal(() => this.valor());

  private readonly violacoes = computed(() => violacoes(this.raca(), this.valor()));
  protected readonly temViolacao = computed(() => this.violacoes().length > 0);
  protected readonly fora = computed(
    () =>
      Object.fromEntries(this.violacoes().map((v) => [v.campo, v.mensagem])) as Partial<
        Record<CampoAparencia, string>
      >,
  );

  protected readonly faixas = computed(() => {
    const r = this.raca();
    return {
      altura: faixaEmTexto(r?.alturaMin, r?.alturaMax, 'm'),
      idade: faixaEmTexto(r?.idadeMin, r?.idadeMax, 'anos'),
      peso: faixaEmTexto(r?.pesoMin, r?.pesoMax, 'kg'),
    };
  });

  protected readonly alturaEmMetros = computed(() => {
    const cm = this.valor().altura;
    return cm == null ? null : cm / 100;
  });

  protected readonly marca = computed(() => (this.isNpc() ? '' : ' *'));

  /** O que o último sorteio pôs. Valor diferente do guardado foi mudado pela pessoa. */
  private readonly sorteado = linkedSignal<number | undefined, Partial<Aparencia>>({
    source: () => this.raca()?.id,
    computation: () => ({}),
  });
  protected readonly sorteou = computed(() => !!Object.keys(this.sorteado()).length);

  /** Há obrigatório vazio, ou posto por sorteio, que a raça sabe preencher */
  protected readonly podePreencher = computed(() => {
    const base = this.semOSorteio();
    return !!this.camposPreenchiveis(sugerirAparencia(this.raca(), base, () => 0), base).length;
  });
  /** Anúncio do que o botão fez; some quando a raça troca */
  protected readonly preenchido = linkedSignal({ source: () => this.raca()?.id, computation: () => '' });

  private camposPreenchiveis(novo: Aparencia, base: Aparencia) {
    return CAMPOS_OBRIGATORIOS.filter((c) => novo[c] !== base[c]);
  }

  /** O valor da tela sem o que o sorteio pôs e ninguém mudou */
  private semOSorteio(): Aparencia {
    const base = { ...this.atual() };
    const sorteado = this.sorteado();
    for (const campo of CAMPOS_OBRIGATORIOS) {
      if (campo in sorteado && base[campo] === sorteado[campo]) {
        Object.assign(base, { [campo]: null });
      }
    }
    return base;
  }

  protected preencher(): void {
    const base = this.semOSorteio();
    const novo = sugerirAparencia(this.raca(), base);
    const postos = this.camposPreenchiveis(novo, base);
    const campos = postos.map((c) => ROTULOS_APARENCIA[c]);
    if (!campos.length) return;
    const texto =
      campos.length > 1 ? `${campos.slice(0, -1).join(', ')} e ${campos.at(-1)}` : campos[0];
    // Antes de emitir: depois, o valor já vem preenchido e não há o que comparar
    this.preenchido.set(`Sorteado: ${texto}. Você pode mudar.`);
    this.sorteado.set(Object.fromEntries(postos.map((c) => [c, novo[c]])));
    this.emitir(novo);
  }

  /** Preenchido, fora da raça ou recusado: o bloco opcional não pode ficar escondido */
  private readonly pedeAbrir = computed(() => {
    const { peso, pele, origem } = this.valor();
    const fora = this.fora();
    const erros = this.errosServidor();
    const tem = peso != null || !!pele?.trim() || !!origem?.trim();
    const acusa = !!(fora.peso || fora.pele || erros.peso || erros.pele);
    // Muda quando se tenta concluir: reabre o que a pessoa tinha fechado
    return `${tem || acusa}|${this.mostrarErros()}|${erros.peso ?? ''}${erros.pele ?? ''}`;
  });

  /** Abre sozinho; quem fecha é a pessoa */
  protected readonly opcionaisAbertos = linkedSignal<string, boolean>({
    source: this.pedeAbrir,
    computation: (pede, antes) => pede.startsWith('true') || (antes?.value ?? false),
  });

  /** Última raça vista: a carga (nenhuma → a gravada) não conta como troca */
  private racaAnterior: number | null = null;
  private readonly trocou = signal(false);

  protected readonly avisoDaTroca = computed(() => {
    const campos = this.violacoes().map((v) => ROTULOS_APARENCIA[v.campo]);
    if (!this.trocou() || !campos.length) return null;
    return `Com ${this.raca()!.nome}, deixou de valer: ${campos.join(', ')}.`;
  });

  constructor() {
    effect(() => {
      const id = this.raca()?.id;
      if (id == null) return;
      untracked(() => {
        if (this.racaAnterior !== null && this.racaAnterior !== id) this.trocou.set(true);
        this.racaAnterior = id;
      });
    });
  }

  /** O contexto do ng-template chega sem tipo */
  protected daCor(cor: CampoCor): CampoCor {
    return cor;
  }

  protected temLista(campo: Cor): boolean {
    return !!this.raca()?.[LISTAS[campo]]?.length;
  }

  /** Só as da raça; o que já está gravado fora dela continua escolhível */
  protected opcoes(campo: Cor): string[] {
    const lista = this.raca()?.[LISTAS[campo]] ?? [];
    const atual = this.valor()[campo];
    if (!atual) return lista;
    const igual = lista.findIndex((o) => comparavel(o) === comparavel(atual));
    return igual < 0 ? [...lista, atual] : lista.map((o, i) => (i === igual ? atual : o));
  }

  protected falta(campo: Exclude<CampoAparencia, 'peso'>): string | null {
    const v = this.valor()[campo];
    const vazio = v == null || (typeof v === 'string' && !v.trim());
    return this.mostrarErros() && !this.isNpc() && vazio ? (FALTA[campo] ?? null) : null;
  }

  protected mudarAltura(metros: number | null): void {
    this.mudar('altura', metros == null ? null : Math.round(metros * 100));
  }

  protected mudarTexto(campo: Cor | 'origem', texto: string | null, limite: number): void {
    this.mudar(campo, texto ? texto.slice(0, limite) : null);
  }

  protected mudar<K extends keyof Aparencia>(campo: K, novo: Aparencia[K]): void {
    const atual = this.atual();
    if (atual[campo] === novo) return;
    // Como no servidor: quem não é Mestre muda o que a raça limita e a exceção cai
    const cai = campo !== 'origem' && !this.isMestre();
    this.emitir({
      ...atual,
      [campo]: novo,
      foraDaRacaLiberado: cai ? false : atual.foraDaRacaLiberado,
    });
  }

  private emitir(novo: Aparencia): void {
    this.atual.set(novo);
    this.mudou.emit(novo);
  }

  protected textoDeVolta(campo: CampoAparencia): string {
    const valor = this.voltarPara()[campo];
    if (valor == null) return '';
    const unidade = campo === 'altura' ? 'm' : campo === 'peso' ? 'kg' : null;
    return `Voltar para ${unidade ? escrever(Number(valor), unidade) : valor}`;
  }

  /** É o que o Mestre liberou: a liberação volta junto */
  protected voltarAoLiberado(campo: CampoAparencia): void {
    this.emitir({ ...this.atual(), [campo]: this.voltarPara()[campo], foraDaRacaLiberado: true });
  }

  protected liberar(sim: boolean): void {
    this.emitir({ ...this.atual(), foraDaRacaLiberado: sim });
  }
}
