import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ConfirmationService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { MessageModule } from 'primeng/message';
import { RadioButtonModule } from 'primeng/radiobutton';
import { ToggleSwitchModule } from 'primeng/toggleswitch';
import { GrupoDoKit, ItemDoKit, KitInicial, OrigemKit } from '@core/models/kit-inicial.model';
import { daParaEquipar } from '@core/models/ficha-item.model';
import { itensParaEquipar, textoDoDinheiro } from '../../kit-inicial';
import { avisoDaCarga } from '@shared/components/carga/carga';
import { AjudaComponent } from '@shared/ajuda/ajuda.component';
import { FichaPreview } from '@core/models/ficha.model';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { ParcelasComponent } from '@shared/components/parcelas/parcelas.component';
import { DetalheGavetaComponent } from '@shared/components/detalhe/detalhe-gaveta.component';
import { GAVETA } from '@shared/gaveta/gaveta';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';
import { bonusDoPasso, contaDoBonus } from '../painel-bonus/bonus-do-passo';
import { PainelBonusComponent } from '../painel-bonus/painel-bonus.component';
import { Vital } from '@shared/components/barra-saldo/barra-saldo.component';
import { CATEGORIA_LABELS, CategoriaItem } from '@core/models/tipo-item-config.model';
import { Carga } from '@core/models/carga.model';
import { IconeItemComponent } from '@shared/components/icone-item/icone-item.component';
import { AvisoCargaComponent } from '@shared/components/carga/aviso-carga.component';

export interface EscolhaNoKit {
  origem: OrigemKit;
  grupo: number;
  equipamentoId: number;
}

const PESO = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 });
/** Acima disso o texto é cortado em duas linhas */
const TEXTO_CURTO = 90;

