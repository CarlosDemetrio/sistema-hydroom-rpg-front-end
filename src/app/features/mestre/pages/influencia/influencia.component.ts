import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ConfirmationService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { DrawerModule } from 'primeng/drawer';
import { IconFieldModule } from 'primeng/iconfield';
import { InputIconModule } from 'primeng/inputicon';
import { InputTextModule } from 'primeng/inputtext';
import { SkeletonModule } from 'primeng/skeleton';

import {
  InfluenciaApiService, LancamentoInfluencia, PainelInfluencia,
} from '@core/services/api/influencia-api.service';
import { CurrentGameService } from '@core/services/current-game.service';
import { AjudaComponent } from '@shared/ajuda/ajuda.component';
import { AcaoBarra, BarraAcoesComponent } from '@shared/components/barra-acoes/barra-acoes.component';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { EmptyStateComponent } from '@shared/components/empty-state.component';
import { GAVETA } from '@shared/gaveta/gaveta';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';
import { diaDe, sinal } from './influencia.textos';
import { LancamentoDialogComponent } from './lancamento-dialog.component';
import { RegrasInfluenciaDialogComponent } from './regras-influencia-dialog.component';

const semAcento = (texto: string) => texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** Influência de cada personagem. Só o Mestre chega aqui. */
@Component({
  selector: 'app-influencia',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [ConfirmationService],
  imports: [VOLTAR_FECHA, GAVETA, FormsModule, ButtonModule, ConfirmDialogModule, DrawerModule, IconFieldModule,
    InputIconModule, InputTextModule, SkeletonModule, AjudaComponent, BarraAcoesComponent, EmptyStateComponent,
    LancamentoDialogComponent, RegrasInfluenciaDialogComponent],
  template: `
    <div class="p-3 md:p-5" style="max-width: 720px">
      <header class="flex flex-wrap align-items-center gap-2 mb-3">
        <div class="flex flex-1 align-items-center gap-1 min-w-0">
          <h1 class="text-3xl md:text-4xl font-semibold m-0">Influência</h1>
          <app-ajuda chave="influencia.tela" />
        </div>
        @if (painel()) {
          <p-button label="Regras" icon="pi pi-cog" severity="secondary" [outlined]="true"
            (onClick)="nasRegras.set(true)" />
          @if (!tela.celular()) {
            <p-button label="Fechar sessão" icon="pi pi-flag" [disabled]="!painel()!.personagens.length"
              (onClick)="fecharSessao()" />
          }
        }
      </header>

      @if (erro()) {
        <div role="alert">
          <app-empty-state icon="pi pi-exclamation-circle" message="Não foi possível carregar a Influência"
            [description]="erro()" actionLabel="Tentar novamente" (action)="carregar()" />
        </div>
      } @else if (!painel()) {
        <div class="flex flex-column gap-3" aria-busy="true">
          @for (i of [1, 2, 3]; track i) { <p-skeleton height="4rem" /> }
        </div>
      } @else {
        @if (aviso()) {
          <p class="mt-0" role="alert" style="color: var(--app-perda)">{{ aviso() }}</p>
        }
        @if (painel()!.grupo; as g) {
          <section class="mb-4" aria-label="Grupo">
            <h2 class="text-2xl font-semibold m-0">Grupo: nível {{ g.nivel }}</h2>
            <p class="m-0">{{ g.estado }}. {{ g.efeito }}</p>
            <p class="m-0">{{ g.xp }}</p>
            <p class="m-0 text-sm text-color-secondary">
              Média de {{ g.participantes }} na sessão de {{ dia(g.data) }}. Nada muda sozinho.
            </p>
          </section>
        }

        @if (!painel()!.personagens.length) {
          <app-empty-state icon="pi pi-users" message="Nenhum personagem em jogo"
            description="Quando um jogador concluir um personagem, ele aparece aqui." />
        } @else {
          <p-iconfield class="block mb-3" style="max-width: 320px">
            <p-inputicon class="pi pi-search" />
            <input pInputText class="w-full" aria-label="Buscar personagem" placeholder="Buscar"
              [ngModel]="busca()" (ngModelChange)="busca.set($event)" />
          </p-iconfield>
          <ul class="list-none p-0 m-0 mb-4">
            @for (p of visiveis(); track p.fichaId) {
              <li class="border-bottom-1 surface-border">
                <button type="button" pButton [text]="true" severity="secondary" class="w-full gap-3 text-left"
                  style="min-height: 64px" (click)="aberto.set(p.fichaId)">
                  <span class="flex-1 min-w-0">
                    <span class="block text-xl font-semibold" style="overflow-wrap: anywhere">{{ p.nome }}</span>
                    <span class="block text-sm text-color-secondary">{{ p.faixa }}</span>
                  </span>
                  <span class="text-3xl font-bold" [attr.aria-label]="'Nível ' + p.nivel">{{ p.nivel }}</span>
                </button>
              </li>
            } @empty {
              <li>
                <p>Nenhum personagem com “{{ busca() }}”</p>
                <p-button label="Limpar busca" severity="secondary" [text]="true" (onClick)="busca.set('')" />
              </li>
            }
          </ul>
        }

        <h2 class="text-2xl font-semibold mb-2">Lançamentos</h2>
        @for (l of painel()!.lancamentos; track l.id) {
          <div class="flex flex-wrap align-items-center gap-2 py-2 border-bottom-1 surface-border">
            <div class="flex-1" style="min-width: 12rem">
              <span class="block font-semibold" style="overflow-wrap: anywhere">
                {{ l.nome }} · {{ dia(l.data) }} · {{ comSinal(l.pontos) }}
              </span>
              <span class="block text-sm text-color-secondary">{{ resumo(l) }}</span>
            </div>
            @if (!l.desfeito) {
              <p-button label="Corrigir" severity="secondary" [text]="true"
                [ariaLabel]="'Corrigir ' + l.nome + ' de ' + dia(l.data)" (onClick)="corrigir(l)" />
              <p-button label="Desfazer" severity="secondary" [text]="true"
                [ariaLabel]="'Desfazer ' + l.nome + ' de ' + dia(l.data)" (onClick)="pedirDesfazer(l)" />
            }
          </div>
        } @empty {
          <p class="m-0 text-color-secondary">Nenhuma sessão fechada ainda.</p>
        }
      }
    </div>

    <p-drawer [visible]="!!personagem()" (visibleChange)="$event || aberto.set(null)" appendTo="body"
      ariaCloseLabel="Fechar" [position]="tela.celular() ? 'bottom' : 'right'"
      [style]="tela.celular() ? { height: 'auto', maxHeight: '85dvh' } : { width: '448px' }"
      [header]="personagem()?.nome ?? ''">
      @if (personagem(); as p) {
        <div class="flex flex-column gap-3">
          <div>
            <span class="block text-sm text-color-secondary">Nível de Influência</span>
            <span class="text-5xl font-bold">{{ p.nivel }}</span>
          </div>
          <p class="m-0"><strong>{{ p.faixa }}.</strong> {{ p.significado }}</p>
          @if (p.privilegios.length) {
            <ul class="m-0 pl-3">
              @for (texto of p.privilegios; track texto) { <li>{{ texto }}</li> }
            </ul>
          }
          <p class="m-0 text-sm text-color-secondary">Pontos guardados para o próximo nível: {{ comSinal(p.sobra) }}</p>
        </div>
      }
    </p-drawer>

    @if (noLancamento(); as alvo) {
      <app-lancamento-dialog [jogoId]="jogoId()!" [painel]="painel()!" [corrigir]="alvo.lancamento"
        (salvou)="aoSalvar($event)" (fechou)="noLancamento.set(null)" />
    }
    @if (nasRegras()) {
      <app-regras-influencia-dialog [jogoId]="jogoId()!" [config]="painel()!.config"
        (salvou)="aoSalvar($event)" (fechou)="nasRegras.set(false)" />
    }
    <p-confirmdialog key="influencia" [style]="{ width: 'min(28rem, 92vw)' }" />

    @if (tela.celular() && painel()?.personagens?.length) {
      <app-barra-acoes [principal]="principal" />
    }
  `,
})
export class InfluenciaComponent {
  private readonly api = inject(InfluenciaApiService);
  private readonly confirmacao = inject(ConfirmationService);
  protected readonly tela = inject(TelaCelular);
  protected readonly jogoId = inject(CurrentGameService).currentGameId;

