import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  OnDestroy,
  computed,
  DestroyRef,
  ElementRef,
  effect,
  inject,
  output,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { ConfirmationService, MenuItem } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { Menu, MenuModule } from 'primeng/menu';
import { SelectModule } from 'primeng/select';
import { SelectButtonModule } from 'primeng/selectbutton';
import { SkeletonModule } from 'primeng/skeleton';
import { TableModule } from 'primeng/table';

import {
  CelulaTabelaNpc,
  EtapaNpc,
  LinhaTabelaNpc,
  MudancaTabelaNpc,
  NpcTabelaApiService,
  TabelaNpc,
  nomeDaEtapa,
} from '@core/services/api/npc-tabela-api.service';
import { CurrentGameService } from '@core/services/current-game.service';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { ToastService } from '@services/toast.service';
import { AjudaComponent } from '@shared/ajuda/ajuda.component';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { EmptyStateComponent } from '@shared/components/empty-state.component';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';

type Campo = 'atributos' | 'gloria';

/** Uma célula mexida; nulo volta ao padrão, ausente fica como está */
interface Mexida extends EtapaNpc {
  nivel: number;
  atributos?: number | null;
  gloria?: number | null;
}

type Mexidas = ReadonlyMap<string, Mexida>;

const ESPERA = 600;
const MAXIMO = 9999;
const SEM_REDE = 'Não foi possível gravar. Confira a conexão.';

const chave = ({ renascimentos, ascensoes }: EtapaNpc, nivel: number) => `${renascimentos}:${ascensoes}:${nivel}`;
const padraoDe = (c: CelulaTabelaNpc, campo: Campo) => (campo === 'atributos' ? c.atributosPadrao : c.gloriaPadrao);
const mudada = (c: CelulaTabelaNpc, campo: Campo) => c[campo] !== padraoDe(c, campo);

function juntar(antes: Mexidas | null, novas: Iterable<Mexida>): Map<string, Mexida> {
  const todas = new Map(antes);
  for (const m of novas) {
    const k = chave(m, m.nivel);
    todas.set(k, { ...todas.get(k), ...m });
  }
  return todas;
}

