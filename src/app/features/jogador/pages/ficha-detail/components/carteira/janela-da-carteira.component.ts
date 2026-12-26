import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';
import { Dialog, DialogModule } from 'primeng/dialog';
import { DrawerModule } from 'primeng/drawer';

import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';

/** Gaveta embaixo no celular, diálogo no computador. Só existe aberta. */
@Component({
  selector: 'app-janela-da-carteira',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [VOLTAR_FECHA, NgTemplateOutlet, DialogModule, DrawerModule],
  template: `
    <ng-template #corpo><ng-content /></ng-template>
    <ng-template #acoes><ng-content select="[rodape]" /></ng-template>

    @if (tela.celular()) {
      <p-drawer
        position="bottom"
        appendTo="body"
        ariaCloseLabel="Fechar"
        [header]="titulo()"
        [visible]="true"
        [closable]="!travada()"
        [dismissible]="!travada()"
        [closeOnEscape]="!travada()"
        [style]="{ height: 'auto', maxHeight: '85dvh' }"
        (visibleChange)="$event || pedirParaFechar()"
      >
        <ng-container *ngTemplateOutlet="corpo" />
        <ng-template #footer><ng-container *ngTemplateOutlet="acoes" /></ng-template>
      </p-drawer>
    } @else {
      <p-dialog
        #janela
        appendTo="body"
        [header]="titulo()"
        [visible]="true"
        [modal]="true"
        [draggable]="false"
        [resizable]="false"
        [closable]="!travada()"
        [closeOnEscape]="!travada()"
        [style]="{ width: '30rem' }"
        (visibleChange)="$event || aoFecharJanela(janela)"
      >
        <ng-container *ngTemplateOutlet="corpo" />
        <ng-template #footer><ng-container *ngTemplateOutlet="acoes" /></ng-template>
      </p-dialog>
    }
  `,
})
export class JanelaDaCarteiraComponent {
  titulo = input.required<string>();
  /** Durante o envio não fecha */
  travada = input(false);
  fechar = output<void>();

  protected readonly tela = inject(TelaCelular);

  /** O p-dialog liga o Esc só ao abrir, não relê o closeOnEscape e fecha por conta própria: desfaz */
  protected aoFecharJanela(janela: Dialog): void {
    if (this.travada()) janela.visible = true;
    else this.fechar.emit();
  }

  protected pedirParaFechar(): void {
    if (!this.travada()) this.fechar.emit();
  }
}
