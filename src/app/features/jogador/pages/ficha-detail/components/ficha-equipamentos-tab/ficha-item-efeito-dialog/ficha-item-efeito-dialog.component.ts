import { HttpErrorResponse } from '@angular/common/http';
import { forkJoin, Observable } from 'rxjs';
import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';

import { CondicaoConfig } from '@core/models/condicao.model';
import { FichaItemDadiva, ItemEfeitoProprio, ItemEfeitoProprioDto } from '@core/models/ficha-item.model';
import { HabilidadeConfig } from '@core/models/habilidade-config.model';
import { VantagemConfig } from '@core/models/vantagem-config.model';
import { AlvoAjuste } from '@core/models/ficha.model';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { FichaItemService } from '@core/services/api/ficha-item.service';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { CamposDadivaComponent } from '@shared/components/campos-dadiva/campos-dadiva.component';
import {
  conferirDadiva, Dadiva, dadivaDe, dadivaVazia, ErroDadiva, pedidoDaDadiva, TipoDadiva,
} from '@shared/components/campos-dadiva/dadiva';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';
import { AlvosAjuste } from '../../ficha-ajustes/ficha-ajustes.component';
import { soSinalDeMenos } from '@shared/sinal-de-menos';

interface Formulario {
  alvo: AlvoAjuste | null;
  alvoConfigId: number | null;
  valor: number | null;
  nome: string;
}

const EM_BRANCO: Formulario = { alvo: null, alvoConfigId: null, valor: null, nome: '' };

const LISTA_DO_ALVO: Partial<Record<AlvoAjuste, 'atributos' | 'aptidoes' | 'bonus'>> = {
  ATRIBUTO: 'atributos',
  APTIDAO: 'aptidoes',
  BONUS: 'bonus',
};

type OQueDar = 'BONUS' | TipoDadiva;

/** Efeito próprio de um item: bônus (o mesmo molde do ajuste do Mestre) ou o que ele empresta. */
@Component({
  selector: 'app-ficha-item-efeito-dialog',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    VOLTAR_FECHA, FormsModule, ButtonModule, DialogModule, InputNumberModule, InputTextModule,
    MessageModule, SelectModule, CamposDadivaComponent,
  ],
  styles: `
    ::ng-deep .efeito-item .p-button,
    ::ng-deep .efeito-item .p-inputnumber-button {
      min-width: 44px;
      min-height: 44px;
    }
  `,
  template: `
    <p-dialog
      [header]="editando() === null ? 'Dar efeito' : 'Editar efeito'"
      styleClass="efeito-item"
      [visible]="aberto()"
      (visibleChange)="$event || fechar()"
      [modal]="true"
      [draggable]="false"
      [resizable]="false"
      [style]="{ width: '30rem', maxWidth: '95vw' }"
      appendTo="body"
    >
      <div class="flex flex-column gap-3">
        @if (opcoesDeDar().length > 1) {
          <div class="flex flex-column gap-2">
            <label for="efeito-dar" class="font-semibold">O que dar</label>
            <p-select inputId="efeito-dar" class="w-full" [options]="opcoesDeDar()" optionLabel="rotulo" optionValue="id"
              appendTo="body" [ngModel]="dar()" (ngModelChange)="escolherDar($event)" />
          </div>
        }
        @if (tipoDadiva(); as tipo) {
          <app-campos-dadiva [tipo]="tipo" [valor]="dadiva()" (valorChange)="mudarDadiva($event)" [vantagens]="vantagens()"
            [condicoes]="condicoes()" [habilidades]="habilidades()" [carregado]="listasLidas()" [erro]="erroDadiva()" />
          @if (erro()) {
            <p-message severity="error">{{ erro() }}</p-message>
          }
        } @else {
        <div class="flex flex-column gap-2">
          <label for="efeito-alvo" class="font-semibold">Em quê</label>
          <p-select inputId="efeito-alvo" class="w-full" [options]="tipos()" optionLabel="rotulo" optionValue="id"
            placeholder="Escolha" appendTo="body" [ngModel]="form().alvo" (ngModelChange)="mudar({ alvo: $event })" />
        </div>
        @if (opcoes(); as lista) {
          <div class="flex flex-column gap-2">
            <label for="efeito-qual" class="font-semibold">Qual</label>
            <p-select inputId="efeito-qual" class="w-full" [options]="lista" optionLabel="nome" optionValue="id"
              placeholder="Escolha" appendTo="body" [filter]="lista.length > 8"
              [ngModel]="form().alvoConfigId" (ngModelChange)="mudar({ alvoConfigId: $event })" />
          </div>
        }
        <div class="flex flex-column gap-2">
          <label for="efeito-valor" class="font-semibold">Valor</label>
          <p-inputnumber inputId="efeito-valor" class="w-full" styleClass="w-full" inputStyleClass="w-full text-center"
            [showButtons]="true" buttonLayout="horizontal" incrementButtonIcon="pi pi-plus"
            decrementButtonIcon="pi pi-minus"
            [ngModel]="form().valor" (ngModelChange)="digitarValor($event)"
            (onInput)="digitarValor($event.value)" />
          <small class="text-color-secondary">Negativo tira, positivo soma.</small>
        </div>
        <div class="flex flex-column gap-2">
          <label for="efeito-nome" class="font-semibold">Nome</label>
          <input id="efeito-nome" pInputText class="w-full" maxlength="80" autocomplete="off"
            [value]="form().nome" (input)="mudar({ nome: $any($event.target).value })" />
        </div>
        @if (erro()) {
          <p-message severity="error">{{ erro() }}</p-message>
        }
        @if (falta()) {
          <small class="text-color-secondary">{{ falta() }}</small>
        }
        }
      </div>
      <ng-template #footer>
        <p-button label="Cancelar" severity="secondary" [text]="true" (onClick)="fechar()" />
        <p-button label="Salvar efeito" [loading]="salvando()" [disabled]="(!tipoDadiva() && !!falta()) || salvando()"
          (onClick)="salvar()" />
      </ng-template>
    </p-dialog>
  `,
})
export class FichaItemEfeitoDialogComponent {
  private readonly service = inject(FichaItemService);
  private readonly configApi = inject(ConfigApiService);
  private readonly partes = inject(PartesJogoService);

