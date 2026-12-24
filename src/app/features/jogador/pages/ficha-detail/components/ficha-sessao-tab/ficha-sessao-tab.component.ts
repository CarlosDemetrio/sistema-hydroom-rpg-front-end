import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ConfirmationService } from 'primeng/api';
import { AutoFocusModule } from 'primeng/autofocus';
import { ButtonModule } from 'primeng/button';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { MessageModule } from 'primeng/message';
import { ProgressBarModule } from 'primeng/progressbar';
import { SelectModule } from 'primeng/select';
import { SkeletonModule } from 'primeng/skeleton';
import { TagModule } from 'primeng/tag';

import { FichaAtributoResponse, FichaResumo, MembroEstado } from '@core/models/ficha.model';
import { FichaBusinessService } from '@core/services/business/ficha-business.service';
import { FichasApiService } from '@core/services/api/fichas-api.service';
import { ConfigStore } from '@core/stores/config.store';
import { ToastService } from '@services/toast.service';
import { AjudaComponent } from '@shared/ajuda/ajuda.component';
import { AcaoBarra, BarraAcoesComponent } from '@shared/components/barra-acoes/barra-acoes.component';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { GAVETA } from '@shared/gaveta/gaveta';
import { Acao, FilaFicha, FilaSessaoService } from './fila-sessao.service';

const CICLO_MS = 30_000;

type Recurso = 'vida' | 'essencia';
type Modo = 'tirar' | 'somar';

interface Dialogo {
  recurso: Recurso;
  /** null = os dois botões; vindo da barra, o modo já vem escolhido */
  modo: Modo | null;
}

const hora = (ms: number) =>
  new Date(ms).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

const percentual = (atual: number, total: number) =>
  total > 0 ? Math.round(Math.max(0, Math.min(100, (atual / total) * 100))) : 0;

/** "−5 de vida", "dano de 9 em Braço direito" */
function descrever(a: Acao): { curto: string; longo: string } {
  if (a.membro) {
    const tipo = a.membro.dano > 0 ? 'dano' : 'cura';
    const n = Math.abs(a.membro.dano);
    const curto = `${a.membro.dano > 0 ? '−' : '+'}${n}`;
    return { curto, longo: `${tipo} de ${n} em ${a.membro.nome}` };
  }
  const n = a.vida || a.essencia;
  const sinal = n > 0 ? `+${n}` : `−${Math.abs(n)}`;
  return { curto: sinal, longo: `${sinal} de ${a.vida ? 'vida' : 'essência'}` };
}

