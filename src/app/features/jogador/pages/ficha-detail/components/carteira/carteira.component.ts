import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { PaginatorModule, PaginatorState } from 'primeng/paginator';
import { SelectModule } from 'primeng/select';
import { SkeletonModule } from 'primeng/skeleton';

import { Carteira, LinhaDoExtrato, MoedaDaCarteira } from '@core/models/carteira.model';
import { CarteiraApiService } from '@core/services/api/carteira-api.service';
import { AjudaComponent } from '@shared/ajuda/ajuda.component';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';
import { novoId } from '../ficha-sessao-tab/fila-sessao.service';
import { Falha, emNumero, enviar, lerQuantidade } from './envio';
import { JanelaDaCarteiraComponent } from './janela-da-carteira.component';

/** `id` nasce ao abrir e vale para todas as tentativas */
interface Acao {
  tipo: 'GANHAR' | 'GASTAR' | 'TROCAR';
  id: string;
  moedaId: number;
  /** Fica no título mesmo se a moeda for excluída */
  nome: string;
}

const POR_PAGINA = 10;

/** Dinheiro do personagem, no topo da Mochila. Jogo sem moedas não mostra nada. */
@Component({
  selector: 'app-carteira',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    VOLTAR_FECHA,
    DatePipe,
    FormsModule,
    ButtonModule,
    InputTextModule,
    PaginatorModule,
    SelectModule,
    SkeletonModule,
    AjudaComponent,
    JanelaDaCarteiraComponent,
  ],
  styles: `
    .cor {
      display: inline-block;
      width: 12px;
      height: 12px;
      flex: none;
      border: 1px solid var(--p-content-border-color);
    }
    .numero {
      font-variant-numeric: tabular-nums;
    }
  `,
  template: `
    @if (falhouLer()) {
      <div class="flex flex-wrap align-items-center gap-2 mb-4" role="alert">
        <span class="text-sm text-color-secondary">Não foi possível carregar o dinheiro.</span>
        <p-button label="Tentar novamente" severity="secondary" [text]="true" (onClick)="reler()" />
      </div>
    } @else if (moedas().length > 0) {
      <section class="mb-4" style="max-width: 720px" aria-label="Dinheiro">
        <div class="flex flex-wrap align-items-center gap-2">
          <h2 class="m-0 text-2xl font-semibold">Dinheiro</h2>
          <app-ajuda chave="ficha.carteira" />
          <span class="flex-1"></span>
          @if (escreve() && comValor().length > 1) {
            <p-button label="Trocar" severity="secondary" [text]="true" (onClick)="abrirTroca()" />
          }
          <p-button label="Extrato" severity="secondary" [text]="true" (onClick)="abrirExtrato()" />
        </div>
        <ul class="list-none p-0 m-0">
          @for (m of moedas(); track m.moedaId) {
            <li class="flex align-items-center gap-2 py-1 border-bottom-1 surface-border" style="min-height: 52px">
              <span class="cor" aria-hidden="true" [style.background-color]="m.cor"></span>
              <span class="flex-1 min-w-0" style="overflow-wrap: anywhere">{{ m.nome }}</span>
              <span class="numero text-2xl font-bold" [attr.data-saldo]="m.moedaId">{{ numero(m.quantidade) }}</span>
              @if (escreve()) {
                <p-button icon="pi pi-minus" severity="secondary" [outlined]="true"
                  [ariaLabel]="'Gastar ' + m.nome" [style]="quadrado" (onClick)="abrir('GASTAR', m)" />
                @if (podeSomar()) {
                  <p-button icon="pi pi-plus" severity="secondary" [outlined]="true"
                    [ariaLabel]="'Ganhar ' + m.nome" [style]="quadrado" (onClick)="abrir('GANHAR', m)" />
                }
              }
            </li>
          }
        </ul>
      </section>
    }

    @if (acao(); as a) {
      <app-janela-da-carteira [titulo]="titulo()" [travada]="enviando()" (fechar)="fechar()">
        <form class="flex flex-column gap-3" (submit)="$event.preventDefault(); confirmar()">
          @if (a.tipo === 'TROCAR') {
            <div class="flex flex-column gap-2">
              <label for="carteira-de" class="font-semibold">De</label>
              <p-select inputId="carteira-de" appendTo="body" optionLabel="nome" optionValue="moedaId"
                [options]="comValor()" [disabled]="travado()" [ngModel]="a.moedaId"
                [ngModelOptions]="{ standalone: true }" (ngModelChange)="trocarDe($event)" />
            </div>
            <div class="flex flex-column gap-2">
              <label for="carteira-para" class="font-semibold">Para</label>
              <p-select inputId="carteira-para" appendTo="body" optionLabel="nome" optionValue="moedaId"
                [options]="destinos()" [disabled]="travado()" [ngModel]="para()"
                [ngModelOptions]="{ standalone: true }" (ngModelChange)="para.set($event)" />
            </div>
          }

          <div class="flex flex-column gap-2">
            <label for="carteira-quantidade" class="font-semibold">
              {{ a.tipo === 'TROCAR' ? 'Quanto sai' : 'Quantidade' }}
            </label>
            <div class="flex align-items-center gap-2">
              <p-button icon="pi pi-minus" severity="secondary" [outlined]="true" ariaLabel="Menos um"
                [style]="quadrado" [disabled]="travado() || quantidade() <= 1" (onClick)="passo(-1)" />
              <input pInputText id="carteira-quantidade" class="flex-1 min-w-0 text-center text-2xl"
                inputmode="numeric" autocomplete="off" [readonly]="travado()" [value]="texto()"
                (input)="texto.set($any($event.target).value)" />
              <p-button icon="pi pi-plus" severity="secondary" [outlined]="true" ariaLabel="Mais um"
                [style]="quadrado" [disabled]="travado()" (onClick)="passo(1)" />
            </div>
          </div>

          @if (a.tipo === 'TROCAR') {
            @if (entra() !== null) {
              <p class="m-0" aria-live="polite">Entra: <strong>{{ numero(entra()!) }} {{ nomeDoDestino() }}</strong></p>
            }
          } @else {
            <div class="flex flex-column gap-2">
              <label for="carteira-motivo" class="font-semibold">Motivo (opcional)</label>
              <input pInputText id="carteira-motivo" class="w-full" maxlength="200" autocomplete="off"
                [readonly]="travado()" [value]="motivo()" (input)="motivo.set($any($event.target).value)" />
            </div>
          }

          @if (!travado() && impedimento()) {
            <p class="m-0" role="alert" style="color: var(--app-perda, var(--p-red-500))">{{ impedimento() }}</p>
          }
          @if (falha(); as f) {
            <p class="m-0" role="alert" style="color: var(--app-perda, var(--p-red-500))">{{ f.texto }}</p>
          }
        </form>

        <div rodape class="flex justify-content-end flex-wrap gap-2">
          <p-button label="Cancelar" severity="secondary" [text]="true" [disabled]="enviando()" (onClick)="fechar()" />
          <p-button [label]="rotulo()" [loading]="enviando()" [disabled]="bloqueado()" (onClick)="confirmar()" />
        </div>
      </app-janela-da-carteira>
    }

    @if (extratoAberto()) {
      <app-janela-da-carteira titulo="Extrato" (fechar)="extratoAberto.set(false)">
        @if (extratoFalhou()) {
          <div role="alert" class="flex flex-wrap align-items-center gap-2">
            <span>Não foi possível carregar o extrato.</span>
            <p-button label="Tentar novamente" severity="secondary" [text]="true" (onClick)="lerExtrato()" />
          </div>
        } @else if (linhas() === null) {
          <p-skeleton height="4rem" />
        } @else if (linhas()!.length === 0) {
          <p class="m-0">Nenhum movimento ainda.</p>
        } @else {
          <ul class="list-none p-0 m-0">
            @for (l of linhas(); track $index) {
              <li class="py-2 border-bottom-1 surface-border">
                <span class="flex justify-content-between gap-2">
                  <span class="numero font-semibold"
                    [style.color]="l.delta > 0 ? 'var(--app-sucesso)' : 'var(--app-perda, var(--p-red-500))'">
                    {{ l.delta > 0 ? '+' : '−' }}{{ numero(modulo(l.delta)) }} {{ l.moedaNome }}
                  </span>
                  <span class="numero text-sm text-color-secondary">saldo {{ numero(l.saldoDepois) }}</span>
                </span>
                <span class="block text-sm text-color-secondary" style="overflow-wrap: anywhere">
                  {{ l.criadoEm | date: 'dd/MM HH:mm' }} · {{ l.autor }}
                  @if (l.tipo === 'TROCA') { · Troca }
                  @if (l.tipo === 'INICIAL' && !l.motivo) { · Dinheiro inicial }
                  @if (l.motivo) { · {{ l.motivo }} }
                </span>
              </li>
            }
          </ul>
          @if (total() > porPagina) {
            <p-paginator [showFirstLastIcon]="false" [pageLinkSize]="3" [rows]="porPagina" [first]="pagina() * porPagina" [totalRecords]="total()"
              (onPageChange)="mudarPagina($event)" />
          }
        }
      </app-janela-da-carteira>
    }
  `,
})
export class CarteiraComponent implements OnInit {
  fichaId = input.required<number>();
  /** O que a tela em volta permite; o servidor ainda pode dizer que não */
  podeEditar = input(true);
  /** false: quem lê não é o dono */
  ehDono = input(true);

