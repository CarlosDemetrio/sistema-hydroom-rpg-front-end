import { ChangeDetectionStrategy, Component, computed, effect, input, model, output, signal, untracked } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { InputNumberModule } from 'primeng/inputnumber';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';

import { AptidaoRequisito } from '@core/models/aptidao-config.model';
import { TipoPreRequisito } from '@core/models/vantagem-config.model';
import { AjudaComponent } from '@shared/ajuda/ajuda.component';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';
import {
  AlvosDoJogo, CAMPOS_DO_ALVO, alvoExcluido, fraseDosRequisitos, gruposDe, nomeDoRequisito, temAlvo,
} from './requisitos';

type Opcao = { id: number; nome: string };

const TIPOS: { valor: TipoPreRequisito; rotulo: string; alvo?: string; falta?: string }[] = [
  { valor: 'VANTAGEM', rotulo: 'Vantagem', alvo: 'Vantagem', falta: 'Escolha a vantagem.' },
  { valor: 'ATRIBUTO', rotulo: 'Atributo', alvo: 'Atributo', falta: 'Escolha o atributo.' },
  { valor: 'APTIDAO', rotulo: 'Aptidão', alvo: 'Aptidão', falta: 'Escolha a aptidão.' },
  { valor: 'NIVEL', rotulo: 'Nível do personagem' },
  { valor: 'RACA', rotulo: 'Raça', alvo: 'Raça', falta: 'Escolha a raça.' },
  { valor: 'CLASSE', rotulo: 'Classe', alvo: 'Classe', falta: 'Escolha a classe.' },
  { valor: 'RENASCIMENTO', rotulo: 'Renascimento' },
  { valor: 'ASCENSAO', rotulo: 'Ascensão' },
];

const contaVidas = (tipo: TipoPreRequisito | null) => tipo === 'RENASCIMENTO' || tipo === 'ASCENSAO';

let proximoId = 0;

