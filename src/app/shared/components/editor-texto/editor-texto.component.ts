import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { EditorModule } from '@openng/optimus-ui/editor';
import { InputTextModule } from '@openng/optimus-ui/inputtext';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';

/** Título e texto formatado: o editor da anotação e do aviso do mural. */
@Component({
  selector: 'app-editor-texto',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, EditorModule, InputTextModule],
  template: `
    <div class="flex flex-column gap-2">
      <label [for]="id + 'Titulo'" class="font-semibold">Título *</label>
      <input
        pInputText
        [id]="id + 'Titulo'"
        class="w-full"
        maxlength="200"
        autocomplete="off"
        [ngModel]="titulo"
        (ngModelChange)="tituloChange.emit($event)"
      />
      @if (erroTitulo) {
        <small class="erro" role="alert">{{ erroTitulo }}</small>
      }
    </div>

    <div class="flex flex-column gap-2">
      <span class="font-semibold" [id]="id + 'Texto'">Texto *</span>
      <p-editor
        [attr.aria-labelledby]="id + 'Texto'"
        placeholder="Escreva aqui…"
        [ngModel]="conteudo"
        (ngModelChange)="conteudoChange.emit($event ?? '')"
        [style]="{ height: tela.celular() ? '40dvh' : '18rem' }"
      >
        <ng-template #header>
          <span class="ql-formats">
            <button type="button" class="ql-bold" aria-label="Negrito"></button>
            <button type="button" class="ql-italic" aria-label="Itálico"></button>
            <button type="button" class="ql-strike" aria-label="Tachado"></button>
            <button type="button" class="ql-header" value="2" aria-label="Título"></button>
            <button type="button" class="ql-list" value="bullet" aria-label="Lista com marcadores"></button>
            <button type="button" class="ql-list" value="ordered" aria-label="Lista numerada"></button>
            <button type="button" class="ql-blockquote" aria-label="Citação"></button>
          </span>
        </ng-template>
      </p-editor>
      @if (erroConteudo) {
        <small class="erro" role="alert">Escreva alguma coisa antes de salvar.</small>
      }
    </div>
  `,
  styles: [`
    :host { display: flex; flex-direction: column; gap: 14px; }
    .erro { font-size: 0.875rem; color: var(--app-perda); }
    :host ::ng-deep .p-editor-toolbar.ql-toolbar { padding: 2px; }
    :host ::ng-deep .p-editor-toolbar .ql-formats { display: flex; margin: 0; }
    :host ::ng-deep .p-editor-toolbar .ql-formats button { width: 44px; height: 44px; padding: 12px; }
    :host ::ng-deep .ql-editor { font-size: 16px; }
  `],
})
export class EditorTextoComponent {
  // Decorator: o Vitest compila em JIT e não liga input() pelo template
  @Input({ required: true }) id = '';
  @Input() titulo = '';
  @Input() conteudo = '';
  @Input() erroTitulo: string | null = null;
  @Input() erroConteudo = false;
  @Output() readonly tituloChange = new EventEmitter<string>();
  @Output() readonly conteudoChange = new EventEmitter<string>();

  protected readonly tela = inject(TelaCelular);
}
