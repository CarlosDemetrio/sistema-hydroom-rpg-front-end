import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
} from '@angular/core';
import { BadgeModule } from 'primeng/badge';
import { ButtonModule } from 'primeng/button';
import { TagModule } from 'primeng/tag';
import { TooltipModule } from 'primeng/tooltip';
import { Ficha, FichaResumo } from '@models/ficha.model';
import { FaixaComponent } from '../../../../../../shared/components/tema/faixa.component';
import { EmblemaComponent } from '../../../../../../shared/components/tema/emblema.component';

@Component({
  selector: 'app-ficha-header',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FaixaComponent,
    EmblemaComponent,
    BadgeModule,
    ButtonModule,
    TagModule,
    TooltipModule,
  ],
  template: `
    <div class="ficha-header-wrapper" [class.level-up-animating]="animandoLevelUp()">
      <!-- Faixa do personagem -->
      <app-faixa class="sangra">
        <app-emblema emblema chave="raca" [nome]="ficha().nome" />
        <div titulo>
          <h1>{{ ficha().nome }}</h1>
          <p class="resumo">{{ origem() }}</p>
        </div>
        <div class="numeros flex flex-wrap align-items-center mt-2">
          <span class="flex align-items-center gap-2">
            <i class="pi pi-heart-fill vida" aria-hidden="true"></i>
            <span><strong>{{ resumo().vidaAtual }} / {{ resumo().vidaTotal }}</strong> de Vida</span>
          </span>
          <span class="flex align-items-center gap-2">
            <i class="pi pi-bolt essencia" aria-hidden="true"></i>
            <span><strong>{{ resumo().essenciaAtual }} / {{ resumo().essenciaTotal }}</strong> de Essência</span>
          </span>
        </div>
      </app-faixa>

      <!-- Badge de pontos pendentes para distribuir -->
      @if (temPontosPendentes()) {
        <div class="flex justify-end mb-2">
          <p-button
            [label]="labelPontosPendentes()"
            icon="pi pi-arrow-circle-up"
            severity="warn"
            size="small"
            aria-label="Pontos para distribuir"
            (onClick)="abrirLevelUpDialog.emit()"
          />
        </div>
      }
      <!-- Situação -->
      <div class="flex align-items-center gap-2 flex-wrap">
        <p-tag [value]="'Nv. ' + ficha().nivel" severity="info" [attr.aria-label]="'Nível ' + ficha().nivel" />
        <p-tag [value]="statusLabel()" [severity]="statusSeverity()" [attr.aria-label]="'Status da ficha: ' + statusLabel()" />
        @if (ficha().isNpc) {
          <p-tag value="NPC" severity="warn" />
        }
        <span class="text-color-secondary">XP: {{ resumo().xp }}</span>
        <span class="flex align-items-center gap-2">
          <span class="text-color-secondary">Ameaça:</span>
          <p-badge [value]="resumo().ameacaTotal.toString()" severity="danger" />
        </span>
      </div>

      <!-- Action buttons -->
      @if (podeEditar() || podeDeletar() || podeDuplicar() || mostrarBotaoVisibilidade() || podeResetar()) {
        <div class="flex gap-2 mt-3 flex-wrap">
          @if (podeEditar()) {
            <p-button
              label="Editar"
              icon="pi pi-pencil"
              outlined
              size="small"
              [attr.aria-label]="'Editar ficha de ' + ficha().nome"
              (onClick)="editarClick.emit()"
            />
          }
          @if (podeDuplicar()) {
            <p-button
              label="Duplicar"
              icon="pi pi-copy"
              text
              size="small"
              [attr.aria-label]="'Duplicar ficha ' + ficha().nome"
              (onClick)="duplicarClick.emit()"
            />
          }
          @if (podeResetar()) {
            <p-button
              label="Resetar Estado"
              icon="pi pi-refresh"
              text
              severity="warn"
              size="small"
              [loading]="resetando()"
              [attr.aria-label]="'Resetar estado de combate da ficha ' + ficha().nome"
              (onClick)="resetarClick.emit()"
            />
          }
          @if (podeDeletar()) {
            <p-button
              label="Deletar"
              icon="pi pi-trash"
              text
              severity="danger"
              size="small"
              [attr.aria-label]="'Deletar ficha de ' + ficha().nome"
              (onClick)="deletarClick.emit()"
            />
          }
          <!-- Botao visibilidade NPC (mobile only, lg+ usa painel lateral) -->
          @if (mostrarBotaoVisibilidade()) {
            <p-button
              label="Visibilidade"
              icon="pi pi-eye"
              text
              size="small"
              styleClass="lg:hidden"
              [attr.aria-label]="'Configurar visibilidade do NPC ' + ficha().nome"
              (onClick)="visibilidadeClick.emit()"
            />
            <!-- Badge visibilidade (desktop) -->
            <div class="hidden lg:flex items-center gap-1" aria-label="Status de visibilidade do NPC">
              @if (ficha().visivelGlobalmente) {
                <p-tag
                  value="Visivel para todos"
                  severity="success"
                  icon="pi pi-eye"
                />
              } @else {
                <p-tag
                  value="Acesso restrito"
                  severity="warn"
                  icon="pi pi-eye-slash"
                />
              }
            </div>
          }
        </div>
      }
    </div>
  `,
  styles: [`
    .ficha-header-wrapper {
      padding: 1rem;
      background: var(--app-cartao);
      border-bottom: 1px solid var(--app-linha);
    }

    .sangra {
      margin: -1rem -1rem 1rem;
    }

    .numeros {
      gap: 4px 16px;
    }

    .numeros strong {
      font-size: 24px;
    }

    /* rosa e lilás: o vermelho e o roxo do tema não leem sobre o verde */
    .vida { color: var(--p-red-300); }
    .essencia { color: var(--p-purple-300); }

    @media (min-width: 768px) {
      .numeros strong {
        font-size: 36px;
      }
    }

    @keyframes levelUpFlash {
      0%   { box-shadow: 0 0 0 0 var(--yellow-400); }
      50%  { box-shadow: 0 0 0 16px rgba(234, 179, 8, 0.3); }
      100% { box-shadow: 0 0 0 0 rgba(234, 179, 8, 0); }
    }

    .level-up-animating {
      animation: levelUpFlash 1.5s ease-out;
    }
  `],
})
export class FichaHeaderComponent {
  ficha = input.required<Ficha>();
  resumo = input.required<FichaResumo>();
  podeEditar = input<boolean>(false);
  podeDeletar = input<boolean>(false);
  podeDuplicar = input<boolean>(false);
  /** Quando true, exibe badge de visibilidade NPC (desktop) e botao para abrir drawer (mobile). */
  mostrarBotaoVisibilidade = input<boolean>(false);
  /** Quando true, exibe o botao "Resetar Estado" (Mestre only). */
  podeResetar = input<boolean>(false);
  /** Indica que o reset esta em andamento (exibe loading no botao). */
  resetando = input<boolean>(false);
  /** Quando true, aplica animação CSS de level-up no wrapper. */
  animandoLevelUp = input<boolean>(false);
  /** Pontos de atributo disponíveis para distribuir (exibe badge quando > 0). */
  pontosAtributoDisponiveis = input<number>(0);
  /** Pontos de aptidão disponíveis para distribuir (exibe badge quando > 0). */
  pontosAptidaoDisponiveis = input<number>(0);

