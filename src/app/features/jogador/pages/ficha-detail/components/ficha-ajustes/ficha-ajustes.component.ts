import { NgTemplateOutlet } from '@angular/common';
import { HttpContext, HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal, untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ConfirmationService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { CardModule } from 'primeng/card';
import { CheckboxModule } from 'primeng/checkbox';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { SelectButtonModule } from 'primeng/selectbutton';
import { SkeletonModule } from 'primeng/skeleton';

import {
  AlvoAjuste, CategoriaAjuste, Renascimento, FichaAjuste, FichaAjusteDto, FichaResumo, GloriaDaFicha,
  OrigensDeUmNumero,
} from '@core/models/ficha.model';
import { FichasApiService } from '@core/services/api/fichas-api.service';
import { SKIP_ERROR_INTERCEPTOR } from '@core/tokens/skip-error.token';
import { AjudaComponent } from '@shared/ajuda/ajuda.component';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { comSinal } from '@shared/components/parcelas/parcelas.component';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';
import { soSinalDeMenos } from '@shared/sinal-de-menos';

interface Opcao {
  id: number;
  nome: string;
}

/** O que pode receber ajuste nesta ficha; parte desligada não aparece */
export interface AlvosAjuste {
  atributos: Opcao[];
  aptidoes: Opcao[];
  bonus: Opcao[];
  essencia: boolean;
  ameaca: boolean;
}

interface Formulario {
  alvo: AlvoAjuste | null;
  alvoConfigId: number | null;
  valor: number | null;
  nome: string;
  categoria: CategoriaAjuste;
}

const EM_BRANCO: Formulario = { alvo: null, alvoConfigId: null, valor: null, nome: '', categoria: 'OUTROS' };
const GLORIA_EM_BRANCO: Formulario = { alvo: 'BONUS', alvoConfigId: null, valor: 1, nome: '', categoria: 'GLORIA' };

/** O que já vem escolhido quando o Dar ajuste é aberto de fora */
export interface PedidoDeAjuste {
  alvo: AlvoAjuste;
  alvoConfigId?: number | null;
}

/** Os alvos saem do resumo: só o que o jogo tem, sem parte desligada */
export function alvosDoResumo({ origens, essenciaTotal, ameacaTotal }: FichaResumo): AlvosAjuste {
  const opcoes = (lista: OrigensDeUmNumero[] | undefined) =>
    (lista ?? []).flatMap((n) => (n.configId === null ? [] : [{ id: n.configId, nome: n.nome }]));
  return {
    atributos: opcoes(origens?.atributos),
    aptidoes: opcoes(origens?.aptidoes),
    bonus: opcoes(origens?.bonus),
    essencia: essenciaTotal !== null,
    ameaca: ameacaTotal !== null,
  };
}

const LISTA_DO_ALVO: Partial<Record<AlvoAjuste, 'atributos' | 'aptidoes' | 'bonus'>> = {
  ATRIBUTO: 'atributos',
  APTIDAO: 'aptidoes',
  BONUS: 'bonus',
};

/** Como o servidor termina a recusa do máximo do ciclo */
const RECUSA_DO_CICLO = / de Glória\.$/;

/** Com ascensão, o ciclo é só ela; sem, são os renascimentos. A Glória antiga não é de nenhum. */
const doCicloAtual = (a: FichaAjuste, etapa: Renascimento) => etapa.ascensoes > 0
  ? a.cicloAscensoes === etapa.ascensoes
  : a.cicloAscensoes === 0 && a.cicloRenascimentos === etapa.renascimentos;

/** Ajustes do Mestre: somam ou tiram de um número da ficha, com o motivo à vista. */
@Component({
  selector: 'app-ficha-ajustes',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    VOLTAR_FECHA, AjudaComponent, NgTemplateOutlet,
    FormsModule, ButtonModule, CardModule, ConfirmDialogModule, DialogModule, InputNumberModule,
    CheckboxModule, InputTextModule, MessageModule, SelectModule, SelectButtonModule, SkeletonModule,
  ],
  providers: [ConfirmationService],
  template: `
    @if (painelGloria()) {
      <p-dialog header="Glória" [visible]="listaVisivel()" (visibleChange)="$event || painelFechado.emit()"
        [modal]="true" [draggable]="false" [resizable]="false" [style]="{ width: '30rem', maxWidth: '95vw' }"
        appendTo="body">
        <div class="flex align-items-center gap-2">
          <p class="m-0 flex-1">{{ contaDoCiclo() }}</p>
          <app-ajuda chave="ficha.gloria" />
        </div>
        @if (falhou()) {
          <div role="alert" class="flex flex-column align-items-start gap-2">
            <span>Não foi possível carregar os feitos.</span>
            <p-button label="Tentar novamente" severity="secondary" [outlined]="true" (onClick)="carregar()" />
          </div>
        } @else if (ajustes() === null) {
          <div aria-busy="true"><p-skeleton height="3rem" /></div>
        } @else {
          <ul class="list-none m-0 p-0">
            @for (a of feitosDoCiclo(); track a.id) {
              <li class="flex align-items-center justify-content-between gap-3 py-2 border-bottom-1 surface-border">
                <span class="min-w-0 quebra">
                  <span class="block font-semibold">{{ a.nome }}</span>
                  <span class="block text-sm text-color-secondary">{{ a.alvoNome }} · {{ dia(a.criadoEm) }}</span>
                </span>
                <span class="text-2xl font-bold white-space-nowrap">{{ sinal(a.valor) }}</span>
              </li>
            } @empty {
              <li class="py-2 text-color-secondary">Nenhum feito neste ciclo.@if (!isMestre()) {&ngsp;O Mestre registra os feitos.}</li>
            }
          </ul>
        }
        <ng-template #footer>
          @if (podeMexer() && alvos().bonus.length && !companheiro()) {
            <p-button label="Anotar Glória" icon="pi pi-star" (onClick)="abrir(null, true)" />
          }
        </ng-template>
      </p-dialog>
    } @else if (!pedido()) {
    @if (mostrarGloria()) {
      <p-card class="block mb-3">
        <div class="flex align-items-center gap-2 mb-2">
          <h3 class="text-xl font-semibold m-0">Glória</h3>
          <app-ajuda chave="ficha.gloria" />
        </div>
        @if (contaDoCiclo(); as conta) {
          <p class="mt-0 mb-2">{{ conta }}</p>
        }
        <ul class="list-none m-0 p-0">
          @for (a of glorias(); track a.id) {
            <ng-container *ngTemplateOutlet="linha; context: { $implicit: a }" />
          }
        </ul>
      </p-card>
    }

    @if (isMestre() || outros().length || falhou()) {
      <p-card>
        <h3 class="text-xl font-semibold mt-0 mb-2">Ajustes do Mestre</h3>

        @if (falhou()) {
          <div role="alert" class="flex flex-column align-items-start gap-2">
            <span>Não foi possível carregar os ajustes.</span>
            <p-button label="Tentar novamente" severity="secondary" [outlined]="true" (onClick)="carregar()" />
          </div>
        } @else if (ajustes() === null) {
          <div aria-busy="true"><p-skeleton height="3rem" /></div>
        } @else {
          <ul class="list-none m-0 p-0">
            @for (a of outros(); track a.id) {
              <ng-container *ngTemplateOutlet="linha; context: { $implicit: a }" />
            } @empty {
              <li class="text-color-secondary">Nenhum ajuste. Use para prêmios e castigos sem criar vantagem.</li>
            }
          </ul>
          @if (isMestre()) {
            @if (encerrada()) {
              <p class="mb-0 text-sm text-color-secondary">Personagem encerrado não recebe ajustes.</p>
            } @else {
              @if (alvos().bonus.length && !companheiro()) {
                <p-button class="block mt-3" label="Anotar Glória" icon="pi pi-star" severity="secondary"
                  [outlined]="true" [fluid]="true" (onClick)="abrir(null, true)" />
              }
              <p-button class="block mt-3" label="Dar ajuste" icon="pi pi-plus" severity="secondary"
                [outlined]="true" [fluid]="true" (onClick)="abrir(null)" />
            }
          }
        }
      </p-card>
    }
    }

    <ng-template #linha let-a>
      <li class="py-2 border-bottom-1 surface-border">
        <div class="flex align-items-center justify-content-between gap-3">
          <span class="min-w-0 quebra">
            <span class="block font-semibold">{{ a.nome }}</span>
            <span class="block text-sm text-color-secondary">{{ a.alvoNome }}{{ cicloDe(a) }}</span>
          </span>
          <span class="text-2xl font-bold white-space-nowrap"
            [style.color]="a.valor < 0 ? 'var(--app-perda)' : null">{{ sinal(a.valor) }}</span>
        </div>
        @if (podeMexer()) {
          <div class="flex justify-content-end gap-2">
            <p-button label="Editar" severity="secondary" [text]="true" [ariaLabel]="'Editar ' + a.nome"
              (onClick)="abrir(a)" />
            <p-button label="Retirar" severity="secondary" [text]="true" [ariaLabel]="'Retirar ' + a.nome"
              [loading]="retirando() === a.id" (onClick)="pedirRetirada(a)" />
          </div>
        }
      </li>
    </ng-template>

    @if (isMestre()) {
      <p-dialog
        [header]="titulo()"
        [visible]="aberto()"
        (visibleChange)="$event || dispensar()"
        [modal]="true"
        [draggable]="false"
        [resizable]="false"
        [style]="{ width: '30rem', maxWidth: '95vw' }"
        appendTo="body"
      >
        <div class="flex flex-column gap-3">
          @if (!modoGloria()) {
            <div class="flex flex-column gap-2">
              <label for="ajuste-alvo" class="font-semibold">Em quê</label>
              <p-select inputId="ajuste-alvo" class="w-full" [options]="tipos()" optionLabel="rotulo" optionValue="id"
                placeholder="Escolha" appendTo="body" [ngModel]="form().alvo" (ngModelChange)="mudar({ alvo: $event })" />
            </div>
          }
          @if (opcoes(); as lista) {
            <div class="flex flex-column gap-2">
              <label for="ajuste-qual" class="font-semibold">{{ modoGloria() ? 'Bônus' : 'Qual' }}</label>
              <p-select inputId="ajuste-qual" class="w-full" [options]="lista" optionLabel="nome" optionValue="id"
                placeholder="Escolha" appendTo="body" [filter]="lista.length > 8"
                [ngModel]="form().alvoConfigId" (ngModelChange)="mudar({ alvoConfigId: $event })" />
            </div>
          }
          <div class="flex flex-column gap-2">
            <label for="ajuste-valor" class="font-semibold">Valor</label>
            <p-inputnumber inputId="ajuste-valor" class="w-full" styleClass="w-full" inputStyleClass="w-full text-center"
              [showButtons]="true" buttonLayout="horizontal" incrementButtonIcon="pi pi-plus"
              decrementButtonIcon="pi pi-minus"
              [ngModel]="form().valor"
              (ngModelChange)="digitarValor($event)" (onInput)="digitarValor($event.value)" />
            @if (!modoGloria()) {
              <small class="text-color-secondary">Negativo tira, positivo soma.</small>
            }
            @if (passaDoMaximo()) {
              <p-message severity="warn">Este ciclo vai a {{ somaDoCiclo() }} de {{ gloria()!.maximo }}.</p-message>
            } @else if (somaDoCiclo() !== null && !recusada()) {
              <small class="text-color-secondary">
                Este ciclo tem {{ gloria()!.noCiclo }} de {{ gloria()!.maximo }}.
              </small>
            }
          </div>
          <div class="flex flex-column gap-2">
            <label for="ajuste-nome" class="font-semibold">Motivo (aparece na conta)</label>
            <input id="ajuste-nome" pInputText class="w-full" maxlength="80" autocomplete="off"
              [placeholder]="modoGloria() ? 'Ex.: venceu o dragão' : ''"
              [value]="form().nome" (input)="mudar({ nome: $any($event.target).value })" />
          </div>
          @if (!modoGloria()) {
            <div class="flex flex-column gap-2">
              <span class="font-semibold" id="ajuste-tipo">Tipo</span>
              <p-selectbutton ariaLabelledBy="ajuste-tipo" [options]="categorias()" optionLabel="rotulo" optionValue="id"
                [allowEmpty]="false" [fluid]="true" [ngModel]="form().categoria"
                (ngModelChange)="mudar({ categoria: $event })" />
            </div>
          }
          @if (erro()) {
            <p-message severity="error">{{ erro() }}</p-message>
          }
          @if (pedeConfirmacao()) {
            <div class="flex align-items-center gap-2 marcar">
              <p-checkbox inputId="ajuste-passar" [binary]="true" [ngModel]="passarPorCima()"
                (ngModelChange)="passarPorCima.set($event)" />
              <label for="ajuste-passar" class="flex-1 align-self-stretch flex align-items-center cursor-pointer">
                Dar mesmo assim
              </label>
            </div>
          }
          @if (falta()) {
            <small class="text-color-secondary">{{ falta() }}</small>
          }
        </div>
        <ng-template #footer>
          <p-button label="Cancelar" severity="secondary" [text]="true" (onClick)="dispensar()" />
          <p-button [label]="modoGloria() ? 'Salvar Glória' : 'Salvar ajuste'" [loading]="salvando()" [disabled]="travado()"
            (onClick)="salvar()" />
        </ng-template>
      </p-dialog>
      <p-confirmdialog key="ajustes" [style]="{ width: 'min(28rem, 92vw)' }"
        [position]="tela.celular() ? 'bottom' : 'center'" />
    }
  `,
  styles: `
    :host { display: block; max-width: 720px; }
    :host:empty { display: none; }
    .quebra { overflow-wrap: anywhere; }
    .marcar { min-height: 44px; }
    :host ::ng-deep .p-button { min-height: 44px; }
  `,
})
export class FichaAjustesComponent {
  private readonly api = inject(FichasApiService);
  private readonly confirmacao = inject(ConfirmationService);
  protected readonly tela = inject(TelaCelular);

