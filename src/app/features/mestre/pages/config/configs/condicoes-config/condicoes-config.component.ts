import { ChangeDetectionStrategy, Component, computed, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormGroup, FormsModule, ReactiveFormsModule, ValidatorFn, Validators } from '@angular/forms';
import { ConfirmationService } from '@openng/optimus-ui/api';
import { ButtonModule } from '@openng/optimus-ui/button';
import { CheckboxModule } from '@openng/optimus-ui/checkbox';
import { ColorPickerModule } from '@openng/optimus-ui/colorpicker';
import { ConfirmDialogModule } from '@openng/optimus-ui/confirmdialog';
import { Dialog, DialogModule } from '@openng/optimus-ui/dialog';
import { InputNumberModule } from '@openng/optimus-ui/inputnumber';
import { InputTextModule } from '@openng/optimus-ui/inputtext';
import { MessageModule } from '@openng/optimus-ui/message';
import { SelectModule } from '@openng/optimus-ui/select';
import { TextareaModule } from '@openng/optimus-ui/textarea';
import { Observable, forkJoin, tap } from 'rxjs';

import {
  AlvoCondicao, CondicaoConfig, DURACOES, EfeitoCondicaoConfig, comSinal,
} from '@core/models/condicao.model';
import { ReordenarRequest } from '@core/models';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { CondicaoConfigService } from '@core/services/business/config/condicao-config.service';
import { PartesJogoService, Parte } from '@core/services/regras/partes-jogo.service';
import {
  BaseConfigTableComponent, ConfigTableColumn,
} from '@shared/components/base-config/base-config-table.component';
import { ConfigSimplesBase } from '@shared/components/config-dialogo/config-simples.base';
import { CampoOrdemComponent, RodapeDialogoComponent } from '@shared/components/config-dialogo/dialogo.components';
import { ESTILOS_FORMULARIO } from '@shared/components/config-dialogo/formulario-config';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';
import { soSinalDeMenos } from '@shared/sinal-de-menos';

const COR_INICIAL = '#8D6E63';

/** Efeito ainda sendo preenchido */
type Linha = { alvo: AlvoCondicao; alvoConfigId: number | null; valor: number | null };

const ALVOS: { valor: AlvoCondicao; rotulo: string; parte?: Parte }[] = [
  { valor: 'ATRIBUTO', rotulo: 'Atributo' },
  { valor: 'APTIDAO', rotulo: 'Aptidão', parte: 'APTIDOES' },
  { valor: 'BONUS', rotulo: 'Bônus' },
  { valor: 'VIDA', rotulo: 'Vida total' },
  { valor: 'ESSENCIA', rotulo: 'Essência total', parte: 'ESSENCIA' },
  { valor: 'AMEACA', rotulo: 'Ameaça', parte: 'AMEACA' },
];

type ListaDeAlvo = 'ATRIBUTO' | 'APTIDAO' | 'BONUS';
const temLista = (alvo: AlvoCondicao): alvo is ListaDeAlvo =>
  alvo === 'ATRIBUTO' || alvo === 'APTIDAO' || alvo === 'BONUS';