  fichaId = input.required<number>();
  alvos = input.required<AlvosAjuste>();
  jogoId = input<number | null>(null);
  salvo = output<void>();

  protected readonly aberto = signal(false);
  protected readonly editando = signal<number | null>(null);
  protected readonly form = signal<Formulario>(EM_BRANCO);
  protected readonly salvando = signal(false);
  protected readonly erro = signal('');

  protected readonly dar = signal<OQueDar>('BONUS');
  protected readonly dadiva = signal(dadivaVazia());
  protected readonly erroDadiva = signal<ErroDadiva | null>(null);
  protected readonly vantagens = signal<VantagemConfig[]>([]);
  protected readonly condicoes = signal<CondicaoConfig[]>([]);
  protected readonly habilidades = signal<HabilidadeConfig[]>([]);
  protected readonly listasLidas = signal(false);
  protected readonly tipoDadiva = computed(() => {
    const dar = this.dar();
    return dar === 'BONUS' ? null : dar;
  });
  /** O que já foi dado não vira bônus: é outro cadastro. O tipo dele continua à vista com a parte desligada. */
  private readonly gravado = signal<OQueDar | null>(null);
  protected readonly opcoesDeDar = computed(() => {
    const jogoId = this.jogoId();
    const da = this.partes.ligada('ITENS_QUE_DAO', jogoId);
    const todas: { id: OQueDar; rotulo: string; serve: boolean }[] = [
      { id: 'BONUS', rotulo: 'Bônus', serve: this.editando() === null },
      { id: 'DA_VANTAGEM', rotulo: 'Vantagem', serve: da },
      { id: 'DA_CONDICAO', rotulo: 'Condição', serve: da && this.partes.ligada('CONDICOES', jogoId) },
      { id: 'DA_HABILIDADE', rotulo: 'Habilidade', serve: da && this.partes.ligada('HABILIDADES', jogoId) },
    ];
    const gravado = this.gravado();
    if (gravado === 'BONUS') return todas.filter((o) => o.id === 'BONUS');
    return todas.filter((o) => o.serve || o.id === gravado);
  });
  private itemId = 0;
  /** Muda ao abrir e fechar: resposta de outra abertura não mexe no diálogo */
  private abertura = 0;

  protected readonly tipos = computed(() => {
    const alvos = this.alvos();
    const todos: { id: AlvoAjuste; rotulo: string; tem: boolean }[] = [
      { id: 'ATRIBUTO', rotulo: 'Atributo', tem: alvos.atributos.length > 0 },
      { id: 'APTIDAO', rotulo: 'Aptidão', tem: alvos.aptidoes.length > 0 },
      { id: 'BONUS', rotulo: 'Bônus', tem: alvos.bonus.length > 0 },
      { id: 'VIDA', rotulo: 'Vida', tem: true },
      { id: 'ESSENCIA', rotulo: 'Essência', tem: alvos.essencia },
      { id: 'AMEACA', rotulo: 'Ameaça', tem: alvos.ameaca },
    ];
    return todos.filter((t) => t.tem);
  });

  protected readonly opcoes = computed(() => {
    const alvo = this.form().alvo;
    const lista = alvo ? LISTA_DO_ALVO[alvo] : undefined;
    return lista ? this.alvos()[lista] : null;
  });