  fichaId = input.required<number>();
  isMestre = input(false);
  alvos = input.required<AlvosAjuste>();
  encerrada = input(false);
  /** Muda quando outra pessoa mexe na ficha */
  recarregar = input(0);
  /** Nulo com a parte desligada ou servidor antigo: sem ciclo nem máximo */
  gloria = input<FichaResumo['gloria']>(null);
  etapa = input<FichaResumo['renascimento']>(null);
  /** O servidor não aceita Glória em companheiro */
  companheiro = input(false);
  /** Em vez dos cartões, o diálogo com os feitos do ciclo, aberto pelo alto da ficha */
  painelGloria = input(false);

  /** Só o diálogo de Dar ajuste, já preenchido; fechá-lo emite `painelFechado` */
  pedido = input<PedidoDeAjuste | null>(null);

  painelFechado = output<void>();
  ajustesAlterados = output<void>();

  protected readonly categorias = computed(() => [
    { id: 'OUTROS', rotulo: 'Outros' },
    ...(this.companheiro() ? [] : [{ id: 'GLORIA', rotulo: 'Glória' }]),
  ]);
  protected readonly sinal = comSinal;

  /** Nulo enquanto a primeira leitura não volta */
  protected readonly ajustes = signal<FichaAjuste[] | null>(null);
  protected readonly falhou = signal(false);
  protected readonly retirando = signal<number | null>(null);
  protected readonly aberto = signal(false);
  protected readonly editando = signal<number | null>(null);
  protected readonly form = signal<Formulario>(EM_BRANCO);
  /** Diálogo curto: só bônus, valor e motivo */
  protected readonly modoGloria = signal(false);
  protected readonly salvando = signal(false);
  protected readonly erro = signal('');
  protected readonly passarPorCima = signal(false);
  /** O servidor recusou pelo máximo, mesmo a conta daqui dizendo que cabia */
  protected readonly recusada = signal(false);
  /** Como o ajuste em edição estava antes */
  private readonly original = signal<FichaAjuste | null>(null);
  /** Muda ao abrir e fechar: resposta de outra abertura não mexe no diálogo */
  private abertura = 0;
  private leitura = 0;

