import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ContentChild,
  inject,
  input,
  output,
  signal,
  TemplateRef,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AccordionModule } from 'primeng/accordion';
import { BadgeModule } from 'primeng/badge';
import { ButtonModule } from 'primeng/button';
import { IconFieldModule } from 'primeng/iconfield';
import { InputIconModule } from 'primeng/inputicon';
import { InputNumber, InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { ToggleSwitchModule } from 'primeng/toggleswitch';

import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';

export interface ItemDistribuivel {
  id: number;
  nome: string;
  sigla?: string;
  grupo?: string;
  /** Pontos que a pessoa distribui */
  valor: number;
  minimo: number;
  /** O mínimo é o que está gravado, e não se tira ponto para pôr em outro */
  soSobe?: boolean;
  /** Pontos já presos no item (nível): contam no teto, não são editáveis */
  fixo: number;
  detalhe?: string;
  /** Máximo de `valor` neste item (exigência não cumprida) */
  teto?: number;
  /** Ditos embaixo do item, em linha inteira */
  avisos?: string[];
}

export interface MudancaPontos {
  id: number;
  valor: number;
}

interface Grupo {
  nome: string;
  itens: ItemDistribuivel[];
  usados: number;
}

export const semAcento = (texto: string) =>
  texto.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

let proximoId = 0;

/**
 * Distribui pontos entre itens (atributos, aptidões). Sem serviço e sem estado
 * dos valores: emite `mudou` com todos os itens e o pai devolve `itens` e `restantes`.
 */
@Component({
  selector: 'app-distribuidor-pontos',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    NgTemplateOutlet,
    FormsModule,
    AccordionModule,
    BadgeModule,
    ButtonModule,
    IconFieldModule,
    InputIconModule,
    InputNumberModule,
    InputTextModule,
    ToggleSwitchModule,
  ],
  styles: `
    :host {
      display: block;
    }

    .linha {
      min-height: 56px;
      border-bottom: 1px solid var(--p-content-border-color);
    }

    .nome {
      line-height: 1.25;
      overflow-wrap: anywhere;
    }
  `,
  template: `
    @if (temBusca()) {
      <div class="flex flex-wrap align-items-center gap-3 mb-2">
        <p-iconfield class="flex-1">
          <p-inputicon styleClass="pi pi-search" />
          <input
            pInputText
            class="w-full"
            style="min-height: 44px"
            type="text"
            aria-label="Buscar pelo nome"
            placeholder="Buscar pelo nome"
            [value]="busca()"
            (input)="busca.set($any($event.target).value)"
          />
        </p-iconfield>
        @if (temGrupos()) {
          <div class="flex align-items-center gap-2" style="min-height: 44px">
            <p-toggleswitch
              [inputId]="idBase + '-so-com-pontos'"
              [ngModel]="soComPontos()"
              (ngModelChange)="soComPontos.set($event)"
            />
            <label class="flex align-items-center" style="min-height: 44px" [for]="idBase + '-so-com-pontos'">Só com pontos</label>
          </div>
        }
      </div>
    }

    <!-- No celular estas ações ficam só no "Mais" da barra de quem hospeda -->
    @if (!tela.celular()) {
      <div class="flex flex-wrap gap-2">
        <p-button
          label="Dividir o que sobra por igual"
          [style]="{ minHeight: '44px' }"
          icon="pi pi-share-alt"
          severity="secondary"
          [outlined]="true"
          [disabled]="!!motivoSemDividir()"
          (onClick)="dividir()"
        />
        <p-button
          label="Zerar"
          [style]="{ minHeight: '44px' }"
          icon="pi pi-refresh"
          severity="secondary"
          [text]="true"
          [disabled]="!temAlgoParaZerar()"
          (onClick)="zerar()"
        />
        @if (antesDeZerar()) {
          <p-button label="Desfazer" [style]="{ minHeight: '44px' }" icon="pi pi-undo" severity="secondary" [outlined]="true" (onClick)="desfazer()" />
        }
      </div>
      <small class="block text-color-secondary mb-2">
        @if (motivoSemDividir(); as motivo) {
          <span class="mr-2">{{ motivo }}</span>
        }
        @if (!temAlgoParaZerar() && !linha) {
          <span>Nada para zerar.</span>
        }
      </small>
    }

    @if (semPontos(); as motivo) {
      <p class="text-sm text-color-secondary mt-0 mb-2" [id]="idBase + '-sem-pontos'">{{ motivo }}</p>
    }

    @if (visiveis().length === 0) {
      <div class="text-center py-4">
        <p class="mt-0 mb-2 text-color-secondary">
          {{ busca() ? 'Nenhum resultado com esse nome.' : 'Nenhum item com pontos.' }}
        </p>
        @if (busca()) {
          <p-button label="Limpar busca" [text]="true" (onClick)="busca.set('')" />
        }
      </div>
    } @else if (temGrupos()) {
      <p-accordion [multiple]="true" [value]="abertos()" (valueChange)="aoAbrir($event)">
        @for (grupo of grupos(); track grupo.nome) {
          <p-accordion-panel [value]="grupo.nome">
            <p-accordion-header>
              <span class="flex flex-1 align-items-center justify-content-between gap-2 mr-2">
                <span class="nome">{{ grupo.nome }} ({{ grupo.itens.length }})</span>
                <p-badge
                  [value]="'' + grupo.usados"
                  [severity]="grupo.usados ? 'info' : 'secondary'"
                  aria-hidden="true"
                />
                <span class="p-hidden-accessible">{{ grupo.usados }} pontos usados em {{ grupo.nome }}</span>
              </span>
            </p-accordion-header>
            <p-accordion-content>
              <ng-container
                [ngTemplateOutlet]="lista"
                [ngTemplateOutletContext]="{ $implicit: grupo.itens }"
              />
            </p-accordion-content>
          </p-accordion-panel>
        }
      </p-accordion>
    } @else {
      <ng-container [ngTemplateOutlet]="lista" [ngTemplateOutletContext]="{ $implicit: visiveis() }" />
    }

    <ng-template #lista let-linhas>
      <div class="grid m-0">
        @for (item of $any(linhas); track item.id) {
          <div class="col-12 px-0 py-0" [class.xl:col-6]="!linha" [class.xl:px-2]="!linha">
            <div class="linha py-2">
            <div class="flex align-items-center gap-2">
              @if (linha) {
                <div class="flex-1 min-w-0">
                  <ng-container [ngTemplateOutlet]="linha" [ngTemplateOutletContext]="{ $implicit: item }" />
                  @if (excedidos().has(item.id)) {
                    <small class="block font-semibold" role="alert">Máximo aqui: {{ maximo(item) }}</small>
                  }
                </div>
              } @else {
              <div class="flex-1 min-w-0">
                <div class="nome font-semibold">
                  <span>{{ item.nome }}</span>
                  @if (item.sigla) {
                    <span class="text-color-secondary font-normal ml-1">({{ item.sigla }})</span>
                  }
                </div>
                @if (item.detalhe) {
                  <small class="block text-color-secondary">{{ item.detalhe }}</small>
                }
                @if (excedidos().has(item.id)) {
                  <small class="block font-semibold" role="alert">Máximo aqui: {{ maximo(item) }}</small>
                }
              </div>
              }
              <div class="flex align-items-center gap-1 flex-shrink-0">
                <p-button
                  icon="pi pi-minus"
                  severity="secondary"
                  [outlined]="true"
                  [style]="{ width: '44px', height: '44px' }"
                  [ariaLabel]="'Diminuir ' + item.nome"
                  [disabled]="item.valor <= item.minimo"
                  (onClick)="somar(item, -1)"
                />
                <p-inputnumber
                  #campo
                  [ngModel]="item.valor"
                  (ngModelChange)="digitado(item, $event, campo)"
                  (onFocus)="aoFocar(item, $event)"
                  (onBlur)="aoSair(item, campo)"
                  [min]="item.minimo"
                  [useGrouping]="false"
                  [allowEmpty]="true"
                  [ariaLabel]="item.nome"
                  [inputStyle]="{ width: linha ? '44px' : '56px', height: '44px', textAlign: 'center' }"
                />
                <p-button
                  icon="pi pi-plus"
                  severity="secondary"
                  [outlined]="true"
                  [style]="{ width: '44px', height: '44px' }"
                  [ariaLabel]="'Aumentar ' + item.nome"
                  [pt]="descricaoDoMais(item)"
                  [disabled]="item.valor >= maximo(item)"
                  (onClick)="somar(item, 1)"
                />
              </div>
            </div>
            @if (noTeto(item)) {
              <small class="block text-color-secondary" [id]="idBase + '-teto-' + item.id">No limite: {{ teto() }}.</small>
            }
            @if (item.avisos?.length) {
              <small class="flex gap-2 text-color-secondary mt-1" [id]="idDoAviso(item)">
                <i class="pi pi-lock" aria-hidden="true"></i>
                <span class="nome">{{ item.avisos.join(' ') }}</span>
              </small>
            }
            @if (rodape) {
              <ng-container [ngTemplateOutlet]="rodape" [ngTemplateOutletContext]="{ $implicit: item }" />
            }
            </div>
          </div>
        }
      </div>
    </ng-template>
  `,
})
export class DistribuidorPontosComponent {
  itens = input.required<ItemDistribuivel[]>();
  restantes = input.required<number>();
  /** Vale para fixo + valor */
  teto = input<number | null>(null);
  semLimite = input(false);

