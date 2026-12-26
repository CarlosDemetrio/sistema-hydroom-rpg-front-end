import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, InjectionToken, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { of, switchMap } from 'rxjs';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { RadioButtonModule } from 'primeng/radiobutton';
import { SelectModule } from 'primeng/select';
import { SkeletonModule } from 'primeng/skeleton';
import { NivelConexaoIa, PedidoAutorizacaoIa } from '@core/models/ia.model';
import { IaApiService } from '@core/services/api/ia-api.service';
import { AuthService } from '@services/auth.service';
import { EmptyStateComponent } from '@shared/components/empty-state.component';
import { FaixaComponent } from '@shared/components/tema/faixa.component';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';

type Situacao = 'carregando' | 'pronto' | 'erro' | 'desligado' | 'vencido' | 'semVolta';

/** Sai do site. Trocado nos testes, porque o navegador não deixa observar o `location`. */
export const IR_PARA = new InjectionToken<(destino: string) => void>('IR_PARA', {
  factory: () => (destino) => window.location.assign(destino),
});

/** As que o Unicode chama de aspas e as que só parecem: plicas duplas, gershayim e as ornamentais. */
const ASPAS = /[\p{Quotation_Mark}\u02BA\u02EE\u05F4\u2033-\u2037\u275B-\u2760\u{1F676}-\u{1F678}]/gu;

const NESTE_COMPUTADOR = ['localhost', '127.0.0.1', '[::1]'];

/** Só https, ou http neste computador. O resto (javascript:, data:, caminho solto) nunca é aberto. */
export function destinoAceito(destino: unknown): destino is string {
  if (typeof destino !== 'string' || !URL.canParse(destino)) return false;
  const { protocol, hostname } = new URL(destino);
  return protocol === 'https:' || (protocol === 'http:' && NESTE_COMPUTADOR.includes(hostname));
}

/**
 * Consentimento de uma IA que se conecta pelo login. Da URL só valem `client_id` e `state`, que
 * identificam o pedido: nome, retorno e escopos são os que o servidor devolve.
 */