  protected readonly podeMexer = computed(() => this.isMestre() && !this.encerrada());
  protected readonly glorias = computed(() => this.ajustes()?.filter((a) => a.categoria === 'GLORIA') ?? []);
  protected readonly feitosDoCiclo = computed(() => {
    const etapa = this.etapa();
    return etapa ? this.glorias().filter((a) => doCicloAtual(a, etapa)) : this.glorias();
  });
  /** Some enquanto o diálogo de anotar está aberto, para não empilhar */
  protected readonly listaVisivel = computed(() => this.painelGloria() && !this.aberto());
  protected readonly dia = (iso: string) => new Date(iso).toLocaleDateString('pt-BR');
  protected readonly outros = computed(() => this.ajustes()?.filter((a) => a.categoria === 'OUTROS') ?? []);
  protected readonly mostrarGloria = computed(() => {
    if (this.glorias().length) return true;
    const gloria: GloriaDaFicha | null | undefined = this.gloria();
    return this.ajustes() !== null && !!gloria?.paraAscender && !!this.etapa()?.ascensoes;
  });

  protected readonly contaDoCiclo = computed(() => {
    const gloria = this.gloria();
    if (!gloria) return null;
    const { noCiclo, maximo, paraAscender, total } = gloria;
    const noTotal = total !== noCiclo ? ` · ${total} no total` : '';
    const conta = `${noCiclo} de ${maximo} neste ciclo${noTotal}`;
    const etapa = this.etapa();
    // Só quem já ascendeu precisa de Glória para a etapa seguinte, se houver uma
    if (!paraAscender || !etapa?.ascensoes || etapa.ascensoes >= etapa.limiteAscensoes) return conta;
    const falta = paraAscender - noCiclo;
    return falta > 0
      ? `${conta}. ${falta === 1 ? 'Falta' : 'Faltam'} ${falta} para a próxima ascensão.`
      : `${noCiclo} de ${maximo}${noTotal}. Pode passar para a próxima ascensão.`;
  });