  editarClick = output<void>();
  deletarClick = output<void>();
  duplicarClick = output<void>();
  /** Emitido ao clicar no botao visibilidade (mobile only). */
  visibilidadeClick = output<void>();
  /** Emitido ao clicar em "Resetar Estado" (Mestre only). */
  resetarClick = output<void>();
  /** Emitido ao clicar no badge de pontos pendentes. */
  abrirLevelUpDialog = output<void>();

  /** Label legível do status da ficha. */
  protected statusLabel = computed<string>(() => {
    const status = this.ficha().status;
    switch (status) {
      case 'RASCUNHO':   return 'Rascunho';
      case 'ATIVA':      return 'Ativa';
      case 'MORTA':      return 'Morta';
      case 'ABANDONADA': return 'Abandonada';
      default:           return 'Ativa';
    }
  });

  /** Severity do p-tag de status. COMPLETA (legado) tratada como ATIVA. */
  protected statusSeverity = computed<'warn' | 'success' | 'danger' | 'secondary'>(() => {
    const status = this.ficha().status;
    switch (status) {
      case 'RASCUNHO':   return 'warn';
      case 'ATIVA':      return 'success';
      case 'MORTA':      return 'danger';
      case 'ABANDONADA': return 'secondary';
      default:           return 'success';
    }
  });

  /** Indica se há pontos pendentes para distribuir. */
  protected temPontosPendentes = computed(() =>
    this.pontosAtributoDisponiveis() > 0 || this.pontosAptidaoDisponiveis() > 0
  );

  /** Label descritivo para o badge de pontos pendentes. */
  protected labelPontosPendentes = computed(() => {
    const partes: string[] = [];
    if (this.pontosAtributoDisponiveis() > 0) {
      partes.push(`${this.pontosAtributoDisponiveis()} atrib.`);
    }
    if (this.pontosAptidaoDisponiveis() > 0) {
      partes.push(`${this.pontosAptidaoDisponiveis()} apt.`);
    }
    return partes.join(' + ') + ' para distribuir';
  });

  /** Raça, classe, índole e presença, o que houver. */
  protected origem = computed(() => {
    const f = this.ficha();
    return [f.racaNome, f.classeNome, f.indoleNome, f.presencaNome].filter(Boolean).join(' · ');
  });
}