/** Pontos de um personagem de cada nível e etapa, editável; embaixo das dificuldades de NPC */
@Component({
  selector: 'app-tabela-npc',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [ConfirmationService],
  imports: [
    VOLTAR_FECHA, FormsModule, AjudaComponent, ButtonModule, ConfirmDialogModule, DialogModule, InputNumberModule,
    InputTextModule, MenuModule, SelectModule, SelectButtonModule, SkeletonModule, TableModule,
    EmptyStateComponent,
  ],
  template: `
    @if (estado() !== 'sem') {
      <section aria-labelledby="tabela-npc" class="flex flex-column gap-3">
        <div class="flex align-items-center gap-2">
          <h2 id="tabela-npc" class="text-2xl font-semibold m-0">Tabela por nível e etapa</h2>
          <app-ajuda chave="config.npcDificuldade.tabela" />
        </div>
        <p class="m-0 text-color-secondary">Total de pontos de atributo de um NPC Médio. Toque num valor para mudar.</p>

        @if (vista(); as t) {
          @if (t.linhas.length === 0) {
            <app-empty-state icon="pi pi-chart-line" message="Nenhum nível neste jogo"
              description="A tabela tem uma linha para cada nível. Cadastre os níveis para ela aparecer."
              actionLabel="Cadastrar níveis" (action)="irParaNiveis()" />
          } @else if (tela.celular()) {
            @if (comRenascimento()) {
              <p-select [options]="etapas()" optionLabel="label" optionValue="value" ariaLabel="Etapa"
                appendTo="body" [fluid]="true" [ngModel]="etapaEscolhida()" (ngModelChange)="etapaEscolhida.set($event)" />
            }
            <div class="flex gap-2 text-sm text-color-secondary" aria-hidden="true">
              <span class="nivel">Nível</span>
              @for (c of campos(); track c.value) {
                <span class="flex-1">{{ c.label }}</span>
              }
              <span class="acoes"></span>
            </div>
            <ul class="list-none p-0 m-0">
              @for (linha of t.linhas; track linha.nivel) {
                <li class="flex align-items-start gap-2 py-2 border-bottom-1 surface-border">
                  <span class="nivel font-semibold">{{ linha.nivel }}</span>
                  @if (linha.celulas[etapaDaLista()]; as celula) {
                    @for (c of campos(); track c.value) {
                      @let id = 'tn-' + linha.nivel + '-' + c.value;
                      @let mudou = foiMudada(celula, c.value);
                      <div class="flex-1 min-w-0">
                        <input pInputText class="w-full" inputmode="numeric" maxlength="4" autocomplete="off" [id]="id"
                          [class.font-bold]="mudou" [value]="celula[c.value]"
                          [attr.aria-label]="c.label + ' do nível ' + linha.nivel"
                          [attr.aria-describedby]="mudou ? id + '-mudou' : null"
                          (blur)="escrever($event.target, linha.nivel, etapaDaLista(), c.value)"
                          (keydown.enter)="escrever($event.target, linha.nivel, etapaDaLista(), c.value)" />
                        @if (mudou) {
                          <small class="block text-sm" [id]="id + '-mudou'">mudou</small>
                        }
                      </div>
                    }
                  }
                  <p-button class="acoes" icon="pi pi-ellipsis-v" severity="secondary" [text]="true"
                    [ariaLabel]="'Ações do nível ' + linha.nivel" (onClick)="abrirAcoes($event, linha.nivel, menu)" />
                </li>
              }
            </ul>
          } @else {
            <div class="flex align-items-center justify-content-between gap-3">
              @if (comRenascimento()) {
                <p-selectbutton [options]="campos()" optionLabel="label" optionValue="value" [allowEmpty]="false"
                  [ngModel]="campo()" (ngModelChange)="campo.set($event)" ariaLabel="O que a tabela mostra" />
              }
              @if (maisADireita()) {
                <span data-mais class="ml-auto text-sm text-color-secondary">
                  Mais etapas à direita <i class="pi pi-arrow-right text-xs" aria-hidden="true"></i>
                </span>
              }
            </div>
            <p-table [value]="t.linhas" [rowTrackBy]="trilha" [scrollable]="true" scrollHeight="60vh">
              <ng-template #header>
                <tr>
                  <th pFrozenColumn class="coluna-nivel">Nível</th>
                  @for (e of etapas(); track e.value) {
                    <th class="coluna-etapa">{{ e.label }}</th>
                  }
                </tr>
              </ng-template>
              <ng-template #body let-linha>
                <tr>
                  <td pFrozenColumn class="coluna-nivel">
                    <span class="flex align-items-center justify-content-between gap-2">
                      <span class="font-semibold">{{ linha.nivel }}</span>
                      <p-button icon="pi pi-ellipsis-v" severity="secondary" [text]="true"
                        [ariaLabel]="'Ações do nível ' + linha.nivel" (onClick)="abrirAcoes($event, linha.nivel, menu)" />
                    </span>
                  </td>
                  @for (celula of linha.celulas; track $index; let i = $index) {
                    @let mudou = foiMudada(celula, campo());
                    <td class="coluna-etapa" tabindex="0" [pEditableColumn]="celula[campo()]" [pEditableColumnField]="campo()"
                      [attr.title]="mudou ? dicaDoPadrao(celula) : null"
                      [attr.aria-label]="leitura(linha.nivel, i, celula)">
                      <p-cellEditor>
                        <ng-template #input>
                          <input pInputText class="w-full" inputmode="numeric" maxlength="4" autocomplete="off"
                            [value]="celula[campo()]" [attr.aria-label]="leitura(linha.nivel, i, celula)"
                            (blur)="escrever($event.target, linha.nivel, i, campo())"
                            (keydown.enter)="escrever($event.target, linha.nivel, i, campo())"
                            (keydown.tab)="escrever($event.target, linha.nivel, i, campo())"
                            (keydown.escape)="desistir($event.target, linha.nivel, i, campo())" />
                        </ng-template>
                        <ng-template #output>
                          <span class="valor border-1 surface-border border-round" [class.font-bold]="mudou">{{ celula[campo()] }}</span>
                        </ng-template>
                      </p-cellEditor>
                    </td>
                  }
                </tr>
              </ng-template>
            </p-table>
          }

          @if (algoMudado()) {
            <p-button class="align-self-start" label="Voltar tudo ao padrão" severity="secondary" [text]="true"
              [disabled]="gravando()" (onClick)="pedirPadrao()" />
          }
        } @else if (estado() === 'erro') {
          <p class="m-0" role="alert">Não foi possível carregar a tabela.</p>
          <p-button class="align-self-start" label="Tentar novamente" severity="secondary" [outlined]="true"
            (onClick)="carregar()" />
        } @else {
          <p-skeleton height="12rem" />
        }
      </section>
    }

    <p-menu #menu [popup]="true" appendTo="body" [model]="acoes()" />

    <p-dialog [visible]="nivelDaSoma() !== null" (visibleChange)="fecharSoma()" [modal]="true" [draggable]="false"
      [resizable]="false" [header]="'Somar ou tirar do nível ' + nivelDaSoma()" [style]="{ width: 'min(24rem, 92vw)' }"
      [position]="tela.celular() ? 'bottom' : 'center'">
      <div class="flex flex-column gap-3">
        @if (tela.celular() && comRenascimento()) {
          <p-selectbutton [options]="campos()" optionLabel="label" optionValue="value" [allowEmpty]="false"
            [ngModel]="campo()" (ngModelChange)="campo.set($event)" ariaLabel="Onde somar" />
        }
        <div class="flex flex-column gap-2">
          <label for="tn-soma" class="font-semibold">Quanto somar (negativo tira)</label>
          <p-inputnumber inputId="tn-soma" [min]="-9999" [max]="9999" [useGrouping]="false" [fluid]="true"
            [ngModel]="soma()" (ngModelChange)="soma.set($event)" (onInput)="soma.set($any($event.value))" />
        </div>
      </div>
      <ng-template #footer>
        <p-button label="Cancelar" severity="secondary" [text]="true" (onClick)="fecharSoma()" />
        <p-button label="Somar na linha" (onClick)="somar()" />
      </ng-template>
    </p-dialog>

    <p-confirmdialog [style]="{ width: 'min(24rem, 92vw)' }" [position]="tela.celular() ? 'bottom' : 'center'" />
  `,
  styles: `
    :host { display: block; min-width: 0; }
    .nivel { width: 3rem; flex: none; }
    li > .nivel { padding-top: 0.75rem; }
    .acoes { width: 44px; flex: none; }
    .coluna-nivel { width: 7rem; min-width: 7rem; }
    .coluna-etapa { min-width: 8rem; }
    /* Parece campo: é onde se toca para mudar */
    .valor { display: flex; align-items: center; min-height: 44px; min-width: 4rem; max-width: 6rem; padding: 0 0.75rem; }
    td:hover .valor, td:focus-visible .valor { border-color: var(--p-primary-color) !important; }
    /* Toque: px, porque a fonte raiz é de 14 px */
    :host ::ng-deep .p-button { min-height: 44px; min-width: 44px; }
    :host ::ng-deep input.p-inputtext { min-height: 44px; min-width: 0; }
    :host ::ng-deep .p-select { min-height: 44px; align-items: center; }
  `,
})
export class TabelaNpcComponent implements OnDestroy {
  private readonly api = inject(NpcTabelaApiService);
  private readonly partes = inject(PartesJogoService);
  private readonly confirmacao = inject(ConfirmationService);
  private readonly toast = inject(ToastService);
  protected readonly tela = inject(TelaCelular);
  private readonly router = inject(Router);
  /** A tela de dificuldades recria a tabela quando o jogo muda */
  private readonly jogoId = inject(CurrentGameService).currentGameId()!;

