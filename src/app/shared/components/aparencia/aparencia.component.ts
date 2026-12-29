import { ChangeDetectionStrategy, Component, EventEmitter, inject, linkedSignal, Output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { DrawerModule } from 'primeng/drawer';
import { RadioButtonModule } from 'primeng/radiobutton';
import { SelectButtonModule } from 'primeng/selectbutton';

import { PreferenciasDaContaService } from '@core/services/preferencias-da-conta.service';
import { Aparencia, ThemeService } from '@services/theme.service';
import { TEMAS, TemaId } from '../../../theme/temas';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';

/** Claro, escuro ou igual ao aparelho, e o tema. Vale na hora. Gaveta embaixo no celular. */
@Component({
  selector: 'app-aparencia',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [VOLTAR_FECHA, FormsModule, ButtonModule, DrawerModule, RadioButtonModule, SelectButtonModule],
  styles: [`
    .opcoes { --p-togglebutton-content-padding: 0.5rem; }
    :host ::ng-deep .opcoes .p-togglebutton { min-height: 44px; flex: 1; }
    .tema { min-height: 56px; }
    :host ::ng-deep .p-button { min-height: 44px; }
  `],
  template: `
    <p-drawer
      [visible]="true"
      (visibleChange)="$event || fechar.emit()"
      [position]="celular ? 'bottom' : 'right'"
      header="Aparência"
      [style]="celular ? { height: 'auto', maxHeight: '88vh' } : { width: 'min(28rem, 100vw)' }"
    >
      <div class="flex flex-column gap-3">
        @if (conta.diferencas().tema || conta.diferencas().aparencia) {
          <div class="flex flex-wrap align-items-center justify-content-between gap-2">
            <span class="text-sm">Este aparelho está diferente da sua conta.</span>
            <p-button label="Usar a da conta" severity="secondary" [outlined]="true" (onClick)="usarDaConta()" />
          </div>
        }
        <p-selectbutton
          class="opcoes"
          [fluid]="true"
          [options]="aparencias"
          optionLabel="nome"
          optionValue="valor"
          [allowEmpty]="false"
          aria-label="Claro ou escuro"
          [ngModel]="tema.aparencia()"
          (ngModelChange)="tema.escolherAparencia($event)"
        />

        <fieldset class="border-none p-0 m-0 flex flex-column gap-1">
          <legend class="font-semibold mb-2 p-0">Tema</legend>
          @for (opcao of temas; track opcao.id) {
            <label class="tema flex align-items-center gap-3 cursor-pointer" [for]="'tema-' + opcao.id">
              <svg width="48" height="48" viewBox="-4 -4 72 72" aria-hidden="true">
                <rect x="-4" y="-4" width="72" height="72" rx="8" [attr.fill]="opcao.amostra.fundo" />
                <path [attr.d]="opcao.amostra.forma" [attr.fill]="opcao.amostra.traco" />
              </svg>
              <span class="flex-1">{{ opcao.nome }}</span>
              <p-radiobutton
                name="tema"
                [inputId]="'tema-' + opcao.id"
                [value]="opcao.id"
                [ngModel]="marcado()"
                (onClick)="escolher(opcao.id)"
              />
            </label>
          }
        </fieldset>
      </div>
    </p-drawer>
  `,
})
export class AparenciaComponent {
  @Output() fechar = new EventEmitter<void>();

  protected readonly tema = inject(ThemeService);
  protected readonly conta = inject(PreferenciasDaContaService);
  private readonly avisos = inject(MessageService);
  protected readonly temas = TEMAS;
  /** A marca segue o toque; se o tema não vier, volta para o que está na tela. */
  protected readonly marcado = linkedSignal(() => this.tema.temaId());
  protected readonly celular = window.matchMedia?.('(max-width: 767px)').matches ?? false;
  protected readonly aparencias: { nome: string; valor: Aparencia }[] = [
    { nome: 'Claro', valor: 'claro' },
    { nome: 'Escuro', valor: 'escuro' },
    { nome: 'Aparelho', valor: 'aparelho' },
  ];

  protected usarDaConta(): void {
    this.conta.usarDaConta(['tema', 'aparencia']);
  }

  protected async escolher(id: TemaId): Promise<void> {
    this.marcado.set(id);
    const baixou = await this.tema.escolherTema(id);
    if (!baixou) {
      this.avisos.add({ severity: 'error', summary: 'Aparência', detail: 'Não deu para baixar o tema. Recarregue a página.' });
    }
    this.marcado.set(this.tema.temaId());
  }
}
