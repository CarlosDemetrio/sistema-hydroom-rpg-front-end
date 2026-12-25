import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ConfirmationService } from 'primeng/api';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { RadioButtonModule } from 'primeng/radiobutton';
import { SkeletonModule } from 'primeng/skeleton';
import { ToggleSwitchModule } from 'primeng/toggleswitch';

import { ModoCusto, custoVantagem } from '@core/calculo/calculo-ficha';
import { CurrentGameService } from '@core/services/current-game.service';
import { PartesJogoService, RegrasDoJogo } from '@core/services/regras/partes-jogo.service';
import { ItemCatalogo, PARTES, Parte } from '@core/services/regras/partes.catalogo';
import { ToastService } from '@services/toast.service';
import { AjudaComponent } from '@shared/ajuda/ajuda.component';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { EmptyStateComponent } from '@shared/components/empty-state.component';
import { FaixaComponent } from '@shared/components/tema/faixa.component';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';
import { FaixasCargaComponent } from './faixas-carga.component';

const AFETA = 'AFETA';
type Chave = Parte | typeof AFETA | 'CUSTO';

/** A mesma fórmula fixa nos dois modos, para comparar */
const comQuatro = (modo: ModoCusto) =>
  `Fórmula 4, três níveis: ${custoVantagem({ formula: '4', custoBase: 0, nivel: 3, modo })} pontos.`;

/** "Regras do jogo": o Mestre liga e desliga as partes. Grava no toque; nada é apagado. */
@Component({
  selector: 'app-regras-config',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [ConfirmationService],
  imports: [
    VOLTAR_FECHA,
    FormsModule,
    ConfirmDialogModule,
    SkeletonModule,
    ToggleSwitchModule,
    EmptyStateComponent,
    FaixaComponent,
    FaixasCargaComponent,
    RadioButtonModule,
    AjudaComponent,
  ],
  template: `
    <app-faixa class="block -mx-3 -mt-3 mb-3">
      <div titulo>
        <h1>Regras do jogo</h1>
        <p class="resumo">Desligar esconde a parte de todos. Nada é apagado.</p>
      </div>
    </app-faixa>

    <div style="max-width: 38rem">
      @if (carregando()) {
        <div class="flex flex-column gap-3" aria-busy="true">
          @for (i of [1, 2, 3, 4]; track i) {
            <p-skeleton height="4rem" />
          }
        </div>
      } @else if (erro()) {
        <div role="alert">
          <app-empty-state icon="pi pi-exclamation-circle" message="Não foi possível carregar as regras"
            description="Confira a conexão e tente de novo." actionLabel="Tentar novamente" (action)="carregar()" />
        </div>
      } @else {
        @for (grupo of grupos(); track grupo.nome) {
          <section class="mb-4">
            <h2 class="text-2xl font-semibold m-0 mb-2">{{ grupo.nome }}</h2>
            <ul class="list-none p-0 m-0">
              @for (item of grupo.itens; track item.chave) {
                <li class="flex align-items-center gap-3 border-bottom-1 surface-border">
                  <label [for]="'parte-' + item.chave" class="linha flex-1 min-w-0 py-2 cursor-pointer">
                    <span class="text-xl font-semibold">{{ item.nome }}</span>
                    <span class="text-sm text-color-secondary">{{ item.frase }}</span>
                  </label>
                  <p-toggleswitch [inputId]="'parte-' + item.chave" [ngModel]="valores()[item.chave]"
                    (ngModelChange)="trocar(item, $event)" [disabled]="gravando().has(item.chave) || !!perguntando()" />
                </li>
                @if (item.chave === 'PESO_CARGA' && valores().PESO_CARGA && !gravando().has('PESO_CARGA')) {
                  <li class="pl-4 border-bottom-1 surface-border">
                    <app-faixas-carga />
                  </li>
                }
                @if (item.chave === 'DANO_MEMBRO' && valores().DANO_MEMBRO) {
                  <li class="flex align-items-center gap-3 pl-4 border-bottom-1 surface-border">
                    <label for="parte-AFETA" class="linha flex-1 min-w-0 py-2 cursor-pointer">
                      <span class="text-base font-semibold">Dano no membro também tira da vida</span>
                      <span class="text-sm text-color-secondary">5 no braço tiram 5 do braço e 5 da vida.</span>
                    </label>
                    <p-toggleswitch inputId="parte-AFETA" [ngModel]="valores().AFETA"
                      (ngModelChange)="trocarAfeta($event)" [disabled]="gravando().has('AFETA') || !!perguntando()" />
                  </li>
                }
              }
            </ul>
          </section>
        }
        @if (modoCusto(); as modo) {
          <section class="mb-4">
            <div class="flex align-items-center gap-1 mb-2">
              <h2 id="custo-titulo" class="text-2xl font-semibold m-0">Custo das vantagens</h2>
              <app-ajuda chave="config.regras.modoCusto" />
            </div>
            <p class="text-sm text-color-secondary mt-0 mb-2">Vale para o que for comprado daqui em diante.</p>
            <ul class="list-none p-0 m-0" role="radiogroup" aria-labelledby="custo-titulo">
              @for (o of opcoesDeCusto; track o.modo) {
                <li class="flex align-items-center gap-3 border-bottom-1 surface-border">
                  <p-radiobutton name="modoCusto" [inputId]="'custo-' + o.modo" [value]="o.modo" [ngModel]="modo"
                    (ngModelChange)="trocarModo($event)" [disabled]="gravando().has('CUSTO') || !!perguntando()" />
                  <label [for]="'custo-' + o.modo" class="linha flex-1 min-w-0 py-2 cursor-pointer">
                    <span class="text-base font-semibold">{{ o.nome }}</span>
                    <span class="text-sm text-color-secondary">{{ o.exemplo }}</span>
                  </label>
                </li>
              }
            </ul>
          </section>
        }
      }
    </div>

    <p-confirmdialog [style]="{ width: '24rem' }" [position]="tela.celular() ? 'bottom' : 'center'" />
  `,
  styles: [`
    .linha {
      display: flex;
      flex-direction: column;
      justify-content: center;
      min-height: 56px;
    }
  `],
})
export class RegrasConfigComponent {
  private readonly partes = inject(PartesJogoService);
  private readonly confirmacao = inject(ConfirmationService);
  private readonly toast = inject(ToastService);
  protected readonly tela = inject(TelaCelular);
  /** O layout recria a tela quando o jogo muda */
  private readonly jogoId = inject(CurrentGameService).currentGameId()!;

