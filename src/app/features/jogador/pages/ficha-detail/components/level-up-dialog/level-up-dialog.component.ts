import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  input,
  OnInit,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { concat, forkJoin, Observable, switchMap, tap, toArray } from 'rxjs';
import { ConfirmationService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { Dialog, DialogModule } from 'primeng/dialog';
import { MessageModule } from 'primeng/message';
import { ProgressBarModule } from 'primeng/progressbar';
import { SkeletonModule } from 'primeng/skeleton';
import { StepperModule } from 'primeng/stepper';

import { aplicarDistribuicao, comBrutos, MudancasDistribuicao, RegrasCalculo, saldoDePontos, SnapshotFicha } from '@core/calculo/calculo-ficha';
import { Ficha, FichaResumo } from '@core/models/ficha.model';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { FichasApiService } from '@core/services/api/fichas-api.service';
import { ToastService } from '@services/toast.service';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { AjudaComponent } from '@shared/ajuda/ajuda.component';
import {
  DistribuidorPontosComponent,
  ItemDistribuivel,
  MudancaPontos,
} from '@shared/components/distribuidor-pontos/distribuidor-pontos.component';
import { EmptyStateComponent } from '@shared/components/empty-state.component';
import { StepVantagensComponent } from '../../../ficha-form/steps/step-vantagens/step-vantagens.component';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { menos } from '@shared/sinal-de-menos';

type Passo = 'atributos' | 'aptidoes' | 'vantagens';

const ROTULOS: Record<Passo, string> = { atributos: 'Atributos', aptidoes: 'Aptidões', vantagens: 'Vantagens' };

const pontos = (n: number) => `${n} ${n === 1 ? 'ponto' : 'pontos'}`;

/**
 * Subir de nível: os três tipos de ponto sem sair do diálogo.
 * Carrega tudo sozinho pela `fichaId`; o erro de gravação é mostrado pelo interceptor HTTP.
 */
@Component({
  selector: 'app-level-up-dialog',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [ConfirmationService],
  imports: [
    VOLTAR_FECHA,
    AjudaComponent,
    ButtonModule,
    ConfirmDialogModule,
    DialogModule,
    DistribuidorPontosComponent,
    EmptyStateComponent,
    MessageModule,
    ProgressBarModule,
    SkeletonModule,
    StepperModule,
    StepVantagensComponent,
  ],
  styles: `
    :host ::ng-deep .p-dialog-footer .p-button {
      min-height: 44px;
    }

    /* O saldo acompanha a rolagem: no celular os últimos atributos ficam longe dele */
    .saldo {
      position: sticky;
      top: 0;
      z-index: 2;
      background: var(--p-dialog-background);
    }
  `,
  template: `
    <p-confirmdialog key="subirNivel" [style]="{ width: 'min(28rem, 92vw)' }" />

    <p-dialog
      #dialogo
      [visible]="aberto()"
      (visibleChange)="aoMudarVisibilidade($event, dialogo)"
      [modal]="true"
      [closable]="!salvando() && !comprando()"
      [closeOnEscape]="!salvando() && !comprando()"
      [draggable]="false"
      [resizable]="false"
      [style]="{ width: '56rem', maxWidth: '95vw' }"
    >
      <ng-template #header>
        <div class="flex align-items-center gap-1 min-w-0">
          <h2 class="flex flex-wrap column-gap-2 min-w-0 text-2xl font-semibold m-0">
            @if (ajuste()) {
              Ajustar pontos de {{ nome() }}
            } @else {
              <span class="min-w-0 white-space-nowrap overflow-hidden text-overflow-ellipsis" [title]="nome()">{{ nome() }}</span>&ngsp;
              <span class="white-space-nowrap">chegou ao nível {{ nivel() }}</span>
            }
          </h2>
          <app-ajuda chave="subirNivel.tela" [valores]="valoresAjuda()" />
        </div>
      </ng-template>

      @if (carregando()) {
        <div class="flex flex-column gap-3" aria-busy="true">
          @for (i of [1, 2, 3, 4]; track i) {
            <p-skeleton height="4rem" />
          }
        </div>
      } @else if (falhou()) {
        <div role="alert">
          <app-empty-state
            icon="pi pi-exclamation-circle"
            message="Não foi possível carregar a ficha"
            description="Confira a conexão e tente de novo."
            actionLabel="Tentar novamente"
            (action)="carregar()"
          />
        </div>
      } @else if (passos().length === 0) {
        <p class="m-0 text-center py-4">Nível {{ nivel() }}! Nada para distribuir desta vez.</p>
      } @else {
        <p class="mt-0 mb-2" data-testid="efeito">{{ efeito() }}</p>
        <p class="text-sm text-color-secondary mt-0 mb-3">{{ ganhos() }}</p>

        @if (!ajuste() || passos().length > 1) {
          @if (celular()) {
            <div class="flex align-items-center gap-3 mb-2">
              <span class="font-semibold white-space-nowrap">Passo {{ indice() + 1 }} de {{ passos().length }}: {{ rotulo(passo()!) }}</span>
              <p-progressbar
                class="flex-1"
                [value]="((indice() + 1) * 100) / passos().length"
                [showValue]="false"
                [style]="{ height: '6px' }"
                aria-hidden="true"
              />
            </div>
          } @else {
          <p-stepper [value]="indice() + 1" [linear]="true">
            <p-step-list>
              @for (p of passos(); track p; let i = $index) {
                <p-step [value]="i + 1">{{ rotulo(p) }}</p-step>
              }
            </p-step-list>
          </p-stepper>
          }
        }

        @switch (passo()) {
          @case ('atributos') {
            @if (npc()) {
              <p class="my-3 text-color-secondary">NPC não tem limite de pontos.</p>
            } @else {
              @if (saldoAtributos() < 0) {
                <p-message severity="warn" icon="pi pi-exclamation-triangle" styleClass="mt-3">{{ excesso(saldoAtributos()) }}</p-message>
              }
              <div class="saldo py-2 mb-2" role="status">
                <div class="text-sm text-color-secondary">
                  Pontos para distribuir
                  @if (teto() !== null) {
                    · limite por atributo {{ teto() }}
                  }
                </div>
                <div class="text-5xl md:text-6xl font-bold">{{ menos(saldoAtributos()) }}</div>
              </div>
            }
            <app-distribuidor-pontos
              [itens]="itensAtributos()"
              [restantes]="saldoAtributos()"
              [teto]="teto()"
              [semLimite]="npc()"
              (mudou)="mudarAtributos($event)"
            />
          }
          @case ('aptidoes') {
            @if (npc()) {
              <p class="my-3 text-color-secondary">NPC não tem limite de pontos.</p>
            } @else {
              @if (saldoAptidoes() < 0) {
                <p-message severity="warn" icon="pi pi-exclamation-triangle" styleClass="mt-3">{{ excesso(saldoAptidoes()) }}</p-message>
              }
              <div class="saldo py-2 mb-2" role="status">
                <div class="text-sm text-color-secondary">Pontos para distribuir</div>
                <div class="text-5xl md:text-6xl font-bold">{{ menos(saldoAptidoes()) }}</div>
              </div>
            }
            <app-distribuidor-pontos
              [itens]="itensAptidoes()"
              [restantes]="saldoAptidoes()"
              [semLimite]="npc()"
              (mudou)="mudarAptidoes($event)"
            />
          }
          @case ('vantagens') {
            <app-step-vantagens
              [fichaId]="fichaId()"
              [jogoId]="jogoId()"
              [pontosDisponiveis]="pontosVantagem()"
              (pontosAtualizados)="aoComprar($event)"
              (comprando)="comprando.set($event)"
            />
          }
        }
      }

      <ng-template #footer>
        <div class="flex gap-2 w-full justify-content-between">
          @if (!carregando() && !falhou() && passos().length === 0) {
            <span></span>
            <p-button label="Fechar" (onClick)="fechado.emit()" />
          } @else {
            @if (indice() === 0) {
              <p-button label="Depois" severity="secondary" [text]="true" [disabled]="salvando() || comprando()" (onClick)="tentarFechar()" />
            } @else {
              <p-button label="Voltar" severity="secondary" [text]="true" [disabled]="salvando() || comprando()" (onClick)="voltar()" />
            }
            <p-button
              [label]="rotuloPrincipal()"
              [loading]="salvando()"
              [disabled]="carregando() || falhou() || salvando() || comprando()"
              (onClick)="avancar()"
            />
          }
        </div>
      </ng-template>
    </p-dialog>
  `,
})
export class LevelUpDialogComponent implements OnInit {
  protected readonly menos = menos;
  private fichasApi = inject(FichasApiService);
  private readonly partes = inject(PartesJogoService);
  protected readonly valoresAjuda = computed(() => ({
    maximos: this.partes.ligada('ESSENCIA', this.jogoId()) ? 'vida e de essência' : 'vida',
    pontos: this.partes.ligada('APTIDOES', this.jogoId())
      ? '3 de atributo, 3 de aptidão, 2 de vantagem' : '3 de atributo, 2 de vantagem',
  }));
  protected readonly celular = inject(TelaCelular).celular;
  private configApi = inject(ConfigApiService);
  private toastService = inject(ToastService);
  private confirmationService = inject(ConfirmationService);
  private destroyRef = inject(DestroyRef);

  fichaId = input.required<number>();
  /** Só para o título enquanto a ficha não chega */
  nivelNovo = input<number>();
  fichaNome = input<string>();
  /** Aberto para retirar pontos a mais, e não por subida de nível */
  ajuste = input(false);

  fechado = output<void>();
  distribuicaoSalva = output<void>();
  navegarParaVantagens = output<void>();

  protected readonly aberto = signal(true);
  protected readonly carregando = signal(true);
  protected readonly falhou = signal(false);
  protected readonly salvando = signal(false);
  protected readonly falhouAoSalvar = signal(false);
  protected readonly comprando = signal(false);
  protected readonly passos = signal<Passo[]>([]);
  protected readonly indice = signal(0);

  private readonly ficha = signal<Ficha | null>(null);
  private readonly resumo = signal<FichaResumo | null>(null);
  private readonly snapshot = signal<SnapshotFicha | null>(null);
  private readonly regras = signal<RegrasCalculo | null>(null);
  private readonly tipos = signal<ReadonlyMap<number, string>>(new Map());
  protected readonly teto = signal<number | null>(null);
  /** Como a ficha estava ao abrir: é o "antes" do que mudou */
  private readonly inicio = signal<{ snapshot: SnapshotFicha; resumo: FichaResumo } | null>(null);

  /** Valores na tela do que a pessoa mexeu; atributo é base + nível */
  private readonly novosAtributos = signal<ReadonlyMap<number, number>>(new Map());
  private readonly novasAptidoes = signal<ReadonlyMap<number, number>>(new Map());

  protected readonly passo = computed<Passo | null>(() => this.passos()[this.indice()] ?? null);
  protected readonly npc = computed(() => this.ficha()?.isNpc ?? false);
  protected readonly jogoId = computed(() => this.ficha()?.jogoId ?? 0);
  protected readonly nivel = computed(() => this.ficha()?.nivel ?? this.nivelNovo());
  protected readonly nome = computed(() => this.ficha()?.nome ?? this.fichaNome() ?? 'Personagem');
  protected readonly pontosVantagem = computed(() => this.resumo()?.pontosVantagemDisponiveis ?? 0);

  protected readonly saldoAtributos = computed(() => {
    const atributos = this.snapshot()?.atributos ?? [];
    const novos = this.novosAtributos();
    return (
      saldoDePontos(
        this.resumo()?.pontosAtributoDisponiveis ?? 0,
        atributos.map((a) => a.base + a.nivel),
        atributos.map((a) => novos.get(a.fichaAtributoId) ?? a.base + a.nivel),
        this.npc(),
      ) ?? 0
    );
  });

  protected readonly saldoAptidoes = computed(() => {
    const aptidoes = this.snapshot()?.aptidoes ?? [];
    const novas = this.novasAptidoes();
    return (
      saldoDePontos(
        this.resumo()?.pontosAptidaoDisponiveis ?? 0,
        aptidoes.map((a) => a.base),
        aptidoes.map((a) => novas.get(a.id) ?? a.base),
        this.npc(),
      ) ?? 0
    );
  });

  protected readonly itensAtributos = computed<ItemDistribuivel[]>(() => {
    // Quem distribuiu a mais pode diminuir o que já estava gravado
    const devendo = (this.resumo()?.pontosAtributoDisponiveis ?? 0) < 0;
    return (this.snapshot()?.atributos ?? []).map((a) => ({
      id: a.fichaAtributoId,
      nome: a.nome,
      sigla: a.abreviacao ?? undefined,
      valor: this.novosAtributos().get(a.fichaAtributoId) ?? a.base + a.nivel,
      minimo: devendo ? 0 : a.base + a.nivel,
      fixo: 0,
      detalhe: `era ${a.base + a.nivel}`,
    }));
  });

  protected readonly itensAptidoes = computed<ItemDistribuivel[]>(() => {
    const devendo = (this.resumo()?.pontosAptidaoDisponiveis ?? 0) < 0;
    return (this.snapshot()?.aptidoes ?? []).map((a) => ({
      id: a.id,
      nome: a.aptidaoNome,
      grupo: this.tipos().get(a.aptidaoConfigId),
      valor: this.novasAptidoes().get(a.id) ?? a.base,
      minimo: devendo ? 0 : a.base,
      fixo: 0,
      detalhe: `era ${a.base}`,
    }));
  });

  private readonly mudancas = computed<MudancasDistribuicao>(() => {
    const atributos: MudancasDistribuicao['atributos'] = {};
    for (const a of this.snapshot()?.atributos ?? []) {
      const valor = this.novosAtributos().get(a.fichaAtributoId);
      if (valor === undefined || valor === a.base + a.nivel) continue;
      // Os pontos entram no nível; a base só diminui quando não sobra nível para tirar
      const base = Math.min(a.base, valor);
      atributos[a.fichaAtributoId] = { base, nivel: valor - base };
    }
    const aptidoes: MudancasDistribuicao['aptidoes'] = {};
    for (const a of this.snapshot()?.aptidoes ?? []) {
      const valor = this.novasAptidoes().get(a.id);
      if (valor !== undefined && valor !== a.base) aptidoes[a.id] = valor;
    }
    return { atributos, aptidoes };
  });

  private readonly alterado = computed(() => {
    const { atributos, aptidoes } = this.mudancas();
    return Object.keys(atributos).length + Object.keys(aptidoes).length > 0;
  });

  private readonly previa = computed(() => {
    const snapshot = this.snapshot();
    const regras = this.regras();
    return snapshot && regras ? aplicarDistribuicao(snapshot, this.mudancas(), regras) : null;
  });

  /** Vida e essência antes e depois, e os ímpetos que a distribuição mudou */
  protected readonly efeito = computed(() => {
    const antes = this.inicio()?.snapshot;
    const depois = this.previa();
    if (!antes || !depois) return '';
    const partes = [
      `Vida ${antes.vida.vidaTotal} → ${depois.vida.vidaTotal}`,
    ];
    if (antes.essencia && depois.essencia) {
      partes.push(`Essência ${antes.essencia.total} → ${depois.essencia.total}`);
    }
    for (const atributo of depois.atributos) {
      const era = antes.atributos.find((a) => a.fichaAtributoId === atributo.fichaAtributoId);
      if (era && era.impeto !== atributo.impeto) {
        partes.push(`Ímpeto de ${atributo.nome} ${menos(era.impeto)} → ${menos(atributo.impeto)}`);
      }
    }
    return partes.join(' · ');
  });

  protected readonly ganhos = computed(() => {
    const resumo = this.inicio()?.resumo;
    if (!resumo) return '';
    const ganhos: [number, string][] = [
      [resumo.pontosAtributoDisponiveis, 'de atributo'],
      [resumo.pontosAptidaoDisponiveis, 'de aptidão'],
      [resumo.pontosVantagemDisponiveis, 'de vantagem'],
    ];
    const com = ganhos.filter(([n]) => n > 0).map(([n, tipo]) => `${pontos(n)} ${tipo}`);
    return com.length ? `Para gastar: ${com.join(', ')}.` : '';
  });

  protected readonly rotuloPrincipal = computed(() => {
    if (this.falhouAoSalvar()) return 'Tentar novamente';
    return this.indice() >= this.passos().length - 1 ? 'Concluir' : 'Salvar e avançar';
  });

  ngOnInit(): void {
    this.carregar();
  }

  protected rotulo(passo: Passo): string {
    const saldo = {
      atributos: this.saldoAtributos(),
      aptidoes: this.saldoAptidoes(),
      vantagens: this.pontosVantagem(),
    }[passo];
    return this.npc() ? ROTULOS[passo] : `${ROTULOS[passo]} (${saldo})`;
  }

  protected excesso(saldo: number): string {
    return `Você distribuiu ${pontos(-saldo)} a mais.`;
  }

  protected carregar(): void {
    this.carregando.set(true);
    this.falhou.set(false);

    this.fichasApi
      .getFicha(this.fichaId())
      .pipe(
        switchMap((ficha) =>
          forkJoin({
            niveis: this.configApi.listNiveis(ficha.jogoId),
            atributos: this.configApi.listAtributos(ficha.jogoId),
            aptidoes: this.configApi.listAptidoes(ficha.jogoId),
            bonus: this.configApi.listBonus(ficha.jogoId),
            membros: this.configApi.listMembrosCorpo(ficha.jogoId),
            papeis: this.partes.ler(ficha.jogoId),
          }).pipe(
            tap((config) => {
              this.ficha.set(ficha);
              this.regras.set({
                atributoVidaId: config.papeis.atributoVidaId ?? null,
                atributoEssenciaId: config.papeis.atributoEssenciaId ?? null,
                formulasImpeto: Object.fromEntries(config.atributos.map((a) => [a.id, a.formulaImpeto])),
                formulasBonus: Object.fromEntries(config.bonus.map((b) => [b.id, b.formulaBase])),
                porcentagensMembros: Object.fromEntries(config.membros.map((m) => [m.id, m.porcentagemVida])),
              });
              this.tipos.set(new Map(config.aptidoes.map((a) => [a.id, a.tipoAptidaoNome ?? 'Geral'])));
              this.teto.set(config.niveis.find((n) => n.nivel === ficha.nivel)?.limitadorAtributo ?? null);
              if (config.niveis.length === 0) {
                this.toastService.info('Este jogo não tem níveis configurados. Peça ao Mestre para cadastrá-los.');
                this.fechado.emit();
              }
            }),
          ),
        ),
        switchMap(() => this.lerValores()),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => {
          const resumo = this.resumo()!;
          this.inicio.set({ snapshot: this.snapshot()!, resumo });
          const com: [Passo, boolean][] = [
            ['atributos', resumo.pontosAtributoDisponiveis !== 0],
            ['aptidoes', resumo.pontosAptidaoDisponiveis !== 0],
            ['vantagens', resumo.pontosVantagemDisponiveis > 0],
          ];
          const aptidoes = this.partes.ligada('APTIDOES', this.jogoId());
          this.passos.set(com.filter(([passo, tem]) => (tem || this.npc()) && (aptidoes || passo !== 'aptidoes'))
            .map(([passo]) => passo));
          this.indice.set(0);
          this.carregando.set(false);
        },
        error: () => {
          this.carregando.set(false);
          this.falhou.set(true);
        },
      });
  }

  /** Saldos e valores gravados; da tela só sai o que acabou de ser gravado */
  private lerValores(gravados: ReadonlySet<Passo> = new Set()): Observable<unknown> {
    const id = this.fichaId();
    return forkJoin({
      resumo: this.fichasApi.getFichaResumo(id),
      previa: this.fichasApi.previewFicha(id, {}),
      aptidoes: this.fichasApi.getAptidoes(id),
    }).pipe(
      tap(({ resumo, previa, aptidoes }) => {
        this.resumo.set(resumo);
        const base = { ...previa, aptidoes, rascunho: this.ficha()?.status === 'RASCUNHO' } as SnapshotFicha;
        this.snapshot.set(comBrutos(base, resumo));
        if (gravados.has('atributos')) this.novosAtributos.set(new Map());
        if (gravados.has('aptidoes')) this.novasAptidoes.set(new Map());
      }),
    );
  }

  protected mudarAtributos(mudancas: MudancaPontos[]): void {
    this.falhouAoSalvar.set(false);
    this.novosAtributos.set(new Map(mudancas.map((m) => [m.id, m.valor])));
  }

  protected mudarAptidoes(mudancas: MudancaPontos[]): void {
    this.falhouAoSalvar.set(false);
    this.novasAptidoes.set(new Map(mudancas.map((m) => [m.id, m.valor])));
  }

  protected aoComprar(saldo: number): void {
    this.resumo.update((r) => r && { ...r, pontosVantagemDisponiveis: saldo });
    this.distribuicaoSalva.emit();
  }

  protected voltar(): void {
    this.falhouAoSalvar.set(false);
    this.indice.update((i) => i - 1);
  }

  protected avancar(): void {
    const gravacoes = this.gravacoes();
    if (!gravacoes.length) {
      this.seguir();
      return;
    }
    this.salvando.set(true);
    this.falhouAoSalvar.set(false);
    const gravados = new Set<Passo>();
    concat(...gravacoes.map(([passo, pedido]) => pedido.pipe(tap(() => gravados.add(passo)))))
      .pipe(toArray(), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.reler(gravados, () => this.seguir()),
        error: () => {
          const falhar = () => this.falhouAoSalvar.set(true);
          if (gravados.size) {
            this.reler(gravados, falhar);
          } else {
            this.salvando.set(false);
            falhar();
          }
        },
      });
  }

  private reler(gravados: ReadonlySet<Passo>, depois: () => void): void {
    this.distribuicaoSalva.emit();
    this.lerValores(gravados)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.salvando.set(false);
          depois();
        },
        error: () => {
          this.salvando.set(false);
          this.falhou.set(true);
        },
      });
  }

  /**
   * Tudo o que está pendente, de qualquer passo, e nunca uma lista vazia.
   * Só vai o que a pessoa edita: outros, sorte e classe são calculados ou do Mestre.
   */
  private gravacoes(): [Passo, Observable<unknown>][] {
    const snapshot = this.snapshot();
    if (!snapshot) return [];
    const { atributos, aptidoes } = this.mudancas();
    const dtoAtributos = snapshot.atributos
      .filter((a) => atributos[a.fichaAtributoId])
      .map((a) => ({
        atributoConfigId: a.atributoConfigId,
        base: atributos[a.fichaAtributoId].base!,
        nivel: atributos[a.fichaAtributoId].nivel!,
      }));
    const dtoAptidoes = snapshot.aptidoes
      .filter((a) => aptidoes[a.id] !== undefined)
      .map((a) => ({ aptidaoConfigId: a.aptidaoConfigId, base: aptidoes[a.id] }));

    const gravacoes: [Passo, Observable<unknown>][] = [];
    if (dtoAtributos.length) {
      gravacoes.push(['atributos', this.fichasApi.atualizarAtributos(this.fichaId(), dtoAtributos)]);
    }
    if (dtoAptidoes.length) {
      gravacoes.push(['aptidoes', this.fichasApi.atualizarAptidoes(this.fichaId(), dtoAptidoes)]);
    }
    return gravacoes;
  }

  private seguir(): void {
    if (this.indice() >= this.passos().length - 1) this.fechado.emit();
    else this.indice.update((i) => i + 1);
  }

  protected tentarFechar(): void {
    if (this.alterado()) {
      this.confirmationService.confirm({
        key: 'subirNivel',
        header: 'Descartar a distribuição?',
        message: 'O que você distribuiu e não salvou será perdido.',
        acceptLabel: 'Descartar',
        rejectLabel: 'Continuar',
        rejectButtonStyleClass: 'p-button-secondary p-button-outlined',
        accept: () => this.fechado.emit(),
        reject: () => this.aberto.set(true),
      });
      return;
    }
    const sobra = this.saldoAtributos() > 0 || this.saldoAptidoes() > 0 || this.pontosVantagem() > 0;
    if (sobra && !this.npc()) {
      this.toastService.info('Os pontos ficam guardados. Você distribui quando quiser.');
    }
    this.fechado.emit();
  }

  protected aoMudarVisibilidade(visivel: boolean, dialogo: Dialog): void {
    if (visivel) return;
    // O p-dialog liga o Esc só ao abrir e não relê o closeOnEscape: desfaz o fechamento
    if (this.salvando() || this.comprando()) {
      dialogo.visible = true;
      return;
    }
    // O p-dialog já se fechou por dentro: espelha para poder reabrir em "Continuar"
    this.aberto.set(false);
    this.tentarFechar();
  }
}