  /** Quanto o ciclo fica depois de salvar; nulo quando a tela não sabe ou não é Glória */
  protected readonly somaDoCiclo = computed(() => {
    const gloria = this.gloria();
    const { categoria, valor } = this.form();
    if (!gloria || categoria !== 'GLORIA') return null;
    const antes = this.original();
    if (antes?.categoria !== 'GLORIA') return gloria.noCiclo + (valor ?? 0);
    const etapa = this.etapa();
    if (!etapa || !doCicloAtual(antes, etapa)) return null;
    return gloria.noCiclo - antes.valor + (valor ?? 0);
  });

  /** Só o que aumenta a soma avisa */
  protected readonly passaDoMaximo = computed(() => {
    const soma = this.somaDoCiclo();
    const gloria = this.gloria();
    return soma !== null && !!gloria && soma > gloria.maximo && soma > gloria.noCiclo;
  });

  protected readonly pedeConfirmacao = computed(() => this.passaDoMaximo() || this.recusada());

  protected readonly titulo = computed(() => {
    if (this.modoGloria()) return this.editando() === null ? 'Anotar Glória' : 'Editar Glória';
    return this.editando() === null ? 'Dar ajuste' : 'Editar ajuste';
  });

  protected readonly tipos = computed(() => {
    const alvos = this.alvos();
    const todos: { id: AlvoAjuste; rotulo: string; tem: boolean }[] = [
      { id: 'ATRIBUTO', rotulo: 'Atributo', tem: alvos.atributos.length > 0 },
      { id: 'APTIDAO', rotulo: 'Aptidão', tem: alvos.aptidoes.length > 0 },
      { id: 'BONUS', rotulo: 'Bônus', tem: alvos.bonus.length > 0 },
      { id: 'VIDA', rotulo: 'Vida', tem: true },
      { id: 'ESSENCIA', rotulo: 'Essência', tem: alvos.essencia },
      { id: 'AMEACA', rotulo: 'Ameaça', tem: alvos.ameaca },
    ];
    return todos.filter((t) => t.tem);
  });

