import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { ConfirmationService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { MessageModule } from 'primeng/message';
import { SkeletonModule } from 'primeng/skeleton';
import { catchError, forkJoin, of, switchMap } from 'rxjs';

import {
  AnterioresDto, AnterioresResposta, Ficha, FichaPreview, FichaResumo,
} from '@core/models/ficha.model';
import { Escada, EscadaApiService } from '@core/services/api/escada-api.service';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { FichasApiService } from '@core/services/api/fichas-api.service';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { ToastService } from '@services/toast.service';
import { BarraAcoesComponent, AcaoBarra } from '@shared/components/barra-acoes/barra-acoes.component';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { EmptyStateComponent } from '@shared/components/empty-state.component';
import { PageHeaderComponent } from '@shared/components/page-header/page-header.component';
import { menos } from '@shared/sinal-de-menos';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';

const ESPERA = 400;

interface Valores {
  base: number;
  nivel: number;
  outros: number;
}

/** O Mestre põe no aplicativo quem já renasceu antes, com atributos e pontos dos ciclos passados */
@Component({
  selector: 'app-ficha-renascimentos-anteriores',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [ConfirmationService],
  imports: [
    VOLTAR_FECHA, FormsModule, ButtonModule, ConfirmDialogModule, InputNumberModule, MessageModule, SkeletonModule,
    BarraAcoesComponent, EmptyStateComponent, PageHeaderComponent,
  ],
  template: `
    <div class="p-3 md:p-5 flex flex-column gap-4 pagina">
      <app-page-header title="Já renasceu antes" [backRoute]="'/mestre/fichas/' + fichaId" />

      @if (falhou()) {
        <div role="alert">
          <app-empty-state icon="pi pi-exclamation-circle" message="Não foi possível abrir"
            description="Confira a conexão e tente de novo." actionLabel="Tentar novamente" (action)="carregar()" />
        </div>
      } @else if (!ficha()) {
        <div class="flex flex-column gap-3" aria-busy="true">
          @for (i of [1, 2, 3]; track i) {
            <p-skeleton height="6rem" />
          }
        </div>
      } @else if (pedeXp()) {
        <p class="m-0 text-xl font-semibold">Agora dê o XP do ciclo atual.</p>
        <p-button class="align-self-start" label="Conceder XP" (onClick)="concederXp()" />
      } @else {
        <p class="m-0 font-semibold">{{ ficha()!.nome }}</p>

        <section class="flex flex-column gap-2" aria-labelledby="ant-vezes">
          <h2 id="ant-vezes" class="text-2xl font-semibold m-0">Quantas vezes</h2>
          <div class="flex align-items-center gap-2">
            <label for="ant-renascimentos" class="rotulo">Renascimentos</label>
            <p-inputnumber inputId="ant-renascimentos" styleClass="numero" [showButtons]="true" buttonLayout="horizontal"
              incrementButtonIcon="pi pi-plus" decrementButtonIcon="pi pi-minus" [min]="0" [max]="limiteRenascimentos()"
              inputmode="numeric" [ngModel]="renascimentos()" (ngModelChange)="mudarVezes($event, ascensoes())" />
            <span class="text-color-secondary">de {{ limiteRenascimentos() }}</span>
          </div>
          @if (limiteAscensoes()) {
            <div class="flex align-items-center gap-2">
              <label for="ant-ascensoes" class="rotulo">Ascensões</label>
              <p-inputnumber inputId="ant-ascensoes" styleClass="numero" [showButtons]="true" buttonLayout="horizontal"
                incrementButtonIcon="pi pi-plus" decrementButtonIcon="pi pi-minus" [min]="0"
                [max]="renascimentos() >= limiteRenascimentos() ? limiteAscensoes() : 0"
                inputmode="numeric" [ngModel]="ascensoes()" (ngModelChange)="mudarVezes(renascimentos(), $event)" />
              <span class="text-color-secondary">de {{ limiteAscensoes() }}</span>
            </div>
            @if (renascimentos() < limiteRenascimentos()) {
              <p class="m-0 text-sm text-color-secondary">A ascensão vem depois do {{ limiteRenascimentos() }}º renascimento.</p>
            }
          }
        </section>

        <section class="flex flex-column gap-3" aria-labelledby="ant-atributos">
          <h2 id="ant-atributos" class="text-2xl font-semibold m-0">Atributos</h2>
          <p class="m-0 text-sm text-color-secondary">
            Base fica para sempre. Nível é o que ganhou no ciclo atual. Outros já inclui o que vem da raça, dos itens e dos efeitos:
            some a isso o que veio dos renascimentos.
          </p>
          @for (a of atributos(); track a.atributoConfigId) {
            <div class="linha">
              <div class="nome">
                <span class="block font-semibold">{{ a.nome }}</span>
                <span class="block text-sm text-color-secondary">total {{ totalDe(a) }}</span>
              </div>
              @for (campo of campos; track campo.id) {
                <div class="flex flex-column gap-1">
                  <label [for]="'ant-' + campo.id + '-' + a.atributoConfigId" class="text-sm text-color-secondary">{{ campo.rotulo }}</label>
                  <p-inputnumber [inputId]="'ant-' + campo.id + '-' + a.atributoConfigId" styleClass="curto"
                    [min]="campo.id === 'outros' ? deFora(a) : 0"
                    [useGrouping]="false" inputmode="numeric" [ngModel]="valoresDe(a)[campo.id]"
                    (ngModelChange)="mudarAtributo(a, campo.id, $event)" (onInput)="mudarAtributo(a, campo.id, $event.value)" />
                </div>
              }
            </div>
          }
          @if (pontosDeNivel(); as p) {
            <p class="m-0 font-semibold" role="status">Nível: {{ p.usados }} de {{ p.total }} pontos</p>
            @if (p.usados > p.total) {
              <p-message severity="warn" icon="pi pi-exclamation-triangle">Há mais pontos de nível do que a tabela dá.</p-message>
            }
          }
        </section>

        @if (bonus().length) {
          <section class="flex flex-column gap-2" aria-labelledby="ant-bonus">
            <h2 id="ant-bonus" class="text-2xl font-semibold m-0">Outros em bônus</h2>
            @for (b of bonus(); track b.bonusConfigId) {
              <div class="flex align-items-center gap-2">
                <label [for]="'ant-bonus-' + b.bonusConfigId" class="flex-1 min-w-0">{{ b.nome }}</label>
                <p-inputnumber [inputId]="'ant-bonus-' + b.bonusConfigId" styleClass="curto" [useGrouping]="false"
                  inputmode="numeric" [ngModel]="outrosDoBonus(b)" (ngModelChange)="mudarBonus(b, $event)"
                  (onInput)="mudarBonus(b, $event.value)" />
              </div>
            }
          </section>
        }

        <p class="m-0 text-sm text-color-secondary">
          Outros esperado dos renascimentos: {{ outrosEsperados() }}, sem contar raça, itens e efeitos.
        </p>

        @if (resumo()!.gloria; as g) {
          <section class="flex flex-column gap-2" aria-labelledby="ant-gloria">
            <h2 id="ant-gloria" class="text-2xl font-semibold m-0">Glória</h2>
            <p class="m-0">Na ficha: {{ g.total }} · esperado até {{ g.maximo * (renascimentos() + ascensoes()) }}</p>
            @if (g.total > g.maximo * (renascimentos() + ascensoes())) {
              <p-message severity="warn" icon="pi pi-exclamation-triangle">Há mais Glória do que os ciclos informados dão.</p-message>
            }
            <p class="m-0 text-sm text-color-secondary">A Glória de antes se lança na ficha, em Ajustes, depois de salvar aqui.</p>
          </section>
        }

        @if (!ficha()!.isNpc) {
          <section class="flex flex-column gap-3" aria-labelledby="ant-pontos">
            <h2 id="ant-pontos" class="text-2xl font-semibold m-0">Pontos de ciclos anteriores</h2>
            <p class="m-0 text-sm text-color-secondary">Conta cada ciclo até o nível abaixo.</p>
            <div class="flex align-items-center gap-2">
              <label for="ant-nivel" class="rotulo">Até o nível</label>
              <p-inputnumber inputId="ant-nivel" styleClass="curto" [min]="1" [max]="maiorNivel()" [useGrouping]="false"
                inputmode="numeric" [ngModel]="nivelDosCiclos() ?? maiorNivel()" (ngModelChange)="mudarNivel($event)" />
            </div>
            @if (comAptidoes()) {
              <div class="flex align-items-center flex-wrap gap-2">
                <label for="ant-aptidao" class="rotulo">Aptidão</label>
                <p-inputnumber inputId="ant-aptidao" styleClass="curto" [min]="0" [useGrouping]="false" inputmode="numeric"
                  [ngModel]="aptidao() ?? previa()?.pontosAptidaoCalculados ?? null" (ngModelChange)="mudarPontos('aptidao', $event)"
                  (onInput)="mudarPontos('aptidao', $event.value)" />
                <span class="text-sm text-color-secondary">calculado: {{ previa()?.pontosAptidaoCalculados ?? '—' }}</span>
                @if (aptidao() !== null) {
                  <p-button label="Usar o calculado" ariaLabel="Usar o calculado de aptidão" severity="secondary" [text]="true"
                    (onClick)="usarCalculado('aptidao')" />
                }
              </div>
            }
            <div class="flex align-items-center flex-wrap gap-2">
              <label for="ant-vantagem" class="rotulo">Vantagem</label>
              <p-inputnumber inputId="ant-vantagem" styleClass="curto" [min]="0" [useGrouping]="false" inputmode="numeric"
                [ngModel]="vantagem() ?? previa()?.pontosVantagemCalculados ?? null" (ngModelChange)="mudarPontos('vantagem', $event)"
                (onInput)="mudarPontos('vantagem', $event.value)" />
              <span class="text-sm text-color-secondary">calculado: {{ previa()?.pontosVantagemCalculados ?? '—' }}</span>
              @if (vantagem() !== null) {
                <p-button label="Usar o calculado" ariaLabel="Usar o calculado de vantagem" severity="secondary" [text]="true"
                  (onClick)="usarCalculado('vantagem')" />
              }
            </div>
          </section>
        }

        <section class="flex flex-column gap-2" aria-labelledby="ant-fica" [attr.aria-busy]="simulando()">
          <h2 id="ant-fica" class="text-2xl font-semibold m-0">Como fica</h2>
          @if (previa(); as p) {
            <p class="m-0">Vida {{ numero(p.vidaTotal) }}@if (p.essenciaTotal !== null) {
              · Essência {{ numero(p.essenciaTotal) }}}@if (p.ameacaTotal !== null) { · Ameaça {{ numero(p.ameacaTotal) }}}</p>
            @if (!ficha()!.isNpc) {
              <p class="m-0">Livres: {{ numero(p.pontosAtributoLivres) }} de atributo, {{ numero(p.pontosAptidaoLivres) }} de aptidão e
                {{ numero(p.pontosVantagemLivres) }} de vantagem.</p>
            }
            @for (aviso of p.avisos; track aviso) {
              <p-message severity="warn" icon="pi pi-exclamation-triangle">{{ aviso }}</p-message>
            }
          }
          @if (erro(); as mensagem) {
            <div role="alert" class="flex flex-column align-items-start gap-2">
              <p-message severity="error" icon="pi pi-exclamation-circle">{{ mensagem }}</p-message>
              <p-button label="Tentar novamente" severity="secondary" [outlined]="true" (onClick)="simular()" />
            </div>
          }
        </section>

        @if (!tela.celular()) {
          <p-button class="align-self-start" label="Salvar renascimentos" [loading]="gravando()" [disabled]="gravando()"
            (onClick)="salvar()" />
        }
      }
    </div>
    @if (tela.celular() && ficha() && !pedeXp()) {
      <app-barra-acoes [principal]="acaoSalvar()" />
    }
    <p-confirmdialog key="anteriores" [style]="{ width: 'min(28rem, 92vw)' }" />
  `,
  styles: `
    :host { display: block; }
    .pagina { max-width: 38rem; }
    .rotulo { flex: 0 0 8rem; }
    .linha { display: grid; grid-template-columns: repeat(3, 1fr); gap: 7px 14px; }
    .nome { grid-column: 1 / -1; }
    @media (min-width: 768px) {
      .linha { grid-template-columns: 1fr repeat(3, 5.5rem); align-items: end; }
      .nome { grid-column: auto; }
    }
    :host ::ng-deep .p-button { min-height: 44px; }
    :host ::ng-deep .numero { width: 9rem; flex: none; }
    :host ::ng-deep .curto { width: 5.5rem; }
    :host ::ng-deep .numero input, :host ::ng-deep .curto input {
      width: 100%; min-width: 0; min-height: 44px; font-size: 16px; text-align: center;
    }
    :host ::ng-deep .numero .p-inputnumber-button { min-width: 44px; }
  `,
})
export class FichaRenascimentosAnterioresComponent implements OnInit {
  private readonly api = inject(FichasApiService);
  private readonly escadaApi = inject(EscadaApiService);
  private readonly configApi = inject(ConfigApiService);
  private readonly partes = inject(PartesJogoService);
  private readonly toast = inject(ToastService);
  private readonly confirmacao = inject(ConfirmationService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly tela = inject(TelaCelular);

  protected fichaId = Number(this.route.snapshot.paramMap.get('id'));
  protected readonly campos = [
    { id: 'base', rotulo: 'Base' },
    { id: 'nivel', rotulo: 'Nível' },
    { id: 'outros', rotulo: 'Outros' },
  ] as const;

  protected readonly ficha = signal<Ficha | null>(null);
  protected readonly resumo = signal<FichaResumo | null>(null);
  private readonly escada = signal<Escada | null>(null);
  private readonly atual = signal<FichaPreview | null>(null);
  protected readonly maiorNivel = signal(1);
  protected readonly falhou = signal(false);

  protected readonly renascimentos = signal(0);
  protected readonly ascensoes = signal(0);
  protected readonly nivelDosCiclos = signal<number | null>(null);
  protected readonly aptidao = signal<number | null>(null);
  protected readonly vantagem = signal<number | null>(null);
  private readonly mudados = signal(new Map<number, Valores>());
  private readonly bonusMudados = signal(new Map<number, number>());

  protected readonly previa = signal<AnterioresResposta | null>(null);
  protected readonly simulando = signal(false);
  protected readonly gravando = signal(false);
  protected readonly erro = signal<string | null>(null);
  protected readonly pedeXp = signal(false);
  private salvo = false;
  private inicial = '';
  private pedido = 0;
  private espera: ReturnType<typeof setTimeout> | null = null;

  protected readonly atributos = computed(() => this.atual()?.atributos ?? []);
  protected readonly bonus = computed(() => this.atual()?.bonus ?? []);
  protected readonly limiteRenascimentos = computed(() => this.escada()?.renascimento.length ?? 0);
  protected readonly limiteAscensoes = computed(() => this.escada()?.ascensao.length ?? 0);
  protected readonly comAptidoes = computed(() => this.partes.ligada('APTIDOES', this.ficha()?.jogoId ?? 0));
  protected readonly outrosEsperados = computed(() => (this.escada()?.renascerPontosOutros ?? 20) * this.renascimentos());
  protected readonly pontosDeNivel = computed(() => {
    const previa = this.previa();
    if (!previa || this.ficha()?.isNpc) return null;
    const usados = this.atributos().reduce((s, a) => s + this.valoresDe(a).nivel, 0);
    return { usados, total: usados + previa.pontosAtributoLivres };
  });
  protected readonly acaoSalvar = computed<AcaoBarra>(() => ({
    id: 'salvar', rotulo: 'Salvar renascimentos', icone: 'pi pi-check',
    desabilitada: this.gravando() ? 'Salvando...' : undefined,
    executar: () => this.salvar(),
  }));

  constructor() {
    this.destroyRef.onDestroy(() => this.pararEspera());
  }

  ngOnInit(): void {
    this.carregar();
  }

  protected carregar(): void {
    this.falhou.set(false);
    this.api.getFicha(this.fichaId).pipe(
      switchMap((ficha) => forkJoin({
        resumo: this.api.getFichaResumo(this.fichaId),
        atual: this.api.previewFicha(this.fichaId, {}),
        escada: this.escadaApi.buscar(ficha.jogoId),
        niveis: this.configApi.listNiveis(ficha.jogoId),
        papeis: this.partes.ler(ficha.jogoId),
        // Servidor antigo não tem a rota
        atos: this.api.renascimentos(this.fichaId).pipe(catchError(() => of([]))),
      }).pipe(switchMap((dados) => [{ ficha, ...dados }]))),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: ({ ficha, resumo, atual, escada, niveis, atos }) => {
        const informado = atos.find((x) => x.informado && !x.desfeitoEm);
        this.aptidao.set(informado?.pontosAptidaoDigitados ?? null);
        this.vantagem.set(informado?.pontosVantagemDigitados ?? null);
        const pedidos = this.route.snapshot.queryParamMap;
        const vezes = (chave: string, hoje: number) => (pedidos.has(chave) ? Number(pedidos.get(chave)) || 0 : hoje);
        this.renascimentos.set(vezes('r', resumo.renascimento?.renascimentos ?? 0));
        this.ascensoes.set(vezes('a', resumo.renascimento?.ascensoes ?? 0));
        this.maiorNivel.set(Math.max(1, ...niveis.map((n) => n.nivel)));
        this.resumo.set(resumo);
        this.atual.set(atual);
        this.escada.set(escada);
        this.ficha.set(ficha);
        // Os números que vieram do diálogo ainda não estão gravados
        this.inicial = this.assinatura(resumo.renascimento?.renascimentos ?? 0, resumo.renascimento?.ascensoes ?? 0);
        this.simular(true);
      },
      error: () => this.falhou.set(true),
    });
  }

  protected numero(n: number): string {
    return menos(n.toLocaleString('pt-BR'));
  }

  protected valoresDe(a: FichaPreview['atributos'][number]): Valores {
    return this.mudados().get(a.atributoConfigId) ?? { base: a.base, nivel: a.nivel, outros: a.outros };
  }

  /** O que vem da raça, dos itens e dos efeitos: Outros não fica abaixo disso */
  protected deFora(a: FichaPreview['atributos'][number]): number {
    const origens = this.resumo()?.origens?.atributos.find((o) => o.configId === a.atributoConfigId)?.origens ?? [];
    const guardados = origens.filter((o) => o.origem === 'OUTROS').reduce((s, o) => s + o.valor, 0);
    return a.outros - guardados;
  }

  /** O total de hoje mais o que mudou: raça e outras parcelas continuam dentro */
  protected totalDe(a: FichaPreview['atributos'][number]): number {
    const v = this.valoresDe(a);
    return a.total + (v.base - a.base) + (v.nivel - a.nivel) + (v.outros - a.outros);
  }

  protected outrosDoBonus(b: FichaPreview['bonus'][number]): number {
    return this.bonusMudados().get(b.bonusConfigId) ?? b.outros;
  }

  protected mudarAtributo(a: FichaPreview['atributos'][number], campo: keyof Valores, valor: unknown): void {
    if (typeof valor !== 'number' || valor === this.valoresDe(a)[campo]) return;
    // Digitando, o número passa por valores menores: o servidor só recebe do mínimo para cima
    if (campo === 'outros' && valor < this.deFora(a)) return;
    const novo = { ...this.valoresDe(a), [campo]: valor };
    this.mudados.update((m) => {
      const mapa = new Map(m);
      if (novo.base === a.base && novo.nivel === a.nivel && novo.outros === a.outros) mapa.delete(a.atributoConfigId);
      else mapa.set(a.atributoConfigId, novo);
      return mapa;
    });
    this.agendar();
  }

  protected mudarBonus(b: FichaPreview['bonus'][number], valor: unknown): void {
    if (typeof valor !== 'number' || valor === this.outrosDoBonus(b)) return;
    this.bonusMudados.update((m) => {
      const mapa = new Map(m);
      if (valor === b.outros) mapa.delete(b.bonusConfigId);
      else mapa.set(b.bonusConfigId, valor);
      return mapa;
    });
    this.agendar();
  }

  protected mudarVezes(renascimentos: number | null, ascensoes: number | null): void {
    if (renascimentos === null || ascensoes === null) return;
    const sobe = renascimentos >= this.limiteRenascimentos() ? ascensoes : 0;
    if (renascimentos === this.renascimentos() && sobe === this.ascensoes()) return;
    this.renascimentos.set(renascimentos);
    this.ascensoes.set(sobe);
    this.agendar();
  }

  protected mudarNivel(valor: number | null): void {
    if (valor === null || valor === (this.nivelDosCiclos() ?? this.maiorNivel())) return;
    this.nivelDosCiclos.set(valor);
    this.agendar();
  }

  protected mudarPontos(qual: 'aptidao' | 'vantagem', valor: unknown): void {
    const sinal = qual === 'aptidao' ? this.aptidao : this.vantagem;
    const calculado = qual === 'aptidao' ? this.previa()?.pontosAptidaoCalculados : this.previa()?.pontosVantagemCalculados;
    // O campo devolve o calculado ao só mostrá-lo: isso não é digitar
    if (typeof valor !== 'number' || valor === (sinal() ?? calculado)) return;
    sinal.set(valor);
    this.agendar();
  }

  protected usarCalculado(qual: 'aptidao' | 'vantagem'): void {
    (qual === 'aptidao' ? this.aptidao : this.vantagem).set(null);
    this.agendar();
  }

  private corpo(): AnterioresDto {
    const atributos = [...this.mudados()].map(([atributoConfigId, v]) => ({ atributoConfigId, ...v }));
    const bonus = [...this.bonusMudados()].map(([bonusConfigId, outros]) => ({ bonusConfigId, outros }));
    return {
      renascimentos: this.renascimentos(),
      ascensoes: this.ascensoes(),
      nivelDosCiclos: this.nivelDosCiclos(),
      pontosAptidao: this.aptidao(),
      pontosVantagem: this.vantagem(),
      ...(atributos.length && { atributos }),
      ...(bonus.length && { bonus }),
    };
  }

  private assinatura(renascimentos = this.renascimentos(), ascensoes = this.ascensoes()): string {
    return JSON.stringify({ ...this.corpo(), renascimentos, ascensoes });
  }

  private pararEspera(): void {
    if (this.espera) clearTimeout(this.espera);
    this.espera = null;
  }

  private agendar(): void {
    this.pararEspera();
    // A resposta que está no ar já não serve
    this.pedido++;
    this.simulando.set(true);
    this.espera = setTimeout(() => this.simular(), ESPERA);
  }

  /** `aoAbrir`: o que o Mestre tinha digitado volta, para não ser recalculado por cima */
  protected simular(aoAbrir = false): void {
    this.pararEspera();
    const pedido = ++this.pedido;
    this.simulando.set(true);
    this.erro.set(null);
    this.api.renascimentosAnteriores(this.fichaId, { ...this.corpo(), simular: true })
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: (previa) => {
          if (pedido !== this.pedido) return;
          this.simulando.set(false);
          this.previa.set(previa);
          if (!aoAbrir) return;
          const aptidao = this.aptidao() ?? previa.pontosAptidaoDigitados ?? null;
          const vantagem = this.vantagem() ?? previa.pontosVantagemDigitados ?? null;
          const voltou = aptidao !== this.aptidao() || vantagem !== this.vantagem();
          this.aptidao.set(aptidao);
          this.vantagem.set(vantagem);
          this.inicial = this.assinatura(this.resumo()?.renascimento?.renascimentos ?? 0,
            this.resumo()?.renascimento?.ascensoes ?? 0);
          if (voltou) this.simular();
        },
        error: (falha: HttpErrorResponse) => {
          if (pedido !== this.pedido) return;
          this.simulando.set(false);
          this.previa.set(null);
          this.erro.set(this.mensagem(falha));
        },
      });
  }

  protected salvar(): void {
    if (this.gravando()) return;
    this.gravando.set(true);
    this.erro.set(null);
    this.api.renascimentosAnteriores(this.fichaId, this.corpo()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.gravando.set(false);
        this.salvo = true;
        const ficha = this.ficha()!;
        this.toast.success('Renascimentos salvos.');
        if (ficha.nivel === 1 && !ficha.xp && this.renascimentos() + this.ascensoes() > 0) this.pedeXp.set(true);
        else void this.router.navigate(['/mestre/fichas', this.fichaId]);
      },
      error: (falha: HttpErrorResponse) => {
        this.gravando.set(false);
        this.erro.set(falha.status === 0 ? 'Sem resposta. Confira a ficha antes de tentar de novo.' : this.mensagem(falha));
      },
    });
  }

  private mensagem(falha: HttpErrorResponse): string {
    if (falha.status === 0) return 'Sem conexão. Tente de novo.';
    return falha.error?.message ?? 'Não foi possível conferir. Tente de novo.';
  }

  protected concederXp(): void {
    void this.router.navigate(['/mestre/fichas', this.fichaId], { queryParams: { conceder: 1 } });
  }

  /** Guarda da rota */
  podeSair(): boolean | Promise<boolean> {
    if (this.salvo || !this.ficha() || this.assinatura() === this.inicial) return true;
    return new Promise((resolver) => this.confirmacao.confirm({
      key: 'anteriores',
      header: 'Descartar as mudanças?',
      message: 'O que você digitou e não salvou será perdido.',
      acceptButtonProps: { label: 'Descartar' },
      rejectButtonProps: { label: 'Continuar editando', severity: 'secondary', outlined: true },
      accept: () => resolver(true),
      reject: () => resolver(false),
    }));
  }
}
