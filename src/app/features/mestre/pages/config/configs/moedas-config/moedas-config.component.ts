import { HttpErrorResponse } from '@angular/common/http';
import { AvisoNaoSalvoComponent } from '@shared/components/aviso-nao-salvo/aviso-nao-salvo.component';
import { ChangeDetectionStrategy, Component, computed, inject, signal, ViewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormGroup, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { ConfirmationService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { ColorPickerModule } from 'primeng/colorpicker';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { Dialog, DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { ToggleSwitchModule } from 'primeng/toggleswitch';

import { DetalheGavetaComponent } from '@shared/components/detalhe/detalhe-gaveta.component';
import { BaseConfigComponent } from '@shared/components/base-config/base-config.component';
import {
  BaseConfigTableComponent,
  ConfigTableColumn,
} from '@shared/components/base-config/base-config-table.component';
import { CampoQuantiaComponent } from '@shared/components/campo-quantia/campo-quantia.component';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';
import { MoedaConfig } from '@core/models/moeda-config.model';
import { MoedaConfigService } from '@core/services/business/config/moeda-config.service';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { Descarte } from '@shared/components/config-dialogo/descarte';

const COR_PADRAO = '#C0C0C0';
const HEX = /^#[0-9A-Fa-f]{6}$/;
const numero = (valor: number) => valor.toLocaleString('pt-BR');

/**
 * Moedas do jogo, da menor para a maior.
 * Endpoint: /api/v1/configuracoes/moedas
 */
@Component({
  selector: 'app-moedas-config',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    VOLTAR_FECHA,
    AvisoNaoSalvoComponent,
    ReactiveFormsModule,
    FormsModule,
    ButtonModule,
    ColorPickerModule,
    ConfirmDialogModule,
    DialogModule,
    CampoQuantiaComponent,
    InputTextModule,
    ToggleSwitchModule,
    BaseConfigTableComponent,
    DetalheGavetaComponent,
  ],
  providers: [ConfirmationService],
  template: `
    @if (!hasGame()) {
      <p class="text-color-secondary">Selecione um jogo no cabeçalho para gerenciar as Moedas.</p>
    } @else if (vazia()) {
      <h1 class="text-3xl md:text-4xl font-semibold mt-0 mb-3">Moedas</h1>
      <div class="flex flex-column gap-3" style="max-width: 38rem">
        <p class="m-0">
          Este jogo ainda não tem moedas. Elas são o dinheiro dos personagens: o que cada um carrega, o que ganha e
          gasta, e a moeda do preço dos itens.
        </p>
        <div class="flex flex-column sm:flex-row gap-2">
          <p-button label="Criar Bronze, Prata, Ouro e Joia" [loading]="salvando()" (onClick)="criarPadrao()" />
          <p-button label="Nova moeda" severity="secondary" [outlined]="true" (onClick)="openDialog()" />
        </div>
      </div>
    } @else {
      <div class="flex align-items-start">
      <app-base-config-table
        [comDetalhe]="true"
        [abertoId]="detalheId()"
        (onDetalhe)="abrirDetalhe($event)"
        [titulo]="'Moedas'"
        ajuda="config.moeda.tela"
        [subtitulo]="'O dinheiro do jogo e quanto cada moeda vale.'"
        [labelNovo]="'Nova moeda'"
        [items]="linhas()"
        [columns]="columns"
        [canReorder]="true"
        (onCreate)="openDialog()"
        (onEdit)="openDialog($event)"
        (onDelete)="confirmDelete($event.id!)"
        (onReorder)="reordenar($event)"
        (onSearch)="busca.set($event)"
      >
        <p filtros class="text-sm text-color-secondary mt-0 mb-3">
          A ordem é da menor para a maior e muda quanto cada uma vale.
        </p>
        <ng-template #customCell let-item let-col="col">
          @switch (col.field) {
            @case ('nome') {
              <span class="inline-flex align-items-center gap-2">
                <span class="inline-block flex-shrink-0 border-1 surface-border" style="width: 12px; height: 12px"
                  [style.background-color]="item.cor"></span>
                {{ item.nome }}
              </span>
            }
            @case ('resumo') {
              <span class="inline-flex flex-column">
                <span>{{ item.resumo }}</span>
                @if (item.totalTexto) {
                  <small class="text-sm text-color-secondary">= {{ item.totalTexto }}</small>
                }
                @if (item.precoCatalogo) {
                  <small class="text-sm text-color-secondary">Preço dos itens</small>
                }
              </span>
            }
          }
        </ng-template>
      </app-base-config-table>

      <app-detalhe-gaveta
        [editando]="dialogVisible()"
        tipo="moeda"
        [jogoId]="currentGameId()"
        [linhas]="detalheAberto()?.linhas ?? []"
        [itens]="comTexto()"
        [indice]="detalheAberto()?.indice ?? null"
        [podeEditar]="true"
        (indiceMudou)="irNoDetalhe($event)"
        (editar)="openDialog($event)"
        (fechou)="fecharDetalhe()"
      />
      </div>
    }

    <p-dialog
      #dialogo
      [visible]="dialogVisible()"
      (visibleChange)="onDialogVisibleChange($event)"
      [header]="editMode() ? 'Editar moeda' : 'Nova moeda'"
      [modal]="true"
      [draggable]="false"
      [resizable]="false"
      [style]="{ width: '32rem', maxWidth: '95vw' }"
    >
      <form [formGroup]="form" (ngSubmit)="save()" class="flex flex-column gap-3">
        <div class="flex flex-column gap-2">
          <label for="moeda-nome" class="font-semibold">Nome *</label>
          <input pInputText id="moeda-nome" formControlName="nome" autocomplete="off" class="w-full"
            [invalid]="form.get('nome')?.invalid && form.get('nome')?.touched" />
          @if (form.get('nome')?.invalid && form.get('nome')?.touched) {
            <small style="color: var(--app-perda)">Escreva o nome, com até 50 letras.</small>
          }
        </div>

        <div class="flex flex-column gap-2">
          <label for="moeda-cor" class="font-semibold">Cor *</label>
          <div class="flex align-items-center gap-3">
            <p-colorpicker [ngModel]="corPrevia()" (ngModelChange)="escolherCor($event)"
              [ngModelOptions]="{ standalone: true }" appendTo="body" aria-label="Seletor de cor" />
            <input pInputText id="moeda-cor" formControlName="cor" class="flex-1 min-w-0"
              [invalid]="form.get('cor')?.invalid && form.get('cor')?.touched" />
            <span class="flex-shrink-0 border-1 surface-border" style="width: 12px; height: 12px"
              [style.background-color]="corPrevia()" aria-label="Prévia da cor"></span>
          </div>
          @if (form.get('cor')?.invalid && form.get('cor')?.touched) {
            <small style="color: var(--app-perda)">Use o formato #RRGGBB.</small>
          }
        </div>

        <div class="flex align-items-center gap-3" style="min-height: 44px">
          <p-toggleswitch inputId="moeda-tem-valor" formControlName="temValor" />
          <label for="moeda-tem-valor">Tem valor fixo</label>
        </div>

        @if (!form.get('temValor')?.value && currentEditId(); as id) {
          @if (oQueMudaSem(id); as muda) {
            <p class="m-0 text-sm" role="status">{{ muda }}</p>
          }
        }

        @if (form.get('temValor')?.value) {
          @if (abaixo(); as menor) {
            <div class="flex flex-column gap-2">
              <div class="flex flex-wrap align-items-center gap-2">
                <label for="moeda-relacao">1 {{ form.get('nome')?.value || 'desta' }} =</label>
                <app-campo-quantia inputId="moeda-relacao" formControlName="relacao" style="max-width: 14rem" />
                <span>{{ menor.nome }}</span>
              </div>
              @if (form.get('relacao')?.hasError('required') && form.get('relacao')?.touched) {
                <small style="color: var(--app-perda)">Diga quantas {{ menor.nome }} vale 1 desta.</small>
              }
            </div>
          } @else {
            <p class="m-0 text-sm text-color-secondary">É a menor moeda</p>
          }
        }

        <div class="flex align-items-center gap-3" style="min-height: 44px">
          <p-toggleswitch inputId="moeda-preco" formControlName="precoCatalogo" />
          <label for="moeda-preco">Preço dos itens é nesta moeda</label>
        </div>

        <button type="submit" class="hidden" tabindex="-1" aria-hidden="true"></button>
      </form>

      <ng-template #footer>
        <div class="flex flex-column gap-2 w-full">
          <app-aviso-nao-salvo />
          <div class="flex justify-content-end gap-2">
            <p-button label="Cancelar" severity="secondary" [outlined]="true" (onClick)="pedirFechar()" />
            <p-button [label]="editMode() ? 'Salvar alterações' : 'Criar moeda'" [loading]="salvando()" (onClick)="save()" />
          </div>
        </div>
      </ng-template>
    </p-dialog>

    <p-confirmDialog />
  `,
})
export class MoedasConfigComponent extends BaseConfigComponent<MoedaConfig, MoedaConfigService> {
  protected override service = inject(MoedaConfigService);
  private readonly configApi = inject(ConfigApiService);
  private readonly confirmationService = inject(ConfirmationService);

  protected readonly columns: ConfigTableColumn[] = [
    { field: 'nome', header: 'Nome' },
    // `resumo` é o campo que a tabela mostra no celular sem repetir o cabeçalho
    { field: 'resumo', header: 'Vale' },
  ];

  protected readonly busca = signal('');
  protected readonly salvando = signal(false);
  private readonly corDigitada = signal(COR_PADRAO);
  protected readonly corPrevia = computed(() => (HEX.test(this.corDigitada()) ? this.corDigitada() : COR_PADRAO));

  protected readonly vazia = computed(() => this.listaCarregada() && this.items().length === 0);

  /** Cada moeda com o que ela vale, escrito. A lista toda: o detalhe lê daqui, mesmo com busca */
  protected readonly comTexto = computed(() => {
    let anterior: MoedaConfig | undefined;
    let menor: MoedaConfig | undefined;
    return this.items().map((moeda) => {
      let resumo = 'Sem valor fixo';
      let totalTexto = '';
      if (moeda.valorBase != null) {
        resumo = anterior
          ? `1 ${moeda.nome} = ${numero(moeda.relacao!)} ${anterior.nome}`
          : 'É a menor moeda';
        // Na segunda moeda o total repetiria a relação
        if (menor && anterior !== menor) {
          totalTexto = `${numero(moeda.valorBase)} ${menor.nome}`;
        }
        anterior = moeda;
        menor ??= moeda;
      }
      return { ...moeda, resumo, totalTexto };
    });
  });

  protected readonly linhas = computed(() => {
    const busca = this.busca().toLowerCase().trim();
    return busca ? this.comTexto().filter((m) => m.nome.toLowerCase().includes(busca)) : this.comTexto();
  });

  /** A moeda com valor logo abaixo da que está no diálogo */
  protected readonly abaixo = computed<MoedaConfig | null>(() => {
    const id = this.currentEditId();
    const lista = this.items();
    const posicao = lista.findIndex((m) => m.id === id);
    const antes = posicao < 0 ? lista : lista.slice(0, posicao);
    return [...antes].reverse().find((m) => m.valorBase != null) ?? null;
  });

  protected getEntityName(): string {
    return 'Moeda';
  }

  protected getEntityNamePlural(): string {
    return 'Moedas';
  }

  protected buildForm(): FormGroup {
    const form = this.fb.group({
      nome: ['', [Validators.required, Validators.maxLength(50)]],
      cor: [COR_PADRAO, [Validators.required, Validators.pattern(HEX)]],
      temValor: [true],
      relacao: [null as number | null],
      precoCatalogo: [false],
    });
    form.controls.cor.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((cor) => this.corDigitada.set(cor ?? COR_PADRAO));
    return form;
  }

  override openDialog(item?: MoedaConfig): void {
    const moeda = item && (this.items().find((m) => m.id === item.id) ?? item);
    this.form = this.buildForm();
    this.editMode.set(!!moeda);
    this.currentEditId.set(moeda?.id ?? null);
    if (moeda) {
      this.form.patchValue({ ...moeda, temValor: moeda.valorBase != null });
    }
    this.service.abrirEdicao?.(moeda);
    this.corDigitada.set(moeda?.cor ?? COR_PADRAO);
    this.salvando.set(false);
    this.dialogVisible.set(true);
    this.descarte.guardar();
  }

  private readonly descarte = new Descarte(this.confirmationService, () => this.form.getRawValue());
  @ViewChild('dialogo') private dialogo?: Dialog;

  /** Fechar por Cancelar, X, Esc ou voltar: pergunta antes de perder o que foi preenchido */
  protected pedirFechar(): void {
    if (this.salvando()) return this.closeDialog();
    this.descarte.fechar(() => this.closeDialog(), this.dialogo);
  }

  protected onDialogVisibleChange(visible: boolean): void {
    if (!visible && this.dialogVisible()) this.pedirFechar();
  }

  protected escolherCor(valor: string): void {
    if (!valor) return;
    this.form.get('cor')?.setValue(`#${valor.replace('#', '').toUpperCase()}`);
  }

  override save(): void {
    if (this.salvando()) return;
    const { temValor, relacao, ...dados } = this.form.value;
    const menor = this.abaixo();
    // Texto recusado no campo: a explicação já está embaixo dele
    if (temValor && this.form.get('relacao')?.hasError('quantia')) return;
    if (temValor && menor && !(relacao >= 1)) {
      this.form.get('relacao')?.setErrors({ required: true });
      this.form.get('relacao')?.markAsTouched();
      return;
    }
    if (this.form.get('nome')?.invalid || this.form.get('cor')?.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const id = this.currentEditId();
    // `relacao` vai sempre: ausente, o servidor tira o valor fixo
    // A menor não pergunta: devolve a relacao guardada, que volta a valer se ela subir
    const corpo = { ...dados, relacao: temValor ? (menor ? relacao : (relacao ?? 1)) : null };
    const pedido$ = id
      // Sem a ordem: a da lista pode estar velha, e o servidor mantém a dele
      ? this.service.updateItem(id, corpo)
      : this.service.createItem({ ...corpo, ordemExibicao: this.proximaOrdem() });

    this.salvando.set(true);
    pedido$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.salvando.set(false);
        this.toastService.success(`Moeda ${id ? 'atualizada' : 'criada'} com sucesso`, 'Sucesso');
        this.closeDialog();
        this.loadData();
      },
      error: () => this.salvando.set(false),
    });
  }

  private proximaOrdem(): number {
    return Math.max(0, ...this.items().map((m) => m.ordemExibicao)) + 1;
  }

  protected criarPadrao(): void {
    const jogoId = this.currentGameId();
    if (!jogoId || this.salvando()) return;
    this.salvando.set(true);
    this.configApi.criarMoedasPadrao(jogoId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.salvando.set(false);
          this.loadData();
        },
        // 409: alguém criou moedas antes; a lista mostra quais
        error: () => {
          this.salvando.set(false);
          this.loadData();
        },
      });
  }

  protected reordenar(nova: { itemId: number; novaOrdem: number }[]): void {
    const jogoId = this.currentGameId();
    if (!jogoId || nova.length === 0) return;
    const itens = nova.map((p) => ({ id: p.itemId, ordemExibicao: p.novaOrdem }));
    this.configApi.reordenarMoedas(jogoId, { itens })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.toastService.success('Ordem salva com sucesso.', 'Reordenação');
          this.reler(jogoId);
        },
        // recusa: o interceptor avisa, e aqui só se relê o que ficou no servidor
        error: () => this.reler(jogoId),
      });
  }

  /** A ordem muda os valores; a lista continua na tela enquanto eles voltam */
  private reler(jogoId: number): void {
    this.service.loadItems()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (itens) => {
          if (this.currentGameId() === jogoId) this.items.set(itens);
        },
        error: () => undefined, // o interceptor já mostra a mensagem do servidor
      });
  }

  /**
   * O que muda nas outras se a moeda sair ou perder o valor fixo: cada uma passa a ser
   * contada sobre a que sobrar abaixo. Vazio quando nada muda.
   */
  protected oQueMudaSem(id: number): string {
    const restantes = this.items().filter((m) => m.id !== id && m.valorBase != null);
    const menor = restantes[0];
    let novo = 1;
    for (const moeda of restantes.slice(1)) {
      novo *= moeda.relacao!;
      const hoje = moeda.valorBase! / menor.valorBase!;
      if (novo !== hoje) {
        const saiu = this.items().find((m) => m.id === id)!.nome;
        return `Sem ${saiu}, 1 ${moeda.nome} passa a valer ${numero(novo)} ${menor.nome} (hoje ${numero(hoje)}), também no saldo dos personagens.`;
      }
    }
    return '';
  }

  /** A tela não sabe se a moeda está em uso: quem diz é o servidor, e a recusa sai em diálogo */
  override delete(id: number): void {
    this.service.deleteItem(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.toastService.success('Moeda excluída com sucesso', 'Sucesso');
          this.loadData();
        },
        error: (erro: HttpErrorResponse) => this.mostrarRecusa(erro),
      });
  }

  private mostrarRecusa(erro: HttpErrorResponse): void {
    // Sessão vencida já leva ao login
    if (erro.status === 401) return;
    this.confirmationService.confirm({
      header: 'A moeda não foi excluída',
      message: erro.error?.message ?? 'Sem resposta do servidor. Confira a lista antes de tentar de novo.',
      icon: 'pi pi-exclamation-circle',
      acceptVisible: false,
      rejectVisible: true,
      rejectLabel: 'Fechar',
      rejectButtonProps: { severity: 'secondary', outlined: true },
    });
  }

  override confirmDelete(id: number): void {
    this.confirmationService.confirm({
      header: 'Excluir moeda',
      message: ['Tem certeza que deseja excluir esta moeda? Esta ação não pode ser desfeita.', this.oQueMudaSem(id)]
        .filter(Boolean)
        .join(' '),
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Sim, excluir',
      // O p-confirmDialog guarda as opções do diálogo anterior: a recusa esconde o "Sim"
      acceptVisible: true,
      rejectLabel: 'Cancelar',
      acceptButtonProps: { severity: 'danger' },
      rejectButtonProps: { severity: 'secondary', outlined: true },
      accept: () => this.delete(id),
    });
  }
}