@Component({
  selector: 'app-autorizar-ia',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    VOLTAR_FECHA, FormsModule, ButtonModule, MessageModule, RadioButtonModule, SelectModule, SkeletonModule,
    EmptyStateComponent, FaixaComponent,
  ],
  host: { '(window:pageshow)': 'aoVoltar($event)' },
  template: `
    <main class="surface-ground text-color" style="min-height: 100dvh">
      <app-faixa>
        <h1 titulo>Conectar uma IA</h1>
      </app-faixa>

      <div class="p-3 md:p-4 mx-auto" style="max-width: 38rem">
        @switch (situacao()) {
          @case ('carregando') {
            <div class="flex flex-column gap-3" aria-busy="true" aria-label="Carregando o pedido">
              @for (altura of ['4rem', '5rem', '7rem', '9rem']; track altura) { <p-skeleton [height]="altura" /> }
            </div>
          }
          @case ('erro') {
            <div role="alert">
              <app-empty-state icon="pi pi-exclamation-circle" message="Não foi possível carregar o pedido"
                description="Confira a conexão e tente de novo." actionLabel="Tentar novamente" (action)="carregar()" />
            </div>
          }
          @case ('desligado') {
            <app-empty-state icon="pi pi-power-off" message="As conexões de IA estão desligadas"
              description="O administrador desligou para todos. Quando voltar, comece de novo na sua IA."
              actionLabel="Ir para o início" (action)="irParaOInicio()" />
          }
          @case ('vencido') {
            <app-empty-state icon="pi pi-clock" message="Este pedido não vale mais"
              description="Ele venceu, já foi usado ou é de outra conta. Comece de novo na sua IA."
              actionLabel="Ir para o início" (action)="irParaOInicio()" />
          }
          @case ('semVolta') {
            <div role="alert">
              <app-empty-state icon="pi pi-exclamation-circle" message="Não deu para voltar à sua IA"
                description="Confira se ela aparece em IAs conectadas. Se aparecer, desconecte e comece de novo na sua IA."
                actionLabel="Abrir IAs conectadas" (action)="abrirConectadas()" />
            </div>
          }
          @case ('pronto') {
            @if (pedido()!.jogos.length === 0) {
              <app-empty-state icon="pi pi-book" message="Você não é Mestre de nenhum jogo"
                description="Só o Mestre de um jogo conecta uma IA a ele."
                actionLabel="Cancelar e voltar" (action)="cancelar()" />
            } @else {
              <div class="flex flex-column gap-4">
                <!-- O destino vem antes e maior que o nome: só ele foi conferido, o nome é o que a IA disse de si -->
                <div>
                  <p class="m-0">
                    Depois de autorizar, você volta para
                    <!-- Cada parte fica inteira na linha: partida no meio, um site falso pareceria outro.
                         Só a parte maior que a tela se parte -->
                    <strong class="block text-4xl md:text-5xl font-bold" style="overflow-wrap: anywhere">
                      @for (parte of partesDoDominio(); track $index) {<span class="inline-block max-w-full">{{ parte }}</span><wbr>}
                    </strong>
                  </p>
                  @if (!pedido()!.local) {
                    <p class="m-0 text-sm text-color-secondary">O que vale é o final do endereço.</p>
                  }
                </div>
                @if (pedido()!.local) {
                  <p-message severity="warn" icon="pi pi-desktop">
                    É um programa neste computador. Só continue se foi você que começou.
                  </p-message>
                }
                <div>
                  <!-- Aspas: o nome pode ser uma frase, e não pode parecer nossa.
                       bdi: um nome com sinais de escrita invertida não embaralha o resto -->
                  <p class="m-0" style="overflow-wrap: anywhere">
                    Ela diz se chamar <bdi>“{{ nome() }}”</bdi> e quer acessar um jogo seu.
                  </p>
                  <p class="m-0 text-sm text-color-secondary">Este nome foi informado por ela, não conferido por nós.</p>
                </div>

                <div class="flex flex-column gap-2">
                  <label for="autorizar-jogo" class="font-semibold">Jogo</label>
                  <p-select inputId="autorizar-jogo" [options]="pedido()!.jogos" optionLabel="nome" optionValue="id"
                    placeholder="Escolha o jogo" [fluid]="true" [disabled]="enviando()"
                    [ngModel]="jogoId()" (ngModelChange)="jogoId.set($event)" />
                </div>

                @if (podePropor()) {
                  <div class="flex flex-column gap-2" role="radiogroup" aria-labelledby="autorizar-nivel">
                    <span id="autorizar-nivel" class="font-semibold">O que ela pode fazer</span>
                    @for (opcao of niveis; track opcao.valor) {
                      <label class="flex align-items-center gap-3 cursor-pointer" style="min-height: 44px"
                        [for]="'autorizar-' + opcao.valor">
                        <p-radiobutton name="nivel" [inputId]="'autorizar-' + opcao.valor" [value]="opcao.valor"
                          [disabled]="enviando()" [ngModel]="nivel()" (ngModelChange)="nivel.set($event)" />
                        <span class="flex flex-column">
                          <span>{{ opcao.nome }}</span>
                          <span class="text-sm text-color-secondary">{{ opcao.faz }}</span>
                        </span>
                      </label>
                    }
                  </div>
                } @else {
                  <div class="flex flex-column gap-2">
                    <span class="font-semibold">O que ela pode fazer</span>
                    <span>{{ niveis[0].nome }}</span>
                    <span class="text-sm text-color-secondary">{{ niveis[0].faz }}</span>
                  </div>
                }

                <div class="flex flex-column gap-2">
                  <h2 class="text-xl font-semibold m-0">Ela nunca</h2>
                  <ul class="list-none p-0 m-0 flex flex-column gap-2">
                    @for (limite of limites; track limite) {
                      <li class="flex gap-2">
                        <i class="pi pi-times text-color-secondary mt-1" aria-hidden="true"></i><span>{{ limite }}</span>
                      </li>
                    }
                  </ul>
                </div>

                <p class="text-sm text-color-secondary m-0">
                  Se esta IA já estava conectada, esta será mais uma conexão.
                  Você pode desconectar as antigas em IAs conectadas.
                </p>

                @if (recusa(); as motivo) {
                  <div class="flex flex-column align-items-start gap-2">
                    <p-message severity="error" icon="pi pi-times-circle">{{ motivo }}</p-message>
                    @if (cheio()) {
                      <a href="/ia/conectadas" target="_blank" class="flex align-items-center text-color" style="min-height: 44px">
                        Abrir IAs conectadas em outra aba
                      </a>
                    }
                  </div>
                }

                <div class="flex flex-column gap-2">
                  @if (conta(); as pessoa) {
                    <p class="m-0" style="overflow-wrap: anywhere">
                      Você está autorizando como <strong>{{ pessoa.nome }}</strong> ({{ pessoa.email }}).
                    </p>
                  }
                  <p class="m-0 font-semibold">Só autorize se foi você quem começou a conexão agora.</p>
                  @if (jogoId() === null) {
                    <span id="autorizar-falta" class="text-sm text-color-secondary">Escolha o jogo para autorizar.</span>
                  }
                  <div class="flex flex-column md:flex-row-reverse gap-2">
                    <p-button label="Autorizar" class="md:flex-1" [fluid]="true" [style]="{ minHeight: '44px' }"
                      [disabled]="jogoId() === null || enviando()" [loading]="enviando()" (onClick)="autorizar()" />
                    <p-button label="Cancelar" class="md:flex-1" severity="secondary" [outlined]="true" [fluid]="true"
                      [style]="{ minHeight: '44px' }" [disabled]="enviando()" (onClick)="cancelar()" />
                  </div>
                </div>
              </div>
            }
          }
        }
      </div>
    </main>
  `,
})
export class AutorizarIaComponent {
  private readonly api = inject(IaApiService);
  private readonly router = inject(Router);
  private readonly irPara = inject(IR_PARA);
  private readonly destroyRef = inject(DestroyRef);
  private readonly naUrl = inject(ActivatedRoute).snapshot.queryParamMap;
  private readonly clienteId = this.naUrl.get('client_id') ?? '';
  private readonly state = this.naUrl.get('state') ?? '';

