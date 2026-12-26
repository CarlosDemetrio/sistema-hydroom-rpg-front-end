import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal, untracked, Injector } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonDirective, ButtonModule } from 'primeng/button';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';

import { FichaAptidaoResponse, OrigensDeUmNumero } from '@models/ficha.model';
import { parcelasDe } from '@shared/components/parcelas/parcelas';
import { GavetaDaContaComponent } from '@shared/components/parcelas/gaveta-da-conta.component';
import { NumeroDeTesteComponent } from '@shared/components/parcelas/numero-de-teste.component';
import { DadoDaFicha } from '@shared/components/parcelas/dado-da-ficha';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { ConfigStore } from '@core/stores/config.store';
import { FichasApiService } from '@core/services/api/fichas-api.service';
import { AjudaComponent } from '@shared/ajuda';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { GAVETA } from '@shared/gaveta/gaveta';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';
import { menos, soSinalDeMenos } from '@shared/sinal-de-menos';
import { faltando } from '@shared/requisitos/requisitos';

const semAcento = (texto: string) =>
  texto.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim();

@Component({
  selector: 'app-ficha-aptidoes-tab',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    VOLTAR_FECHA,
    AjudaComponent, ButtonDirective, ButtonModule, FormsModule, GAVETA, InputNumberModule, InputTextModule,
    GavetaDaContaComponent, NumeroDeTesteComponent,
  ],
  template: `
    <div class="p-3 flex flex-column gap-2">
      <div class="flex align-items-center gap-1">
        <h3 class="titulo">Aptidões</h3>
        <app-ajuda chave="ficha.aptidoes" />
      </div>

      @if (aptidoes().length === 0) {
        <p class="m-0 py-4 text-center secundario">
          Esta ficha ainda não tem aptidões. O Mestre precisa configurar as aptidões do jogo.
        </p>
      } @else {
        @if (comBusca()) {
          <input
            pInputText
            type="search"
            inputmode="search"
            class="w-full busca"
            placeholder="Buscar aptidão"
            aria-label="Buscar aptidão"
            [value]="busca()"
            (input)="busca.set($any($event.target).value)"
          />
        }
        @for (grupo of grupos(); track grupo.tipo) {
          @if (grupo.tipo) {
            <h4 class="tipo">{{ grupo.tipo }}</h4>
          }
          <ul class="list-none m-0 p-0">
            @for (a of grupo.aptidoes; track a.id) {
              @if (origens()) {
                <li class="linha linha--conta flex align-items-center gap-3" [class.flex-wrap]="!!a.falta">
                  <span class="nome font-semibold flex-1">{{ a.aptidaoNome }}</span>
                  @if (podeDarSorte()) {
                    <button pButton type="button" class="sorte" severity="secondary" [text]="true"
                      [attr.aria-label]="'Sorte de ' + a.aptidaoNome" (click)="abrirSorte(a)"><i class="pi pi-pencil" aria-hidden="true"></i>Sorte</button>
                  }
                  @if (faces()) {
                    <app-numero-de-teste class="do-teste" [nome]="a.aptidaoNome" [valor]="a.total" [dado]="faces()"
                      [compacto]="true" (abrir)="aberta.set(a.aptidaoConfigId)" />
                  } @else {
                    <button type="button" class="total tocavel"
                      [attr.aria-label]="a.aptidaoNome + ': total ' + a.total + '. Ver de onde vem'"
                      (click)="aberta.set(a.aptidaoConfigId)">{{ menos(a.total) }}</button>
                  }
                  @if (a.falta) {
                    <small class="falta secundario flex gap-2"><i class="pi pi-lock" aria-hidden="true"></i><span>{{ a.falta }}</span></small>
                  }
                </li>
              } @else {
                <li class="linha">
                  <div class="flex align-items-center justify-content-between gap-3">
                    <span class="nome font-semibold">{{ a.aptidaoNome }}</span>
                    <span class="total" [attr.aria-label]="'total ' + a.total">{{ menos(a.total) }}</span>
                  </div>
                  <div class="linha-secundaria flex align-items-center justify-content-between gap-3">
                    <span class="secundario">
                      base {{ a.base }} · sorte {{ a.sorte }} · classe {{ a.classe }}
                      @if (a.outros) {
                        · outros {{ menos(a.outros) }}
                      }
                    </span>
                    @if (podeDarSorte()) {
                      <button pButton type="button" class="sorte" severity="secondary" [text]="true"
                        [attr.aria-label]="'Sorte de ' + a.aptidaoNome" (click)="abrirSorte(a)"><i class="pi pi-pencil" aria-hidden="true"></i>Sorte</button>
                    }
                  </div>
                  @if (a.falta) {
                    <small class="secundario flex gap-2"><i class="pi pi-lock" aria-hidden="true"></i><span>{{ a.falta }}</span></small>
                  }
                </li>
              }
            }
          </ul>
        } @empty {
          <p class="m-0 py-3 secundario">Nenhuma aptidão com esse nome.</p>
        }
      }
    </div>

    <app-gaveta-da-conta [comLigacao]="comLigacao()" [conta]="conta()" [dado]="faces()" [daFicha]="daFicha()" [jogoId]="jogoId() ?? null" (fechar)="aberta.set(null)" />

    @if (podeDarSorte()) {
      <p-drawer
        [position]="tela.celular() ? 'bottom' : 'right'"
        [header]="emEdicao() ? 'Sorte de ' + emEdicao()!.aptidaoNome : ''"
        ariaCloseLabel="Fechar"
        appendTo="body"
        [style]="tela.celular() ? { height: 'auto', maxHeight: '85dvh' } : { width: '384px' }"
        [visible]="!!emEdicao()"
        (visibleChange)="$event || fecharSorte()"
      >
        <div class="flex flex-column gap-3">
          <label for="sorte-valor" class="font-semibold">Sorte</label>
          <p-inputnumber inputId="sorte-valor" styleClass="w-full" inputStyleClass="w-full text-center"
            [showButtons]="true" buttonLayout="horizontal" incrementButtonIcon="pi pi-plus"
            decrementButtonIcon="pi pi-minus"
            [ngModel]="sorte()"
            (ngModelChange)="digitarSorte($event)" (onInput)="digitarSorte($event.value)" />
          @if (falta()) {
            <small class="secundario" role="alert">{{ falta() }}</small>
          }
          <p-button label="Salvar sorte" [fluid]="true" [loading]="salvando()"
            [disabled]="salvando() || !!falta()" (onClick)="gravarSorte()" />
        </div>
      </p-drawer>
    }
  `,
  styles: `
    .titulo {
      margin: 0.5rem 0;
      font-size: 1rem;
    }

    .tipo {
      margin: 1rem 0 0;
      font-size: 0.875rem;
      color: var(--app-text-secondary);
    }

    .busca {
      min-height: 44px;
    }

    .secundario {
      font-size: 0.875rem;
      color: var(--app-text-secondary);
    }

    .linha {
      min-height: 56px;
      padding: 0.5rem 0;
      border-bottom: 1px solid var(--p-content-border-color);
    }

    /* uma linha por número: o botão de 44 px mais a folga fecham em 48 */
    .linha--conta {
      min-height: 48px;
      padding: 2px 0;
    }

    /* a exigência ocupa a linha de baixo inteira */
    .falta {
      flex-basis: 100%;
    }

    .nome {
      min-width: 0;
      overflow-wrap: anywhere;
    }

    .sorte {
      min-width: 44px;
      min-height: 44px;
    }

    .do-teste {
      flex: none;
      width: 92px;
    }

    .tocavel {
      min-width: 44px;
      min-height: 44px;
      padding: 0;
      border: 0;
      background: none;
      font-family: inherit;
      text-align: right;
      text-decoration: underline dotted;
      text-underline-offset: 4px;
      cursor: pointer;
    }

    .total {
      font-size: 1.25rem;
      font-weight: 700;
      color: var(--app-texto);
    }
  `,
})
export class FichaAptidoesTabComponent {
  protected readonly menos = menos;
  private store = inject(ConfigStore);