  mudou = output<MudancaPontos[]>();

  /** Quem hospeda pode desenhar o lado esquerdo da linha; os controles continuam os mesmos */
  @ContentChild('linha') protected linha?: TemplateRef<{ $implicit: ItemDistribuivel }>;
  /** Linha inteira embaixo de cada item */
  @ContentChild('rodape') protected rodape?: TemplateRef<{ $implicit: ItemDistribuivel }>;

  protected readonly tela = inject(TelaCelular);
  protected readonly idBase = `distribuidor-${proximoId++}`;
  protected readonly busca = signal('');
  protected readonly soComPontos = signal(false);
  protected readonly excedidos = signal<ReadonlySet<number>>(new Set());
  private readonly abertosPelaPessoa = signal<string[] | null>(null);
  /** Valores de antes do "Zerar"; some na primeira mudança seguinte */
  protected readonly antesDeZerar = signal<ReadonlyMap<number, number> | null>(null);

  protected readonly temGrupos = computed(() => this.itens().some((i) => i.grupo));
  protected readonly temBusca = computed(() => this.temGrupos() || this.itens().length > 10);
  protected readonly temAlgoParaZerar = computed(() => this.itens().some((i) => i.valor > i.minimo));

  protected readonly motivoSemDividir = computed(() => {
    if (this.restantes() <= 0) return 'Não há pontos sobrando para dividir.';
    const teto = this.semLimite() ? null : this.teto();
    const noLimite = (i: ItemDistribuivel) => teto !== null && i.fixo + i.valor >= teto;
    const travado = (i: ItemDistribuivel) => i.teto !== undefined && i.valor >= i.teto;
    if (!this.itens().every((i) => noLimite(i) || travado(i))) return null;
    return this.itens().some((i) => travado(i) && !noLimite(i))
      ? 'As que faltam têm exigência não cumprida.'
      : 'Todos já estão no limite.';
  });