  protected readonly opcoes = computed(() => {
    const alvo = this.form().alvo;
    const lista = alvo ? LISTA_DO_ALVO[alvo] : undefined;
    return lista ? this.alvos()[lista] : null;
  });

  protected readonly falta = computed(() => {
    const f = this.form();
    if (!f.alvo) return 'Escolha em quê o ajuste vale.';
    const opcoes = this.opcoes();
    if (opcoes && !opcoes.some((o) => o.id === f.alvoConfigId)) {
      return this.modoGloria() ? 'Escolha o bônus.' : 'Escolha qual.';
    }
    if (this.modoGloria() && (!f.valor || f.valor < 1 || f.valor > 999)) return 'Informe um valor de 1 a 999.';
    if (!f.valor) return 'Informe um valor diferente de zero.';
    if (Math.abs(f.valor) > 999) return 'O valor vai de −999 a 999.';
    return f.nome.trim() ? '' : 'Escreva o motivo.';
  });

  protected readonly travado = computed(
    () => !!this.falta() || this.salvando() || (this.pedeConfirmacao() && !this.passarPorCima()));

  protected cicloDe(a: FichaAjuste): string {
    if (!this.gloria()) return '';
    if (a.cicloAscensoes) return ` · ${a.cicloAscensoes}ª ascensão`;
    return a.cicloRenascimentos ? ` · ${a.cicloRenascimentos}º renascimento` : '';
  }

