import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { Observable } from 'rxjs';

import {
  AcaoInfluencia, InfluenciaApiService, LancamentoInfluencia, PainelInfluencia,
} from '@core/services/api/influencia-api.service';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';
import { diaDe, hoje, sinal, somaLimitada } from './influencia.textos';

interface Linha {
  fichaId: number;
  nome: string;
  participou: boolean;
  marcadas: string[];
  acoes: AcaoInfluencia[];
  aberta: boolean;
}

/** Fechar a sessão de todos, ou corrigir um lançamento só. */
@Component({
  selector: 'app-lancamento-dialog',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [VOLTAR_FECHA, FormsModule, ButtonModule, CheckboxModule, DialogModule, InputTextModule],
  template: `
    <p-dialog [visible]="true" (visibleChange)="$event || fechou.emit()" [modal]="true" [draggable]="false"
      [resizable]="false" [style]="{ width: '38rem' }"
      [header]="lancamento ? 'Corrigir lançamento' : 'Fechar sessão'">
      <div class="flex flex-column gap-3">
        @if (lancamento; as l) {
          <p class="m-0">{{ l.nome }} · {{ dia(l.data) }}</p>
        } @else {
          <div class="flex flex-column gap-2">
            <label for="influencia-data" class="font-semibold">Data da sessão *</label>
            <input id="influencia-data" pInputText type="date" class="w-full" [max]="hoje"
              [ngModel]="data()" (ngModelChange)="data.set($event)" />
          </div>
        }

        @for (linha of linhas(); track linha.fichaId) {
          <section class="flex flex-column gap-2 border-bottom-1 surface-border pb-2">
            <div class="flex align-items-center gap-2">
              <button type="button" pButton [text]="true" severity="secondary" class="flex-1 justify-content-start"
                style="min-height: 44px; overflow-wrap: anywhere" [attr.aria-expanded]="linha.aberta"
                (click)="mudar(linha, { aberta: !linha.aberta })">
                <i class="pi" [class.pi-chevron-down]="linha.aberta" [class.pi-chevron-right]="!linha.aberta"></i>
                <span class="font-semibold">{{ linha.nome }}</span>
              </button>
              <span class="text-xl font-semibold" [attr.aria-label]="'Soma de ' + linha.nome">{{ soma(linha) }}</span>
            </div>
            @if (linha.aberta) {
              <label class="flex align-items-center gap-2" style="min-height: 44px">
                <p-checkbox [binary]="true" [ngModel]="linha.participou"
                  (ngModelChange)="mudar(linha, { participou: $event })" />
                <span class="font-semibold">Participou da sessão</span>
              </label>
              @for (acao of linha.acoes; track acao.nome) {
                <label class="flex align-items-center gap-2" style="min-height: 44px">
                  <p-checkbox [binary]="true" [ngModel]="linha.marcadas.includes(acao.nome)"
                    (ngModelChange)="marcar(linha, acao.nome, $event)" />
                  <span class="flex-1">{{ acao.nome }}</span>
                  <span>{{ comSinal(acao.pontos) }}</span>
                </label>
              }
            }
          </section>
        }

        @if (erro()) {
          <p class="m-0" role="alert" style="color: var(--app-perda)">{{ erro() }}</p>
        }
      </div>
      <ng-template #footer>
        <p-button label="Cancelar" severity="secondary" [text]="true" (onClick)="fechou.emit()" />
        <p-button [label]="lancamento ? 'Salvar lançamento' : 'Salvar sessão'" [loading]="salvando()"
          (onClick)="salvar()" />
      </ng-template>
    </p-dialog>
  `,
})
export class LancamentoDialogComponent {
  // Decorator: o Vitest compila em JIT e não liga input() pelo template
  @Input({ required: true }) jogoId!: number;
  @Input({ required: true }) set painel(painel: PainelInfluencia) {
    this.atual = painel;
    this.montar();
  }
  @Input() set corrigir(lancamento: LancamentoInfluencia | null) {
    this.lancamento = lancamento;
    this.montar();
  }
  @Output() readonly salvou = new EventEmitter<PainelInfluencia>();
  @Output() readonly fechou = new EventEmitter<void>();

  private readonly api = inject(InfluenciaApiService);
  private atual?: PainelInfluencia;
  protected lancamento: LancamentoInfluencia | null = null;

  protected readonly hoje = hoje();
  protected readonly dia = diaDe;
  protected readonly comSinal = sinal;
  protected readonly data = signal(this.hoje);
  protected readonly linhas = signal<Linha[]>([]);
  protected readonly salvando = signal(false);
  protected readonly erro = signal('');

  private montar(): void {
    const painel = this.atual;
    if (!painel) return;
    const l = this.lancamento;
    if (l) {
      // A ação que já saiu das regras continua no lançamento
      const fora = l.acoes.filter((a) => !painel.config.acoes.some((c) => c.nome === a.nome));
      this.linhas.set([{
        fichaId: l.fichaId, nome: l.nome, participou: l.participou, marcadas: l.acoes.map((a) => a.nome),
        acoes: [...painel.config.acoes, ...fora], aberta: true,
      }]);
      return;
    }
    this.linhas.set(painel.personagens.map((p, i) => ({
      fichaId: p.fichaId, nome: p.nome, participou: true, marcadas: [], acoes: painel.config.acoes,
      aberta: i === 0,
    })));
  }

  protected soma(linha: Linha): string {
    const doLancamento = this.lancamento?.acoes ?? [];
    const acoes = linha.marcadas.map((nome) =>
      doLancamento.find((a) => a.nome === nome) ?? linha.acoes.find((a) => a.nome === nome)!);
    return sinal(somaLimitada(acoes, this.atual!.config));
  }

  protected mudar(linha: Linha, mudanca: Partial<Linha>): void {
    this.linhas.update((linhas) => linhas.map((x) => (x.fichaId === linha.fichaId ? { ...x, ...mudanca } : x)));
  }

  protected marcar(linha: Linha, nome: string, marcada: boolean): void {
    this.mudar(linha, {
      marcadas: marcada ? [...linha.marcadas, nome] : linha.marcadas.filter((n) => n !== nome),
    });
  }

  protected salvar(): void {
    if (this.salvando()) return;
    if (!this.lancamento && !this.data()) {
      this.erro.set('Escolha a data da sessão.');
      return;
    }
    const l = this.lancamento;
    const pedido: Observable<PainelInfluencia> = l
      ? this.api.corrigir(this.jogoId, l.id, {
          acoes: this.linhas()[0].marcadas, participou: this.linhas()[0].participou,
        })
      : this.api.fecharSessao(this.jogoId, {
          data: this.data(),
          // Quem não veio e não teve nada marcado fica fora
          personagens: this.linhas()
            .filter((x) => x.participou || x.marcadas.length)
            .map((x) => ({ fichaId: x.fichaId, acoes: x.marcadas, participou: x.participou })),
        });
    this.salvando.set(true);
    this.erro.set('');
    pedido.subscribe({
      next: (painel) => {
        this.salvando.set(false);
        this.salvou.emit(painel);
      },
      error: (falha: { error?: { message?: string } }) => {
        this.salvando.set(false);
        this.erro.set(falha.error?.message ?? 'Não foi possível salvar. Tente de novo.');
      },
    });
  }
}