/** Cadastro das condições temporárias do jogo (Mestre). */
@Component({
  selector: 'app-condicoes-config',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    VOLTAR_FECHA,
    FormsModule,
    ReactiveFormsModule,
    ButtonModule,
    CheckboxModule,
    ColorPickerModule,
    ConfirmDialogModule,
    DialogModule,
    InputNumberModule,
    InputTextModule,
    MessageModule,
    SelectModule,
    TextareaModule,
    BaseConfigTableComponent,
    CampoOrdemComponent,
    RodapeDialogoComponent,
  ],
  providers: [ConfirmationService],
  styles: ESTILOS_FORMULARIO + `
    .quadrado { display: inline-block; width: 12px; height: 12px; flex: none; border: 1px solid var(--p-text-color); }
  `,
  template: `
    @if (!hasGame()) {
      <p-message severity="warn" styleClass="mb-3 w-full">
        Selecione um jogo no cabeçalho para gerenciar Condições.
      </p-message>
    }

    @if (hasGame() && listaCarregada() && !items().length) {
      <p-button label="Criar as condições padrão" severity="secondary" [outlined]="true" styleClass="mb-3"
        [style]="{ minHeight: '44px' }" [loading]="criandoPadrao()" (onClick)="criarPadrao()" />
    }

    <app-base-config-table
      [titulo]="'Condições'"
      ajuda="config.condicao.tela"
      [subtitulo]="'Estados passageiros que mudam os números do personagem, como caído ou envenenado.'"
      [labelNovo]="'Nova condição'"
      [items]="linhas()"
      [columns]="columns"
      [canReorder]="true"
      [rowsPerPage]="10"
      (onCreate)="openDrawer()"
      (onEdit)="openDrawer($event)"
      (onDelete)="confirmDelete($event.id!)"
      (onReorder)="handleReorder($event)"
      (onSearch)="searchQuery.set($event)"
    >
      <ng-template #customCell let-item let-col="col">
        @if (col.field === 'nome') {
          <span class="inline-flex align-items-center gap-2">
            <span class="quadrado" [style.background-color]="item.cor" aria-hidden="true"></span>
            <span>{{ item.nome }}</span>
          </span>
        }
      </ng-template>
    </app-base-config-table>

    <p-dialog
      #dialogo
      [visible]="drawerVisible()"
      (visibleChange)="onDrawerVisibleChange($event)"
      [header]="editMode() ? 'Editar condição' : 'Nova condição'"
      [modal]="true"
      [draggable]="false"
      [resizable]="false"
      [closable]="!saving()"
      [closeOnEscape]="!saving()"
      [style]="{ width: '38rem', maxWidth: '95vw' }"
    >
      <form [formGroup]="form" (ngSubmit)="save()">
        <div class="flex flex-column gap-3">
          <div class="flex flex-column gap-2">
            <label for="nome" class="font-semibold">Nome <span class="obrigatorio">*</span></label>
            <input #primeiroCampo pInputText id="nome" formControlName="nome" placeholder="Ex: Envenenado"
              maxlength="50" autocomplete="off" />
            @if (erro('nome', 'o nome'); as mensagem) {
              <small class="erro-campo" role="alert">{{ mensagem }}</small>
            }
          </div>

          <div class="flex flex-column gap-2">
            <label for="cor" class="font-semibold">Cor <span class="obrigatorio">*</span></label>
            <div class="flex align-items-center gap-2">
              <p-colorpicker [ngModel]="corDoSeletor()" (ngModelChange)="escolherCor($event)"
                [ngModelOptions]="{ standalone: true }" appendTo="body" ariaLabel="Escolher a cor" />
              <input pInputText id="cor" formControlName="cor" class="flex-1 min-w-0 campo-sigla" maxlength="7"
                autocomplete="off" />
            </div>
            @if (form.controls['cor'].invalid) {
              <small class="erro-campo" role="alert">Use o formato #RRGGBB.</small>
            } @else {
              <small class="text-color-secondary">Aparece num quadrado ao lado do nome.</small>
            }
          </div>

          <div class="flex flex-column gap-2">
            <label for="descricao" class="font-semibold">Descrição</label>
            <textarea pTextarea id="descricao" formControlName="descricao" [rows]="2" [autoResize]="true"
              maxlength="500" placeholder="Opcional"></textarea>
          </div>

          <div class="flex flex-column gap-2">
            <label for="duracaoTipo" class="font-semibold">Quanto dura</label>
            <p-select inputId="duracaoTipo" formControlName="duracaoTipo" [options]="duracoes" optionLabel="rotulo"
              optionValue="valor" appendTo="body" [fluid]="true" />
          </div>
          @if (form.value.duracaoTipo === 'RODADAS') {
            <div class="flex flex-column gap-2">
              <label for="duracaoRodadas" class="font-semibold">Rodadas <span class="obrigatorio">*</span></label>
              <p-inputnumber inputId="duracaoRodadas" formControlName="duracaoRodadas" inputmode="numeric"
                [min]="1" [max]="99" [useGrouping]="false" [fluid]="true"
                (onInput)="aoDigitar('duracaoRodadas', $event.value)" />
            </div>
          }

          <div class="flex align-items-center gap-2" style="min-height: 44px">
            <p-checkbox inputId="acumula" formControlName="acumula" [binary]="true" />
            <label for="acumula" class="cursor-pointer py-2">Acumula: aplicar de novo soma os efeitos</label>
          </div>
          <div class="flex align-items-center gap-2" style="min-height: 44px">
            <p-checkbox inputId="jogadorPodeAplicar" formControlName="jogadorPodeAplicar" [binary]="true" />
            <label for="jogadorPodeAplicar" class="cursor-pointer py-2">O jogador pode aplicar e retirar no próprio personagem</label>
          </div>

          <div class="flex flex-column gap-2">
            <label for="danoPorRodada" class="font-semibold">Dano por rodada</label>
            <p-inputnumber inputId="danoPorRodada" formControlName="danoPorRodada" inputmode="numeric" [min]="0"
              [max]="999" [useGrouping]="false" [fluid]="true" (onInput)="aoDigitar('danoPorRodada', $event.value)" />
            <small class="text-color-secondary">Só é avisado ao avançar a rodada; você confirma antes de tirar a vida.</small>
          </div>

          <fieldset class="flex flex-column gap-3 border-none p-0 m-0">
            <legend class="font-semibold p-0 mb-2">O que muda enquanto durar</legend>
            @for (efeito of efeitos(); track $index; let i = $index) {
              <div class="flex flex-column md:flex-row gap-2 border-bottom-1 surface-border pb-3">
                <p-select [options]="alvosPara(efeito.alvo)" optionLabel="rotulo" optionValue="valor"
                  [ngModel]="efeito.alvo" [ngModelOptions]="{ standalone: true }" [ariaLabel]="'Em quê, efeito ' + (i + 1)"
                  (ngModelChange)="mudarEfeito(i, { alvo: $event, alvoConfigId: null })" appendTo="body"
                  styleClass="w-full md:w-10rem" />
                @if (opcoesDoAlvo(efeito.alvo); as opcoes) {
                  <p-select [options]="opcoes" optionLabel="nome" optionValue="id" [ngModel]="efeito.alvoConfigId"
                    [ngModelOptions]="{ standalone: true }" [ariaLabel]="'Qual, efeito ' + (i + 1)" placeholder="Qual?"
                    (ngModelChange)="mudarEfeito(i, { alvoConfigId: $event })" appendTo="body" [filter]="opcoes.length > 8"
                    styleClass="w-full md:flex-1" />
                }
                <div class="flex align-items-center gap-2 md:ml-auto">
                  <p-inputnumber [ngModel]="efeito.valor" [ngModelOptions]="{ standalone: true }" inputmode="text"
                    [ariaLabel]="'Quanto, efeito ' + (i + 1) + ', negativo tira'" placeholder="−2" [min]="-999" [max]="999"
                    [useGrouping]="false" [showButtons]="true" buttonLayout="horizontal" incrementButtonIcon="pi pi-plus"
                    decrementButtonIcon="pi pi-minus" inputStyleClass="w-4rem text-center"
                    (ngModelChange)="digitarValor(i, $event)" (onInput)="digitarValor(i, $event.value)" />
                  <p-button icon="pi pi-trash" severity="secondary" [text]="true" type="button"
                    [ariaLabel]="'Tirar o efeito ' + (i + 1)" [style]="{ minWidth: '44px', minHeight: '44px' }"
                    (onClick)="tirarEfeito(i)" />
                </div>
              </div>
            } @empty {
              <p class="m-0 text-sm text-color-secondary">Sem efeitos, a condição não muda nenhum número.</p>
            }
            <p-button label="Adicionar efeito" icon="pi pi-plus" severity="secondary" [outlined]="true" type="button"
              [style]="{ minHeight: '44px' }" (onClick)="adicionarEfeito()" />
          </fieldset>

          <app-campo-ordem [controle]="controleDaOrdem" [editando]="editMode()" />
          <button type="submit" class="hidden" tabindex="-1" aria-hidden="true"></button>
        </div>
      </form>
      <ng-template #footer>
        <app-rodape-dialogo item="condição" [editando]="editMode()" [salvando]="saving()"
          [bloqueio]="motivoDoBloqueio()" (salvar)="save()" (criarOutro)="salvarECriarOutro()" (cancelar)="cancelar()" />
      </ng-template>
    </p-dialog>

    <p-confirmDialog />
  `,
})
export class CondicoesConfigComponent extends ConfigSimplesBase<CondicaoConfig, CondicaoConfigService> {
  protected override service = inject(CondicaoConfigService);
  private readonly configApi = inject(ConfigApiService);
  private readonly partes = inject(PartesJogoService);
  private readonly dialogo = viewChild<Dialog>('dialogo');

