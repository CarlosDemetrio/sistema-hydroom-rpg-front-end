import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { InputNumberModule } from 'primeng/inputnumber';
import { MultiSelectModule } from 'primeng/multiselect';
import { SelectModule } from 'primeng/select';
import { SkeletonModule } from 'primeng/skeleton';
import { ToggleSwitchModule } from 'primeng/toggleswitch';
import { forkJoin } from 'rxjs';

import { CampoConfigConflito, ConfigConflito, RegrasDaLuta } from '@core/models/conflito.model';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { ConflitoApiService } from '@core/services/api/conflito-api.service';
import { CurrentGameService } from '@core/services/current-game.service';
import { ToastService } from '@services/toast.service';
import { AjudaComponent } from '@shared/ajuda/ajuda.component';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';

/** O mesmo que o servidor usa enquanto o Mestre não mexer */
export const PADRAO_DA_LUTA: ConfigConflito = {
  iniciativa: 'INI', ataqueFisico: 'BBA', ataqueMagico: 'BBM', defesas: ['BLO', 'REF'], reducaoFisica: 'VIG',
  reducaoMagica: 'SAB', superSucesso: true, erroFatal: true, rodadas: 100, preparoMagia: 1, dadoMagia: 10,
  limiteDiferenca: 10,
};

/** "Não usar" nas listas: o select do PrimeNG não distingue nulo de sem escolha */
const NAO_USAR = '';
const APAGADO = 'Este bônus foi apagado. Escolha outro.';

interface Opcao { sigla: string; nome: string }

type CampoUnico = 'iniciativa' | 'ataqueFisico' | 'ataqueMagico' | 'reducaoFisica' | 'reducaoMagica';

const CAMPOS: { chave: CampoUnico; nome: string; opcional: boolean; comAtributo: boolean }[] = [
  { chave: 'iniciativa', nome: 'Iniciativa', opcional: false, comAtributo: false },
  { chave: 'ataqueFisico', nome: 'Ataque físico', opcional: false, comAtributo: false },
  { chave: 'ataqueMagico', nome: 'Ataque mágico', opcional: true, comAtributo: false },
  { chave: 'reducaoFisica', nome: 'Redução no físico', opcional: true, comAtributo: true },
  { chave: 'reducaoMagica', nome: 'Redução no mágico', opcional: true, comAtributo: true },
];

