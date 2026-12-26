import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, input, OnInit, output, signal } from '@angular/core';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { MessageModule } from 'primeng/message';
import { SkeletonModule } from 'primeng/skeleton';

import { AtoDeRenascimento, RenascimentoPrevia } from '@core/models/ficha.model';
import { FichasApiService } from '@core/services/api/fichas-api.service';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';

@Component({
  selector: 'app-desfazer-renascimento-dialog',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [VOLTAR_FECHA, ButtonModule, DialogModule, MessageModule, SkeletonModule],
  template: `
    <p-dialog [header]="titulo()" [visible]="true" (visibleChange)="!$event && !gravando() && fechado.emit()"
      [modal]="true" [draggable]="false" [resizable]="false" [closable]="!gravando()" [closeOnEscape]="false"
      [position]="tela.celular() ? 'bottom' : 'center'" [style]="{ width: 'min(30rem, 100vw)' }">
      @if (previa(); as p) {
        <div class="flex flex-column gap-3">
          <p class="m-0 text-xl font-semibold">Nível {{ p.antes.nivel }} → {{ p.depois.nivel }}</p>
          <p class="m-0">O XP ganho depois continua somado.</p>
          <p class="m-0">Os atributos voltam a ser como antes {{ ato().tipo === 'ASCENSAO' ? 'da ascensão' : 'do renascimento' }}.</p>
          @for (aviso of p.avisos; track aviso) {
            <p-message severity="warn" icon="pi pi-exclamation-triangle">{{ aviso }}</p-message>
          }
        </div>
      } @else if (!erro()) {
        <p-skeleton height="8rem" />
      }
      @if (erro(); as mensagem) {
        <div role="alert" class="flex flex-column align-items-start gap-2 mt-3">
          <p-message severity="error" icon="pi pi-exclamation-circle">{{ mensagem }}</p-message>
          <p-button label="Tentar novamente" severity="secondary" [outlined]="true" (onClick)="simular()" />
        </div>
      }
      <ng-template #footer>
        <p-button label="Cancelar" severity="secondary" [text]="true" [disabled]="gravando()" (onClick)="fechado.emit()" />
        <p-button [label]="titulo()" [loading]="gravando()" [disabled]="!previa() || gravando()" (onClick)="confirmar()" />
      </ng-template>
    </p-dialog>
  `,
  styles: `:host ::ng-deep .p-button { min-height: 44px; }`,
})
export class DesfazerRenascimentoDialogComponent implements OnInit {
  readonly fichaId = input.required<number>();
  readonly ato = input.required<AtoDeRenascimento>();

  readonly fechado = output<void>();
  readonly feito = output<void>();

  private readonly api = inject(FichasApiService);
  protected readonly tela = inject(TelaCelular);

  protected readonly previa = signal<RenascimentoPrevia | null>(null);
  protected readonly gravando = signal(false);
  protected readonly erro = signal<string | null>(null);

  protected titulo(): string {
    return this.ato().tipo === 'ASCENSAO' ? 'Desfazer ascensão' : 'Desfazer renascimento';
  }

  ngOnInit(): void {
    this.simular();
  }

  protected simular(): void {
    this.erro.set(null);
    this.api.desfazerRenascimento(this.fichaId(), this.ato().id, true).subscribe({
      next: (previa) => this.previa.set(previa),
      error: (falha: HttpErrorResponse) => this.falhar(falha),
    });
  }

  protected confirmar(): void {
    if (!this.previa() || this.gravando()) return;
    this.gravando.set(true);
    this.erro.set(null);
    this.api.desfazerRenascimento(this.fichaId(), this.ato().id, false).subscribe({
      next: () => this.feito.emit(),
      error: (falha: HttpErrorResponse) => {
        this.gravando.set(false);
        if (falha.status === 0) this.erro.set('Sem resposta. Confira a ficha antes de tentar de novo.');
        else this.falhar(falha);
      },
    });
  }

  private falhar(falha: HttpErrorResponse): void {
    this.erro.set(falha.status === 0
      ? 'Sem conexão. Tente de novo.'
      : falha.error?.message ?? 'Não foi possível desfazer. Tente de novo.');
  }
}
