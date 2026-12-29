import { ChangeDetectionStrategy, Component, OnInit, inject, input, output, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { ButtonDirective, ButtonLabel } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { SkeletonModule } from 'primeng/skeleton';
import { DestinosDeItem, FichaItemResponse } from '@core/models/ficha-item.model';
import { FichaItemService } from '@core/services/api/ficha-item.service';
import { AjudaComponent } from '@shared/ajuda/ajuda.component';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';

const TIPOS = { PERSONAGEM: 'personagem', COMPANHEIRO: 'companheiro', NPC: 'NPC' };

/** Escolhe a ficha e quanto passar; o servidor diz para quem pode. */
@Component({
  selector: 'app-passar-item-dialog',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    VOLTAR_FECHA, FormsModule, ButtonDirective, ButtonLabel, DialogModule, InputNumberModule, MessageModule,
    SelectModule, SkeletonModule, AjudaComponent,
  ],
  styles: `
    button[pButton] {
      min-height: 44px;
    }
  `,
  template: `
    <p-dialog [header]="'Passar ' + item().nome" [visible]="true" (visibleChange)="fechou.emit()" [modal]="true"
      [style]="{ width: '28rem', maxWidth: '95vw' }">
      <div class="flex flex-column gap-3">
        @if (erro()) {
          <p-message severity="error">{{ erro() }}</p-message>
        }
        @if (dados(); as d) {
          @if (!d.podePassar) {
            <p class="m-0">Neste jogo só o Mestre passa itens.</p>
          } @else if (d.destinos.length === 0) {
            <p class="m-0">Não há outra ficha para receber.</p>
          } @else {
            <div class="flex flex-column gap-1">
              <span class="flex align-items-center gap-1">
                <span id="destino-rotulo" class="font-semibold">Para quem</span>
                <app-ajuda chave="mochila.passar" />
              </span>
              <p-select [options]="opcoes()" optionLabel="rotulo" optionValue="id" [filter]="true" filterBy="rotulo"
                filterPlaceholder="Buscar" emptyFilterMessage="Ninguém com esse nome" placeholder="Escolha"
                ariaLabelledBy="destino-rotulo" appendTo="body" class="w-full"
                [ngModel]="destino()" (ngModelChange)="destino.set($event)" />
            </div>
            @if (item().quantidade > 1) {
              <div class="flex flex-column gap-1">
                <label for="passar-quantidade" class="font-semibold">Quantidade (de {{ item().quantidade }})</label>
                <div class="flex flex-wrap align-items-center gap-2">
                <p-inputnumber inputId="passar-quantidade" [min]="1" [max]="item().quantidade" [useGrouping]="false"
                  [showButtons]="true" buttonLayout="horizontal" incrementButtonIcon="pi pi-plus"
                  decrementButtonIcon="pi pi-minus" inputmode="numeric" [inputStyle]="{ width: '5rem' }"
                  [ngModel]="quantidade()" (ngModelChange)="quantidade.set($event)" />
                  <button pButton type="button" severity="secondary" [outlined]="true"
                    (click)="quantidade.set(item().quantidade)">
                    <span pButtonLabel>Tudo</span>
                  </button>
                </div>
              </div>
            }
          }
        } @else if (!erro()) {
          <p-skeleton height="3rem" />
        }
      </div>
      <ng-template #footer>
        <button pButton type="button" severity="secondary" [text]="true" (click)="fechou.emit()">
          <span pButtonLabel>Cancelar</span>
        </button>
        @if (dados()?.destinos?.length) {
          <button pButton type="button" [disabled]="!destino() || !quantidade() || enviando()" (click)="passar()">
            <span pButtonLabel>Passar</span>
          </button>
        }
      </ng-template>
    </p-dialog>
  `,
})
export class PassarItemDialogComponent implements OnInit {
  fichaId = input.required<number>();
  item = input.required<FichaItemResponse>();
  fechou = output<void>();
  /** A mensagem do que foi feito */
  passou = output<string>();

  private readonly service = inject(FichaItemService);

  protected readonly dados = signal<DestinosDeItem | null>(null);
  protected readonly opcoes = signal<{ id: number; rotulo: string }[]>([]);
  protected readonly destino = signal<number | null>(null);
  protected readonly quantidade = signal<number | null>(1);
  protected readonly enviando = signal(false);
  protected readonly erro = signal<string | null>(null);

  ngOnInit(): void {
    this.service.destinos(this.fichaId()).subscribe({
      next: (d) => {
        this.opcoes.set(d.destinos.map((x) => ({ id: x.id, rotulo: `${x.nome} (${TIPOS[x.tipo]})` })));
        this.dados.set(d);
      },
      error: () => this.erro.set('Não foi possível carregar as fichas. Confira a conexão.'),
    });
  }

  protected passar(): void {
    const destino = this.destino();
    const quantidade = Math.min(this.quantidade() ?? 0, this.item().quantidade);
    if (!destino || quantidade < 1 || this.enviando()) return;
    this.enviando.set(true);
    this.erro.set(null);
    const nome = this.dados()!.destinos.find((d) => d.id === destino)!.nome;
    this.service.transferir(this.fichaId(), this.item().id, destino, quantidade).subscribe({
      next: () => this.passou.emit(`${quantidade} ${this.item().nome} para ${nome}.`),
      error: (e: HttpErrorResponse) => {
        this.enviando.set(false);
        this.erro.set(e.status >= 400 && e.status < 500 && e.error?.message
          ? e.error.message
          : 'A resposta não chegou. Confira a mochila antes de repetir.');
      },
    });
  }
}