  private readonly api = inject(CarteiraApiService);

  protected readonly quadrado = { width: '44px', height: '44px' };
  protected readonly porPagina = POR_PAGINA;
  protected readonly numero = emNumero;
  protected readonly modulo = Math.abs;

  private readonly carteira = signal<Carteira | null>(null);
  protected readonly falhouLer = signal(false);
  protected readonly moedas = computed(() => this.carteira()?.moedas ?? []);
  protected readonly escreve = computed(() => this.podeEditar() && !!this.carteira()?.podeEditar);
  protected readonly podeSomar = computed(() => this.carteira()?.podeSomar !== false);
  protected readonly comValor = computed(() => this.moedas().filter((m) => m.valorBase !== null));
  /** Só a última resposta vale */
  private leitura = 0;

  protected readonly acao = signal<Acao | null>(null);
  protected readonly texto = signal('1');
  protected readonly motivo = signal('');
  protected readonly para = signal<number | null>(null);
  protected readonly enviando = signal(false);
  protected readonly falha = signal<Falha | null>(null);

  protected readonly quantidade = computed(() => lerQuantidade(this.texto()));
  /** Enviando, ou sem saber se chegou: repetir tem de mandar o mesmo */
  protected readonly travado = computed(() => this.enviando() || !!this.falha()?.incerta);
  private readonly moeda = computed(() => this.moedas().find((m) => m.moedaId === this.acao()?.moedaId));
  private readonly destino = computed(() => this.moedas().find((m) => m.moedaId === this.para()));
  protected readonly destinos = computed(() => this.comValor().filter((m) => m.moedaId !== this.acao()?.moedaId));
  protected readonly nomeDoDestino = computed(() => this.destino()?.nome ?? '');

