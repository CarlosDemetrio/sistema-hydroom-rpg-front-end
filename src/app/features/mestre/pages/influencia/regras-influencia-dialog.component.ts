import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ConfirmationService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { Dialog, DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { ToggleSwitchModule } from 'primeng/toggleswitch';

import { ConfigInfluencia, InfluenciaApiService, PainelInfluencia } from '@core/services/api/influencia-api.service';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';

type Numero = 'maximoGanho' | 'maximoPerda' | 'pontosPorNivel' | 'nivelInicial';

@Component({
  selector: 'app-regras-influencia-dialog',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [ConfirmationService],
  imports: [VOLTAR_FECHA, FormsModule, ButtonModule, ConfirmDialogModule, DialogModule, InputNumberModule, InputTextModule,
    ToggleSwitchModule],
  template: `
    <p-confirmdialog key="regrasInfluencia" [style]="{ width: 'min(28rem, 92vw)' }" />
    <p-dialog #dialogo [visible]="aberto()" (visibleChange)="$event || aoEsconder(dialogo)" [modal]="true" [draggable]="false"
      [resizable]="false" [style]="{ width: '38rem' }" header="Regras da Influência">
      @if (regras(); as r) {
        <div class="flex flex-column gap-3">
          <label class="flex align-items-center gap-3" style="min-height: 44px">
            <p-toggleswitch [ngModel]="r.jogadorVe" (ngModelChange)="mudar({ jogadorVe: $event })" />
            <span class="font-semibold">Jogador vê o próprio nível</span>
          </label>

          <div class="grid">
            @for (campo of numeros; track campo.chave) {
              <div class="col-12 md:col-6 flex flex-column gap-2">
                <label [for]="campo.chave" class="font-semibold">{{ campo.rotulo }}</label>
                <p-inputnumber [inputId]="campo.chave" [fluid]="true" [min]="campo.min" [max]="campo.max"
                  [ngModel]="r[campo.chave]" (onInput)="numero(campo.chave, $event.value)" />
              </div>
            }
          </div>

          <h2 class="text-xl font-semibold m-0">Ações</h2>
          @for (acao of r.acoes; track $index) {
            <div class="flex align-items-center gap-2">
              <input pInputText class="flex-1 min-w-0" maxlength="100" [attr.aria-label]="'Nome da ação ' + ($index + 1)"
                [ngModel]="acao.nome" (ngModelChange)="mudarAcao($index, { nome: $event })" />
              <p-inputnumber [ariaLabel]="'Pontos da ação ' + ($index + 1)" [min]="-10" [max]="10"
                [inputStyle]="{ width: '4rem' }" [ngModel]="acao.pontos"
                (onInput)="mudarAcao($index, { pontos: +($event.value ?? 0) })" />
              <p-button icon="pi pi-times" severity="secondary" [text]="true"
                [ariaLabel]="'Tirar ' + acao.nome" (onClick)="tirar($index)" />
            </div>
          }
          <p-button label="Nova ação" icon="pi pi-plus" severity="secondary" [outlined]="true" (onClick)="nova()" />

          @if (erro()) {
            <p class="m-0" role="alert" style="color: var(--app-perda)">{{ erro() }}</p>
          }
        </div>
      }
      <ng-template #footer>
        <p-button label="Cancelar" severity="secondary" [text]="true" (onClick)="tentarFechar()" />
        <p-button label="Salvar regras" [loading]="salvando()" (onClick)="salvar()" />
      </ng-template>
    </p-dialog>
  `,
})
export class RegrasInfluenciaDialogComponent {
  @Input({ required: true }) jogoId!: number;
  @Input({ required: true }) set config(config: ConfigInfluencia) {
    this.regras.set({ ...config, acoes: config.acoes.map((a) => ({ ...a })) });
  }
  @Output() readonly salvou = new EventEmitter<PainelInfluencia>();
  @Output() readonly fechou = new EventEmitter<void>();

  private readonly api = inject(InfluenciaApiService);
  private readonly confirmacao = inject(ConfirmationService);
  protected readonly aberto = signal(true);
  private mexeu = false;
  protected readonly regras = signal<ConfigInfluencia | null>(null);
  protected readonly salvando = signal(false);
  protected readonly erro = signal('');
  protected readonly numeros: { chave: Numero; rotulo: string; min: number; max: number }[] = [
    { chave: 'maximoGanho', rotulo: 'Máximo de ganho por sessão', min: 0, max: 100 },
    { chave: 'maximoPerda', rotulo: 'Máximo de perda por sessão', min: 0, max: 100 },
    { chave: 'pontosPorNivel', rotulo: 'Pontos para mudar um nível', min: 1, max: 100 },
    { chave: 'nivelInicial', rotulo: 'Nível inicial (1 a 10)', min: 1, max: 10 },
  ];

  protected mudar(mudanca: Partial<ConfigInfluencia>): void {
    this.mexeu = true;
    this.regras.update((r) => r && { ...r, ...mudanca });
  }

  protected numero(chave: Numero, valor: string | number | null): void {
    // Campo vazio vai como nulo: o servidor mantém o que estava
    this.mudar({ [chave]: valor === null ? null : +valor });
  }

  protected mudarAcao(indice: number, mudanca: { nome?: string; pontos?: number }): void {
    this.mudar({ acoes: this.regras()!.acoes.map((a, i) => (i === indice ? { ...a, ...mudanca } : a)) });
  }

  protected tirar(indice: number): void {
    this.mudar({ acoes: this.regras()!.acoes.filter((_, i) => i !== indice) });
  }

  protected nova(): void {
    this.mudar({ acoes: [...this.regras()!.acoes, { nome: '', pontos: 1 }] });
  }

  /** X, Esc e Voltar: o p-dialog já se fechou por dentro, espelha para poder reabrir */
  protected aoEsconder(dialogo: Dialog): void {
    if (this.salvando()) {
      dialogo.visible = true;
      return;
    }
    this.tentarFechar();
  }

  protected tentarFechar(): void {
    if (!this.mexeu) {
      this.fechou.emit();
      return;
    }
    this.aberto.set(false);
    this.confirmacao.confirm({
      key: 'regrasInfluencia',
      header: 'Descartar o que mudou?',
      message: 'O que você mudou e não salvou será perdido.',
      acceptLabel: 'Descartar',
      rejectLabel: 'Continuar editando',
      rejectButtonStyleClass: 'p-button-secondary p-button-outlined',
      accept: () => this.fechou.emit(),
      reject: () => this.aberto.set(true),
    });
  }

  protected salvar(): void {
    const regras = this.regras();
    if (!regras || this.salvando()) return;
    this.salvando.set(true);
    this.erro.set('');
    this.api.salvarConfig(this.jogoId, regras).subscribe({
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