/** "Ajustar as regras da luta", dentro de "Regras do jogo". Já vem preenchido. */
@Component({
  selector: 'app-regras-conflito',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [VOLTAR_FECHA, FormsModule, ButtonModule, InputNumberModule, MultiSelectModule, SelectModule,
    SkeletonModule, ToggleSwitchModule, AjudaComponent],
  template: `
    <div class="py-2">
      <div class="flex align-items-center gap-1">
        <p-button severity="secondary" [text]="true" [icon]="aberto() ? 'pi pi-chevron-up' : 'pi pi-chevron-down'"
          label="Ajustar as regras da luta" [attr.aria-expanded]="aberto()" (onClick)="aberto.set(!aberto())" />
        <app-ajuda chave="conflito.regras" />
      </div>

      @if (aberto()) {
        @if (rascunho(); as c) {
          <div class="flex flex-column gap-3 pt-2">
            @for (campo of campos; track campo.chave) {
              <div class="flex flex-column gap-2">
                <span [id]="'luta-' + campo.chave" class="font-semibold">{{ campo.nome }}</span>
                <p-select class="w-full" [options]="opcoes()[campo.chave]" optionLabel="nome" optionValue="sigla"
                  [ariaLabelledBy]="'luta-' + campo.chave" appendTo="body" placeholder="Escolha"
                  [ngModel]="c[campo.chave] ?? naoUsar" (ngModelChange)="escolher(campo.chave, $event)" />
                @if (falta(campo.chave)) {
                  <small class="p-error" role="alert">{{ apagado }}</small>
                }
              </div>
            }
            <div class="flex flex-column gap-2">
              <span id="luta-defesas" class="font-semibold">Defesa</span>
              <p-multiselect class="w-full" [options]="bonus()" optionLabel="nome" optionValue="sigla"
                ariaLabelledBy="luta-defesas" appendTo="body" placeholder="Escolha" display="chip" [selectionLimit]="5"
                [showHeader]="false" [ngModel]="c.defesas" (ngModelChange)="mudar({ defesas: $event })" />
              <small class="text-color-secondary">Vale a maior.</small>
              @if (falta('defesas')) {
                <small class="p-error" role="alert">{{ apagado }}</small>
              }
            </div>
            @for (o of interruptores; track o.campo) {
              <div class="flex align-items-center gap-3" style="min-height: 44px">
                <label [for]="'luta-' + o.campo" class="flex-1 cursor-pointer">{{ o.nome }}</label>
                <p-toggleswitch [inputId]="'luta-' + o.campo" [ngModel]="c[o.campo]"
                  (ngModelChange)="mudar(o.campo === 'superSucesso' ? { superSucesso: $event } : { erroFatal: $event })" />
              </div>
            }
            @if (c.limiteDiferenca !== undefined) {
              <div class="flex flex-column gap-2">
                <div class="flex align-items-center gap-3" style="min-height: 44px">
                  <label for="luta-limitar" class="flex-1 cursor-pointer">Limitar a diferença entre ataque e defesa</label>
                  <p-toggleswitch inputId="luta-limitar" [ngModel]="c.limiteDiferenca > 0" (ngModelChange)="limitar($event)" />
                </div>
                @if (c.limiteDiferenca > 0) {
                  <div class="flex align-items-center gap-2">
                    <label for="luta-limiteDiferenca" class="flex-1 min-w-0">Diferença máxima</label>
                    <p-inputnumber inputId="luta-limiteDiferenca" [showButtons]="true" buttonLayout="horizontal"
                      incrementButtonIcon="pi pi-plus" decrementButtonIcon="pi pi-minus" [min]="1" [max]="100"
                      [useGrouping]="false" inputmode="numeric" inputStyleClass="w-4rem text-center"
                      [ngModel]="c.limiteDiferenca" (onInput)="numero('limiteDiferenca', $event.value)"
                      (ngModelChange)="numero('limiteDiferenca', $event)" />
                  </div>
                  <small class="text-color-secondary">Passou disso, vale isso. O dado soma depois.</small>
                }
              </div>
            }
            @for (n of numeros; track n.campo) {
              <div class="flex align-items-center gap-2">
                <label [for]="'luta-' + n.campo" class="flex-1 min-w-0">{{ n.nome }}</label>
                <p-inputnumber [inputId]="'luta-' + n.campo" [showButtons]="true" buttonLayout="horizontal"
                  incrementButtonIcon="pi pi-plus" decrementButtonIcon="pi pi-minus" [min]="n.min" [max]="n.max"
                  [useGrouping]="false" inputmode="numeric" inputStyleClass="w-4rem text-center"
                  [ngModel]="c[n.campo]" (onInput)="numero(n.campo, $event.value)"
                  (ngModelChange)="numero(n.campo, $event)" />
              </div>
            }
            <div class="flex flex-column gap-2">
              <span id="luta-dado" class="font-semibold">Força da magia</span>
              <p-select class="w-full" [options]="dadosDaMagia" optionLabel="nome" optionValue="faces"
                ariaLabelledBy="luta-dado" appendTo="body" [ngModel]="c.dadoMagia"
                (ngModelChange)="mudar({ dadoMagia: $event })" />
              <small class="text-color-secondary">Um dado a cada 2 níveis de quem lança.</small>
            </div>
            @if (recusa()) {
              <p class="m-0" role="alert" style="color: var(--app-perda)">{{ recusa() }}</p>
            }
            <div class="flex flex-wrap gap-2">
              <p-button label="Salvar" [loading]="salvando()" (onClick)="salvar()" />
              <p-button label="Voltar ao padrão" severity="secondary" [text]="true" [disabled]="salvando()"
                (onClick)="voltarAoPadrao()" />
            </div>
          </div>
        } @else if (falhou()) {
          <p class="m-0" role="alert">Não foi possível carregar as regras da luta.</p>
          <p-button label="Tentar novamente" severity="secondary" [outlined]="true" (onClick)="carregar()" />
        } @else {
          <p-skeleton height="12rem" />
        }
      }
    </div>
  `,
})
export class RegrasConflitoComponent {
  private readonly api = inject(ConflitoApiService);
  private readonly configApi = inject(ConfigApiService);
  private readonly toast = inject(ToastService);
  /** O layout recria a tela quando o jogo muda */
  private readonly jogoId = inject(CurrentGameService).currentGameId()!;

  protected readonly campos = CAMPOS;
  protected readonly naoUsar = NAO_USAR;
  protected readonly apagado = APAGADO;
  protected readonly interruptores = [
    { campo: 'superSucesso', nome: '20 é super sucesso' },
    { campo: 'erroFatal', nome: '1 é erro fatal' },
  ] as const;
  protected readonly numeros = [
    { campo: 'rodadas', nome: 'Limite de rodadas', min: 10, max: 100 },
    { campo: 'preparoMagia', nome: 'Preparo da magia (rodadas)', min: 1, max: 5 },
  ] as const;
  protected readonly dadosDaMagia = [
    ...[4, 6, 8, 10, 12, 20].map((faces) => ({ faces, nome: `D${faces}` })),
    { faces: 0, nome: 'Não usar' },
  ];