  protected readonly visiveis = computed(() => {
    const termo = semAcento(this.busca().trim());
    return this.itens().filter(
      (i) => (!termo || semAcento(i.nome).includes(termo)) && (!this.soComPontos() || i.valor > 0),
    );
  });

  protected readonly grupos = computed<Grupo[]>(() => {
    const porNome = new Map<string, Grupo>();
    for (const item of this.visiveis()) {
      const nome = item.grupo ?? 'Sem tipo';
      const grupo = porNome.get(nome) ?? { nome, itens: [], usados: 0 };
      grupo.itens.push(item);
      grupo.usados += item.valor;
      porNome.set(nome, grupo);
    }
    return [...porNome.values()];
  });

  /** Buscando, todos os grupos com resultado abrem; sem busca, vale a escolha da pessoa */
  protected readonly abertos = computed(() => {
    const nomes = this.grupos().map((g) => g.nome);
    if (this.busca()) return nomes;
    return this.abertosPelaPessoa() ?? nomes.slice(0, 1);
  });

  protected aoAbrir(valor: unknown): void {
    if (!this.busca()) this.abertosPelaPessoa.set(valor as string[]);
  }

  protected idDoAviso(item: ItemDistribuivel): string {
    return `${this.idBase}-aviso-${item.id}`;
  }

  /** O saldo trava todos os "+" juntos: o motivo é dito uma vez, em cima da lista */
  protected readonly semPontos = computed(() => {
    if (this.semLimite() || this.restantes() > 0 || !this.itens().length) return null;
    const preso = this.itens().every((i) => i.soSobe && i.valor <= i.minimo);
    return this.restantes() < 0
      ? preso ? 'Neste jogo, só o Mestre tira pontos já distribuídos.' : 'Passou do total: agora só dá para diminuir.'
      : this.itens().some((i) => i.soSobe)
        ? 'Sem pontos para aumentar. Neste jogo, só o Mestre tira pontos já distribuídos.'
        : 'Sem pontos para aumentar. Para subir um, diminua outro.';
  });