  /** A tabela como está na tela, para o detalhe da dificuldade */
  readonly mudou = output<TabelaNpc>();

  protected readonly estado = signal<'carregando' | 'pronta' | 'erro' | 'sem'>('carregando');
  private readonly confirmada = signal<TabelaNpc | null>(null);
  private readonly enviando = signal<Mexidas | null>(null);
  private readonly pendente = signal<Mexidas | null>(null);
  private espera: ReturnType<typeof setTimeout> | null = null;

  protected readonly etapaEscolhida = signal(0);
  protected readonly campo = signal<Campo>('atributos');
  protected readonly acoes = signal<MenuItem[]>([]);
  protected readonly nivelDaSoma = signal<number | null>(null);
  protected readonly soma = signal<number | null>(null);
  /** A grade rola para o lado, e a barra pode nem aparecer */
  protected readonly maisADireita = signal(false);

  protected readonly comRenascimento = computed(() => this.partes.ligada('RENASCIMENTO', this.jogoId));
  protected readonly campos = computed<{ label: string; value: Campo }[]>(() => [
    { label: 'Atributos', value: 'atributos' },
    ...(this.comRenascimento() ? [{ label: 'Glória', value: 'gloria' as const }] : []),
  ]);

  /** O que está na tela: o gravado, mais o que ainda vai */
  protected readonly vista = computed<TabelaNpc | null>(() => {
    const base = this.confirmada();
    if (!base) return null;
    const mexidas = juntar(this.enviando(), this.pendente()?.values() ?? []);
    if (mexidas.size === 0) return base;
    const linhas = base.linhas.map((linha): LinhaTabelaNpc => ({
      nivel: linha.nivel,
      celulas: linha.celulas.map((celula, i) => {
        const m = mexidas.get(chave(base.etapas[i], linha.nivel));
        if (!m) return celula;
        const valor = (campo: Campo) => (m[campo] === undefined ? celula[campo] : (m[campo] ?? padraoDe(celula, campo)));
        return { ...celula, atributos: valor('atributos'), gloria: valor('gloria') };
      }),
    }));
    return { etapas: base.etapas, linhas };
  });

