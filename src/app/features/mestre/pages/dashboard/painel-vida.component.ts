import {
  ChangeDetectionStrategy, Component, EventEmitter, Input, OnChanges, Output, SimpleChanges, WritableSignal, computed,
  inject, signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MessageService, ToastMessageOptions } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { SelectButtonModule } from 'primeng/selectbutton';
import { ToastModule } from 'primeng/toast';
import { timeout } from 'rxjs';

import { AcaoSessao, FichaEstadoCombate, MembroEstado, ResultadoAcaoSessao } from '@core/models/ficha.model';
import { FichaItemService } from '@core/services/api/ficha-item.service';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { CorpoComponent } from '@shared/components/corpo/corpo.component';
import { bloqueioDoGolpe, previaDoGolpe, restanteDaParte, textoDoGolpe } from '@shared/components/corpo/golpe';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';
import { JanelaDaCarteiraComponent } from '../../../jogador/pages/ficha-detail/components/carteira/janela-da-carteira.component';
import { ZERAR_VIDA, novoId } from '../../../jogador/pages/ficha-detail/components/ficha-sessao-tab/fila-sessao.service';
import { PainelLeituraService } from './painel-leitura.service';

type Recurso = 'VIDA' | 'ESSENCIA';
type Atalho = 'curar' | 'zerar';

interface Golpe {
  texto: string;
  fichaId: number;
  /** Sempre o mesmo: repetir o desfazer não conta duas vezes */
  desfazer: AcaoSessao;
  passo: WritableSignal<'pronto' | 'enviando' | 'falhou'>;
  motivo: WritableSignal<string>;
}

/** Um aviso por tipo: o que está à vista é o último; desfeito, aparece o anterior */
interface Aviso {
  golpes: WritableSignal<Golpe[]>;
  desfeito: WritableSignal<string>;
}

type Falha = { status?: number; error?: { message?: string } };

const CHAVE = 'painel-vida';
/** Sem resposta neste prazo, a tela deixa tentar de novo (com o mesmo id) */
const PRAZO = 15_000;
/** Acima disso o servidor recusa */
const MAXIMO = 100_000;
const SEM_RESPOSTA = 'Sem resposta do servidor. Tentar de novo não conta duas vezes.';

/** O servidor respondeu que não; o resto pode ter sido gravado */
const recusou = ({ status }: Falha) => !!status && status < 500 && ![408, 409, 429].includes(status);