/** Monta a exigência de uma aptidão em frases. Sem serviço: as listas vêm de quem hospeda. */
@Component({
  selector: 'app-editor-requisitos',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [VOLTAR_FECHA, NgTemplateOutlet, FormsModule, AjudaComponent, ButtonModule, InputNumberModule, MessageModule, SelectModule],
  styles: `
    :host { display: block; }
    .opcao { min-height: 44px; }
    .nome { min-width: 0; overflow-wrap: anywhere; }
    .bloco { border-top: 1px solid var(--p-content-border-color); padding-top: 0.5rem; }
  `,
  template: `
    <div class="flex flex-column gap-2">
      <div class="flex align-items-center gap-1">
        <span class="font-semibold">O que exige</span>
        <app-ajuda chave="config.aptidao.requisitos" />
      </div>
      <p class="m-0 nome" aria-live="polite">{{ frase() }}</p>

      @if (falhou()) {
        <p-message severity="warn" styleClass="w-full">Não carregou</p-message>
        <p-button label="Tentar novamente" [text]="true" [style]="{ minHeight: '44px' }" (onClick)="tentarNovamente.emit()" />
      }

      @for (grupo of grupos(); track grupo.numero; let primeiro = $first) {
        <div class="bloco flex flex-column gap-1">
          @if (!primeiro) {
            <span class="text-color-secondary">e também</span>
          }
          @for (o of grupo.opcoes; track $index; let inicio = $first) {
            <div class="opcao flex align-items-center justify-content-between gap-2">
              <span class="nome">
                {{ inicio ? '' : 'ou ' }}{{ o.nome }}
                @if (o.excluido) {
                  <small class="block erro-campo">Remova ou troque para salvar.</small>
                }
              </span>
              <p-button label="Remover" severity="secondary" [text]="true" [style]="{ minHeight: '44px' }"
                [ariaLabel]="'Remover ' + o.nome" (onClick)="remover(o.requisito)" />
            </div>
          }
          @if (aberto() === grupo.numero) {
            <ng-container [ngTemplateOutlet]="campos" />
          } @else if (podeMontar()) {
            <p-button label="Aceitar outra opção" icon="pi pi-plus" [text]="true" class="align-self-start"
              [style]="{ minHeight: '44px' }" (onClick)="abrir(grupo.numero)" />
          }
        </div>
      }

      <div class="bloco">
        @if (aberto() === null) {
          <ng-container [ngTemplateOutlet]="campos" />
        } @else if (podeMontar()) {
          <p-button label="Adicionar exigência" icon="pi pi-plus" [outlined]="true"
            [style]="{ minHeight: '44px' }" (onClick)="abrir(null)" />
        }
      </div>
    </div>

    <ng-template #campos>
      <div class="flex flex-column gap-3 py-2" (keydown.enter)="aoTeclarEnter($event)">
        <div class="flex flex-column gap-1">
          <label [for]="id + '-tipo'" class="font-semibold">O que exigir</label>
          <p-select [inputId]="id + '-tipo'" [options]="tipos()" optionLabel="rotulo" optionValue="valor"
            placeholder="O quê?" appendTo="body" styleClass="w-full"
            [ngModel]="tipo()" (ngModelChange)="trocarTipo($event)" />
        </div>
        @if (escolhido(); as t) {
          @if (t.alvo) {
            <div class="flex flex-column gap-1">
              <label [for]="id + '-alvo'" class="font-semibold">{{ t.alvo }}</label>
              <p-select [inputId]="id + '-alvo'" [options]="opcoes()" optionLabel="nome" optionValue="id"
                placeholder="Selecione..." emptyMessage="Nada para escolher" appendTo="body" styleClass="w-full"
                [filter]="opcoes().length > 8" [ngModel]="alvoId()" (ngModelChange)="alvoId.set($event)" />
            </div>
          }
          @if (t.valor !== 'RACA' && t.valor !== 'CLASSE') {
            <div class="flex flex-column gap-1">
              <label [for]="id + '-valor'" class="font-semibold">{{ rotuloDoValor() }}</label>
              <p-inputnumber [inputId]="id + '-valor'" [showButtons]="true" buttonLayout="horizontal"
                incrementButtonIcon="pi pi-plus" decrementButtonIcon="pi pi-minus" [min]="1"
                [max]="maximoDoValor()" styleClass="w-full" inputStyleClass="w-full text-center"
                [ngModel]="valor()" (ngModelChange)="valor.set($event)" (onInput)="valor.set($any($event.value))" />
            </div>
          }
        }
        @if (motivo(); as texto) {
          <small class="text-color-secondary">{{ texto }}</small>
        }
        <div class="flex flex-wrap gap-2">
          <p-button label="Adicionar" [disabled]="!!motivo()" [style]="{ minHeight: '44px' }" (onClick)="adicionar()" />
          <p-button label="Cancelar" severity="secondary" [outlined]="true" [style]="{ minHeight: '44px' }" (onClick)="fechar()" />
        </div>
      </div>
    </ng-template>
  `,
})
export class EditorRequisitosComponent {
  requisitos = model<AptidaoRequisito[]>([]);
  atributos = input<Opcao[]>([]);
  /** Sem a própria aptidão */
  aptidoes = input<Opcao[]>([]);
  vantagens = input<Opcao[]>([]);
  racas = input<Opcao[]>([]);
  classes = input<Opcao[]>([]);
  nivelMaximo = input(999);
  /** A parte desligada não se oferece; o que já existe continua à vista */
  comRenascimento = input(true);
  carregado = input(false);
  falhou = input(false);

  pendente = output<boolean>();
  tentarNovamente = output<void>();

  protected readonly id = `editor-requisitos-${proximoId++}`;
  protected readonly tipos = computed(() => TIPOS.filter((t) => this.comRenascimento() || !contaVidas(t.valor)));
  /** undefined: campos fechados; null: exigência nova; número: outra opção dela */
  protected readonly aberto = signal<number | null | undefined>(undefined);
  protected readonly tipo = signal<TipoPreRequisito | null>(null);
  protected readonly alvoId = signal<number | null>(null);
  protected readonly valor = signal<number | null>(1);

  protected readonly escolhido = computed(() => TIPOS.find((t) => t.valor === this.tipo()));
  protected readonly podeMontar = computed(() => this.carregado() && !this.falhou());

  private readonly alvos = computed<AlvosDoJogo | null>(() =>
    this.carregado()
      ? {
          vantagens: this.vantagens(), atributos: this.atributos(), aptidoes: this.aptidoes(),
          racas: this.racas(), classes: this.classes(),
        }
      : null,
  );

  protected readonly frase = computed(() => fraseDosRequisitos(this.requisitos()));