  protected readonly etapas = computed(() =>
    (this.vista()?.etapas ?? []).map((e, value) => ({ label: nomeDaEtapa(e.renascimentos, e.ascensoes), value })),
  );
  /** A etapa escolhida pode deixar de existir ao gravar de novo */
  protected readonly etapaDaLista = computed(() => (this.etapaEscolhida() < this.etapas().length ? this.etapaEscolhida() : 0));
  protected readonly gravando = computed(() => !!this.enviando() || !!this.pendente());
  protected readonly algoMudado = computed(() =>
    !!this.vista()?.linhas.some((l) => l.celulas.some((c) => mudada(c, 'atributos') || mudada(c, 'gloria'))),
  );

  protected readonly foiMudada = mudada;
  protected readonly trilha = (_: number, linha: LinhaTabelaNpc) => linha.nivel;

  constructor() {
    this.carregar();
    this.vigiarRolagem();
    effect(() => {
      const tabela = this.vista();
      if (tabela) this.mudou.emit(tabela);
    });
  }

  private vigiarRolagem(): void {
    const tela = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    const medir = () => {
      const grade = tela.querySelector('.p-datatable-table-container');
      this.maisADireita.set(!!grade && grade.scrollWidth - grade.clientWidth - grade.scrollLeft > 1);
    };
    // Na captura: rolagem não sobe até aqui
    tela.addEventListener('scroll', medir, true);
    const tamanho = typeof ResizeObserver === 'function' ? new ResizeObserver(medir) : null;
    tamanho?.observe(tela);
    inject(DestroyRef).onDestroy(() => {
      tela.removeEventListener('scroll', medir, true);
      tamanho?.disconnect();
    });
  }

  protected irParaNiveis(): void {
    this.router.navigate(['/mestre/config/niveis']);
  }

  ngOnDestroy(): void {
    this.pararEspera();
    // Sair da tela não perde o que ainda esperava a vez
    if (this.pendente()) this.enviarPendente(true);
  }

  protected carregar(): void {
    this.estado.set('carregando');
    this.api.tabela(this.jogoId).subscribe({
      next: (tabela) => {
        this.confirmada.set(tabela);
        this.estado.set('pronta');
      },
      // 404: servidor sem a tabela
      error: (erro) => this.estado.set(erro?.status === 404 ? 'sem' : 'erro'),
    });
  }

  protected dicaDoPadrao(celula: CelulaTabelaNpc): string {
    return `Mudou. Padrão: ${padraoDe(celula, this.campo())}.`;
  }

  protected leitura(nivel: number, i: number, celula: CelulaTabelaNpc): string {
    const texto = `Nível ${nivel}, ${this.etapas()[i]?.label}: ${celula[this.campo()]}`;
    return mudada(celula, this.campo()) ? `${texto}. ${this.dicaDoPadrao(celula)}` : texto;
  }

  /** Vale ao sair do campo: vazio volta ao padrão; o que não é número é desfeito */
  protected escrever(alvo: EventTarget | null, nivel: number, i: number, campo: Campo): void {
    const entrada = alvo as HTMLInputElement;
    const atual = this.celula(nivel, i);
    if (!atual) return;
    const texto = entrada.value.trim();
    if (texto === '' || /^\d+$/.test(texto)) {
      const novo = texto === '' ? padraoDe(atual, campo) : Math.min(Number(texto), MAXIMO);
      if (novo !== atual[campo]) {
        this.mexer([{ ...this.vista()!.etapas[i], nivel, [campo]: texto === '' ? null : novo }]);
      }
    }
    this.desistir(entrada, nivel, i, campo);
  }