/** Dano, cura e essência de um personagem, sem abrir a ficha. */
@Component({
  selector: 'app-painel-vida',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    VOLTAR_FECHA, FormsModule, RouterLink, ButtonModule, InputTextModule, SelectButtonModule, ToastModule,
    JanelaDaCarteiraComponent, CorpoComponent,
  ],
  template: `
    @if (ficha(); as f) {
      <app-janela-da-carteira [titulo]="f.nome" [travada]="enviando()" (fechar)="fechar()">
        <form class="flex flex-column gap-3" (submit)="$event.preventDefault()">
          @if (estado(); as e) {
            <p class="m-0 text-2xl font-semibold">
              <span>Vida {{ e.vidaAtual }}/{{ e.vidaTotal }}</span>
              @if (temEssencia()) {
                <span class="ml-3">Essência {{ e.essenciaAtual }}/{{ e.essenciaTotal }}</span>
              }
            </p>
          } @else if (erroLeitura()) {
            <p class="m-0" role="alert">Não foi possível ler a vida.</p>
          } @else {
            <p class="m-0" role="status">Lendo a vida…</p>
          }
          @if (confirmando(); as qual) {
            <p class="m-0">
              {{ qual === 'curar'
                ? 'Encher a vida e curar todas as partes de ' + f.nome + '? A essência e as condições não mudam.'
                : 'Levar a vida de ' + f.nome + ' a 0? As partes do corpo não mudam.' }}
            </p>
          } @else {
            @if (temEssencia()) {
              <p-selectbutton [fluid]="true" [options]="recursos" optionLabel="rotulo" optionValue="valor"
                [allowEmpty]="false" [disabled]="travado()" [ngModel]="recurso()" [ngModelOptions]="{ standalone: true }"
                (ngModelChange)="recurso.set($event)" />
            }
            <div class="flex flex-column gap-2">
              <label for="painel-vida-quantia" class="font-semibold">Quanto</label>
              <input pInputText id="painel-vida-quantia" class="w-full text-center text-2xl" inputmode="numeric"
                autocomplete="off" [readonly]="travado()" [value]="texto()"
                (input)="texto.set($any($event.target).value)" />
              @if (!quantia()) {
                <small class="text-sm text-color-secondary">Um número inteiro, a partir de 1.</small>
              }
            </div>
            @if (membros().length) {
              <app-corpo [membros]="membros()" [escolhido]="membroId()" [travado]="travado()"
                (escolher)="membroId.set($event)" />
              <p class="m-0" aria-live="polite">{{ previa() }}</p>
              @if (bloqueio(); as motivo) {
                <p class="m-0">{{ motivo }}</p>
                <p-button label="Usar Corpo todo" severity="secondary" [outlined]="true" [disabled]="travado()"
                  [style]="{ minHeight: '44px' }" (onClick)="membroId.set(null)" />
              }
            }
            @if (!essencia() && estado()) {
              <div class="flex flex-wrap gap-2">
                <p-button label="Curar tudo" severity="secondary" [text]="true" [disabled]="travado()"
                  [style]="{ minHeight: '44px' }" (onClick)="pedirAtalho('curar')" />
                <p-button label="Zerar a vida" severity="secondary" [text]="true" [disabled]="travado()"
                  [style]="{ minHeight: '44px' }" (onClick)="pedirAtalho('zerar')" />
                @if (mestre) {
                  <a pButton class="no-underline" severity="secondary" [text]="true" style="min-height: 44px"
                    [routerLink]="['/mestre/fichas', f.id]" [queryParams]="{ aba: 'ficha', parte: 'personagem', ajustar: 'VIDA' }">
                    Mudar a vida máxima
                  </a>
                }
              </div>
            }
          }
          @if (erro()) {
            <p class="m-0 font-semibold" role="alert" style="color: var(--app-perda)">{{ erro() }}</p>
            @if (incerta()) {
              <p class="m-0 text-sm text-color-secondary">Se fechar, confira a ficha antes de enviar de novo.</p>
            }
          }
        </form>

        <div rodape class="flex justify-content-end flex-wrap gap-2">
          @if (incerta(); as acao) {
            <p-button label="Fechar" severity="secondary" [text]="true" [disabled]="enviando()" (onClick)="fechar()" />
            <p-button label="Tentar de novo" [loading]="enviando()" [style]="{ minHeight: '44px' }"
              (onClick)="enviar(acao)" />
          } @else if (confirmando(); as qual) {
            <p-button label="Voltar" severity="secondary" [outlined]="true" [disabled]="enviando()"
              [style]="{ minHeight: '44px' }" (onClick)="confirmando.set(null)" />
            <p-button [label]="qual === 'curar' ? 'Curar tudo' : 'Zerar a vida'"
              [severity]="qual === 'zerar' ? 'danger' : undefined" [loading]="enviando()" [disabled]="enviando()"
              [style]="{ minHeight: '44px' }" (onClick)="confirmar(qual)" />
          } @else {
            <p-button [label]="essencia() ? 'Devolver' : 'Cura'" severity="secondary" [outlined]="true"
              [disabled]="!quantia() || enviando()" [style]="{ minHeight: '44px', minWidth: '7rem' }"
              (onClick)="agir(1)" />
            <p-button [label]="essencia() ? 'Gastar' : 'Dano'" severity="danger" [loading]="enviando()"
              [disabled]="!quantia() || enviando() || !!bloqueio()" [style]="{ minHeight: '44px', minWidth: '7rem' }"
              (onClick)="agir(-1)" />
          }
        </div>
      </app-janela-da-carteira>
    }

    <p-toast [key]="chave" (onClose)="esquecer($event.message)" class="toast-rodape" position="top-right" [baseZIndex]="9999"
      [breakpoints]="{ '640px': { width: 'calc(100vw - 40px)' } }"
      style="--p-toast-success-background: color-mix(in srgb, var(--p-green-500) 16%, var(--app-surface-card))">
      <ng-template let-mensagem #message>
        <div class="flex flex-1 flex-wrap align-items-center gap-2 min-w-0">
          @if (mensagem.data; as aviso) {
            @if (aviso.golpes().at(-1); as golpe) {
              <span class="flex-1 font-semibold" style="min-width: 8rem; overflow-wrap: anywhere">{{ golpe.texto }}</span>
              @if (golpe.motivo()) {
                <span class="w-full" role="alert">{{ golpe.motivo() }}</span>
              }
              <!-- No toque o aviso deixa o dedo passar: o botão precisa pedir o toque de volta -->
              <p-button [label]="golpe.passo() === 'falhou' ? 'Tentar de novo' : 'Desfazer'"
                severity="secondary" [outlined]="true" [loading]="golpe.passo() === 'enviando'"
                [style]="{ minHeight: '44px', pointerEvents: 'auto' }" (onClick)="desfazer(aviso, golpe)" />
            }
            @if (aviso.desfeito()) {
              <span class="w-full text-sm" role="status">Desfeito: {{ aviso.desfeito() }}.</span>
            }
          } @else {
            <span class="flex-1 font-semibold" style="min-width: 8rem; overflow-wrap: anywhere">{{ mensagem.summary }}</span>
          }
        </div>
      </ng-template>
    </p-toast>
  `,
})
export class PainelVidaComponent implements OnChanges {
  // Decorators: o Vitest compila em JIT e não liga input() pelo template
  @Input({ required: true }) jogoId!: number;
  /** No painel do Mestre: leva aos ajustes da vida máxima */
  @Input() mestre = false;
  /** A vida desta ficha mudou no servidor: o painel relê a linha */
  @Output() mudou = new EventEmitter<number>();

