import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
} from '@angular/core';
import { DatePipe } from '@angular/common';
import { BadgeModule } from 'primeng/badge';
import { ButtonModule } from 'primeng/button';
import { CardModule } from 'primeng/card';
import { TagModule } from 'primeng/tag';
import { TooltipModule } from 'primeng/tooltip';
import { Anotacao } from '@models/anotacao.model';
import { MarkdownPipe } from '@shared/pipes/markdown.pipe';

/**
 * AnotacaoCardComponent — DUMB (Presentational)
 *
 * Exibe uma anotação em modo visualização apenas.
 * A edição foi movida para um p-dialog no componente SMART (FichaAnotacoesTabComponent),
 * eliminando o estado de edição inline e simplificando o card.
 *
 * Regras de permissão:
 * - MESTRE pode editar qualquer anotação
 * - JOGADOR pode editar apenas as próprias (autorId === userId)
 * - Botão deletar controlado pelo input `podeDeletar` (calculado no SMART)
 *
 * O componente NÃO faz chamadas HTTP — emite outputs para o SMART tratar.
 */
@Component({
  selector: 'app-anotacao-card',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    BadgeModule,
    ButtonModule,
    CardModule,
    TagModule,
    TooltipModule,
    MarkdownPipe,
  ],
  template: `
    <p-card
      [class]="cardClass()"
      [attr.aria-label]="'Anotacao: ' + anotacao().titulo"
    >
      <!-- Header: título + badges + ações -->
      <div class="flex items-start justify-between gap-2">
        <div class="flex flex-col gap-1 flex-1 min-w-0">
          <h4 class="m-0 font-semibold text-base leading-snug truncate">
            {{ anotacao().titulo }}
          </h4>
          <div class="flex items-center gap-2 flex-wrap">
            @if (anotacao().tipoAnotacao === 'MESTRE') {
              <p-tag value="MESTRE" severity="warn" [rounded]="true" />
            } @else {
              <p-tag value="JOGADOR" severity="success" [rounded]="true" />
            }
            @if (anotacao().visivelParaJogador && anotacao().tipoAnotacao === 'MESTRE') {
              <p-tag
                value="Visivel ao jogador"
                severity="info"
                icon="pi pi-eye"
                [rounded]="true"
              />
            }
            @if (anotacao().visivelParaTodos) {
              <p-tag
                value="Compartilhado"
                severity="secondary"
                icon="pi pi-users"
                [rounded]="true"
              />
            }
          </div>
        </div>

        <!-- Botões de ação -->
        <div class="flex gap-1 flex-shrink-0">
          @if (podeEditar()) {
            <p-button
              icon="pi pi-pencil"
              text
              rounded
              size="small"
              severity="secondary"
              [pTooltip]="'Editar anotacao'"
              tooltipPosition="top"
              [attr.aria-label]="'Editar anotacao ' + anotacao().titulo"
              (onClick)="abrirEdicao.emit(anotacao())"
            />
          }
          @if (podeDeletar()) {
            <p-button
              icon="pi pi-trash"
              text
              rounded
              severity="danger"
              size="small"
              [pTooltip]="'Excluir anotacao'"
              tooltipPosition="top"
              [attr.aria-label]="'Deletar anotacao ' + anotacao().titulo"
              (onClick)="deletar.emit(anotacao().id)"
            />
          }
        </div>
      </div>

      <!-- Conteúdo renderizado como HTML (via MarkdownPipe) — preview truncado -->
      <div
        class="markdown-content text-sm mt-3 line-clamp-content"
        [innerHTML]="anotacao().conteudo | markdown"
        aria-label="Conteudo da anotacao"
      ></div>

      <!-- Rodapé -->
      <div class="flex items-center justify-between mt-3 pt-2 border-t border-surface text-xs text-color-secondary">
        <span class="flex items-center gap-1">
          <i class="pi pi-user text-xs"></i>
          {{ anotacao().autorNome }}
        </span>
        <span>{{ anotacao().dataCriacao | date:'dd/MM/yyyy' }}</span>
      </div>
    </p-card>
  `,
  styles: [`
    :host ::ng-deep .anotacao-mestre-oculta.p-card {
      background-color: var(--yellow-50);
      border: 1px solid var(--yellow-300);
    }

    :host ::ng-deep .markdown-content {
      h1, h2, h3 { font-weight: 600; margin: 0.5rem 0 0.25rem; }
      h1 { font-size: 1.25rem; }
      h2 { font-size: 1.1rem; }
      h3 { font-size: 1rem; }
      p { margin: 0 0 0.5rem; }
      strong { font-weight: 700; }
      em { font-style: italic; }
      code {
        font-family: monospace;
        background: var(--surface-100);
        padding: 0.1rem 0.3rem;
        border-radius: 3px;
        font-size: 0.875em;
      }
      ul, ol { padding-left: 1.5rem; margin: 0.25rem 0; }
      li { margin-bottom: 0.15rem; }
      del { text-decoration: line-through; }
      blockquote {
        border-left: 3px solid var(--primary-color);
        padding-left: 0.75rem;
        margin: 0.5rem 0;
        color: var(--text-color-secondary);
      }
    }

    :host ::ng-deep .line-clamp-content {
      display: -webkit-box;
      -webkit-line-clamp: 4;
      -webkit-box-orient: vertical;
      overflow: hidden;
    }
  `],
})
export class AnotacaoCardComponent {
  // ===== INPUTS =====
  anotacao = input.required<Anotacao>();
  podeDeletar = input<boolean>(false);
  userRole = input<'MESTRE' | 'JOGADOR'>('JOGADOR');
  userId = input<number>(0);

  // ===== OUTPUTS =====
  /** Emite a anotação para que o SMART abra o dialog de edição */
  abrirEdicao = output<Anotacao>();
  deletar = output<number>();

  // ===== COMPUTED =====
  protected podeEditar = computed(() =>
    this.userRole() === 'MESTRE' || this.anotacao().autorId === this.userId()
  );

  protected cardClass = computed((): string => {
    if (this.anotacao().tipoAnotacao === 'MESTRE' && !this.anotacao().visivelParaJogador) {
      return 'mb-3 anotacao-mestre-oculta';
    }
    return 'mb-3';
  });
}
