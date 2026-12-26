import { ChangeDetectionStrategy, Component, OnInit, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { SelectButtonModule } from 'primeng/selectbutton';
import { ToggleSwitchModule } from 'primeng/toggleswitch';
import { firstValueFrom } from 'rxjs';

import { Cena, GrupoNpc } from '@core/models/cena.model';
import { Ficha } from '@core/models/ficha.model';
import { CenaApiService } from '@core/services/api/cena-api.service';
import { AjudaComponent } from '@shared/ajuda/ajuda.component';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { GAVETA } from '@shared/gaveta/gaveta';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';
import { erroDaCena } from './erro-da-cena';
import { GrupoNpcDialogComponent } from './grupo-npc-dialog.component';
import { ListaNpcsComponent } from './lista-npcs.component';

export type AbaDaCena = 'NPCS' | 'GRUPOS';
/** Acima disso o servidor recusa */
const LOTE = 200;

/** Gaveta: quem está em cena e os grupos de NPC. Só existe aberta. */
@Component({
  selector: 'app-escolher-npcs',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    VOLTAR_FECHA, GAVETA, FormsModule, ButtonModule, MessageModule, SelectButtonModule, ToggleSwitchModule,
    AjudaComponent, ListaNpcsComponent, GrupoNpcDialogComponent,
  ],
  template: `
    <p-drawer [position]="tela.celular() ? 'bottom' : 'right'" appendTo="body" ariaCloseLabel="Fechar"
      header="NPCs em cena" [visible]="true" (visibleChange)="$event || fechar.emit()"
      [style]="tela.celular() ? { height: '90dvh' } : { width: '448px' }">
      <div class="flex flex-column gap-3">
        <p-selectbutton [fluid]="true" [options]="abas" optionLabel="rotulo" optionValue="valor" [allowEmpty]="false"
          [ngModel]="aba()" (ngModelChange)="aba.set($event)" />
        @if (erro()) {
          <p-message severity="error">{{ erro() }}</p-message>
        }
        @if (aba() === 'NPCS') {
          <app-lista-npcs prefixo="cena-npc-" [npcs]="npcs()" [marcados]="marcados()"
            (marcadosChange)="marcados.set($event)" />
        } @else {
          <div class="flex align-items-center gap-2">
            <p-button label="Novo grupo" icon="pi pi-plus" severity="secondary" [outlined]="true"
              [style]="{ 'min-height': '44px' }" (onClick)="editando.set('novo')" />
            <app-ajuda chave="npc.grupos" />
          </div>
          <ul class="list-none p-0 m-0">
            @for (g of cena().grupos; track g.id) {
              <li class="flex flex-wrap align-items-center gap-2 py-2 border-bottom-1 surface-border">
                <span class="flex-shrink-0" [style.background-color]="g.cor" aria-hidden="true"
                  style="width: 12px; height: 12px; border: 1px solid var(--p-text-color)"></span>
                <span class="flex-1 min-w-0" style="overflow-wrap: anywhere">
                  <span class="block font-semibold">{{ g.nome }}</span>
                  <span class="block text-sm text-color-secondary">{{ g.fichaIds.length === 1 ? '1 NPC' : g.fichaIds.length + ' NPCs' }}</span>
                </span>
                <label class="flex align-items-center gap-2" [for]="'cena-grupo-' + g.id" style="min-height: 44px">
                  <span class="text-sm">Em cena</span>
                  <p-toggleswitch [inputId]="'cena-grupo-' + g.id" [ariaLabel]="g.nome + ' em cena'"
                    [disabled]="pendente()[g.id] !== undefined" [ngModel]="pendente()[g.id] ?? g.emCena"
                    (ngModelChange)="porGrupo(g, $event)" />
                </label>
                <p-button label="Editar" severity="secondary" [text]="true" [ariaLabel]="'Editar ' + g.nome"
                  [style]="{ 'min-height': '44px' }" (onClick)="editando.set(g)" />
              </li>
            } @empty {
              <li class="py-2 text-color-secondary">Nenhum grupo ainda. Junte NPCs para pôr em cena num toque.</li>
            }
          </ul>
        }
      </div>
      <ng-template #footer>
        @if (aba() === 'NPCS') {
          <div class="flex justify-content-end gap-2">
            <p-button label="Cancelar" severity="secondary" [text]="true" [disabled]="salvando()" (onClick)="fechar.emit()" />
            <p-button [label]="'Salvar (' + marcados().size + ' em cena)'" [loading]="salvando()" (onClick)="salvar()" />
          </div>
        }
      </ng-template>
    </p-drawer>

    @if (editando(); as alvo) {
      <app-grupo-npc-dialog [jogoId]="jogoId()" [npcs]="npcs()" [grupo]="alvo === 'novo' ? null : alvo"
        [coresEmUso]="cores()" (mudou)="mudou.emit($event)" (fechar)="editando.set(null)" />
    }
  `,
})
export class EscolherNpcsComponent implements OnInit {
  jogoId = input.required<number>();
  npcs = input.required<Ficha[]>();
  cena = input.required<Cena>();
  abaInicial = input<AbaDaCena>('NPCS');
  mudou = output<Cena>();
  fechar = output<void>();