/** Passo "Equipamentos" da criação (dumb): o que a classe e a raça dão e o que se escolhe */
@Component({
  selector: 'app-step-equipamentos',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    VOLTAR_FECHA,
    AvisoCargaComponent,
    IconeItemComponent,
    ...GAVETA,
    DetalheGavetaComponent,
    PainelBonusComponent,
    ParcelasComponent,
    NgTemplateOutlet,
    FormsModule,
    ButtonModule,
    ConfirmDialogModule,
    MessageModule,
    RadioButtonModule,
    ToggleSwitchModule,
    AjudaComponent,
  ],
  providers: [ConfirmationService],
  styles: `
    .cortado {
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
      overflow: hidden;
    }

    .abrir-detalhe {
      min-height: 44px;
      padding: 0;
      border: 0;
      background: none;
      color: inherit;
      font: inherit;
      text-align: left;
      cursor: pointer;
    }

    .abrir-detalhe:focus-visible {
      outline: 2px solid var(--p-primary-color);
      outline-offset: 2px;
    }

    .raridade {
      display: inline-block;
      width: 12px;
      height: 12px;
      border: 1px solid var(--surface-border);
    }

    .linha {
      min-height: 44px;
    }

    :host {
      display: block;
    }

    .corpo {
      display: grid;
      gap: 14px;
      align-items: start;
    }

    .corpo > * {
      min-width: 0;
    }

    @media (min-width: 1200px) {
      .corpo.com-painel {
        grid-template-columns: minmax(0, 1fr) 448px;
      }
    }

    /* Os números ficam à vista enquanto a lista rola, como no passo de atributos */
    .topo {
      position: sticky;
      top: 0;
      z-index: 2;
      padding: 8px 12px;
      background: var(--p-content-background);
      border-bottom: 1px solid var(--p-content-border-color);
    }

    /* Alinha com o nome: a largura do botão de opção mais o vão */
    .recuo {
      padding-left: calc(var(--p-radiobutton-width, 20px) + 1rem);
    }
  `,
  template: `
    <div class="flex align-items-center gap-1">
      <h2 class="text-2xl font-semibold my-2">Equipamentos</h2>
      <app-ajuda chave="criacao.equipamentos" />
    </div>

    @if (dinheiro(); as texto) {
      <p class="mt-0">{{ texto }}</p>
    }

    @if (kit().pulado) {
      <p>Este NPC começa sem equipamento.</p>
      <p-button
        label="Voltar a escolher"
        severity="secondary"
        [outlined]="true"
        [style]="{ minHeight: '44px' }"
        (onClick)="pular.emit(false)"
      />
    } @else {
      @if (vitais().length || (tela.celular() && bonus().length)) {
        <div class="mb-3" [class.topo]="tela.celular()">
          <p class="m-0 text-color-secondary" role="status">
            @for (vital of vitais(); track vital.nome; let ultimo = $last) {
              {{ vital.nome }} <strong class="text-color">{{ vital.depois }}</strong>{{ ultimo ? '' : ' · ' }}
            }
          </p>
          @if (tela.celular() && bonus().length) {
            <app-painel-bonus
              [faixa]="true"
              [linhas]="bonus()"
              [mudaram]="mudaram()"
              (abrir)="contaAberta.set($event)"
            />
          }
        </div>
      }

      <app-aviso-carga class="block mb-3" [carga]="carga()" [comLinha]="true" />
      @if (pesada()) {
        <p class="text-sm text-color-secondary mt-0 mb-3">Você pode tirar itens na Mochila depois de finalizar.</p>
      }

      <div class="corpo" [class.com-painel]="!tela.celular() && bonus().length">
      <div>
      @if (paraEquipar() >= 2) {
        <p-button
          class="block mb-3"
          [label]="'Equipar tudo o que dá (' + paraEquipar() + ')'"
          severity="secondary"
          [outlined]="true"
          [style]="{ minHeight: '44px' }"
          (onClick)="equiparTudo.emit()"
        />
      }
      @for (origem of origens(); track origem.origem) {
        <section class="mb-4">
          <h3 class="text-xl font-semibold mt-0 mb-2">
            Vem com a {{ origem.origem === 'RACA' ? 'raça' : 'classe' }} {{ origem.nome }}
          </h3>
          <ul class="list-none p-0 m-0">
            @for (item of origem.itens; track item.equipamentoId) {
              <li class="py-2 border-bottom-1 surface-border">
                <div class="linha flex flex-column justify-content-center">
                  <ng-container [ngTemplateOutlet]="resumo" [ngTemplateOutletContext]="{ $implicit: item, nomeAbre: true }" />
                </div>
                <ng-container [ngTemplateOutlet]="detalhes" [ngTemplateOutletContext]="{ $implicit: item }" />
              </li>
            }
          </ul>
        </section>
      }

      @for (grupo of kit().grupos; track grupo.origem + grupo.grupo) {
        <section class="mb-4" role="radiogroup" [attr.aria-label]="tituloDoGrupo(grupo)"
          [attr.data-grupo-pendente]="grupo.escolhidoId === null ? '' : null">
          <h3 class="text-xl font-semibold mt-0 mb-1">{{ tituloDoGrupo(grupo) }}</h3>
          <p class="text-sm text-color-secondary mt-0 mb-2">Grupo {{ grupo.grupo }} de {{ grupo.origemNome }}</p>
          <ul class="list-none p-0 m-0">
            @for (item of grupo.opcoes; track item.equipamentoId) {
              <li class="py-2 border-bottom-1 surface-border">
                <div class="flex align-items-center gap-2">
                <label class="linha flex flex-1 min-w-0 align-items-center gap-3 cursor-pointer" [for]="id(item)">
                  <p-radiobutton
                    [name]="'kit-' + grupo.origem + grupo.grupo"
                    [inputId]="id(item)"
                    [value]="item.equipamentoId"
                    [ngModel]="grupo.escolhidoId"
                    (onClick)="escolherOpcao(grupo, item)"
                  />
                  <span class="flex-1 min-w-0">
                    <ng-container [ngTemplateOutlet]="resumo" [ngTemplateOutletContext]="{ $implicit: item }" />
                  </span>
                </label>
                <!-- Aqui tocar no nome escolhe -->
                <p-button label="Detalhes" severity="secondary" [text]="true" [style]="{ minHeight: '44px' }"
                  [ariaLabel]="'Detalhes de ' + item.nome" (onClick)="verItem(item)" />
                </div>
                <div class="recuo">
                  <ng-container [ngTemplateOutlet]="detalhes" [ngTemplateOutletContext]="{ $implicit: item }" />
                </div>
              </li>
            }
          </ul>
        </section>
      }

      @if (kit().podePular) {
        <p-button
          label="Pular equipamentos"
          severity="secondary"
          [outlined]="true"
          [style]="{ minHeight: '44px' }"
          (onClick)="confirmarPulo()"
        />
      }
      </div>

      @if (!tela.celular() && bonus().length) {
        <app-painel-bonus
          [linhas]="bonus()"
          [colunas]="colunas()"
          [destaque]="destaque()"
          (abrir)="contaAberta.set($event)"
        />
      }
      </div>
    }

    <p-drawer
      [position]="tela.celular() ? 'bottom' : 'right'"
      [header]="conta()?.nome ?? ''"
      ariaCloseLabel="Fechar"
      appendTo="body"
      [style]="tela.celular() ? { height: 'auto', maxHeight: '85dvh' } : { width: '448px' }"
      [visible]="!!conta()"
      (visibleChange)="$event || contaAberta.set(null)"
    >
      @if (conta(); as c) {
        <app-parcelas [parcelas]="c.parcelas" [total]="c.total" />
      }
    </p-drawer>

    <ng-template #resumo let-item let-nomeAbre="nomeAbre">
      <span class="flex align-items-center gap-2 font-semibold">
        <app-icone-item [imagem]="item.imagem" [icone]="item.icone" [categoria]="item.categoria" />
        @if (nomeAbre) {
          <button type="button" class="abrir-detalhe flex align-items-center gap-2 min-w-0"
            [attr.aria-label]="'Detalhes de ' + titulo(item)" (click)="verItem(item)">
            <span class="min-w-0" style="overflow-wrap: anywhere">{{ titulo(item) }}</span>
            <i class="pi pi-angle-right text-sm" aria-hidden="true"></i>
          </button>
        } @else {
          <span class="min-w-0" style="overflow-wrap: anywhere">{{ titulo(item) }}</span>
        }
      </span>
      <span class="flex flex-wrap align-items-center column-gap-3 text-sm text-color-secondary">
        @if (item.raridadeNome) {
          <span class="flex align-items-center gap-2">
            <i class="raridade" [style.background]="item.raridadeCor" aria-hidden="true"></i>
            {{ item.raridadeNome }}
          </span>
        }
        @if (item.peso !== null) {
          <span>{{ peso(item.peso) }} kg</span>
        }
      </span>
      @for (efeito of item.efeitos; track $index) {
        <strong class="block">{{ efeito }}</strong>
      }
    </ng-template>

    <ng-template #detalhes let-item>
      @if (texto(item); as t) {
        <p class="text-sm text-color-secondary m-0" [class.cortado]="longo(t) && !aberto(item)">{{ t }}</p>
        @if (longo(t)) {
          <p-button
            [label]="aberto(item) ? 'Ler menos' : 'Ler tudo'"
            [ariaLabel]="(aberto(item) ? 'Ler menos sobre ' : 'Ler tudo sobre ') + item.nome"
            [text]="true"
            [style]="{ minHeight: '44px' }"
            (onClick)="alternar(item)"
          />
        }
      }
      @if (item.fichaItemId !== null) {
        @if (item.equipavel && daParaEquipar(item)) {
          <div class="linha flex align-items-center gap-3">
            <p-toggleswitch
              [inputId]="id(item) + '-equipado'"
              [ngModel]="item.equipado"
              [disabled]="!item.podeEquipar"
              (ngModelChange)="equipar.emit({ item, equipado: $event })"
            />
            <label class="linha flex align-items-center" [for]="id(item) + '-equipado'">Equipar</label>
            <span class="text-sm text-color-secondary">{{ item.equipado ? 'Equipado' : 'Na mochila' }}</span>
          </div>
          @if (!item.podeEquipar) {
            @for (motivo of item.motivos; track $index) {
              @if (nivelDoMotivo(motivo); as nivel) {
                <p class="text-sm text-color-secondary m-0">Fica na mochila. Dá para equipar no nível {{ nivel }}.</p>
              } @else {
                <p class="text-sm m-0" style="color: var(--app-perda)">{{ motivo }}</p>
              }
            }
          }
        } @else {
          <p class="text-sm text-color-secondary m-0">Fica na mochila</p>
        }
      }
    </ng-template>

    <app-detalhe-gaveta [sobreposta]="true" [jogador]="jogador()" [jogoId]="jogoId()" tipo="item" [linhas]="itens()" [itens]="itens()"
      [indice]="itemVisto()" (indiceMudou)="itemVisto.set($event)" (fechou)="itemVisto.set(null)" />

    <p-confirmdialog key="kit" />
  `,
})
export class StepEquipamentosComponent {
  readonly kit = input.required<KitInicial>();
  readonly carga = input<Carga | null>(null);
  readonly jogoId = input<number | null>(null);
  readonly jogador = input(false);
  protected readonly dinheiro = computed(() => textoDoDinheiro(this.kit()));
  readonly vitais = input<Vital[]>([]);
  /** A ficha calculada: dela saem os bônus */
  readonly calculo = input<FichaPreview | null>(null);
  readonly formulas = input<Record<number, string | null>>({});