@Component({
  selector: 'app-ficha-sessao-tab',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    NgTemplateOutlet,
    FormsModule,
    RouterLink,
    AjudaComponent,
    AutoFocusModule,
    BarraAcoesComponent,
    ButtonModule,
    ConfirmDialogModule,
    DialogModule,
    GAVETA,
    InputNumberModule,
    MessageModule,
    ProgressBarModule,
    SelectModule,
    SkeletonModule,
    TagModule,
  ],
  providers: [ConfirmationService],
  template: `
    @if (estado(); as e) {
      <div class="sessao">
        @if (conflito()) {
          <p-message severity="warn">
            <div class="flex flex-column gap-2">
              <span>{{ conflito() }}</span>
              <div class="flex flex-wrap gap-2">
                <button pButton type="button" class="alvo" (click)="fila()!.aplicarConflito()">
                  Aplicar {{ fila()!.mudancaEmConflito() }}
                </button>
                <button pButton type="button" class="alvo" severity="secondary" (click)="fila()!.descartar()">
                  Descartar
                </button>
              </div>
            </div>
          </p-message>
        }
        @if (situacao() === 'recusada') {
          <p-message severity="error">
            <div class="flex flex-column gap-2">
              <span>{{ fila()!.mensagem() }}</span>
              <button pButton type="button" class="alvo align-self-start" severity="secondary" (click)="fila()!.descartar()">
                Descartar
              </button>
            </div>
          </p-message>
        }

        <div class="grid m-0 gap-3 lg:gap-0 lg:flex-nowrap">
          <div class="col-12 lg:col-6 p-0 lg:pr-2 flex flex-column gap-3">
            <section class="cartao" aria-labelledby="sessao-vida">
              <ng-container *ngTemplateOutlet="cabecalho; context: {
                recurso: 'vida', titulo: 'Vida', atual: e.vidaAtual, total: e.vidaTotal,
                outro: !somenteLeitura() && !celular()
              }" />
              <p-progressbar [value]="vidaPercent()" [showValue]="false" styleClass="barra-vida"
                [attr.aria-label]="'Vida: ' + e.vidaAtual + ' de ' + e.vidaTotal" />

              @if (e.vidaTotal <= 0) {
                <p class="aviso">
                  A vida deste jogo está em 0. {{ isMestre() ? 'Ajuste as regras do jogo.' : 'Avise o Mestre.' }}
                </p>
              } @else if (e.vidaAtual === 0) {
                <p-tag severity="danger" icon="pi pi-times-circle" value="Sem vida" class="align-self-start" />
              }
              @if (perdidos().length) {
                <p class="perdidos"><i class="pi pi-times-circle" aria-hidden="true"></i> Perdido: {{ perdidos() }}</p>
              }
              @if (!somenteLeitura()) {
                <ng-container *ngTemplateOutlet="passos; context: { recurso: 'vida', nome: 'vida' }" />
              }
            </section>

            <section class="cartao" aria-labelledby="sessao-essencia">
              <ng-container *ngTemplateOutlet="cabecalho; context: {
                recurso: 'essencia', titulo: 'Essência', atual: e.essenciaAtual, total: e.essenciaTotal,
                outro: !somenteLeitura()
              }" />
              <p-progressbar [value]="essenciaPercent()" [showValue]="false" styleClass="barra-essencia"
                [attr.aria-label]="'Essência: ' + e.essenciaAtual + ' de ' + e.essenciaTotal" />
              @if (!somenteLeitura()) {
                <ng-container *ngTemplateOutlet="passos; context: { recurso: 'essencia', nome: 'essência' }" />
              }
            </section>

            @if (!celular()) {
              <div class="linha linha-fixa">
                <span aria-live="polite">{{ textoEstado() }}</span>
                <ng-container *ngTemplateOutlet="acoesDeEstado; context: { curto: false }" />
              </div>
              @if (isMestre() && !somenteLeitura()) {
                <button pButton type="button" class="alvo align-self-start" severity="warn" [outlined]="true"
                  [disabled]="!!motivoRestaurar()" (click)="pedirRestauracao()">
                  Restaurar tudo
                </button>
              }
            }
          </div>

          <div class="col-12 lg:col-6 p-0 lg:pl-2 flex flex-column gap-3">
            @if (usaMembros()) {
              @if (e.membros.length) {
                <section class="cartao" aria-labelledby="sessao-membros">
                  <div class="flex align-items-center gap-1">
                    <h3 id="sessao-membros" class="titulo">Membros do corpo</h3>
                    <app-ajuda chave="sessao.membros" />
                  </div>
                  <ul class="lista">
                    @for (m of e.membros; track m.membroCorpoConfigId) {
                      <li>
                        <button type="button" class="membro" [class.perdido]="m.perdido"
                          [disabled]="somenteLeitura()" (click)="abrirMembro(m)">
                          <span class="nome">{{ m.nome }}</span>
                          <span class="numeros">
                            {{ m.vidaRestante }} / {{ m.vida }}@if (m.danoRecebido) { · dano {{ m.danoRecebido }} }
                          </span>
                          @if (m.perdido) {
                            <p-tag severity="danger" icon="pi pi-times-circle" value="Perdido" />
                          }
                          @if (!somenteLeitura()) {
                            <i class="pi pi-chevron-right" aria-hidden="true"></i>
                          }
                        </button>
                      </li>
                    }
                  </ul>
                </section>
              } @else if (isMestre()) {
                <section class="cartao">
                  <p class="m-0">Este jogo não tem membros do corpo.</p>
                  <a pButton class="alvo align-self-start" severity="secondary" routerLink="/mestre/config/membros-corpo">
                    Cadastrar
                  </a>
                </section>
              }
            }

            <section class="cartao">
              <div class="flex align-items-center gap-1">
                <button type="button" class="abre" [attr.aria-expanded]="combateAberto()" (click)="alternarCombate()">
                  <i [class]="combateAberto() ? 'pi pi-chevron-down' : 'pi pi-chevron-right'" aria-hidden="true"></i>
                  <span class="titulo">Números de combate</span>
                </button>
                <app-ajuda chave="sessao.combate" />
              </div>
              @if (combateAberto()) {
                <dl class="numeros-combate">
                  @for (bonus of bonus(); track bonus.nome) {
                    <div><dt>{{ bonus.nome }}</dt><dd>{{ bonus.valor }}</dd></div>
                  }
                  @for (a of atributos(); track a.id) {
                    <div><dt>Ímpeto de {{ a.atributoNome }} ({{ a.atributoAbreviacao }})</dt>
                      <dd>{{ a.impeto.toLocaleString('pt-BR') }}</dd></div>
                  }
                </dl>
                @if (erroAtributos()) {
                  <button pButton type="button" class="alvo align-self-start" severity="secondary" (click)="carregarAtributos()">
                    Tentar novamente
                  </button>
                }
              }
            </section>
          </div>
        </div>

        @if (celular() && !somenteLeitura() && ativa()) {
          <app-barra-acoes [principal]="aplicarDano()" [secundaria]="curar()" [mais]="mais()"
            rotulo="Ações da sessão">
            <div estado class="linha">
              <span class="resumo">
                <i class="pi pi-heart" aria-hidden="true"></i><span class="so-leitor">Vida</span> {{ e.vidaAtual }}/{{ e.vidaTotal }}
                <i class="pi pi-bolt ml-2" aria-hidden="true"></i><span class="so-leitor">Essência</span> {{ e.essenciaAtual }}/{{ e.essenciaTotal }}
              </span>
              <span class="mensagem" aria-live="polite">{{ aviso() ? '' : textoCurto() }}</span>
              <ng-container *ngTemplateOutlet="acoesDeEstado; context: { curto: true }" />
            </div>
          </app-barra-acoes>
        }
      </div>

      <p-dialog [header]="tituloDialogo()" [visible]="!!dialogo()" (visibleChange)="$event || dialogo.set(null)"
        [modal]="true" [draggable]="false" [style]="{ width: '24rem' }">
        @if (dialogo(); as d) {
          <div class="flex flex-column gap-3">
            <div class="flex flex-column gap-1">
              <label for="sessao-valor">Quanto</label>
              <p-inputnumber inputId="sessao-valor" inputmode="numeric" [min]="1" [useGrouping]="false"
                [ngModel]="valor()" (ngModelChange)="valor.set($event)" (onInput)="valor.set(comoNumero($event.value))"
                (keydown.enter)="confirmarValor(d.modo === 'somar')"
                [pAutoFocus]="true" styleClass="w-full" inputStyleClass="campo w-full" />
            </div>
            @if (d.recurso === 'vida' && usaMembros() && e.membros.length) {
              <div class="flex flex-column gap-1">
                <label for="sessao-onde">Onde?</label>
                <p-select inputId="sessao-onde" [options]="lugares()" optionLabel="nome" optionValue="id"
                  [ngModel]="onde()" (ngModelChange)="onde.set($event)" appendTo="body" styleClass="w-full campo" />
              </div>
            }
          </div>
        }
        <ng-template #footer>
          @if (dialogo(); as d) {
            <button pButton type="button" class="alvo" severity="secondary" [text]="true" (click)="dialogo.set(null)">
              Cancelar
            </button>
            @if (d.modo !== 'somar') {
              <button pButton type="button" class="alvo" [disabled]="!valor()" (click)="confirmarValor(false)">
                {{ d.recurso === 'vida' ? 'Aplicar dano' : 'Gastar' }}
              </button>
            }
            @if (d.modo !== 'tirar') {
              <button pButton type="button" class="alvo" severity="success" [disabled]="!valor()" (click)="confirmarValor(true)">
                {{ d.recurso === 'vida' ? 'Curar' : 'Recuperar' }}
              </button>
            }
          }
        </ng-template>
      </p-dialog>

      <p-drawer position="bottom" appendTo="body" ariaCloseLabel="Fechar"
        [header]="membroNaGaveta()?.nome ?? ''" [style]="{ height: 'auto', maxHeight: '80dvh' }"
        [modal]="true" [dismissible]="true" [blockScroll]="true"
        [visible]="!!membroNaGaveta()" (visibleChange)="$event || membroAberto.set(null)">
        <ng-template #content>
          @if (membroNaGaveta(); as m) {
            <div class="flex flex-column gap-2">
              <p class="m-0 text-xl font-bold">
                {{ m.vidaRestante }} / {{ m.vida }}
                @if (m.perdido) {
                  <p-tag severity="danger" icon="pi pi-times-circle" value="Perdido" class="ml-2" />
                }
              </p>
              @if (afetaVida()) {
                <p class="m-0">Vida total {{ e.vidaAtual }} / {{ e.vidaTotal }}</p>
              }
              <div class="passos tres">
                <button pButton type="button" class="alvo" severity="secondary" (click)="aplicarNoMembro(1)">Dano 1</button>
                <button pButton type="button" class="alvo" severity="secondary" (click)="aplicarNoMembro(5)">Dano 5</button>
                <button pButton type="button" class="alvo" severity="secondary" [outlined]="true" (click)="abrirDoMembro(m)">Outro…</button>
                <button pButton type="button" class="alvo" severity="success" [outlined]="true" (click)="aplicarNoMembro(-1)">Curar 1</button>
                <button pButton type="button" class="alvo" severity="success" [outlined]="true" (click)="aplicarNoMembro(-5)">Curar 5</button>
                <button pButton type="button" class="alvo" severity="success" [outlined]="true" (click)="aplicarNoMembro(-m.danoRecebido)">
                  Curar o membro
                </button>
              </div>
              <p class="m-0 aviso">
                {{ afetaVida() ? 'Dano aqui também sai da vida total.' : 'Neste jogo, dano no membro não sai da vida total.' }}
              </p>
              <div class="linha">
                <span aria-live="polite">{{ textoEstado() }}</span>
                <ng-container *ngTemplateOutlet="acoesDeEstado; context: { curto: false }" />
              </div>
            </div>
          }
        </ng-template>
      </p-drawer>

      <p-confirmdialog [style]="{ width: '24rem' }" />
    } @else if (fila()?.erroLeitura()) {
      <div class="sessao">
        <p-message severity="error">Não foi possível carregar vida e essência.</p-message>
        <button pButton type="button" class="alvo align-self-start" (click)="ciclo()">Tentar novamente</button>
      </div>
    } @else {
      <div class="sessao" aria-busy="true">
        <p-skeleton height="9rem" />
        <p-skeleton height="9rem" />
        @for (i of [1, 2, 3]; track i) {
          <p-skeleton height="3rem" />
        }
      </div>
    }

    <ng-template #cabecalho let-recurso="recurso" let-titulo="titulo" let-atual="atual" let-total="total" let-outro="outro">
      <div class="flex align-items-center justify-content-between gap-2">
        <div class="flex align-items-center gap-1">
          <h3 class="titulo" [id]="'sessao-' + recurso">{{ titulo }}</h3>
          @if (recurso === 'vida') {
            <app-ajuda chave="sessao.vida" [valores]="valoresAjuda()" />
          } @else {
            <app-ajuda chave="sessao.essencia" />
          }
        </div>
        <strong class="grande">{{ atual }} / {{ total }}</strong>
        @if (outro) {
          <button pButton type="button" class="alvo" severity="secondary" [text]="true"
            [attr.aria-label]="'Outro valor de ' + (recurso === 'vida' ? 'vida' : 'essência')"
            (click)="abrirDialogo(recurso)">
            Outro…
          </button>
        }
      </div>
    </ng-template>

    <ng-template #passos let-recurso="recurso" let-nome="nome">
      <div class="passos">
        @for (n of [-5, -1, 1, 5]; track n) {
          <button pButton type="button" class="alvo passo" severity="secondary" [class.mais-um]="n === 1"
            [attr.aria-label]="(n < 0 ? 'Perder ' : 'Recuperar ') + (n < 0 ? -n : n) + ' de ' + nome"
            (click)="tocar(recurso, n)">
            {{ n < 0 ? '−' + -n : '+' + n }}
          </button>
        }
      </div>
    </ng-template>

    <ng-template #acoesDeEstado let-curto="curto">
      @if (aviso()) {
        <strong class="perdidos">{{ aviso() }}</strong>
      }
      @if (situacao() === 'falhou') {
        <button pButton type="button" class="alvo" severity="secondary" [text]="true" (click)="fila()!.tentarAgora()">
          {{ curto ? 'Tentar' : 'Tentar agora' }}
        </button>
      }
      @if (desfaz(); as d) {
        @if (!somenteLeitura()) {
          <button pButton type="button" class="alvo desfazer" severity="secondary" [outlined]="true"
            [attr.aria-label]="'Desfazer ' + d.longo" (click)="desfazer()">
            <i class="pi pi-undo" aria-hidden="true"></i>
            <span>{{ curto ? d.curto : 'Desfazer ' + d.longo }}</span>
          </button>
        }
      }
    </ng-template>
  `,
  styles: [`
    .sessao { display: flex; flex-direction: column; gap: 1rem; padding: 0.5rem 0; min-width: 0; }

    .cartao {
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
      min-width: 0;
      padding: 0.75rem;
      background: var(--app-surface-card);
      border: 1px solid var(--p-content-border-color);
      border-radius: var(--p-content-border-radius);
    }

    .titulo { margin: 0; font-size: 1.125rem; font-weight: 600; }
    .grande { font-size: 2rem; line-height: 1.2; margin-left: auto; white-space: nowrap; }

    .alvo { min-height: 44px; min-width: 44px; justify-content: center; touch-action: manipulation; }

    .passos { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 0.5rem; }
    .passos.tres { grid-template-columns: repeat(3, minmax(0, 1fr)); }
    .passo { font-size: 1.25rem; font-weight: 700; }
    .mais-um { margin-left: 0.25rem; }

    :host ::ng-deep .barra-vida .p-progressbar-value { background: var(--p-green-500); }
    :host ::ng-deep .barra-essencia .p-progressbar-value { background: var(--p-blue-400); }
    :host ::ng-deep .barra-vida, :host ::ng-deep .barra-essencia { height: 0.75rem; }
    ::ng-deep input.campo { font-size: 16px; min-height: 44px; }

    .aviso { margin: 0; color: var(--app-text-secondary); }
    .perdidos { margin: 0; font-weight: 600; color: var(--p-red-500); }

    .lista { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 0.25rem; }

    .membro, .abre {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      min-height: 44px;
      border: 0;
      background: transparent;
      color: inherit;
      font: inherit;
      text-align: left;
      cursor: pointer;
      touch-action: manipulation;
    }

    .membro { width: 100%; padding: 0.25rem 0.5rem; border-left: 4px solid transparent; }
    .membro:disabled { cursor: default; }
    .membro.perdido { border-left-color: var(--p-red-500); }
    .membro .nome { flex: 1 1 auto; min-width: 0; overflow-wrap: anywhere; }
    .membro .numeros { white-space: nowrap; }
    .abre { flex: 1 1 auto; padding: 0; }

    .numeros-combate { margin: 0; display: flex; flex-direction: column; gap: 0.25rem; }
    .numeros-combate div { display: flex; justify-content: space-between; gap: 0.5rem; }
    .numeros-combate dd { margin: 0; font-weight: 700; }

    .linha { display: flex; align-items: center; flex-wrap: wrap; gap: 0.25rem 0.5rem; width: 100%; min-height: 44px; }
    .linha .desfazer { margin-left: auto; }
    .linha .resumo { white-space: nowrap; font-weight: 700; }
    .linha .mensagem { flex: 1 1 0; min-width: 6rem; font-size: 0.875rem; color: var(--app-text-secondary); }

    .linha-fixa { position: sticky; bottom: 0; }
    .linha-fixa:has(button, span:not(:empty)) { background: var(--app-bg-solid); }

    .so-leitor {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
    }
  `],
})
export class FichaSessaoTabComponent {
  private readonly filas = inject(FilaSessaoService);
  private readonly fichasApi = inject(FichasApiService);
  private readonly fichaBusiness = inject(FichaBusinessService);
  private readonly configStore = inject(ConfigStore);
  private readonly toast = inject(ToastService);
  private readonly confirmacao = inject(ConfirmationService);
  private readonly tela = inject(TelaCelular);