  private readonly api = inject(FichaItemService);
  private readonly leitura = inject(PainelLeituraService);
  private readonly partes = inject(PartesJogoService);
  private readonly mensagens = inject(MessageService);

  protected readonly chave = CHAVE;
  protected readonly recursos = [
    { rotulo: 'Vida', valor: 'VIDA' },
    { rotulo: 'Essência', valor: 'ESSENCIA' },
  ];

  protected readonly ficha = signal<{ id: number; nome: string } | null>(null);
  protected readonly estado = signal<FichaEstadoCombate | null>(null);
  protected readonly erroLeitura = signal(false);
  protected readonly recurso = signal<Recurso>('VIDA');
  protected readonly membroId = signal<number | null>(null);
  protected readonly confirmando = signal<Atalho | null>(null);
  protected readonly texto = signal('');
  protected readonly enviando = signal(false);
  protected readonly erro = signal('');
  /** Enviada sem resposta: só ela pode sair de novo, com o mesmo id */
  protected readonly incerta = signal<AcaoSessao | null>(null);
  /** Muda a cada abertura e troca de jogo: resposta atrasada não mexe no diálogo de outro */
  private abertura = 0;

  protected readonly travado = computed(() => this.enviando() || !!this.incerta());
  protected readonly quantia = computed(() => {
    const texto = this.texto().trim();
    const valor = /^\d+$/.test(texto) ? Number(texto) : 0;
    return valor <= MAXIMO ? valor : 0;
  });
  protected readonly temEssencia = computed(() =>
    !!this.ficha() && this.partes.ligada('ESSENCIA', this.jogoId) && this.estado()?.essenciaTotal !== null);
  protected readonly essencia = computed(() => this.recurso() === 'ESSENCIA');
  protected readonly membros = computed(() =>
    !this.essencia() && !!this.ficha() && this.partes.ligada('DANO_MEMBRO', this.jogoId)
      ? (this.estado()?.membros ?? [])
      : []);

  private readonly escolhido = computed(() =>
    this.membros().find((m) => m.membroCorpoConfigId === this.membroId()) ?? null);
  /** O que passa do membro continua na vida: só com o dano no membro tirando dela */
  private continua(): boolean {
    return this.partes.danoExcedenteContinua(this.jogoId) && this.partes.danoMembroAfetaVidaTotal(this.jogoId);
  }
  protected readonly bloqueio = computed(() => {
    const membro = this.escolhido();
    return membro ? bloqueioDoGolpe(membro, this.continua()) : null;
  });
  protected readonly previa = computed(() => {
    const membro = this.escolhido();
    const quanto = this.quantia();
    return membro && quanto ? previaDoGolpe(membro, quanto, this.continua()) : null;
  });

  ngOnChanges(mudancas: SimpleChanges): void {
    if (!mudancas['jogoId'] || mudancas['jogoId'].firstChange) return;
    this.abertura++;
    this.ficha.set(null);
    this.avisos.clear();
    this.mensagens.clear(CHAVE);
  }