  protected readonly carregando = signal(true);
  protected readonly erro = signal(false);
  protected readonly valores = signal<Partial<Record<Chave, boolean>>>({});
  protected readonly gravando = signal<ReadonlySet<Chave>>(new Set());
  /** Nulo com servidor sem o modo: a seção não aparece */
  protected readonly modoCusto = signal<ModoCusto | null>(null);
  protected readonly opcoesDeCusto = [
    { modo: 'TOTAL' as const, nome: 'O número é o custo total', exemplo: comQuatro('TOTAL') },
    { modo: 'POR_NIVEL' as const, nome: 'Cada nível é pago à parte', exemplo: comQuatro('POR_NIVEL') },
  ];
  /** Chave cujo desligar ainda espera o efeito ou a resposta */
  protected readonly perguntando = signal<Chave | null>(null);

  protected readonly grupos = computed(() => {
    const conhecidas = PARTES.filter((p) => p.chave in this.valores());
    return [...new Set(conhecidas.map((p) => p.grupo))]
      .map((nome) => ({ nome, itens: conhecidas.filter((p) => p.grupo === nome) }));
  });

  constructor() {
    this.carregar();
  }

  protected carregar(): void {
    this.carregando.set(true);
    this.erro.set(false);
    this.partes.ler(this.jogoId).subscribe({
      next: (r) => {
        this.valores.set({ ...r.partes, AFETA: r.danoMembroAfetaVidaTotal !== false });
        this.modoCusto.set(r.modoCustoVantagem ?? null);
        this.carregando.set(false);
      },
      error: () => {
        this.erro.set(true);
        this.carregando.set(false);
      },
    });
  }

  protected trocar(item: ItemCatalogo, ligar: boolean): void {
    const { chave } = item;
    if (!this.comecar(chave, ligar)) return;
    const gravar = () => {
      this.perguntando.set(null);
      this.gravar(chave, ligar, { partes: { [chave]: ligar } });
    };
    if (ligar) {
      gravar();
      return;
    }
    // Só há um diálogo na tela: uma segunda pergunta apagaria a primeira sem resposta
    this.perguntando.set(chave);
    this.partes.efeito(this.jogoId, chave).subscribe({
      next: (efeito) => {
        if (!efeito.personagens) {
          gravar();
          return;
        }
        this.confirmacao.confirm({
          header: `Desligar ${item.nome}?`,
          message: efeito.mensagem,
          acceptLabel: 'Desligar',
          rejectLabel: 'Manter ligada',
          rejectButtonProps: { severity: 'secondary', outlined: true },
          closable: false,
          closeOnEscape: false,
          accept: gravar,
          reject: () => {
            this.perguntando.set(null);
            this.desfazer(chave, ligar);
          },
        });
      },
      error: (e) => {
        this.perguntando.set(null);
        this.falhar(chave, ligar, e);
      },
    });
  }

  protected trocarAfeta(ligar: boolean): void {
    if (this.comecar(AFETA, ligar)) this.gravar(AFETA, ligar, { danoMembroAfetaVidaTotal: ligar });
  }

  protected trocarModo(modo: ModoCusto): void {
    const antes = this.modoCusto();
    if (modo === antes || this.perguntando() || this.gravando().has('CUSTO')) return;
    this.modoCusto.set(modo);
    this.gravando.update((g) => new Set(g).add('CUSTO'));
    this.partes.salvar(this.jogoId, { modoCustoVantagem: modo }).subscribe({
      next: () => this.terminar('CUSTO'),
      error: (e: { error?: { message?: string } }) => {
        this.modoCusto.set(antes);
        this.terminar('CUSTO');
        this.toast.error(e.error?.message ?? 'Não foi possível gravar. Confira a conexão.');
      },
    });
  }

  private comecar(chave: Chave, ligar: boolean): boolean {
    if (this.perguntando() || this.gravando().has(chave)) return false;
    this.valores.update((v) => ({ ...v, [chave]: ligar }));
    this.gravando.update((g) => new Set(g).add(chave));
    return true;
  }

  private gravar(chave: Chave, ligar: boolean, mudanca: RegrasDoJogo): void {
    this.partes.salvar(this.jogoId, mudanca).subscribe({
      next: () => this.terminar(chave),
      error: (e) => this.falhar(chave, ligar, e),
    });
  }

  private falhar(chave: Chave, ligar: boolean, erro: { error?: { message?: string } }): void {
    this.desfazer(chave, ligar);
    this.toast.error(erro.error?.message ?? 'Não foi possível gravar. Confira a conexão.');
  }

  private desfazer(chave: Chave, ligar: boolean): void {
    this.valores.update((v) => ({ ...v, [chave]: !ligar }));
    this.terminar(chave);
  }

  private terminar(chave: Chave): void {
    this.gravando.update((g) => new Set([...g].filter((c) => c !== chave)));
  }
}