  fichaId = input.required<number>();
  resumo = input.required<FichaResumo>();
  isMestre = input<boolean>(false);
  /** A aba está aberta: só então lê o servidor e monta a barra */
  ativa = input<boolean>(true);
  /** Vida, essência ou membros mudaram no servidor */
  estadoAlterado = output<void>();

  protected readonly fila = signal<FilaFicha | null>(null);
  protected readonly celular = this.tela.celular;

  protected readonly estado = computed(() => this.fila()?.estado() ?? null);
  protected readonly situacao = computed(() => this.fila()?.situacao() ?? 'parada');
  protected readonly conflito = computed(() => this.fila()?.conflito() ?? '');
  protected readonly somenteLeitura = computed(() => this.fila()?.ficha()?.somenteLeitura ?? false);
  protected readonly usaMembros = computed(() => this.fila()?.regras().usaDanoPorMembro ?? true);
  protected readonly afetaVida = computed(() => this.fila()?.regras().danoMembroAfetaVidaTotal ?? true);

  protected readonly vidaPercent = computed(() => percentual(this.estado()?.vidaAtual ?? 0, this.estado()?.vidaTotal ?? 0));
  protected readonly essenciaPercent = computed(() =>
    percentual(this.estado()?.essenciaAtual ?? 0, this.estado()?.essenciaTotal ?? 0));