  abrir(ficha: { id: number; nome: string }): void {
    if (this.ficha()) return;
    const abertura = ++this.abertura;
    this.ficha.set({ id: ficha.id, nome: ficha.nome });
    this.estado.set(null);
    this.erroLeitura.set(false);
    this.recurso.set('VIDA');
    this.membroId.set(null);
    this.confirmando.set(null);
    this.texto.set('');
    this.enviando.set(false);
    this.erro.set('');
    this.incerta.set(null);
    this.leitura.getEstadoCombate(ficha.id).subscribe({
      next: (estado) => abertura === this.abertura && this.estado.set(estado),
      error: () => abertura === this.abertura && this.erroLeitura.set(true),
    });
  }

  protected fechar(): void {
    if (!this.enviando()) this.ficha.set(null);
  }

  protected pedirAtalho(qual: Atalho): void {
    this.erro.set('');
    this.confirmando.set(qual);
  }

  protected confirmar(qual: Atalho): void {
    this.enviar(qual === 'curar'
      ? { id: novoId(), tipo: 'CURAR_TUDO' }
      : { id: novoId(), tipo: 'VIDA', valor: ZERAR_VIDA });
  }

  /** Um id por toque; `sinal` negativo tira, positivo devolve */
  protected agir(sinal: 1 | -1): void {
    const valor = sinal * this.quantia();
    if (!valor || (valor < 0 && this.bloqueio())) return;
    const membroId = this.membros().length ? this.membroId() : null;
    this.enviar(membroId
      ? { id: novoId(), tipo: 'MEMBRO', valor, membroId }
      : { id: novoId(), tipo: this.recurso(), valor });
  }

  protected enviar(acao: AcaoSessao): void {
    const ficha = this.ficha();
    if (!ficha || this.enviando()) return;
    const abertura = this.abertura;
    this.enviando.set(true);
    this.erro.set('');
    const antes = this.estado()?.membros.find((m) => m.membroCorpoConfigId === acao.membroId);
    this.api.agir(ficha.id, acao).pipe(timeout(PRAZO)).subscribe({
      next: ({ estado, resultados }) => {
        this.mudou.emit(ficha.id);
        if (abertura !== this.abertura) return;
        this.enviando.set(false);
        this.incerta.set(null);
        this.estado.set(estado);
        const r = resultados.find((item) => item.id === acao.id) ?? resultados[0];
        const entrou = !!(r && (r.vida || r.essencia || r.membro || r.vidaGuardada || r.essenciaGuardada
          || r.membroGuardado || r.membros?.length));
        if (r?.motivo) {
          this.erro.set(r.motivo);
          this.confirmando.set(null);
        } else this.ficha.set(null);
        const semMudanca = !!r && !entrou && !r.motivo;
        if (semMudanca && (acao.valor! > 0 || acao.tipo === 'CURAR_TUDO')) this.avisarCheio(ficha, acao, antes?.nome);
        else if (entrou || !r?.motivo) this.avisar(ficha, acao, r && this.textoDaPerda(acao, antes, r));
      },
      error: (falha: Falha) => {
        if (abertura !== this.abertura) return;
        this.enviando.set(false);
        if (recusou(falha)) {
          this.incerta.set(null);
          this.erro.set(falha.error?.message ?? 'O servidor não aceitou.');
        } else {
          this.incerta.set(acao);
          this.erro.set(SEM_RESPOSTA);
        }
      },
    });
  }

  /** Na ordem em que foram tocados */
  private readonly avisos = new Map<string, ToastMessageOptions>();

  /** O PrimeNG não troca uma mensagem só: limpa e põe de volta, o que também renova o prazo */
  private publicar(tipo: string, mensagem: ToastMessageOptions): void {
    this.avisos.delete(tipo);
    this.avisos.set(tipo, mensagem);
    // Ao sair, o aviso desliza para longe do mouse e o p-toast rearma o tempo, trazendo-o de volta; fixo, não rearma
    for (const naTela of this.avisos.values()) naTela.sticky = true;
    this.mensagens.clear(CHAVE);
    for (const [chave, anterior] of this.avisos) {
      const copia = { ...anterior, sticky: false };
      this.avisos.set(chave, copia);
      this.mensagens.add(copia);
    }
  }