  private api = inject(FichasApiService);
  protected readonly tela = inject(TelaCelular);

  aptidoes = input.required<FichaAptidaoResponse[]>();
  fichaId = input<number>(0);
  isMestre = input(false);
  /** Parcela que leva à configuração: só a ficha sabe de que jogo é */
  comLigacao = input(false);
  podeDarSorte = input(false);
  aptidoesAlteradas = output<void>();
  /** De onde vem cada total; sem isso o número não abre */
  origens = input<OrigensDeUmNumero[] | undefined>(undefined);

  /** O jogo da ficha, não o do topo; sem ele, não há dado */
  readonly jogoId = input<number>();
  readonly daFicha = input<DadoDaFicha | null>(null);
  private readonly injector = inject(Injector);
  protected readonly faces = computed(() => {
    const jogoId = this.jogoId();
    return jogoId ? this.injector.get(PartesJogoService).dadoDosTestes(jogoId) : null;
  });

  protected readonly aberta = signal<number | null>(null);
  protected readonly conta = computed(() => {
    const aptidao = this.aptidoes().find((a) => a.aptidaoConfigId === this.aberta());
    if (!aptidao) return null;
    const origens = this.origensDe(aptidao.aptidaoConfigId);
    return {
      nome: aptidao.aptidaoNome,
      total: aptidao.total,
      parcelas: parcelasDe({ origens, total: aptidao.total }),
    };
  });