  protected readonly falta = computed(() => {
    const f = this.form();
    if (!f.alvo) return 'Escolha em quê o efeito vale.';
    const opcoes = this.opcoes();
    if (opcoes && !opcoes.some((o) => o.id === f.alvoConfigId)) return 'Escolha qual.';
    if (!f.valor) return 'Informe um valor diferente de zero.';
    if (Math.abs(f.valor) > 999) return 'O valor vai de −999 a 999.';
    return f.nome.trim() ? '' : 'Dê um nome ao efeito.';
  });

  abrir(itemId: number, efeito: ItemEfeitoProprio | null, dadiva: FichaItemDadiva | null = null): void {
    this.abertura++;
    this.itemId = itemId;
    this.editando.set(efeito?.id ?? dadiva?.id ?? null);
    this.gravado.set(dadiva?.tipo ?? (efeito ? 'BONUS' : null));
    this.dar.set(dadiva?.tipo ?? 'BONUS');
    this.dadiva.set(dadiva ? dadivaDe(dadiva) : dadivaVazia());
    this.erroDadiva.set(null);
    if (!efeito) this.lerListas();
    this.form.set(efeito
      ? { alvo: efeito.alvo, alvoConfigId: efeito.alvoConfigId, valor: efeito.valor, nome: efeito.nome }
      : EM_BRANCO);
    this.erro.set('');
    this.salvando.set(false);
    this.aberto.set(true);
  }

  protected fechar(): void {
    this.abertura++;
    this.aberto.set(false);
    this.salvando.set(false);
  }

  private lerListas(): void {
    const jogoId = this.jogoId();
    if (!jogoId || !this.partes.ligada('ITENS_QUE_DAO', jogoId)) return;
    const n = this.abertura;
    this.listasLidas.set(false);
    forkJoin({
      vantagens: this.configApi.listVantagens(jogoId),
      condicoes: this.configApi.listCondicoes(jogoId),
      habilidades: this.configApi.listHabilidades(jogoId),
    }).subscribe({
      next: ({ vantagens, condicoes, habilidades }) => {
        if (n !== this.abertura) return;
        this.vantagens.set(vantagens);
        this.condicoes.set(condicoes);
        this.habilidades.set(habilidades);
        this.listasLidas.set(true);
      },
      error: () => {
        if (n === this.abertura) this.erro.set('Não foi possível carregar as listas. Feche e abra de novo.');
      },
    });
  }

  protected escolherDar(dar: OQueDar): void {
    this.dar.set(dar);
    this.dadiva.set(dadivaVazia());
    this.erroDadiva.set(null);
    this.erro.set('');
  }

  protected mudarDadiva(dadiva: Dadiva): void {
    this.dadiva.set(dadiva);
    this.erroDadiva.set(null);
    this.erro.set('');
  }

  protected mudar(parte: Partial<Formulario>): void {
    this.form.update((f) => ({
      ...f,
      ...(parte.alvo && parte.alvo !== f.alvo ? { alvoConfigId: null } : {}),
      ...parte,
    }));
    this.erro.set('');
  }

  protected digitarValor(valor: unknown): void {
    if (!soSinalDeMenos(valor)) this.mudar({ valor: this.numero(valor) });
  }

  protected numero(valor: unknown): number | null {
    const n = typeof valor === 'number' ? valor : parseInt(String(valor ?? ''), 10);
    return Number.isFinite(n) ? n : null;
  }

  protected salvar(): void {
    if (this.salvando()) return;
    const tipo = this.tipoDadiva();
    if (tipo) return this.salvarDadiva(tipo);
    if (this.falta()) return;
    const f = this.form();
    const dto: ItemEfeitoProprioDto = {
      alvo: f.alvo!,
      alvoConfigId: this.opcoes() ? f.alvoConfigId : null,
      valor: f.valor!,
      nome: f.nome.trim(),
    };
    const id = this.editando();
    this.enviar(id === null
      ? this.service.criarEfeito(this.fichaId(), this.itemId, dto)
      : this.service.atualizarEfeito(this.fichaId(), this.itemId, id, dto));
  }

  private salvarDadiva(tipo: TipoDadiva): void {
    const falta = conferirDadiva(tipo, this.dadiva(), this.vantagens());
    this.erroDadiva.set(falta);
    if (falta) return;
    const dto = { tipo, ...pedidoDaDadiva(tipo, this.dadiva()) };
    const id = this.editando();
    this.enviar(id === null
      ? this.service.criarDadiva(this.fichaId(), this.itemId, dto)
      : this.service.atualizarDadiva(this.fichaId(), this.itemId, id, dto));
  }

  private enviar(pedido: Observable<unknown>): void {
    const n = this.abertura;
    this.salvando.set(true);
    pedido.subscribe({
      next: () => {
        if (n === this.abertura) this.fechar();
        this.salvo.emit();
      },
      error: (resposta: HttpErrorResponse) => {
        if (n !== this.abertura) return;
        this.salvando.set(false);
        this.erro.set(resposta.error?.message ?? 'Não foi possível salvar. Confira a conexão e tente de novo.');
      },
    });
  }
}
