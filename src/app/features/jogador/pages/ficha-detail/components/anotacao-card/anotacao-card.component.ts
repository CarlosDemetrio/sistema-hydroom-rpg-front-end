import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { DatePipe } from '@angular/common';
import { MenuItem } from '@openng/optimus-ui/api';
import { ButtonModule } from '@openng/optimus-ui/button';
import { CardModule } from '@openng/optimus-ui/card';
import { MenuModule } from '@openng/optimus-ui/menu';
import { Anotacao } from '@models/anotacao.model';
import { MarkdownPipe } from '@shared/pipes/markdown.pipe';
import { ESTILOS_TEXTO, quemVe } from './anotacao-texto';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';

/**
 * AnotacaoCardComponent — DUMB
 *
 * Um item da lista: tocar abre a leitura; "Ações" tem Editar e Excluir.
 * MESTRE edita qualquer anotação; JOGADOR só as próprias. Excluir é decidido pelo pai.
 */
@Component({
  selector: 'app-anotacao-card',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [VOLTAR_FECHA, DatePipe, ButtonModule, CardModule, MenuModule, MarkdownPipe],
  template: `
    <p-card>
      <button type="button" class="anotacao-abrir" (click)="abrir.emit(anotacao())">
        <h3 class="text-xl font-semibold m-0 mb-2">{{ anotacao().titulo }}</h3>
        <div class="texto-anotacao previa text-base" [innerHTML]="anotacao().conteudo | markdown"></div>
      </button>

      <div class="flex align-items-center gap-2 mt-2">
        <span class="flex-1 min-w-0 text-sm text-color-secondary">
          {{ anotacao().autorNome }} · {{ anotacao().dataCriacao | date: 'dd/MM' }}
          @if (quemVe()) {
            · {{ quemVe() }}
          }
        </span>
        @if (acoes().length) {
          <p-button
            label="Ações"
            icon="pi pi-ellipsis-v"
            severity="secondary"
            [text]="true"
            [ariaLabel]="'Ações de ' + anotacao().titulo"
            (onClick)="menu.toggle($event)"
          />
          <p-menu #menu [popup]="true" appendTo="body" [model]="acoes()" />
        }
      </div>
    </p-card>
  `,
  styles: [
    ESTILOS_TEXTO,
    `
      :host { display: block; height: 100%; min-width: 0; }
      .anotacao-abrir {
        display: block;
        width: 100%;
        min-height: 44px;
        padding: 0;
        border: 0;
        background: none;
        color: inherit;
        font: inherit;
        text-align: left;
        cursor: pointer;
      }
      .anotacao-abrir:focus-visible { outline: 2px solid var(--p-primary-color); outline-offset: 2px; }
      h3 { overflow-wrap: anywhere; }
      .previa {
        display: -webkit-box;
        -webkit-line-clamp: 4;
        -webkit-box-orient: vertical;
        overflow: hidden;
      }
    `,
  ],
})
export class AnotacaoCardComponent {
  anotacao = input.required<Anotacao>();
  podeDeletar = input<boolean>(false);
  userRole = input<'MESTRE' | 'JOGADOR'>('JOGADOR');
  userId = input<number>(0);

  abrir = output<Anotacao>();
  abrirEdicao = output<Anotacao>();
  deletar = output<number>();

  protected podeEditar = computed(
    () => this.userRole() === 'MESTRE' || this.anotacao().autorId === this.userId(),
  );

  protected quemVe = computed(() => quemVe(this.anotacao(), this.userRole(), this.userId()));

  protected acoes = computed((): MenuItem[] => {
    const itens: MenuItem[] = [];
    if (this.podeEditar()) {
      itens.push({ label: 'Editar', icon: 'pi pi-pencil', command: () => this.abrirEdicao.emit(this.anotacao()) });
    }
    if (this.podeDeletar()) {
      if (itens.length) itens.push({ separator: true });
      itens.push({ label: 'Excluir', icon: 'pi pi-trash', command: () => this.deletar.emit(this.anotacao().id) });
    }
    return itens;
  });
}