  protected readonly perdidos = computed(() =>
    this.usaMembros()
      ? (this.estado()?.membros ?? []).filter((m) => m.perdido).map((m) => m.nome).join(', ')
      : '');

  protected readonly desfaz = computed(() => {
    const acao = this.fila()?.proximoDesfazer();
    // Sem saber o que entrou, a saída é "Aplicar" ou "Descartar"
    if (this.situacao() === 'conflito' || this.situacao() === 'recusada') return null;
    // Sem dano por membro, o desfazer só devolve o que a tela mostra
    if (!acao || (!this.usaMembros() && !acao.vida && !acao.essencia)) return null;
    return descrever(this.usaMembros() ? acao : { ...acao, membro: undefined });
  });

  protected readonly valoresAjuda = computed(() => ({
    atributoVida: this.configStore.atributos().find((a) => a.abreviacao === 'VIG')?.nome,
  }));

  // ---- aviso de membro perdido, diálogo, gaveta e combate ----
  protected readonly aviso = signal('');
  protected readonly dialogo = signal<Dialogo | null>(null);
  protected readonly valor = signal<number | null>(null);
  protected readonly onde = signal(0);
  protected readonly membroAberto = signal<number | null>(null);
  protected readonly combateAberto = signal(false);
  protected readonly atributos = signal<FichaAtributoResponse[]>([]);
  protected readonly erroAtributos = signal(false);

