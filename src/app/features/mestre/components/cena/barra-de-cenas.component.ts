import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ConfirmationService, MenuItem } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { MenuModule } from 'primeng/menu';
import { SelectModule } from 'primeng/select';

import { CenaDoJogo, Cenas } from '@core/models/cena.model';
import { CenaApiService } from '@core/services/api/cena-api.service';
import { ToastService } from '@services/toast.service';
import { AjudaComponent } from '@shared/ajuda/ajuda.component';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';
import { erroDaCena } from './erro-da-cena';

/**
 * Cenas do painel: escolher qual ver, criar, renomear, apagar e mover os marcados.
 * Com menos de duas cenas sobra só "Nova cena" e o painel fica como sempre.
 */
@Component({
  selector: 'app-barra-de-cenas',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [VOLTAR_FECHA, AjudaComponent, FormsModule, ButtonModule, DialogModule, InputTextModule, MenuModule, SelectModule],
  template: `
    <div class="flex flex-wrap align-items-center justify-content-end gap-2 mb-2">
      @if (separadas()) {
        <div class="flex align-items-center gap-1 mr-auto w-full md:w-auto">
          <p-select class="flex-1 md:w-16rem" [options]="opcoes()" optionLabel="nome" optionValue="id" ariaLabel="Cena"
            appendTo="body" [ngModel]="ativa()?.id ?? 0" (ngModelChange)="escolher.emit($event || null)" />
          <app-ajuda chave="painel.cenas" />
          @if (ativa()) {
            <p-button icon="pi pi-ellipsis-v" severity="secondary" [text]="true" ariaLabel="Ações da cena"
              [style]="{ 'min-width': '44px', 'min-height': '44px' }" (onClick)="abrirAcoes($event, menu)" />
          }
        </div>
        @if (marcados().length) {
          <p-button [label]="'Mover (' + marcados().length + ')'" icon="pi pi-arrow-right-arrow-left"
            severity="secondary" [outlined]="true" [style]="{ 'min-height': '44px' }"
            (onClick)="abrirMover($event, menu)" />
        }
      }
      <p-button label="Nova cena" icon="pi pi-plus" severity="secondary" [text]="true"
        [style]="{ 'min-height': '44px' }" (onClick)="abrirNome(null)" />
    </div>

    <p-menu #menu [popup]="true" appendTo="body" [model]="itens()" />

    <p-dialog [visible]="editando() !== undefined" (visibleChange)="$event || fechar()"
      [header]="editando() ? 'Renomear cena' : 'Nova cena'" [modal]="true" [draggable]="false" [resizable]="false"
      [style]="{ width: '30rem' }">
      <form class="flex flex-column gap-2" (submit)="$event.preventDefault(); salvar()">
        <label for="cena-nome" class="font-semibold">Nome *</label>
        <input id="cena-nome" name="nome" pInputText class="w-full" maxlength="50" autocomplete="off"
          [ngModel]="nome()" (ngModelChange)="nome.set($event)" />
        @if (falha()) {
          <small role="alert" style="color: var(--app-perda, var(--p-red-500))">{{ falha() }}</small>
        }
      </form>
      <ng-template #footer>
        <p-button label="Cancelar" severity="secondary" [text]="true" (onClick)="fechar()" />
        <p-button [label]="editando() ? 'Salvar nome' : 'Criar cena'" [loading]="salvando()" (onClick)="salvar()" />
      </ng-template>
    </p-dialog>
  `,
})
export class BarraDeCenasComponent {
  private readonly api = inject(CenaApiService);
  private readonly confirmacao = inject(ConfirmationService);
  private readonly toast = inject(ToastService);

  readonly jogoId = input.required<number>();
  readonly cenas = input.required<CenaDoJogo[]>();
  readonly ativa = input<CenaDoJogo | null>(null);
  readonly marcados = input<number[]>([]);
  /** Nulo: "Todos" */
  readonly escolher = output<number | null>();
  readonly mudou = output<Cenas>();
  readonly mover = output<{ fichaIds: number[]; cenaId: number | null }>();

  protected readonly separadas = computed(() => this.cenas().length > 1);
  protected readonly opcoes = computed(() => [{ id: 0, nome: 'Todos' }, ...this.cenas()]);
  protected readonly itens = signal<MenuItem[]>([]);
  /** Indefinido: diálogo fechado. Nulo: cena nova */
  protected readonly editando = signal<CenaDoJogo | null | undefined>(undefined);
  protected readonly nome = signal('');
  protected readonly falha = signal('');
  protected readonly salvando = signal(false);

  protected abrirNome(cena: CenaDoJogo | null): void {
    this.nome.set(cena?.nome ?? '');
    this.falha.set('');
    this.editando.set(cena);
  }

  protected fechar(): void {
    this.editando.set(undefined);
  }

  protected salvar(): void {
    const nome = this.nome().trim();
    const cena = this.editando();
    if (cena === undefined || this.salvando()) return;
    if (!nome) {
      this.falha.set('Diga o nome da cena.');
      return;
    }
    this.salvando.set(true);
    const pedido = cena
      ? this.api.renomearCena(this.jogoId(), cena.id, nome)
      : this.api.criarCena(this.jogoId(), nome);
    pedido.subscribe({
      next: (cenas) => {
        this.salvando.set(false);
        this.fechar();
        this.mudou.emit(cenas);
      },
      error: (erro) => {
        this.salvando.set(false);
        this.falha.set(erroDaCena(erro));
      },
    });
  }

  protected abrirAcoes(evento: Event, menu: { toggle: (e: Event) => void }): void {
    const cena = this.ativa()!;
    this.itens.set([
      { label: 'Renomear', icon: 'pi pi-pencil', command: () => this.abrirNome(cena) },
      { separator: true },
      { label: 'Apagar cena', icon: 'pi pi-trash', command: () => this.apagar(cena) },
    ]);
    menu.toggle(evento);
  }

  protected abrirMover(evento: Event, menu: { toggle: (e: Event) => void }): void {
    const fichaIds = this.marcados();
    const para = (cenaId: number | null) => this.mover.emit({ fichaIds, cenaId });
    this.itens.set([
      ...this.cenas().map((c) => ({ label: `Mover para ${c.nome}`, icon: 'pi pi-arrow-right', command: () => para(c.id) })),
      { label: 'Tirar de cena', icon: 'pi pi-eye-slash', command: () => para(null) },
    ]);
    menu.toggle(evento);
  }

  private apagar(cena: CenaDoJogo): void {
    this.confirmacao.confirm({
      header: 'Apagar cena',
      message: `Apagar a cena “${cena.nome}”? Quem está nela fica sem cena. Nenhuma ficha é apagada.`,
      acceptLabel: 'Apagar cena',
      rejectLabel: 'Cancelar',
      acceptButtonStyleClass: 'p-button-danger',
      rejectButtonStyleClass: 'p-button-secondary p-button-outlined',
      accept: () => this.api.apagarCena(this.jogoId(), cena.id).subscribe({
        next: (cenas) => this.mudou.emit(cenas),
        error: (erro) => this.toast.error(erroDaCena(erro)),
      }),
    });
  }
}