  /** Fechado ou vencido: não volta. A cópia limpa também "fecha", e essa não conta */
  protected esquecer(mensagem: ToastMessageOptions): void {
    this.avisos.forEach((m, tipo) => m === mensagem && this.avisos.delete(tipo));
  }

  /** Golpe numa parte que ficou perdida ou foi cortado, pelo que o servidor respondeu */
  private textoDaPerda(acao: AcaoSessao, antes: MembroEstado | undefined, r: ResultadoAcaoSessao): string | null {
    if (acao.tipo !== 'MEMBRO' || !antes || acao.valor! >= 0) return null;
    const depois = this.estado()?.membros.find((m) => m.membroCorpoConfigId === acao.membroId);
    return textoDoGolpe({
      nome: antes.nome, dano: -acao.valor!, entrou: -r.membro,
      perdida: !!depois && depois.vida > 0 && restanteDaParte(depois) === 0,
      continuou: -r.vida > -r.membro,
    });
  }

  private avisarCheio(ficha: { nome: string }, acao: AcaoSessao, parte?: string): void {
    const summary = acao.tipo === 'CURAR_TUDO' ? `${ficha.nome} já está com a vida cheia e as partes inteiras`
      : acao.tipo === 'MEMBRO' ? `${parte} já está inteiro`
        : `${ficha.nome} já está com a ${acao.tipo === 'ESSENCIA' ? 'essência cheia' : 'vida cheia'}`;
    this.publicar('cheio', { key: CHAVE, severity: 'info', summary, life: 10_000 });
  }

  private avisar(ficha: { id: number; nome: string }, acao: AcaoSessao, perda?: string | null): void {
    const quanto = Math.abs(acao.valor ?? 0);
    const tirou = (acao.valor ?? 0) < 0;
    const zerou = acao.tipo === 'VIDA' && acao.valor === ZERAR_VIDA;
    const essencia = acao.tipo === 'ESSENCIA';
    const membro = this.estado()?.membros.find((m) => m.membroCorpoConfigId === acao.membroId)?.nome;
    const feito = essencia
      ? `${quanto} de essência ${tirou ? 'gastos por' : 'devolvidos a'} ${ficha.nome}`
      : `${quanto} de ${tirou ? 'dano' : 'cura'} em ${ficha.nome}`;
    const tipo = acao.tipo === 'CURAR_TUDO' ? 'curar-tudo'
      : zerou ? 'zerar' : `${essencia ? 'essencia' : 'vida'}${tirou ? '-' : '+'}`;
    const texto = acao.tipo === 'CURAR_TUDO' ? `Tudo curado: ${ficha.nome}`
      : zerou ? `Vida zerada: ${ficha.nome}`
        : perda || (membro ? `${feito} (${membro})` : feito);
    const data: Aviso = (this.avisos.get(tipo)?.data as Aviso | undefined) ?? { golpes: signal([]), desfeito: signal('') };
    data.desfeito.set('');
    data.golpes.update((g) => [...g, {
      texto, fichaId: ficha.id, desfazer: { id: novoId(), tipo: 'DESFAZER', alvo: acao.id },
      passo: signal('pronto'), motivo: signal(''),
    }]);
    this.publicar(tipo, { key: CHAVE, severity: 'success', summary: tipo, life: 10_000, data });
  }

  protected desfazer(aviso: Aviso, golpe: Golpe): void {
    if (golpe.passo() === 'enviando') return;
    golpe.passo.set('enviando');
    golpe.motivo.set('');
    this.api.agir(golpe.fichaId, golpe.desfazer).pipe(timeout(PRAZO)).subscribe({
      next: ({ resultados }) => {
        this.mudou.emit(golpe.fichaId);
        const motivo = resultados[0]?.motivo;
        if (motivo) {
          golpe.motivo.set(motivo);
          golpe.passo.set('falhou');
          return;
        }
        aviso.golpes.update((g) => g.filter((outro) => outro !== golpe));
        aviso.desfeito.set(golpe.texto);
        // O anterior ganha o prazo inteiro
        const tipo = [...this.avisos].find(([, m]) => m.data === aviso)?.[0];
        if (tipo) this.publicar(tipo, this.avisos.get(tipo)!);
      },
      error: (falha: Falha) => {
        golpe.motivo.set(recusou(falha) ? (falha.error?.message ?? 'O servidor não aceitou.') : SEM_RESPOSTA);
        golpe.passo.set('falhou');
      },
    });
  }
}