  protected readonly membroNaGaveta = computed(() =>
    this.usaMembros()
      ? (this.estado()?.membros.find((m) => m.membroCorpoConfigId === this.membroAberto()) ?? null)
      : null);

  protected readonly lugares = computed(() => [
    { id: 0, nome: 'Geral (só a vida)' },
    ...(this.estado()?.membros ?? []).map((m) => ({ id: m.membroCorpoConfigId, nome: m.nome })),
  ]);

  protected readonly tituloDialogo = computed(() => (this.dialogo()?.recurso === 'essencia' ? 'Essência' : 'Vida'));

  protected readonly bonus = computed(() =>
    Object.entries(this.resumo().bonusTotais ?? {}).map(([nome, valor]) => ({ nome, valor })));

  protected readonly textoEstado = computed(() => this.texto(false));
  protected readonly textoCurto = computed(() => this.texto(true));

  // ---- barra do celular ----
  protected readonly aplicarDano = computed<AcaoBarra>(() => ({
    id: 'dano', rotulo: 'Aplicar dano', icone: 'pi pi-bolt', executar: () => this.abrirDialogo('vida', 'tirar'),
  }));
  protected readonly curar = computed<AcaoBarra>(() => ({
    id: 'curar', rotulo: 'Curar', icone: 'pi pi-heart', executar: () => this.abrirDialogo('vida', 'somar'),
  }));
  protected readonly motivoRestaurar = computed(() => {
    if (this.situacao() === 'sem-conexao') return 'Sem conexão';
    if (this.situacao() === 'salvando' || this.fila()?.restaurando()) return 'Aguarde o salvamento';
    return undefined;
  });
  protected readonly mais = computed<AcaoBarra[]>(() => {
    const acoes: AcaoBarra[] = [
      { id: 'gastar', rotulo: 'Gastar essência', icone: 'pi pi-minus', executar: () => this.abrirDialogo('essencia', 'tirar') },
      { id: 'recuperar', rotulo: 'Recuperar essência', icone: 'pi pi-plus', executar: () => this.abrirDialogo('essencia', 'somar') },
    ];
    if (this.isMestre()) {
      acoes.push({
        id: 'restaurar', rotulo: 'Restaurar tudo', icone: 'pi pi-refresh', perigo: true,
        desabilitada: this.motivoRestaurar(), executar: () => this.pedirRestauracao(),
      });
    }
    return acoes;
  });