  protected override readonly feminino = true;
  protected readonly duracoes = DURACOES;

  protected readonly efeitos = signal<Linha[]>([]);
  protected readonly criandoPadrao = signal(false);
  private readonly listas = signal<Record<ListaDeAlvo, { id: number; nome: string }[]>>(
    { ATRIBUTO: [], APTIDAO: [], BONUS: [] });

  protected readonly columns: ConfigTableColumn[] = [
    { field: 'nome', header: 'Nome' },
    { field: 'duracao', header: 'Duração' },
    { field: 'muda', header: 'Muda' },
    { field: 'quemAplica', header: 'Quem aplica' },
  ];

  protected readonly linhas = computed(() => {
    const busca = this.searchQuery().toLowerCase().trim();
    return this.items()
      .filter((c) => !busca || c.nome.toLowerCase().includes(busca))
      .map((c) => ({ ...c, duracao: this.duracaoEmTexto(c), muda: this.efeitosEmTexto(c), quemAplica: c.jogadorPodeAplicar ? 'Também o jogador' : 'Só o Mestre' }));
  });

  protected override dadosDeApoio(jogoId: number) {
    return forkJoin({
      ATRIBUTO: this.configApi.listAtributos(jogoId),
      APTIDAO: this.configApi.listAptidoes(jogoId),
      BONUS: this.configApi.listBonus(jogoId),
    }).pipe(tap((listas) => this.listas.set(listas)));
  }