  protected readonly painel = signal<PainelInfluencia | null>(null);
  protected readonly erro = signal('');
  /** Falha de uma ação: a tela continua */
  protected readonly aviso = signal('');
  protected readonly busca = signal('');
  protected readonly aberto = signal<number | null>(null);
  protected readonly noLancamento = signal<{ lancamento: LancamentoInfluencia | null } | null>(null);
  protected readonly nasRegras = signal(false);
  protected readonly dia = diaDe;
  protected readonly comSinal = sinal;

  protected readonly visiveis = computed(() => {
    const termo = semAcento(this.busca().trim());
    return (this.painel()?.personagens ?? []).filter((p) => semAcento(p.nome).includes(termo));
  });
  protected readonly personagem = computed(() =>
    this.painel()?.personagens.find((p) => p.fichaId === this.aberto()) ?? null);
  protected readonly principal: AcaoBarra = {
    id: 'fechar-sessao', rotulo: 'Fechar sessão', icone: 'pi pi-flag', executar: () => this.fecharSessao(),
  };

  constructor() {
    effect(() => {
      this.jogoId();
      untracked(() => {
        // Trocou de jogo: nada do anterior fica na tela
        this.painel.set(null);
        this.aviso.set('');
        this.aberto.set(null);
        this.noLancamento.set(null);
        this.nasRegras.set(false);
        this.busca.set('');
        this.carregar();
      });
    });
  }