  protected readonly entra = computed(() => {
    const de = this.moeda()?.valorBase;
    const para = this.destino()?.valorBase;
    if (!de || !para || !this.quantidade()) return null;
    const total = BigInt(this.quantidade()) * BigInt(de);
    return total % BigInt(para) === 0n ? Number(total / BigInt(para)) : null;
  });

  protected readonly impedimento = computed(() => {
    const acao = this.acao();
    const moeda = this.moeda();
    if (!acao) return '';
    if (!moeda) return 'Essa moeda não existe mais.';
    if (!this.quantidade()) return 'Diga um número inteiro, a partir de 1.';
    if (acao.tipo !== 'GANHAR' && this.quantidade() > moeda.quantidade) {
      const tem = this.ehDono() ? 'Você tem' : 'Há';
      return `${tem} ${emNumero(moeda.quantidade)} de ${moeda.nome}.`;
    }
    if (acao.tipo === 'TROCAR' && this.entra() === null) {
      const de = moeda.valorBase!;
      const para = this.destino()?.valorBase;
      return para ? `Informe um múltiplo de ${emNumero(para / mdc(para, de))} ${moeda.nome}.` : 'Escolha para qual moeda.';
    }
    return '';
  });

  /** Ao repetir um envio sem resposta, o saldo já pode ter mudado: não trava o reenvio */
  protected readonly bloqueado = computed(
    () => this.enviando() || (!this.falha()?.incerta && !!this.impedimento()),
  );

  protected readonly titulo = computed(() => {
    const tipo = this.acao()?.tipo;
    if (tipo === 'TROCAR') return 'Trocar moedas';
    return `${tipo === 'GASTAR' ? 'Gastar' : 'Ganhar'} ${this.acao()?.nome ?? ''}`;
  });

  protected readonly rotulo = computed(() => {
    if (this.falha()?.incerta) return 'Tentar novamente';
    const tipo = this.acao()?.tipo;
    const verbo = tipo === 'GANHAR' ? 'Ganhar' : tipo === 'GASTAR' ? 'Gastar' : 'Trocar';
    const nome = this.moeda()?.nome ?? this.acao()?.nome ?? '';
    return this.quantidade() ? `${verbo} ${emNumero(this.quantidade())} ${nome}` : `${verbo} ${nome}`;
  });