  protected override limparDadosDeApoio(): void {
    this.listas.set({ ATRIBUTO: [], APTIDAO: [], BONUS: [] });
  }

  protected getEntityName(): string { return 'Condição'; }
  protected getEntityNamePlural(): string { return 'Condições'; }

  protected buildForm(): FormGroup {
    return this.fb.group({
      nome: [''],
      cor: [COR_INICIAL, [Validators.required, Validators.pattern(/^#[0-9A-Fa-f]{6}$/)]],
      descricao: ['', [Validators.maxLength(500)]],
      duracaoTipo: ['ATE_RETIRAR'],
      duracaoRodadas: [null],
      acumula: [false],
      jogadorPodeAplicar: [false],
      danoPorRodada: [null],
      ordemExibicao: [null],
    });
  }

  protected override validadoresDoNome(): ValidatorFn[] {
    return [Validators.maxLength(50)];
  }

  override openDialog(item?: CondicaoConfig): void {
    super.openDialog(item);
    if (item) this.form.patchValue({ descricao: item.descricao ?? '' });
    this.efeitos.set((item?.efeitos ?? []).map(({ alvo, alvoConfigId, valor }) => ({ alvo, alvoConfigId, valor })));
  }

  adicionarEfeito(): void {
    this.efeitos.update((lista) => [...lista, { alvo: 'ATRIBUTO', alvoConfigId: null, valor: null }]);
    this.form.markAsDirty();
  }

  /** O "−" sozinho é o começo de um negativo: gravar vazio limparia o campo e o número entraria positivo */
  protected digitarValor(indice: number, valor: unknown): void {
    if (soSinalDeMenos(valor)) return;
    this.mudarEfeito(indice, { valor: this.comoNumero(valor as number) });
  }

  mudarEfeito(indice: number, mudanca: Partial<Linha>): void {
    const atual = this.efeitos()[indice];
    if (!atual || Object.entries(mudanca).every(([k, v]) => atual[k as keyof Linha] === v)) return;
    this.efeitos.update((lista) => lista.map((e, i) => (i === indice ? { ...e, ...mudanca } : e)));
    this.form.markAsDirty();
  }

  protected tirarEfeito(indice: number): void {
    this.efeitos.update((lista) => lista.filter((_, i) => i !== indice));
    this.form.markAsDirty();
  }

  /** Alvo de parte desligada não entra em efeito novo, mas o que já está gravado fica */
  protected alvosPara(atual: AlvoCondicao) {
    const jogoId = this.currentGameId();
    return ALVOS.filter((a) => a.valor === atual || !a.parte || this.partes.ligada(a.parte, jogoId));
  }

  protected opcoesDoAlvo(alvo: AlvoCondicao): { id: number; nome: string }[] | null {
    return temLista(alvo) ? this.listas()[alvo] : null;
  }

  motivoDoEfeito(): string | null {
    const i = this.efeitos().findIndex((e) => e.valor === null || (temLista(e.alvo) && e.alvoConfigId === null));
    return i < 0 ? null : `Complete ou tire o efeito ${i + 1}: falta o alvo ou o valor.`;
  }

  protected override motivoDoBloqueio(): string | null {
    const { duracaoTipo, duracaoRodadas } = this.form.value;
    if (duracaoTipo === 'RODADAS' && !duracaoRodadas) return 'Informe quantas rodadas a condição dura.';
    return this.motivoDoEfeito();
  }

  protected override montarDados(): Record<string, unknown> {
    const dados = super.montarDados();
    const { nome, descricao, duracaoTipo, duracaoRodadas, danoPorRodada } = this.form.value;
    return {
      ...dados,
      nome: nome.trim(),
      descricao: descricao?.trim() ?? '',
      duracaoRodadas: duracaoTipo === 'RODADAS' ? duracaoRodadas : null,
      // Na edição o nulo seria ignorado pelo servidor; 0 limpa
      danoPorRodada: danoPorRodada ?? (this.editMode() ? 0 : null),
      efeitos: this.efeitos().map((e): EfeitoCondicaoConfig => ({
        alvo: e.alvo, alvoConfigId: temLista(e.alvo) ? e.alvoConfigId : null, valor: e.valor!,
      })),
    };
  }

  protected override pedidoDeOrdem(jogoId: number, pedido: ReordenarRequest): Observable<void> {
    return this.configApi.reordenarCondicoes(jogoId, pedido);
  }

  /** Fechar por Cancelar, X, Esc ou voltar: pergunta antes de perder o que foi preenchido */
  protected cancelar(): void {
    // Enviando, "Descartar" enganaria: a condição seria gravada do mesmo jeito
    if (this.saving()) return;
    if (!this.form.dirty) return this.closeDrawer();
    this.confirmationService.confirm({
      header: 'Descartar as alterações?',
      message: 'O que você preencheu ainda não foi salvo.',
      acceptButtonProps: { label: 'Descartar' },
      rejectButtonProps: { label: 'Continuar editando', severity: 'secondary', outlined: true },
      accept: () => this.closeDrawer(),
    });
  }

  override onDrawerVisibleChange(visivel: boolean): void {
    if (visivel || !this.drawerVisible()) return;
    this.cancelar();
    // o p-dialog já se escondeu sozinho: mostra de novo enquanto pergunta
    const dialogo = this.dialogo();
    if (this.drawerVisible() && dialogo) dialogo.visible = true;
  }

  protected criarPadrao(): void {
    const jogoId = this.currentGameId();
    if (!jogoId || this.criandoPadrao()) return;
    this.criandoPadrao.set(true);
    this.configApi.criarCondicoesPadrao(jogoId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (criadas) => {
        this.criandoPadrao.set(false);
        this.toastService.success(`${criadas.length} condições criadas`, 'Sucesso');
        this.loadData();
      },
      // O toast do erro vem do interceptor
      error: () => this.criandoPadrao.set(false),
    });
  }

  protected corDoSeletor(): string {
    const cor = String(this.form.value.cor ?? '');
    return (/^#[0-9A-Fa-f]{6}$/.test(cor) ? cor : COR_INICIAL).slice(1);
  }

  protected escolherCor(valor: string): void {
    if (!valor) return;
    const cor = `#${valor.replace('#', '').toUpperCase()}`;
    if (cor === String(this.form.value.cor).toUpperCase()) return;
    this.form.patchValue({ cor });
    this.form.markAsDirty();
  }

  /** O p-inputnumber só entrega o valor ao sair do campo; Enter salva antes disso */
  protected aoDigitar(campo: string, valor: string | number | null | undefined): void {
    this.form.get(campo)!.setValue(this.comoNumero(valor), { emitModelToViewChange: false });
    this.form.markAsDirty();
  }

  protected comoNumero(valor: string | number | null | undefined): number | null {
    return valor === null || valor === undefined || valor === '' || Number.isNaN(Number(valor)) ? null : Number(valor);
  }

  private duracaoEmTexto(c: CondicaoConfig): string {
    if (c.duracaoTipo === 'RODADAS') return c.duracaoRodadas === 1 ? '1 rodada' : `${c.duracaoRodadas} rodadas`;
    return c.duracaoTipo === 'ATE_DESCANSAR' ? 'Até descansar' : 'Até retirar';
  }

  private efeitosEmTexto(c: CondicaoConfig): string | null {
    const nomes = (c.efeitos ?? []).map((e) => {
      const nome = temLista(e.alvo)
        ? this.listas()[e.alvo].find((o) => o.id === e.alvoConfigId)?.nome
        : ALVOS.find((a) => a.valor === e.alvo)?.rotulo;
      return `${nome ?? '…'} ${comSinal(e.valor)}`;
    });
    if (c.danoPorRodada) nomes.push(`${c.danoPorRodada} de dano por rodada`);
    return nomes.join(' · ') || null;
  }
}