  private versaoVista = 0;

  constructor() {
    effect(() => {
      const id = this.fichaId();
      untracked(() => this.abrir(id));
    });

    // Lê ao abrir, a cada 30 s com a tela visível e ao voltar para o app
    effect((aoSair) => {
      if (!this.fila() || !this.ativa()) return;
      untracked(() => this.ciclo());
      const lerSeVisivel = () => {
        if (document.visibilityState !== 'hidden') this.ciclo();
      };
      const relogio = setInterval(lerSeVisivel, CICLO_MS);
      document.addEventListener('visibilitychange', lerSeVisivel);
      window.addEventListener('online', lerSeVisivel);
      aoSair(() => {
        clearInterval(relogio);
        document.removeEventListener('visibilitychange', lerSeVisivel);
        window.removeEventListener('online', lerSeVisivel);
      });
    });

    effect(() => {
      const versao = this.fila()?.versao() ?? 0;
      if (versao > this.versaoVista) untracked(() => this.estadoAlterado.emit());
      this.versaoVista = versao;
    });

    effect(() => {
      const fila = this.fila();
      const mudanca = fila?.mudancaExterna();
      if (!fila || !mudanca) return;
      untracked(() => {
        const quem = this.isMestre() ? 'A vida mudou' : 'O Mestre mudou sua vida';
        this.toast.info(`${quem}: ${mudanca.de} → ${mudanca.para}.`);
        fila.mudancaExterna.set(null);
      });
    });

    // Regra desligada com a gaveta aberta: fecha de vez
    effect(() => {
      if (!this.usaMembros()) untracked(() => this.membroAberto.set(null));
    });
  }