  constructor() {
    effect(() => {
      this.fichaId();
      untracked(() => {
        this.ajustes.set(null);
        this.fechar();
      });
    });
    effect(() => {
      this.fichaId();
      this.recarregar();
      // Aberto de fora não há lista à vista
      untracked(() => this.pedido() || this.carregar());
    });
    // Depois do efeito que fecha o diálogo ao trocar de ficha
    effect(() => {
      this.fichaId();
      const pedido = this.pedido();
      if (!pedido) return;
      untracked(() => {
        this.abrir(null);
        this.form.set({ ...EM_BRANCO, alvo: pedido.alvo, alvoConfigId: pedido.alvoConfigId ?? null });
      });
    });
  }

  protected carregar(): void {
    const n = ++this.leitura;
    this.falhou.set(false);
    this.api.listarAjustes(this.fichaId()).subscribe({
      next: (lista) => {
        if (n === this.leitura) this.ajustes.set(lista);
      },
      error: () => {
        // Na releitura, o que está na tela continua valendo
        if (n === this.leitura && this.ajustes() === null) this.falhou.set(true);
      },
    });
  }

  protected abrir(ajuste: FichaAjuste | null, gloria = false): void {
    this.abertura++;
    // Glória que o diálogo curto não sabe mostrar (fora de bônus ou negativa) abre no completo
    this.modoGloria.set(ajuste
      ? ajuste.categoria === 'GLORIA' && ajuste.alvo === 'BONUS' && ajuste.valor > 0
      : gloria);
    this.editando.set(ajuste?.id ?? null);
    this.original.set(ajuste);
    this.passarPorCima.set(false);
    this.recusada.set(false);
    this.form.set(ajuste
      ? {
          alvo: ajuste.alvo, alvoConfigId: ajuste.alvoConfigId, valor: ajuste.valor,
          nome: ajuste.nome, categoria: ajuste.categoria,
        }
      : gloria ? GLORIA_EM_BRANCO : EM_BRANCO);
    this.erro.set('');
    this.salvando.set(false);
    this.aberto.set(true);
  }