  protected readonly grupos = computed(() =>
    gruposDe(this.requisitos()).map((requisitos) => ({
      numero: requisitos[0].grupo,
      opcoes: requisitos.map((requisito) => {
        const excluido = alvoExcluido(requisito, this.alvos());
        return { requisito, excluido, nome: excluido ? '(excluído)' : nomeDoRequisito(requisito) };
      }),
    })),
  );

  /** Sem o que a mesma exigência já usa */
  protected readonly opcoes = computed<Opcao[]>(() => {
    const tipo = this.tipo();
    const alvos = this.alvos();
    if (!tipo || !temAlvo(tipo) || !alvos) return [];
    const [campoId] = CAMPOS_DO_ALVO[tipo];
    const usados = new Set(
      this.requisitos().filter((r) => r.grupo === this.aberto() && r.tipo === tipo).map((r) => r[campoId]),
    );
    const lista = { VANTAGEM: alvos.vantagens, ATRIBUTO: alvos.atributos, APTIDAO: alvos.aptidoes, RACA: alvos.racas, CLASSE: alvos.classes }[tipo];
    return lista.filter((o) => !usados.has(o.id));
  });

  protected readonly rotuloDoValor = computed(() => {
    if (this.tipo() === 'VANTAGEM') return 'Nível mínimo dela';
    if (this.tipo() === 'RENASCIMENTO') return 'Quantos';
    if (this.tipo() === 'ASCENSAO') return 'Quantas';
    return this.tipo() === 'NIVEL' ? 'Nível mínimo do personagem' : 'Valor mínimo';
  });

  protected readonly maximoDoValor = computed(() => {
    if (contaVidas(this.tipo())) return 20;
    return this.tipo() === 'NIVEL' ? this.nivelMaximo() : 999;
  });

  /** Por que "Adicionar" está desligado */
  protected readonly motivo = computed(() => {
    const t = this.escolhido();
    if (!t) return 'Escolha o que exigir.';
    if (t.alvo && this.alvoId() === null) return t.falta!;
    if (t.valor !== 'RACA' && t.valor !== 'CLASSE' && !this.valor()) return 'Informe o valor.';
    if (contaVidas(t.valor) && this.valor()! > 20) return 'No máximo 20.';
    return '';
  });

  constructor() {
    effect(() => {
      const comecada = this.aberto() !== undefined && this.tipo() !== null;
      untracked(() => this.pendente.emit(comecada));
    });
  }

  protected abrir(grupo: number | null): void {
    this.trocarTipo(null);
    this.aberto.set(grupo);
  }

  protected fechar(): void {
    this.trocarTipo(null);
    this.aberto.set(undefined);
  }

  protected trocarTipo(tipo: TipoPreRequisito | null): void {
    this.tipo.set(tipo);
    this.alvoId.set(null);
    this.valor.set(1);
  }

  protected adicionar(): void {
    const tipo = this.tipo();
    const aberto = this.aberto();
    if (!tipo || aberto === undefined || this.motivo()) return;
    const grupo = aberto ?? Math.max(0, ...this.requisitos().map((r) => r.grupo)) + 1;
    const novo: AptidaoRequisito = { grupo, tipo };
    if (temAlvo(tipo)) {
      const [campoId, campoNome] = CAMPOS_DO_ALVO[tipo];
      Object.assign(novo, { [campoId]: this.alvoId(), [campoNome]: this.opcoes().find((o) => o.id === this.alvoId())?.nome });
    }
    if (tipo === 'VANTAGEM') novo.nivelMinimo = this.valor()!;
    else if (tipo !== 'RACA' && tipo !== 'CLASSE') novo.valorMinimo = this.valor();
    this.requisitos.set([...this.requisitos(), novo]);
    this.fechar();
  }

  protected remover(requisito: AptidaoRequisito): void {
    this.requisitos.set(this.requisitos().filter((r) => r !== requisito));
    // Tirada a última opção, a exigência sai: os campos abertos nela não têm mais onde pôr
    const aberto = this.aberto();
    if (typeof aberto === 'number' && !this.requisitos().some((r) => r.grupo === aberto)) this.fechar();
  }

  /** Enter nos campos adiciona; sem isto, salvaria a aptidão */
  protected aoTeclarEnter(evento: Event): void {
    if ((evento.target as HTMLElement).tagName !== 'INPUT') return;
    evento.preventDefault();
    evento.stopPropagation();
    this.adicionar();
  }
}