  readonly escolher = output<EscolhaNoKit>();
  readonly equipar = output<{ item: ItemDoKit; equipado: boolean }>();
  readonly pular = output<boolean>();
  readonly equiparTudo = output<void>();
  /** A mesma regra da mochila da ficha */
  protected readonly daParaEquipar = daParaEquipar;
  protected readonly paraEquipar = computed(() => itensParaEquipar(this.kit()).length);
  protected readonly pesada = computed(() => {
    const carga = this.carga();
    return !!carga && !!avisoDaCarga(carga);
  });

  protected readonly tela = inject(TelaCelular);
  private readonly confirmacao = inject(ConfirmationService);

  protected tituloDoGrupo(grupo: KitInicial['grupos'][number]): string {
    const categorias = new Set(grupo.opcoes.map((o) => o.categoria));
    const tipo = categorias.size === 1 ? CATEGORIA_LABELS[grupo.opcoes[0].categoria as CategoriaItem] : undefined;
    return `Escolha 1 · ${tipo ?? 'Item'} · ${grupo.origemNome}`;
  }

  protected nivelDoMotivo(motivo: string): string | undefined {
    return /^Precisa do nível (\d+)/.exec(motivo)?.[1];
  }
  private readonly doPasso = bonusDoPasso(this.calculo);
  protected readonly bonus = this.doPasso.linhas;
  protected readonly colunas = this.doPasso.colunas;
  protected readonly mudaram = this.doPasso.mudaram;
  protected readonly destaque = this.doPasso.destaque;
  protected readonly contaAberta = signal<number | null>(null);
  protected readonly conta = computed(() => {
    const id = this.contaAberta();
    return id === null ? null : contaDoBonus(this.calculo(), this.formulas(), id);
  });
  private readonly abertos = signal<ReadonlySet<string>>(new Set());