  protected fechar(): void {
    this.abertura++;
    this.aberto.set(false);
    this.salvando.set(false);
  }

  /** Fechado por quem usa: quem abriu de fora precisa saber */
  protected dispensar(): void {
    this.fechar();
    if (this.pedido()) this.painelFechado.emit();
  }

  protected mudar(parte: Partial<Formulario>): void {
    const antes = this.form();
    const mudouAConta = (['valor', 'categoria'] as const).some((k) => k in parte && parte[k] !== antes[k]);
    if (mudouAConta) {
      this.passarPorCima.set(false);
      this.recusada.set(false);
    }
    this.form.update((f) => ({
      ...f,
      ...(parte.alvo && parte.alvo !== f.alvo ? { alvoConfigId: null } : {}),
      ...parte,
    }));
    // A recusa do ciclo continua explicando a caixa enquanto a conta não muda
    if (!this.recusada()) this.erro.set('');
  }

  protected digitarValor(valor: unknown): void {
    if (!soSinalDeMenos(valor)) this.mudar({ valor: this.numero(valor) });
  }

  protected numero(valor: unknown): number | null {
    const n = typeof valor === 'number' ? valor : parseInt(String(valor ?? ''), 10);
    return Number.isFinite(n) ? n : null;
  }

  protected salvar(): void {
    if (this.travado()) return;
    const f = this.form();
    const dto: FichaAjusteDto = {
      alvo: f.alvo!,
      alvoConfigId: this.opcoes() ? f.alvoConfigId : null,
      valor: f.valor!,
      nome: f.nome.trim(),
      categoria: f.categoria,
      ...(this.pedeConfirmacao() ? { passarPorCima: true } : {}),
    };
    const semAviso = new HttpContext().set(SKIP_ERROR_INTERCEPTOR, true);
    const id = this.editando();
    const n = this.abertura;
    this.salvando.set(true);
    const pedido = id === null
      ? this.api.criarAjuste(this.fichaId(), dto, semAviso)
      : this.api.atualizarAjuste(this.fichaId(), id, dto, semAviso);
    pedido.subscribe({
      next: () => {
        if (n === this.abertura) this.dispensar();
        this.mudou();
      },
      error: (resposta: HttpErrorResponse) => {
        if (n !== this.abertura) return;
        this.salvando.set(false);
        const mensagem: string | undefined = resposta.error?.message;
        const doCiclo = !!mensagem && RECUSA_DO_CICLO.test(mensagem);
        this.recusada.set(doCiclo);
        // Outro Mestre mexeu: a Glória à vista está velha. Outra falha não herda a caixa marcada
        if (doCiclo) this.ajustesAlterados.emit();
        else this.passarPorCima.set(false);
        this.erro.set(mensagem ?? 'Não foi possível salvar. Confira a conexão e tente de novo.');
      },
    });
  }

  protected pedirRetirada(a: FichaAjuste): void {
    const volta = a.valor < 0 ? `${a.alvoNome} recupera ${-a.valor}.` : `${a.alvoNome} perde ${a.valor}.`;
    const retirada = a.categoria === 'GLORIA' ? 'Retirar Glória' : 'Retirar ajuste';
    this.confirmacao.confirm({
      key: 'ajustes',
      header: retirada,
      message: `Retirar "${a.nome}"? ${volta}`,
      acceptButtonProps: { label: retirada, severity: 'danger' },
      rejectButtonProps: { label: 'Cancelar', severity: 'secondary', outlined: true },
      accept: () => this.retirar(a.id),
    });
  }

  private retirar(id: number): void {
    this.retirando.set(id);
    this.api.removerAjuste(this.fichaId(), id).subscribe({
      next: () => {
        this.retirando.set(null);
        this.mudou();
      },
      // o interceptor avisa
      error: () => this.retirando.set(null),
    });
  }

  private mudou(): void {
    if (!this.pedido()) this.carregar();
    this.ajustesAlterados.emit();
  }
}