  protected readonly niveis: { valor: NivelConexaoIa; nome: string; faz: string }[] = [
    { valor: 'LEITURA', nome: 'Só lê', faz: 'Consulta as regras do jogo e tira dúvidas' },
    { valor: 'PROPOR', nome: 'Lê e propõe', faz: 'Também monta mudanças; só você aplica, aqui no site' },
  ];
  protected readonly limites = ['Aplica mudanças no jogo', 'Vê fichas de jogador', 'Vê contas ou seus outros jogos'];

  protected readonly situacao = signal<Situacao>('carregando');
  protected readonly pedido = signal<PedidoAutorizacaoIa | null>(null);
  protected readonly jogoId = signal<number | null>(null);
  protected readonly nivel = signal<NivelConexaoIa>('LEITURA');
  /** Continua ligado depois do envio: a página está saindo, e outro toque repetiria o pedido. */
  protected readonly enviando = signal(false);
  protected readonly recusa = signal('');
  protected readonly cheio = signal(false);

  /** Sem aspas próprias, que fechariam a citação e deixariam o resto do nome parecer frase nossa. */
  protected readonly nome = computed(() => this.pedido()!.nome.replace(ASPAS, "'"));
  protected readonly podePropor = computed(() => !!this.pedido()?.escopos.includes('jogo:propor'));
  /** Pelo URL, e não por recorte do texto: em https://claude.ai@outro.site o destino é outro.site. */
  protected readonly partesDoDominio = computed(() => new URL(this.pedido()!.retorno).host.split(/(?<=\.)/));
  protected readonly conta = inject(AuthService).currentUser;

  constructor() {
    this.carregar();
  }

  protected carregar(): void {
    if (!this.clienteId || !this.state) {
      this.situacao.set('vencido');
      return;
    }
    this.situacao.set('carregando');
    this.api.verEstado().pipe(
      switchMap((estado) => (estado.ligada ? this.api.verPedido(this.clienteId, this.state) : of(null))),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: (pedido) => {
        // O servidor aceita retorno que o navegador não abre, como o de porta impossível
        if (pedido && !URL.canParse(pedido.retorno)) {
          this.situacao.set('vencido');
          return;
        }
        this.pedido.set(pedido);
        this.jogoId.set(pedido?.jogos.length === 1 ? pedido.jogos[0].id : null);
        this.situacao.set(pedido ? 'pronto' : 'desligado');
      },
      error: (e: HttpErrorResponse) => this.situacao.set(e.status === 404 ? 'vencido' : 'erro'),
    });
  }

  protected autorizar(): void {
    const jogoId = this.jogoId();
    if (this.enviando() || jogoId === null) return;
    this.enviando.set(true);
    this.recusa.set('');
    this.cheio.set(false);
    this.api.escolherNoPedido({ state: this.state, jogoId, nivel: this.nivel() })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.responder(this.pedido()!.escopos),
        error: (e: HttpErrorResponse) => this.recusar(e),
      });
  }

  /** Sem escopo, o servidor devolve a recusa à IA. */
  protected cancelar(): void {
    if (this.enviando()) return;
    this.enviando.set(true);
    this.responder([]);
  }

  protected irParaOInicio(): void {
    this.router.navigateByUrl('/dashboard');
  }

  protected abrirConectadas(): void {
    this.router.navigateByUrl('/ia/conectadas');
  }

  /** O navegador pode trazer a página como estava ao sair, com os botões presos e o pedido já usado. */
  protected aoVoltar(evento: PageTransitionEvent): void {
    if (!evento.persisted) return;
    this.enviando.set(false);
    this.carregar();
  }

  private recusar(e: HttpErrorResponse): void {
    this.enviando.set(false);
    switch (e.status) {
      case 400:
        this.recusa.set('Esta IA pediu só para ler. Escolha “Só lê”.');
        break;
      case 403:
        this.recusa.set('Você não é mais Mestre deste jogo. Escolha outro.');
        break;
      case 404:
        this.situacao.set('vencido');
        break;
      case 409:
        this.conferirConflito(e.error?.message);
        break;
      default:
        this.recusa.set('Não deu para autorizar agora. Tente de novo.');
    }
  }

  /** O 409 vale para dois casos: desligaram agora, ou a pessoa já tem o máximo de conexões. */
  private conferirConflito(mensagem?: string): void {
    const cheio = () => {
      this.cheio.set(true);
      this.recusa.set(mensagem ?? 'Você já tem o máximo de IAs conectadas. Desconecte uma para conectar outra.');
    };
    this.api.verEstado().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (estado) => (estado.ligada ? cheio() : this.situacao.set('desligado')),
      error: cheio,
    });
  }

  private responder(escopos: string[]): void {
    this.api.responderPedido(this.clienteId, this.state, escopos)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (resposta) => {
          if (destinoAceito(resposta?.destino)) this.irPara(resposta.destino);
          else this.situacao.set('semVolta');
        },
        // Sem repetir: o pedido vale uma vez, e a conexão pode já ter sido criada
        error: () => this.situacao.set('semVolta'),
      });
  }
}