  /** Uma vez cada, na ordem da tela; o resto do item o detalhe lê do servidor */
  protected readonly itens = computed(() => {
    const doKit = [...this.origens().flatMap((o) => o.itens), ...this.kit().grupos.flatMap((g) => g.opcoes)];
    return [...new Map(doKit.map((i) => [i.itemConfigId, {
      id: i.itemConfigId, nome: i.nome, descricao: i.descricao, propriedades: i.propriedades, peso: i.peso,
      categoria: i.categoria, raridadeNome: i.raridadeNome, raridadeCor: i.raridadeCor, icone: i.icone, imagem: i.imagem,
    }])).values()];
  });
  protected readonly itemVisto = signal<number | null>(null);
  protected verItem(item: ItemDoKit): void {
    this.itemVisto.set(this.itens().findIndex((i) => i.id === item.itemConfigId));
  }

  /** Os fixos, um bloco por classe ou raça */
  protected origens() {
    const fixos = this.kit().fixos;
    return [...new Set(fixos.map((i) => i.origem))].map((origem) => {
      const itens = fixos.filter((i) => i.origem === origem);
      return { origem, nome: itens[0].origemNome, itens };
    });
  }

  protected id(item: ItemDoKit): string {
    return `kit-${item.origem}-${item.equipamentoId}`;
  }

  protected titulo(item: ItemDoKit): string {
    return item.quantidade > 1 ? `${item.nome} ×${item.quantidade}` : item.nome;
  }

  protected peso(peso: number): string {
    return PESO.format(peso);
  }

  protected texto(item: ItemDoKit): string {
    return [item.descricao, item.propriedades].filter(Boolean).join(' · ');
  }

  protected longo(texto: string): boolean {
    return texto.length > TEXTO_CURTO;
  }

  protected aberto(item: ItemDoKit): boolean {
    return this.abertos().has(this.id(item));
  }

  protected alternar(item: ItemDoKit): void {
    const novo = new Set(this.abertos());
    if (!novo.delete(this.id(item))) novo.add(this.id(item));
    this.abertos.set(novo);
  }

  protected escolherOpcao(grupo: GrupoDoKit, item: ItemDoKit): void {
    if (grupo.escolhidoId === item.equipamentoId) return;
    this.escolher.emit({ origem: grupo.origem, grupo: grupo.grupo, equipamentoId: item.equipamentoId });
  }

  protected confirmarPulo(): void {
    this.confirmacao.confirm({
      key: 'kit',
      header: 'Pular equipamentos',
      message: 'O NPC começa sem nenhum item do kit.',
      acceptLabel: 'Pular',
      rejectLabel: 'Agora não',
      rejectButtonStyleClass: 'p-button-secondary p-button-outlined',
      accept: () => this.pular.emit(true),
    });
  }
}