  protected readonly aberto = signal(false);
  protected readonly rascunho = signal<ConfigConflito | null>(null);
  protected readonly bonus = signal<Opcao[]>([]);
  private readonly atributos = signal<Opcao[]>([]);
  private readonly faltando = signal<CampoConfigConflito[]>([]);
  protected readonly falhou = signal(false);
  protected readonly salvando = signal(false);
  protected readonly recusa = signal('');

  protected readonly opcoes = computed(() => Object.fromEntries(CAMPOS.map((c) => [c.chave, [
    ...(c.opcional ? [{ sigla: NAO_USAR, nome: 'Não usar' }] : []),
    ...(c.comAtributo ? this.atributos() : []),
    ...this.bonus(),
  ]])) as Record<CampoUnico, Opcao[]>);

  constructor() {
    this.carregar();
  }

  protected carregar(): void {
    this.falhou.set(false);
    forkJoin({
      regras: this.api.regras(this.jogoId),
      bonus: this.configApi.listBonus(this.jogoId),
      atributos: this.configApi.listAtributos(this.jogoId),
    }).subscribe({
      next: ({ regras, bonus, atributos }) => {
        this.bonus.set(bonus.flatMap((b) => (b.sigla ? [{ sigla: b.sigla, nome: `${b.nome} (${b.sigla})` }] : [])));
        this.atributos.set(atributos.map((a) => ({ sigla: a.abreviacao, nome: `${a.nome} (${a.abreviacao})` })));
        this.mostrar(regras);
        // Sigla apagada recusa a luta: abre sozinho para o Mestre ver
        if (regras.faltando.length) this.aberto.set(true);
      },
      error: () => this.falhou.set(true),
    });
  }

  protected falta(campo: CampoConfigConflito): boolean {
    return this.faltando().includes(campo);
  }

  protected escolher(campo: CampoUnico, sigla: string): void {
    this.mudar({ [campo]: sigla === NAO_USAR ? null : sigla });
  }

  /** O número que volta quando o limite é religado */
  private ultimoLimite = PADRAO_DA_LUTA.limiteDiferenca!;

  protected limitar(ligar: boolean): void {
    const atual = this.rascunho()?.limiteDiferenca;
    if (atual) this.ultimoLimite = atual;
    this.mudar({ limiteDiferenca: ligar ? this.ultimoLimite : 0 });
  }

  protected numero(campo: 'rodadas' | 'preparoMagia' | 'limiteDiferenca', valor: unknown): void {
    // O limite só vai a 0 pelo interruptor
    if (typeof valor === 'number' && (campo !== 'limiteDiferenca' || (valor >= 1 && valor <= 100))) {
      this.mudar({ [campo]: valor });
    }
  }

  protected mudar(parte: Partial<ConfigConflito>): void {
    this.rascunho.update((c) => c && { ...c, ...parte });
    const mexidos = Object.keys(parte);
    this.faltando.update((f) => f.filter((campo) => !mexidos.includes(campo)));
    this.recusa.set('');
  }

  protected voltarAoPadrao(): void {
    const padrao = structuredClone(PADRAO_DA_LUTA);
    // Servidor antigo não conhece o limite: não nasce um interruptor do nada
    if (this.rascunho()?.limiteDiferenca === undefined) delete padrao.limiteDiferenca;
    this.mudar(padrao);
  }

  protected salvar(): void {
    const config = this.rascunho();
    if (!config || this.salvando()) return;
    this.salvando.set(true);
    this.recusa.set('');
    this.api.salvarRegras(this.jogoId, config).subscribe({
      next: (regras) => {
        this.salvando.set(false);
        this.mostrar(regras);
        this.toast.success('Regras da luta salvas.');
      },
      error: (e: HttpErrorResponse) => {
        // O que foi escolhido fica na tela
        this.salvando.set(false);
        this.recusa.set(e.error?.message ?? 'Não foi possível gravar. Confira a conexão.');
      },
    });
  }

  /** Sigla que o jogo não tem mais aparece sem escolha, para o Mestre pôr outra */
  private mostrar({ config, faltando }: RegrasDaLuta): void {
    this.faltando.set(faltando);
    this.rascunho.set(config);
  }
}