  protected readonly extratoAberto = signal(false);
  protected readonly extratoFalhou = signal(false);
  protected readonly linhas = signal<LinhaDoExtrato[] | null>(null);
  protected readonly total = signal(0);
  protected readonly pagina = signal(0);

  ngOnInit(): void {
    this.reler();
  }

  /** Também chamado quando outra pessoa mexe na ficha */
  reler(): void {
    const leitura = ++this.leitura;
    this.api.obter(this.fichaId()).subscribe({
      next: (carteira) => {
        if (leitura !== this.leitura) return;
        this.carteira.set(carteira);
        this.falhouLer.set(false);
      },
      error: () => {
        // Com o dinheiro já na tela, uma releitura que falha não apaga nada
        if (leitura === this.leitura && !this.carteira()) this.falhouLer.set(true);
      },
    });
    if (this.extratoAberto()) this.lerExtrato();
  }

  protected abrir(tipo: Acao['tipo'], moeda: MoedaDaCarteira): void {
    // Um envio no ar é dono do id: nada o troca
    if (this.enviando()) return;
    this.texto.set('1');
    this.motivo.set('');
    this.falha.set(null);
    this.acao.set({ tipo, id: novoId(), moedaId: moeda.moedaId, nome: moeda.nome });
  }

  protected abrirTroca(): void {
    if (this.enviando()) return;
    const [primeira, segunda] = [...this.comValor()].sort((a, b) => b.valorBase! - a.valorBase!);
    this.abrir('TROCAR', primeira);
    this.para.set(segunda.moedaId);
    // O Mestre pode ter mudado o valor de uma moeda desde a última leitura
    this.reler();
  }

  protected trocarDe(moedaId: number): void {
    const antes = this.acao()!;
    if (this.para() === moedaId) this.para.set(antes.moedaId);
    this.acao.set({ ...antes, moedaId });
    this.falha.set(null);
  }

  protected passo(quanto: number): void {
    this.texto.set(String(Math.max(1, this.quantidade() + quanto)));
  }

  protected fechar(): void {
    if (this.enviando()) return;
    const incerta = this.falha()?.incerta;
    this.acao.set(null);
    // Pode ter sido gravado: a lista mostra como ficou
    if (incerta) this.reler();
  }

  protected async confirmar(): Promise<void> {
    const acao = this.acao();
    if (!acao || this.bloqueado()) return;
    this.enviando.set(true);
    const fichaId = this.fichaId();
    const motivo = this.motivo().trim();
    const chamada =
      acao.tipo === 'TROCAR'
        ? this.api.trocar(fichaId, {
            id: acao.id,
            deMoedaId: acao.moedaId,
            paraMoedaId: this.para()!,
            quantidade: this.quantidade(),
          })
        : this.api.movimentar(fichaId, {
            id: acao.id,
            ...(motivo ? { motivo } : {}),
            itens: [{ moedaId: acao.moedaId, valor: acao.tipo === 'GASTAR' ? -this.quantidade() : this.quantidade() }],
          });

    const resultado = await enviar(chamada);
    this.enviando.set(false);
    if (resultado.falha) {
      // Moeda excluída: a releitura a tira, e o diálogo passa a dizer isso
      this.falha.set(resultado.falha.moedaSumiu ? null : resultado.falha);
      // O saldo da tela pode estar velho
      if (!resultado.falha.incerta) this.reler();
      return;
    }
    this.leitura++;
    this.carteira.set(resultado.carteira);
    this.acao.set(null);
  }

  protected abrirExtrato(): void {
    this.pagina.set(0);
    this.linhas.set(null);
    this.extratoAberto.set(true);
    this.lerExtrato();
  }

  protected mudarPagina(estado: PaginatorState): void {
    this.pagina.set(estado.page ?? 0);
    this.lerExtrato();
  }

  protected lerExtrato(): void {
    const pagina = this.pagina();
    this.extratoFalhou.set(false);
    this.api.extrato(this.fichaId(), pagina, POR_PAGINA).subscribe({
      next: (resposta) => {
        if (pagina !== this.pagina()) return;
        this.linhas.set(resposta.content);
        this.total.set(resposta.totalElements);
      },
      error: () => {
        if (pagina === this.pagina()) this.extratoFalhou.set(true);
      },
    });
  }
}

const mdc = (a: number, b: number): number => (b ? mdc(b, a % b) : a);