  protected noTeto(item: ItemDistribuivel): boolean {
    const teto = this.teto();
    return !this.semLimite() && teto !== null && item.fixo + item.valor >= teto;
  }

  protected descricaoDoMais(item: ItemDistribuivel) {
    const ids = [
      item.avisos?.length && this.idDoAviso(item),
      this.noTeto(item) && `${this.idBase}-teto-${item.id}`,
      this.semPontos() && `${this.idBase}-sem-pontos`,
    ].filter(Boolean);
    return ids.length ? { root: { 'aria-describedby': ids.join(' ') } } : undefined;
  }

  /** Nunca menor que o valor atual: quem já passou do teto não perde ponto sozinho */
  protected maximo(item: ItemDistribuivel): number {
    const doItem = item.teto ?? Number.MAX_SAFE_INTEGER;
    if (this.semLimite()) return Math.max(item.valor, doItem);
    const teto = this.teto();
    const peloSaldo = item.valor + Math.max(0, this.restantes());
    const peloTeto = teto === null ? peloSaldo : teto - item.fixo;
    return Math.max(item.valor, Math.min(peloSaldo, peloTeto, doItem));
  }

  protected somar(item: ItemDistribuivel, passo: number): void {
    this.marcarExcesso(item.id, false);
    const valor = Math.max(item.minimo, Math.min(item.valor + passo, this.maximo(item)));
    this.emitir(new Map([[item.id, valor]]));
  }

  protected digitado(item: ItemDistribuivel, digitado: number | null, campo: InputNumber): void {
    // Vazio ou abaixo do mínimo é número pela metade: o campo corrige ao sair
    if (digitado === null || digitado < item.minimo) return;
    const maximo = this.maximo(item);
    const valor = Math.min(digitado, maximo);
    if (digitado > maximo) {
      this.marcarExcesso(item.id, true);
      // Se o valor não mudar, o ngModel não reescreve o campo
      campo.value = valor;
      campo.input.nativeElement.value = String(valor);
    } else if (digitado < maximo) {
      this.marcarExcesso(item.id, false);
    }
    if (valor !== item.valor) this.emitir(new Map([[item.id, valor]]));
  }

  /** Selecionar ao focar faz a digitação substituir o número */
  protected aoFocar(item: ItemDistribuivel, evento: Event): void {
    this.marcarExcesso(item.id, false);
    const campo = evento.target as HTMLInputElement;
    setTimeout(() => campo.select());
  }

  /**
   * O campo pode ficar vazio enquanto se digita: proibir fazia o PrimeNG escrever 0,
   * e o "5" seguinte virava 50. Saindo vazio, volta o número que valia.
   */
  protected aoSair(item: ItemDistribuivel, campo: InputNumber): void {
    if (campo.input.nativeElement.value !== '') return;
    campo.value = item.valor;
    campo.input.nativeElement.value = String(item.valor);
  }

  /** Um ponto de cada vez, na ordem da lista, até acabar o saldo ou todos baterem no teto */
  dividir(): void {
    const teto = this.semLimite() ? null : this.teto();
    const valores = new Map(this.itens().map((i) => [i.id, i.valor]));
    let sobra = Math.max(0, this.restantes());
    let andou = true;
    while (sobra > 0 && andou) {
      andou = false;
      for (const item of this.itens()) {
        const valor = valores.get(item.id)!;
        if (sobra === 0 || (teto !== null && item.fixo + valor >= teto)) continue;
        if (item.teto !== undefined && valor >= item.teto) continue;
        valores.set(item.id, valor + 1);
        sobra--;
        andou = true;
      }
    }
    this.excedidos.set(new Set());
    this.emitir(valores);
  }

  zerar(): void {
    const antes = new Map(this.itens().map((i) => [i.id, i.valor]));
    this.excedidos.set(new Set());
    this.emitir(new Map(this.itens().map((i) => [i.id, i.minimo])));
    this.antesDeZerar.set(antes);
  }

  desfazer(): void {
    const antes = this.antesDeZerar();
    if (antes) this.emitir(antes);
  }

  private emitir(novos: ReadonlyMap<number, number>): void {
    this.antesDeZerar.set(null);
    this.mudou.emit(this.itens().map((i) => ({ id: i.id, valor: novos.get(i.id) ?? i.valor })));
  }

  private marcarExcesso(id: number, excedeu: boolean): void {
    if (this.excedidos().has(id) === excedeu) return;
    const novo = new Set(this.excedidos());
    if (excedeu) novo.add(id);
    else novo.delete(id);
    this.excedidos.set(novo);
  }
}