  protected desistir(alvo: EventTarget | null, nivel: number, i: number, campo: Campo): void {
    const atual = this.celula(nivel, i);
    if (atual) (alvo as HTMLInputElement).value = String(atual[campo]);
  }

  protected abrirAcoes(evento: Event, nivel: number, menu: Menu): void {
    this.acoes.set([
      { label: 'Somar ou tirar da linha', icon: 'pi pi-plus', command: () => this.abrirSoma(nivel) },
      { label: 'Voltar a linha ao padrão', icon: 'pi pi-undo', command: () => this.voltarLinha(nivel) },
    ]);
    menu.toggle(evento);
  }

  protected abrirSoma(nivel: number): void {
    this.soma.set(null);
    this.nivelDaSoma.set(nivel);
  }

  protected fecharSoma(): void {
    this.nivelDaSoma.set(null);
  }

  /** O mesmo número em todas as etapas do nível, no que está à mostra */
  protected somar(): void {
    const nivel = this.nivelDaSoma();
    const quanto = Math.trunc(Number(this.soma()) || 0);
    this.fecharSoma();
    if (nivel === null || quanto === 0) return;
    const campo = this.comRenascimento() ? this.campo() : 'atributos';
    this.mexerNaLinha(nivel, (celula) => {
      const novo = Math.min(Math.max(celula[campo] + quanto, 0), MAXIMO);
      return novo === celula[campo] ? null : { [campo]: novo };
    });
  }

  protected voltarLinha(nivel: number): void {
    this.mexerNaLinha(nivel, (celula) =>
      mudada(celula, 'atributos') || mudada(celula, 'gloria') ? { atributos: null, gloria: null } : null,
    );
  }

  protected pedirPadrao(): void {
    this.confirmacao.confirm({
      header: 'Voltar tudo ao padrão',
      message: 'Todas as células que você mudou voltam ao padrão.',
      acceptButtonProps: { label: 'Voltar tudo ao padrão' },
      rejectButtonProps: { label: 'Cancelar', severity: 'secondary', outlined: true },
      accept: () => {
        if (!this.gravando()) this.enviar(new Map(), { voltarAoPadrao: true });
      },
    });
  }

  private celula(nivel: number, i: number): CelulaTabelaNpc | undefined {
    return this.vista()?.linhas.find((l) => l.nivel === nivel)?.celulas[i];
  }

  private mexerNaLinha(nivel: number, mudanca: (c: CelulaTabelaNpc) => Partial<Mexida> | null): void {
    const tabela = this.vista();
    const linha = tabela?.linhas.find((l) => l.nivel === nivel);
    const mexidas = (linha?.celulas ?? []).flatMap((celula, i) => {
      const parte = mudanca(celula);
      return parte ? [{ ...tabela!.etapas[i], nivel, ...parte }] : [];
    });
    if (mexidas.length) this.mexer(mexidas);
  }

  private mexer(mexidas: Mexida[]): void {
    this.pendente.update((p) => juntar(p, mexidas));
    this.pararEspera();
    this.espera = setTimeout(() => {
      this.espera = null;
      this.enviarPendente();
    }, ESPERA);
  }

  /** Um pedido por vez: o que mudar no caminho vai no seguinte. Ao sair da tela, vai já */
  private enviarPendente(saindo = false): void {
    const parte = this.pendente();
    if (!parte || (this.enviando() && !saindo)) return;
    const juntas = juntar(this.enviando(), parte.values());
    const celulas = [...parte.keys()].flatMap((k) => {
      const { renascimentos, ascensoes, nivel } = juntas.get(k)!;
      const i = this.vista()!.etapas.findIndex((e) => e.renascimentos === renascimentos && e.ascensoes === ascensoes);
      const celula = this.celula(nivel, i);
      if (!celula) return [];
      return [{
        renascimentos,
        ascensoes,
        nivel,
        atributos: mudada(celula, 'atributos') ? celula.atributos : null,
        gloria: mudada(celula, 'gloria') ? celula.gloria : null,
      }];
    });
    this.enviar(juntas, { celulas });
  }

  private enviar(parte: Mexidas, pedido: MudancaTabelaNpc): void {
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
