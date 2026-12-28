import { HttpErrorResponse } from '@angular/common/http';
import { AvisoNaoSalvoComponent } from '@shared/components/aviso-nao-salvo/aviso-nao-salvo.component';
import { AvisoNaoSalvoService } from '@core/services/aviso-nao-salvo.service';
import { ChangeDetectionStrategy, Component, Injector, computed, inject, signal, ViewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ConfirmationService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { Dialog, DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { SelectModule } from 'primeng/select';
import { SkeletonModule } from 'primeng/skeleton';
import { catchError, filter, of, switchMap } from 'rxjs';

import { MUDOU_POR_OUTRO } from '@core/services/business/config/edicao-atrasada';
import { AlvoEfeito, FaixaCarga, PenalidadeCarga } from '@core/models/carga.model';
import { FaixasCargaApiService } from '@core/services/api/faixas-carga-api.service';
import { CurrentGameService } from '@core/services/current-game.service';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { comGuardado, peloPacote } from '@core/services/regras/regras-jogo.service';
import { ConfigStore } from '@core/stores/config.store';
import { ToastService } from '@services/toast.service';
import { AjudaComponent } from '@shared/ajuda/ajuda.component';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';
import { soSinalDeMenos } from '@shared/sinal-de-menos';
import { Descarte } from '@shared/components/config-dialogo/descarte';

interface Queda {
  /** "ATRIBUTO:3", "VIDA:" */
  chave: string | null;
  valor: number | null;
}

interface Edicao {
  /** null = faixa nova */
  indice: number | null;
  aPartirDe: number | null;
  quedas: Queda[];
}

interface Erros {
  percentual?: string;
  quedas?: string;
  geral?: string;
}

const PADRAO: [number, number][] = [[100, 2], [150, 5]];
const SEM_REDE = 'Não foi possível gravar. Confira a conexão.';

const chaveDe = (p: PenalidadeCarga) => `${p.alvo}:${p.alvoConfigId ?? ''}`;

/** As faixas de penalidade por excesso de peso, dentro de "Regras do jogo". */
/** A ordem e os nomes não contam: o que se compara é o que o envio grava */
const comoVai = (faixas: FaixaCarga[]) => JSON.stringify(
  [...faixas]
    .sort((a, b) => a.aPartirDe - b.aPartirDe)
    .map((f) => [f.aPartirDe, f.penalidades.map((p) => `${p.alvo}:${p.alvoConfigId ?? ''}:${p.valor}`).sort()]),
);

@Component({
  selector: 'app-faixas-carga',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [ConfirmationService],
  imports: [
    VOLTAR_FECHA,
    AvisoNaoSalvoComponent,
    FormsModule,
    AjudaComponent,
    ButtonModule,
    ConfirmDialogModule,
    DialogModule,
    InputNumberModule,
    SelectModule,
    SkeletonModule,
  ],
  template: `
    <section class="flex flex-column gap-2 py-2" aria-labelledby="faixas-titulo">
      <div class="flex align-items-center gap-2">
        <h3 id="faixas-titulo" class="text-xl font-semibold m-0">Penalidade por excesso de peso</h3>
        <app-ajuda chave="config.regras.carga.penalidade" />
      </div>
      <p class="m-0 text-sm text-color-secondary">As faixas não somam: vale só a mais alta.</p>

      @if (faixas() === null) {
        @if (falhou()) {
          <p class="m-0" role="alert">Não foi possível carregar as faixas.</p>
          <p-button label="Tentar novamente" severity="secondary" [outlined]="true" (onClick)="carregar()" />
        } @else {
          <p-skeleton height="4rem" />
        }
      } @else {
        @if (faixas()!.length) {
          <ul class="list-none p-0 m-0">
            @for (f of faixas(); track f.aPartirDe; let i = $index) {
              <li class="flex align-items-center flex-wrap gap-2 py-2 border-bottom-1 surface-border">
                <div class="flex-1 min-w-0">
                  <span class="block font-semibold">Acima de {{ f.aPartirDe }}% do limite</span>
                  <span class="block text-sm text-color-secondary">{{ resumo(f) }}</span>
                </div>
                <p-button label="Editar" severity="secondary" [text]="true" [disabled]="gravando()"
                  [ariaLabel]="'Editar a faixa acima de ' + f.aPartirDe + '%'" (onClick)="abrir(i)" />
                <p-button label="Tirar" severity="secondary" [text]="true" [disabled]="gravando()"
                  [ariaLabel]="'Tirar a faixa acima de ' + f.aPartirDe + '%'" (onClick)="pedirParaTirar(i)" />
              </li>
            }
          </ul>
        } @else {
          <p class="m-0">Sem faixa, o excesso de peso não tira nada.</p>
        }
        <div class="flex flex-wrap gap-2">
          <p-button label="Acrescentar faixa" icon="pi pi-plus" severity="secondary" [outlined]="true"
            [disabled]="gravando()" (onClick)="abrir(null)" />
          <p-button label="Voltar ao padrão" severity="secondary" [text]="true"
            [disabled]="gravando() || agilidade() === null" (onClick)="voltarAoPadrao()" />
        </div>
        <p class="m-0 text-sm text-color-secondary">
          @if (agilidade() === null) {
            O padrão pede um atributo com a sigla AGI.
          } @else {
            Padrão: acima de 100%, {{ nomeDaAgilidade() }} −2; acima de 150%, {{ nomeDaAgilidade() }} −5.
          }
        </p>
      }
    </section>

    <p-dialog #dialogo [header]="edicao()?.indice === null ? 'Nova faixa' : 'Editar faixa'" [visible]="!!edicao()"
      (visibleChange)="$event || cancelar()" [modal]="true" [draggable]="false" [resizable]="false"
      appendTo="body" [style]="{ width: '38rem' }">
      @if (edicao(); as e) {
        <div class="flex flex-column gap-3">
          <div class="flex flex-column gap-2">
            <label for="faixa-pct" class="font-semibold">A partir de (% do limite) *</label>
            <p-inputnumber inputId="faixa-pct" inputmode="numeric" [useGrouping]="false" suffix="%"
              [ngModel]="e.aPartirDe" (ngModelChange)="mudar('aPartirDe', $event)"
              (onInput)="mudar('aPartirDe', numero($event.value))" styleClass="w-full" inputStyleClass="w-full"
              [invalid]="!!erros().percentual" />
            @if (erros().percentual) {
              <small id="faixa-pct-erro" role="alert" [style.color]="'var(--app-perda)'">{{ erros().percentual }}</small>
            }
          </div>

          @for (q of e.quedas; track $index; let i = $index) {
            <div class="grid m-0 align-items-end">
              <div class="col-12 md:col-7 p-0 md:pr-2 flex flex-column gap-2">
                <label [for]="'faixa-alvo-' + i" class="font-semibold">O que cai *</label>
                <p-select [inputId]="'faixa-alvo-' + i" [options]="opcoes()" optionLabel="nome" optionValue="chave"
                  placeholder="Escolha" appendTo="body" styleClass="w-full" [filter]="opcoes().length > 8"
                  [ngModel]="q.chave" (ngModelChange)="mudarQueda(i, 'alvo', $event)" />
              </div>
              <div class="col-8 md:col-3 p-0 pt-2 md:pt-0 pr-2 flex flex-column gap-2">
                <label [for]="'faixa-valor-' + i" class="font-semibold">Quanto cai *</label>
                <p-inputnumber [inputId]="'faixa-valor-' + i" inputmode="numeric" [useGrouping]="false"
                  [ngModel]="q.valor" (ngModelChange)="mudarQueda(i, 'valor', $event)"
                  (onInput)="mudarQueda(i, 'valor', $event.value)" styleClass="w-full" inputStyleClass="w-full" />
              </div>
              <div class="col-4 md:col-2 p-0 flex justify-content-end">
                @if (e.quedas.length > 1) {
                  <p-button label="Tirar" severity="secondary" [text]="true"
                    [ariaLabel]="'Tirar a queda ' + (i + 1)" (onClick)="tirarQueda(i)" />
                }
              </div>
            </div>
          }
          @if (erros().quedas) {
            <small role="alert" [style.color]="'var(--app-perda)'">{{ erros().quedas }}</small>
          }
          <p-button label="Acrescentar queda" icon="pi pi-plus" severity="secondary" [text]="true"
            styleClass="align-self-start" (onClick)="acrescentarQueda()" />
          @if (erros().geral) {
            <small role="alert" [style.color]="'var(--app-perda)'">{{ erros().geral }}</small>
          }
        </div>
      }
      <ng-template #footer>
        <div class="flex flex-column gap-2 w-full">
          <app-aviso-nao-salvo />
          <div class="flex justify-content-end gap-2">
            <p-button label="Cancelar" severity="secondary" [text]="true" (onClick)="cancelar()" />
            <p-button label="Salvar faixa" [loading]="gravando()" (onClick)="salvar()" />
          </div>
        </div>
      </ng-template>
    </p-dialog>

    <p-confirmdialog [style]="{ width: '24rem' }" [position]="tela.celular() ? 'bottom' : 'center'" />
  `,
})
export class FaixasCargaComponent {
  private readonly api = inject(FaixasCargaApiService);
  private readonly injetor = inject(Injector);
  private readonly config = inject(ConfigStore);
  private readonly partes = inject(PartesJogoService);
  private readonly confirmacao = inject(ConfirmationService);
  private readonly toast = inject(ToastService);
  private readonly avisoNaoSalvo = inject(AvisoNaoSalvoService);
  protected readonly tela = inject(TelaCelular);
  /** O layout recria a tela quando o jogo muda */
  private readonly jogoId = inject(CurrentGameService).currentGameId()!;

  protected readonly faixas = signal<FaixaCarga[] | null>(null);
  protected readonly falhou = signal(false);
  protected readonly gravando = signal(false);
  protected readonly edicao = signal<Edicao | null>(null);
  protected readonly erros = signal<Erros>({});

  protected readonly agilidade = computed(
    () => this.config.atributos().find((a) => a.abreviacao?.toUpperCase() === 'AGI')?.id ?? null);
  protected readonly nomeDaAgilidade = computed(
    () => this.config.atributos().find((a) => a.id === this.agilidade())?.nome ?? '');

  /** O que pode cair, sem o que o jogo desligou */
  protected readonly opcoes = computed(() => {
    const ligada = (parte: 'APTIDOES' | 'ESSENCIA' | 'AMEACA') => this.partes.ligada(parte, this.jogoId);
    const de = (alvo: AlvoEfeito, lista: { id?: number; nome: string }[]) =>
      lista.map((c) => ({ chave: `${alvo}:${c.id}`, nome: c.nome }));
    const oferecidas = [
      ...de('ATRIBUTO', this.config.atributos()),
      ...(ligada('APTIDOES') ? de('APTIDAO', this.config.aptidoes()) : []),
      ...de('BONUS', this.config.bonus()),
      { chave: 'VIDA:', nome: 'Vida' },
      ...(ligada('ESSENCIA') ? [{ chave: 'ESSENCIA:', nome: 'Essência' }] : []),
      ...(ligada('AMEACA') ? [{ chave: 'AMEACA:', nome: 'Ameaça' }] : []),
    ];
    // O que a faixa em edição já usa não pode sumir do campo
    const indice = this.edicao()?.indice;
    const emUso = indice == null ? [] : (this.faixas()?.[indice]?.penalidades ?? []);
    const faltam = emUso
      .filter((p) => !oferecidas.some((o) => o.chave === chaveDe(p)))
      .map((p) => ({ chave: chaveDe(p), nome: p.alvoNome ?? '' }));
    return [...oferecidas, ...faltam];
  });

  constructor() {
    this.carregar();
  }

  protected carregar(): void {
    this.falhou.set(false);
    // Nasce depois do pacote que abriu a tela: não o pede de novo
    const conferidas = peloPacote(this.injetor, this.jogoId, 'faixasCarga', () => this.api.listar(this.jogoId), true);
    comGuardado(this.injetor, this.jogoId, 'faixasCarga', conferidas)
      // A edição aponta para a faixa pela posição: a lista não troca por baixo dela
      .pipe(filter((faixas) => {
        if (!this.faixas() || (!this.edicao() && !this.gravando())) return true;
        this.adiada = faixas;
        return false;
      }))
      .subscribe({
      next: (faixas) => this.faixas.set(faixas),
      error: () => this.falhou.set(true),
    });
  }

  protected resumo(faixa: FaixaCarga): string {
    return faixa.penalidades.map((p) => `${p.alvoNome} −${p.valor}`).join(', ');
  }

  protected numero(valor: unknown): number | null {
    return valor === null || valor === '' ? null : Number(valor);
  }

  protected abrir(indice: number | null): void {
    const faixa = indice === null ? null : this.faixas()![indice];
    this.erros.set({});
    this.edicao.set({
      indice,
      aPartirDe: faixa?.aPartirDe ?? null,
      quedas: faixa?.penalidades.map((p) => ({ chave: chaveDe(p), valor: p.valor })) ?? [{ chave: null, valor: null }],
    });
    this.descarte.guardar();
  }

  private readonly descarte = new Descarte(this.confirmacao, () => this.edicao());
  @ViewChild('dialogo') private dialogo?: Dialog;

  /** Fechar por Cancelar, X, Esc ou voltar: pergunta antes de perder o que foi preenchido */
  protected cancelar(): void {
    if (!this.edicao()) return;
    if (this.gravando()) return this.fechar();
    this.descarte.fechar(() => this.fechar(), this.dialogo);
  }

  protected fechar(): void {
    this.edicao.set(null);
    this.aplicarAdiada();
    this.recarregarAtrasada();
  }

  /** O conferido que chegou durante uma edição ou gravação */
  private adiada: FaixaCarga[] | null = null;

  private aplicarAdiada(): void {
    if (this.adiada && !this.edicao()) this.faixas.set(this.adiada);
    this.adiada = null;
  }

  /** Recusado por mudança de outro: a lista nova entra quando não há faixa aberta */
  private atrasada = false;

  private recarregarAtrasada(): void {
    if (!this.atrasada) return;
    this.atrasada = false;
    this.faixas.set(null);
    this.carregar();
  }

  protected mudar(campo: 'aPartirDe', valor: number | null): void {
    this.edicao.update((e) => e && { ...e, [campo]: valor });
  }

  protected mudarQueda(i: number, campo: 'alvo' | 'valor', valor: unknown): void {
    if (soSinalDeMenos(valor)) return;
    const parte = campo === 'alvo' ? { chave: valor as string } : { valor: valor as number | null };
    this.edicao.update((e) => e && { ...e, quedas: e.quedas.map((q, j) => (j === i ? { ...q, ...parte } : q)) });
  }

  protected acrescentarQueda(): void {
    this.edicao.update((e) => e && { ...e, quedas: [...e.quedas, { chave: null, valor: null }] });
  }

  protected tirarQueda(i: number): void {
    this.edicao.update((e) => e && { ...e, quedas: e.quedas.filter((_, j) => j !== i) });
  }

  protected salvar(): void {
    const e = this.edicao();
    if (!e || this.gravando()) return;
    const outras = this.faixas()!.filter((_, i) => i !== e.indice);
    const erros = this.conferir(e, outras);
    this.erros.set(erros);
    if (erros.percentual || erros.quedas) return;

    const nova: FaixaCarga = {
      aPartirDe: e.aPartirDe!,
      penalidades: e.quedas.map((q) => {
        const [alvo, id] = q.chave!.split(':');
        return { alvo: alvo as AlvoEfeito, alvoConfigId: id ? Number(id) : null, valor: q.valor! };
      }),
    };
    this.gravar([...outras, nova].sort((a, b) => a.aPartirDe - b.aPartirDe), () => this.fechar(),
      (erro) => this.erros.set(this.doServidor(erro)));
  }

  protected pedirParaTirar(indice: number): void {
    const faixa = this.faixas()![indice];
    this.confirmacao.confirm({
      header: 'Tirar faixa',
      message: `Tirar a faixa acima de ${faixa.aPartirDe}% do limite? Os personagens são recalculados.`,
      acceptButtonProps: { label: 'Tirar faixa', severity: 'danger' },
      rejectButtonProps: { label: 'Cancelar', severity: 'secondary', outlined: true },
      accept: () => this.gravar(this.faixas()!.filter((f) => f.aPartirDe !== faixa.aPartirDe)),
    });
  }

  protected voltarAoPadrao(): void {
    const agilidade = this.agilidade();
    if (agilidade === null) return;
    const padrao = PADRAO.map(([aPartirDe, valor]): FaixaCarga =>
      ({ aPartirDe, penalidades: [{ alvo: 'ATRIBUTO', alvoConfigId: agilidade, valor }] }));
    if (!this.faixas()?.length) {
      this.gravar(padrao);
      return;
    }
    this.confirmacao.confirm({
      header: 'Voltar ao padrão',
      message: 'Trocar as faixas deste jogo pelas do padrão?',
      acceptButtonProps: { label: 'Trocar faixas' },
      rejectButtonProps: { label: 'Cancelar', severity: 'secondary', outlined: true },
      accept: () => this.gravar(padrao),
    });
  }

  private gravar(
    faixas: FaixaCarga[],
    aoGravar: () => void = () => {},
    aoFalhar: (erro: HttpErrorResponse) => void = (erro) => this.toast.error(erro.error?.message ?? SEM_REDE),
  ): void {
    if (this.gravando()) return;
    this.gravando.set(true);
    this.avisoNaoSalvo.limpar();
    const naTela = comoVai(this.faixas() ?? []);
    this.api.listar(this.jogoId).pipe(
      // Sem como conferir, grava como sempre
      catchError(() => of(null)),
      switchMap((agora) => {
        if (agora && comoVai(agora) !== naTela) return of(null);
        return this.api.salvar(this.jogoId, faixas);
      }),
    ).subscribe({
      next: (gravadas) => {
        if (!gravadas) {
          this.gravando.set(false);
          this.atrasada = true;
          this.avisoNaoSalvo.avisar(MUDOU_POR_OUTRO);
          if (!this.edicao()) this.recarregarAtrasada();
          return;
        }
        this.gravando.set(false);
        this.faixas.set(gravadas);
        // O gravado é mais novo que o que ficou esperando
        this.adiada = null;
        aoGravar();
      },
      error: (erro: HttpErrorResponse) => {
        this.gravando.set(false);
        aoFalhar(erro);
        if (!this.edicao()) this.aplicarAdiada();
      },
    });
  }

  private conferir(e: Edicao, outras: FaixaCarga[]): Erros {
    const erros: Erros = {};
    const pct = e.aPartirDe;
    if (pct === null || !Number.isInteger(pct) || pct < 100 || pct > 1000) {
      erros.percentual = 'Informe de 100 a 1000.';
    } else if (outras.some((f) => f.aPartirDe === pct)) {
      erros.percentual = `Já existe uma faixa a partir de ${pct}%.`;
    }
    const chaves = e.quedas.map((q) => q.chave);
    if (e.quedas.some((q) => !q.chave || !q.valor || q.valor < 1 || q.valor > 999)) {
      erros.quedas = 'Escolha o que cai e quanto, de 1 a 999.';
    } else if (new Set(chaves).size !== chaves.length) {
      erros.quedas = 'O mesmo alvo aparece duas vezes.';
    }
    return erros;
  }

  /** A recusa vai para o campo de que fala */
  private doServidor(erro: HttpErrorResponse): Erros {
    const campos = erro.error?.errors as Record<string, string> | undefined;
    const [campo, doCampo] = Object.entries(campos ?? {})[0] ?? [];
    const texto: string | undefined = doCampo ?? erro.error?.message;
    if (!texto) return { geral: SEM_REDE };
    if (campo?.includes('aPartirDe') || /faixas a partir|Cada faixa começa/.test(texto)) return { percentual: texto };
    if (campo?.includes('penalidades') || /alvo/.test(texto)) return { quedas: texto };
    return { geral: texto };
  }
}
