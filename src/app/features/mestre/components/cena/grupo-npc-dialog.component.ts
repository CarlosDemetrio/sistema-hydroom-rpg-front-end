import { ChangeDetectionStrategy, Component, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ConfirmationService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { ColorPickerModule } from 'primeng/colorpicker';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { Observable } from 'rxjs';

import { Cena, GrupoNpc } from '@core/models/cena.model';
import { Ficha } from '@core/models/ficha.model';
import { CenaApiService } from '@core/services/api/cena-api.service';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';
import { erroDaCena } from './erro-da-cena';
import { ListaNpcsComponent } from './lista-npcs.component';

export const CORES_DE_GRUPO = ['#D32F2F', '#1976D2', '#388E3C', '#F9A825', '#7B1FA2', '#EF6C00'];

/** Criar, editar ou apagar um grupo de NPC. Só existe aberto. */
@Component({
  selector: 'app-grupo-npc-dialog',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [ConfirmationService],
  imports: [
    VOLTAR_FECHA, FormsModule, ButtonModule, ColorPickerModule, ConfirmDialogModule, DialogModule,
    InputTextModule, MessageModule, ListaNpcsComponent,
  ],
  template: `
    <p-dialog [header]="grupo() ? 'Editar grupo' : 'Novo grupo'" [visible]="true" (visibleChange)="$event || fechar.emit()"
      [modal]="true" [draggable]="false" [resizable]="false" [closable]="!salvando()" [closeOnEscape]="!salvando()"
      [style]="{ width: '38rem', maxWidth: '95vw' }" appendTo="body">
      <form class="flex flex-column gap-3" (submit)="$event.preventDefault(); salvar()">
        <div class="flex flex-column gap-2">
          <label for="grupo-nome" class="font-semibold">Nome *</label>
          <input pInputText id="grupo-nome" class="w-full" maxlength="50" autocomplete="off"
            [value]="nome()" (input)="nome.set($any($event.target).value)" />
        </div>
        <div class="flex flex-column gap-2">
          <label for="grupo-cor" class="font-semibold">Cor *</label>
          <div class="flex align-items-center gap-2">
            <p-colorpicker [ngModel]="cor()" (ngModelChange)="cor.set($event.toUpperCase())"
              [ngModelOptions]="{ standalone: true }" appendTo="body" ariaLabel="Escolher a cor" />
            <input pInputText id="grupo-cor" class="flex-1 min-w-0" maxlength="7" autocomplete="off"
              [value]="cor()" (input)="cor.set($any($event.target).value)" />
          </div>
          @if (!corValida()) {
            <small role="alert" style="color: var(--app-perda)">Use o formato #RRGGBB.</small>
          }
        </div>
        <div class="flex flex-column gap-2">
          <span class="font-semibold">NPCs ({{ marcados().size }})</span>
          <app-lista-npcs prefixo="grupo-npc-" [npcs]="npcs()" [marcados]="marcados()"
            (marcadosChange)="marcados.set($event)" />
        </div>
        @if (erro()) {
          <p-message severity="error">{{ erro() }}</p-message>
        }
        @if (!nome().trim()) {
          <small class="text-color-secondary">Dê um nome ao grupo.</small>
        }
      </form>
      <ng-template #footer>
        @if (grupo()) {
          <p-button class="mr-auto" label="Apagar grupo" severity="danger" [text]="true" [disabled]="salvando()"
            (onClick)="pedirApagar()" />
        }
        <p-button label="Cancelar" severity="secondary" [text]="true" [disabled]="salvando()" (onClick)="fechar.emit()" />
        <p-button label="Salvar" [loading]="salvando()" [disabled]="!nome().trim() || !corValida()" (onClick)="salvar()" />
      </ng-template>
    </p-dialog>
    <p-confirmdialog key="grupo-npc" [style]="{ width: 'min(28rem, 92vw)' }" />
  `,
})
export class GrupoNpcDialogComponent implements OnInit {
  jogoId = input.required<number>();
  npcs = input.required<Ficha[]>();
  /** Nulo: grupo novo */
  grupo = input<GrupoNpc | null>(null);
  coresEmUso = input<string[]>([]);
  mudou = output<Cena>();
  fechar = output<void>();

  private readonly api = inject(CenaApiService);
  private readonly confirmacao = inject(ConfirmationService);

  readonly nome = signal('');
  readonly cor = signal(CORES_DE_GRUPO[0]);
  readonly marcados = signal<ReadonlySet<number>>(new Set());
  readonly salvando = signal(false);
  readonly erro = signal('');
  protected readonly corValida = computed(() => /^#[0-9a-fA-F]{6}$/.test(this.cor()));

  ngOnInit(): void {
    const grupo = this.grupo();
    const emUso = new Set(this.coresEmUso().map((c) => c.toUpperCase()));
    this.nome.set(grupo?.nome ?? '');
    this.cor.set(grupo?.cor ?? CORES_DE_GRUPO.find((c) => !emUso.has(c)) ?? CORES_DE_GRUPO[0]);
    this.marcados.set(new Set(grupo?.fichaIds ?? []));
  }

  salvar(): void {
    if (!this.nome().trim() || !this.corValida()) return;
    const dto = { nome: this.nome().trim(), cor: this.cor(), fichaIds: [...this.marcados()] };
    const grupo = this.grupo();
    this.enviar(grupo ? this.api.editarGrupo(this.jogoId(), grupo.id, dto) : this.api.criarGrupo(this.jogoId(), dto));
  }

  protected pedirApagar(): void {
    const grupo = this.grupo()!;
    this.confirmacao.confirm({
      key: 'grupo-npc',
      header: 'Apagar grupo',
      message: `Apagar "${grupo.nome}"? Os NPCs continuam no jogo e em cena.`,
      acceptButtonProps: { label: 'Apagar grupo', severity: 'danger' },
      rejectButtonProps: { label: 'Cancelar', severity: 'secondary', outlined: true },
      accept: () => this.enviar(this.api.apagarGrupo(this.jogoId(), grupo.id)),
    });
  }

  private enviar(pedido: Observable<Cena>): void {
    if (this.salvando()) return;
    this.salvando.set(true);
    this.erro.set('');
    pedido.subscribe({
      next: (cena) => {
        this.mudou.emit(cena);
        this.fechar.emit();
      },
      error: (falha) => {
        this.salvando.set(false);
        this.erro.set(erroDaCena(falha));
      },
    });
  }
}
