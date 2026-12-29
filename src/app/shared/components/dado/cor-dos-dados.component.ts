import { ChangeDetectionStrategy, Component, EventEmitter, OnDestroy, Output, computed, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { ColorPickerModule } from 'primeng/colorpicker';
import { DrawerModule } from 'primeng/drawer';
import { RadioButtonModule } from 'primeng/radiobutton';

import { PreferenciasDaContaService } from '@core/services/preferencias-da-conta.service';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';
import { AparenciaDoDado, MODELOS, ModeloId, contrasteNaTela, numeroLegivel } from './aparencia-do-dado';

const ESPERA_DA_COR_MS = 150;

/** Modelos prontos e "Minha cor". Vale na hora; a prévia é a própria mesa, que fica à vista. */
@Component({
  selector: 'app-cor-dos-dados',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [VOLTAR_FECHA, FormsModule, ButtonModule, ColorPickerModule, DrawerModule, RadioButtonModule],
  styles: `
    .modelos { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 4px 12px; }
    .modelo { min-height: 44px; }
    .bolinha { width: 24px; height: 24px; border-radius: 50%; border: 1px solid var(--app-linha); }
    /* sem :host: a gaveta vai para o body */
    ::ng-deep .seletor-de-cor .p-colorpicker-preview { width: 44px; height: 44px; }
  `,
  template: `
    <p-drawer [visible]="true" (visibleChange)="$event || fechar.emit()" [modal]="false" [dismissible]="false"
      [position]="celular ? 'bottom' : 'right'" header="Cor dos dados" ariaCloseLabel="Fechar"
      [style]="celular ? { height: '48dvh' } : { width: '24rem' }">
      <div class="flex flex-column gap-3">
        @if (conta.diferencas().dado) {
          <div class="flex flex-wrap align-items-center justify-content-between gap-2">
            <span class="text-sm">Este aparelho está diferente da sua conta.</span>
            <p-button label="Usar a da conta" severity="secondary" [outlined]="true" (onClick)="usarDaConta()" />
          </div>
        }
        <!-- em cima: o painel do seletor abre para baixo e precisa caber na tela -->
        @if (escolha().modelo === 'minha') {
          <div class="flex flex-wrap gap-4">
            <span class="seletor-de-cor flex align-items-center gap-2">
              <p-colorpicker inputId="cor-do-dado" [ngModel]="escolha().corDado"
                (ngModelChange)="pintar('corDado', $event)" />
              <label for="cor-do-dado">Cor do dado</label>
            </span>
            <span class="seletor-de-cor flex align-items-center gap-2">
              <p-colorpicker inputId="cor-do-numero" [ngModel]="escolha().corNumero"
                (ngModelChange)="pintar('corNumero', $event)" />
              <label for="cor-do-numero">Cor do número</label>
            </span>
          </div>
          <div role="status">
            @if (ilegivel()) {
              <p class="m-0 mb-2" style="color: var(--app-perda)">O número quase não aparece nesta cor.</p>
              <p-button label="Ajustar número" severity="secondary" [outlined]="true" (onClick)="ajustar()" />
            }
          </div>
        }

        <fieldset class="modelos border-none p-0 m-0">
          <legend class="font-semibold mb-2 p-0">Modelo</legend>
          @for (m of opcoes(); track m.id) {
            <label class="modelo flex align-items-center gap-2 cursor-pointer" [for]="'dado-' + m.id">
              <p-radiobutton name="modelo-do-dado" [inputId]="'dado-' + m.id" [value]="m.id"
                [ngModel]="escolha().modelo" (onClick)="usar(m.id)" />
              <span class="bolinha flex-shrink-0" [style.background]="m.amostra" aria-hidden="true"></span>
              <span>{{ m.nome }}</span>
            </label>
          }
        </fieldset>

        <p-button label="Voltar ao padrão" severity="secondary" [text]="true" (onClick)="voltar()" />
      </div>
    </p-drawer>
  `,
})
export class CorDosDadosComponent implements OnDestroy {
  @Output() fechar = new EventEmitter<void>();

  private readonly servico = inject(AparenciaDoDado);
  protected readonly conta = inject(PreferenciasDaContaService);
  private espera?: ReturnType<typeof setTimeout>;
  /** A cor escolhida no seletor que ainda não foi gravada */
  private pendente?: () => void;
  protected readonly celular = window.matchMedia?.('(max-width: 767px)').matches ?? false;
  protected readonly escolha = this.servico.escolha;
  protected readonly opcoes = computed(() => [
    ...MODELOS,
    { id: 'minha' as ModeloId, nome: 'Minha cor', amostra: 'conic-gradient(red, yellow, lime, aqua, blue, magenta, red)' },
  ]);
  protected readonly ilegivel = computed(() => contrasteNaTela(this.escolha().corDado, this.escolha().corNumero) < 3);

  protected usar(id: ModeloId): void {
    this.esquecerPendente();
    const pronto = MODELOS.find((m) => m.id === id);
    // "Minha cor" começa das cores do dado de agora
    const atual = this.escolha();
    this.servico.escolher(pronto
      ? { modelo: pronto.id, corDado: pronto.corDado, corNumero: pronto.corNumero }
      : { modelo: 'minha', corDado: atual.corDado, corNumero: atual.corNumero });
  }

  /** O seletor manda uma cor a cada movimento: redesenha só quando o dedo para */
  protected pintar(campo: 'corDado' | 'corNumero', valor: string): void {
    if (!valor) return;
    clearTimeout(this.espera);
    const cor = `#${valor.replace('#', '').toLowerCase()}`;
    this.pendente = () => {
      this.pendente = undefined;
      this.servico.escolher({ ...this.escolha(), modelo: 'minha', [campo]: cor });
    };
    this.espera = setTimeout(() => this.pendente?.(), ESPERA_DA_COR_MS);
  }

  private esquecerPendente(): void {
    clearTimeout(this.espera);
    this.pendente = undefined;
  }

  protected ajustar(): void {
    this.servico.escolher({ ...this.escolha(), corNumero: numeroLegivel(this.escolha().corDado) });
  }

  protected usarDaConta(): void {
    this.esquecerPendente();
    this.conta.usarDaConta(['dado']);
  }

  protected voltar(): void {
    this.esquecerPendente();
    this.servico.voltarAoPadrao();
  }

  /** Fechar antes da hora não perde a última cor */
  ngOnDestroy(): void {
    clearTimeout(this.espera);
    this.pendente?.();
  }
}