  private readonly api = inject(CenaApiService);
  protected readonly tela = inject(TelaCelular);

  protected readonly abas = [{ rotulo: 'NPCs', valor: 'NPCS' }, { rotulo: 'Grupos', valor: 'GRUPOS' }];
  readonly aba = signal<AbaDaCena>('NPCS');
  readonly marcados = signal<ReadonlySet<number>>(new Set());
  readonly salvando = signal(false);
  readonly erro = signal('');
  /** O interruptor enquanto o servidor não responde */
  readonly pendente = signal<Partial<Record<number, boolean>>>({});
  readonly editando = signal<GrupoNpc | 'novo' | null>(null);

  protected cores(): string[] {
    return this.cena().grupos.map((g) => g.cor);
  }

  ngOnInit(): void {
    this.aba.set(this.abaInicial());
    this.marcados.set(new Set(this.cena().npcs.map((n) => n.fichaId)));
  }

  /** Só a diferença: primeiro quem entra, depois quem sai */
  async salvar(): Promise<void> {
    if (this.salvando()) return;
    const antes = new Set(this.cena().npcs.map((n) => n.fichaId));
    const marcados = this.marcados();
    const listados = this.npcs().map((n) => n.id);
    const lotes: [number[], boolean][] = [];
    const juntar = (ids: number[], emCena: boolean) => {
      for (let i = 0; i < ids.length; i += LOTE) lotes.push([ids.slice(i, i + LOTE), emCena]);
    };
    juntar(listados.filter((id) => marcados.has(id) && !antes.has(id)), true);
    juntar(listados.filter((id) => !marcados.has(id) && antes.has(id)), false);

    this.salvando.set(true);
    this.erro.set('');
    try {
      for (const [ids, emCena] of lotes) {
        this.mudou.emit(await firstValueFrom(this.api.porNpcs(this.jogoId(), ids, emCena)));
      }
      this.fechar.emit();
    } catch (falha) {
      this.erro.set(erroDaCena(falha));
    } finally {
      this.salvando.set(false);
    }
  }

  porGrupo(grupo: GrupoNpc, emCena: boolean): void {
    this.erro.set('');
    this.pendente.update((p) => ({ ...p, [grupo.id]: emCena }));
    const soltar = () => this.pendente.update(({ [grupo.id]: _, ...resto }) => resto);
    this.api.porGrupo(this.jogoId(), grupo.id, emCena).subscribe({
      next: (cena) => {
        this.mudou.emit(cena);
        // Quem entrou ou saiu pelo grupo vale também nas marcas
        const agora = new Set(cena.npcs.map((n) => n.fichaId));
        this.marcados.set(agora);
        soltar();
      },
      error: (falha) => {
        this.erro.set(erroDaCena(falha));
        soltar();
      },
    });
  }
}