  private abrir(fichaId: number): void {
    const fila = this.filas.abrir(fichaId);
    this.versaoVista = fila.versao();
    this.fila.set(fila);
    this.dialogo.set(null);
    this.membroAberto.set(null);
    this.combateAberto.set(false);
    this.atributos.set([]);
    this.aviso.set('');

    fila.lerFicha().subscribe({
      next: (ficha) => {
        fila.definirFicha({
          jogoId: ficha.jogoId,
          somenteLeitura: ficha.status === 'MORTA' || ficha.status === 'ABANDONADA' || !this.fichaBusiness.canEdit(ficha),
        });
        fila.lerRegras(ficha.jogoId);
      },
      error: () => {
        // Sem rede vale o que ficou guardado
      },
    });
  }

  protected comoNumero(valor: unknown): number | null {
    return Number(valor) || null;
  }

  protected ciclo(): void {
    const fila = this.fila();
    if (!fila) return;
    const jogoId = fila.ficha()?.jogoId;
    if (jogoId) fila.lerRegras(jogoId);
    fila.ler();
  }

  private texto(curto: boolean): string {
    const fila = this.fila();
    if (!fila) return '';
    const n = fila.pendentes();
    const lido = fila.lidoEm();
    switch (fila.situacao()) {
      case 'sem-conexao':
        if (n) {
          return curto
            ? `Sem conexão · ${n} guardada${n > 1 ? 's' : ''}`
            : `Sem conexão. ${n} mudança${n > 1 ? 's guardadas' : ' guardada'} neste aparelho.`;
        }
        return lido ? `Sem conexão. Última leitura às ${hora(lido)}` : 'Sem conexão.';
      case 'falhou':
        return 'Não salvou.';
      case 'recusada':
        return 'Não salvou.';
      case 'conflito':
        return 'Não confirmado.';
    }
    if (fila.restaurando() || n) return 'Salvando…';
    const salvo = fila.salvoEm();
    if (!salvo) return '';
    return curto ? '✓ Salvo' : `✓ Salvo às ${hora(salvo)}`;
  }