  protected carregar(): void {
    const jogoId = this.jogoId();
    if (!jogoId) return;
    this.erro.set('');
    this.api.painel(jogoId).subscribe({
      next: (painel) => jogoId === this.jogoId() && this.painel.set(painel),
      error: (falha: { error?: { message?: string } }) => jogoId === this.jogoId()
        && this.erro.set(falha.error?.message ?? 'Confira a conexão e tente de novo.'),
    });
  }

  protected resumo(l: LancamentoInfluencia): string {
    const partes = l.acoes.map((a) => a.nome);
    if (!l.participou) partes.unshift('Não participou');
    const texto = partes.join(', ') || 'Nenhuma ação marcada';
    return l.desfeito ? `Desfeito, não conta. ${texto}` : texto;
  }

  protected fecharSessao(): void {
    this.noLancamento.set({ lancamento: null });
  }

  protected corrigir(lancamento: LancamentoInfluencia): void {
    this.noLancamento.set({ lancamento });
  }

  protected aoSalvar(painel: PainelInfluencia): void {
    this.painel.set(painel);
    this.aviso.set('');
    this.noLancamento.set(null);
    this.nasRegras.set(false);
  }

  protected pedirDesfazer(l: LancamentoInfluencia): void {
    this.confirmacao.confirm({
      key: 'influencia',
      header: 'Desfazer lançamento',
      message: `O lançamento de ${l.nome} em ${diaDe(l.data)} deixa de contar e continua na lista.`,
      acceptLabel: 'Desfazer',
      rejectLabel: 'Cancelar',
      rejectButtonStyleClass: 'p-button-outlined p-button-secondary',
      accept: () => {
        const jogoId = this.jogoId()!;
        this.aviso.set('');
        this.api.desfazer(jogoId, l.id).subscribe({
          next: (painel) => jogoId === this.jogoId() && this.painel.set(painel),
          error: () => jogoId === this.jogoId() && this.aviso.set('Não foi possível desfazer. Tente de novo.'),
        });
      },
    });
  }
}