  private origensDe(configId: number) {
    return this.origens()?.find((o) => o.configId === configId)?.origens ?? [];
  }

  protected readonly emEdicao = signal<FichaAptidaoResponse | null>(null);
  protected readonly sorte = signal<number | null>(0);
  protected readonly salvando = signal(false);
  /** Muda ao abrir e fechar: resposta atrasada não fecha a gaveta de outra */
  private abertura = 0;

  constructor() {
    effect(() => {
      this.fichaId();
      this.podeDarSorte();
      untracked(() => this.fecharSorte());
    });
  }

  protected readonly falta = computed(() => {
    const sorte = this.sorte();
    if (sorte === null || !Number.isFinite(Number(sorte))) return 'Informe um número.';
    return Math.abs(sorte) > 999 ? 'A sorte vai de −999 a 999.' : '';
  });

  protected abrirSorte(a: FichaAptidaoResponse): void {
    this.abertura++;
    this.salvando.set(false);
    this.sorte.set(a.sorte);
    this.emEdicao.set(a);
  }

  protected fecharSorte(): void {
    this.abertura++;
    this.salvando.set(false);
    this.emEdicao.set(null);
  }

  protected digitarSorte(valor: unknown): void {
    if (!soSinalDeMenos(valor)) this.sorte.set(valor as number | null);
  }

  protected gravarSorte(): void {
    const aptidao = this.emEdicao();
    const sorte = Number(this.sorte());
    if (!aptidao || !this.isMestre() || this.salvando() || this.falta()) return;
    const n = this.abertura;
    this.salvando.set(true);
    this.api.atualizarAptidoes(this.fichaId(), [{ aptidaoConfigId: aptidao.aptidaoConfigId, sorte }]).subscribe({
      next: () => {
        if (n === this.abertura) this.fecharSorte();
        this.aptidoesAlteradas.emit();
      },
      // o interceptor avisa
      error: () => {
        if (n === this.abertura) this.salvando.set(false);
      },
    });
  }

  protected busca = signal('');
  protected readonly comBusca = computed(() => this.aptidoes().length > 8);

  protected grupos = computed(() => {
    // A ficha não traz o tipo; vem das regras do jogo, quando já carregadas.
    const tipos = new Map(this.store.aptidoes().map((c) => [c.id, c.tipoAptidaoNome]));
    const temTipo = this.aptidoes().some((a) => tipos.get(a.aptidaoConfigId));
    // Sem o campo na tela, o que foi digitado não filtra
    const termo = this.comBusca() ? semAcento(this.busca()) : '';
    const grupos = new Map<string, (FichaAptidaoResponse & { outros: number; falta: string })[]>();
    const bases = new Map(this.aptidoes().map((a) => [a.aptidaoConfigId, a.base]));

    for (const a of this.aptidoes()) {
      if (termo && !semAcento(a.aptidaoNome).includes(termo)) continue;
      const tipo = temTipo ? (tipos.get(a.aptidaoConfigId) ?? 'Outras') : '';
      const lista = grupos.get(tipo) ?? [];
      // Só na linha sem a conta: o que falta para ela fechar com o total
      const frases = faltando(a.requisitos, bases).map((frase) => `${frase}.`);
      if (frases.length && a.base > 0) frases.push('Os pontos ficam, mas não dá para pôr mais.');
      lista.push({ ...a, outros: a.total - a.base - a.sorte - a.classe, falta: frases.join(' ') });
      grupos.set(tipo, lista);
    }
    return [...grupos].map(([tipo, aptidoes]) => ({ tipo, aptidoes }));
  });
}