  protected tocar(recurso: Recurso, delta: number): void {
    this.aviso.set('');
    this.fila()?.aplicar({ [recurso]: delta });
  }

  protected desfazer(): void {
    this.aviso.set('');
    this.fila()?.desfazer();
  }

  protected abrirMembro(membro: MembroEstado): void {
    this.membroAberto.set(membro.membroCorpoConfigId);
  }

  protected aplicarNoMembro(dano: number): void {
    const id = this.membroAberto();
    if (id !== null) this.ferir(id, dano);
  }

  protected abrirDoMembro(membro: MembroEstado): void {
    this.membroAberto.set(null);
    this.abrirDialogo('vida', null);
    this.onde.set(membro.membroCorpoConfigId);
  }

  private ferir(id: number, dano: number): void {
    this.aviso.set('');
    const perdido = this.fila()?.aplicar({ membro: { id, dano } });
    if (perdido) this.aviso.set(`${perdido} perdido.`);
  }

  protected abrirDialogo(recurso: Recurso, modo: Modo | null = null): void {
    this.valor.set(null);
    this.onde.set(0);
    this.dialogo.set({ recurso, modo });
  }

  protected confirmarValor(somar: boolean): void {
    const dialogo = this.dialogo();
    const valor = this.valor();
    if (!dialogo || !valor || valor < 1) return;
    const delta = somar ? valor : -valor;
    if (dialogo.recurso === 'vida' && this.usaMembros() && this.onde()) this.ferir(this.onde(), -delta);
    else this.tocar(dialogo.recurso, delta);
    this.dialogo.set(null);
  }

  protected pedirRestauracao(): void {
    const oQue = this.usaMembros() && this.estado()?.membros.length ? 'vida, essência e membros' : 'vida e essência';
    this.confirmacao.confirm({
      header: 'Restaurar tudo',
      message: `Restaurar ${oQue} de ${this.resumo().nome} ao máximo?`,
      acceptLabel: 'Restaurar',
      rejectLabel: 'Cancelar',
      rejectButtonStyleClass: 'p-button-text p-button-secondary',
      accept: () => this.fila()?.restaurar(() =>
        this.toast.error('Não foi possível confirmar a restauração. Confira os valores.')),
    });
  }

  protected alternarCombate(): void {
    this.combateAberto.update((aberto) => !aberto);
    if (this.combateAberto() && !this.atributos().length) this.carregarAtributos();
  }

  protected carregarAtributos(): void {
    this.erroAtributos.set(false);
    this.fichasApi.getAtributos(this.fichaId()).subscribe({
      next: (atributos) => this.atributos.set(atributos),
      error: () => this.erroAtributos.set(true),
    });
  }
}
