import { HttpContext } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, Injector, Input, OnInit, output, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, FormRecord, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { Observable } from 'rxjs';
import { ConfirmationService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { TextareaModule } from 'primeng/textarea';

import { CompanheiroModeloConfig } from '@core/models/companheiro-modelo-config.model';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { FichasApiService } from '@core/services/api/fichas-api.service';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { SKIP_ERROR_INTERCEPTOR } from '@core/tokens/skip-error.token';
import { Ficha, PontosDaFicha, SaldoDePontos, semLimiteDePontos } from '@models/ficha.model';
import { AuthService } from '@services/auth.service';
import { ToastService } from '@services/toast.service';
import { BarraSaldoComponent } from '@shared/components/barra-saldo/barra-saldo.component';
import { DetalheGavetaComponent } from '@shared/components/detalhe/detalhe-gaveta.component';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';

interface Atributo {
  id: number;
  nome: string;
  sigla: string;
}

interface ErroApi {
  status?: number;
  error?: { message?: string; errors?: Record<string, string> | null };
}

/** O erro aparece dentro do diálogo; o toast do interceptor seria um segundo aviso */
const semToast = () => new HttpContext().set(SKIP_ERROR_INTERCEPTOR, true);

const preenchido = (controle: { value: string }) => (controle.value.trim() ? null : { obrigatorio: true });

/**
 * Criar e editar companheiro, sem o assistente. Quem abre cria o componente com `@if` e o destrói
 * em `fechou`, `criado` ou `salvo`.
 */
@Component({
  selector: 'app-companheiro-dialogo',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    VOLTAR_FECHA, FormsModule, ReactiveFormsModule, ButtonModule, ConfirmDialogModule, DialogModule,
    InputNumberModule, InputTextModule, MessageModule, SelectModule, TextareaModule, BarraSaldoComponent, DetalheGavetaComponent,
  ],
  providers: [ConfirmationService],
  template: `
    <p-dialog
      [header]="ficha ? 'Editar companheiro' : 'Novo companheiro'"
      [visible]="true"
      (visibleChange)="fechar()"
      [modal]="true"
      [draggable]="false"
      [resizable]="false"
      [closable]="!enviando()"
      [style]="{ width: '38rem', maxWidth: '95vw' }"
    >
      <form [formGroup]="form" novalidate class="flex flex-column gap-3">
        @if (metadeSalva(); as metade) {
          <p-message severity="warn">{{ metade.aviso }} {{ erro() }}</p-message>
        } @else if (erro()) {
          <p-message severity="error">{{ erro() }}</p-message>
        }
        @if (jaCriados(); as lista) {
          <p class="m-0">
            @if (lista.length) {
              Companheiros de {{ donoNome }} agora: {{ lista.join(', ') }}.
            } @else {
              {{ donoNome }} ainda não tem companheiro.
            }
          </p>
        }

        @if (maximo(); as limite) {
          <p class="m-0" role="status">{{ donoNome }} já tem o máximo de companheiros ({{ limite }}).</p>
        } @else {
        @if (opcoes().length) {
          <div class="flex flex-column gap-2">
            <label for="companheiro-modelo" class="font-semibold">A partir de</label>
            <p-select inputId="companheiro-modelo" [options]="opcoes()" optionLabel="nome" optionValue="id"
                      [ngModel]="modeloId()" [ngModelOptions]="{ standalone: true }"
                      (ngModelChange)="escolherModelo($event)" placeholder="Do zero" appendTo="body" [fluid]="true" />
            <p-button class="align-self-start" styleClass="ver-modelo" [label]="modeloId() === null ? 'Ver os modelos' : 'Ver detalhes'"
                      severity="secondary" [text]="true" (onClick)="verModelo()" />
          </div>
        }

        <div class="flex flex-column gap-2">
          <label for="companheiro-nome" class="font-semibold">Nome *</label>
          <input pInputText id="companheiro-nome" formControlName="nome" maxlength="100" autocomplete="off" class="w-full" (keydown.enter)="$event.preventDefault(); enviar()"
                 [attr.aria-invalid]="!!erroDe('nome')" aria-describedby="companheiro-nome-erro" />
          @if (erroDe('nome'); as texto) {
            <small id="companheiro-nome-erro" class="p-error">{{ texto }}</small>
          }
        </div>

        <div class="flex flex-column gap-2">
          <label for="companheiro-tipo" class="font-semibold">Tipo *</label>
          <input pInputText id="companheiro-tipo" formControlName="tipo" maxlength="40" autocomplete="off" class="w-full" (keydown.enter)="$event.preventDefault(); enviar()"
                 [attr.aria-invalid]="!!erroDe('tipo')" aria-describedby="companheiro-tipo-apoio companheiro-tipo-erro" />
          <small id="companheiro-tipo-apoio" class="text-color-secondary">O que ele é. Ex.: Águia, Lobo, Cavalo</small>
          @if (erroDe('tipo'); as texto) {
            <small id="companheiro-tipo-erro" class="p-error">{{ texto }}</small>
          }
        </div>

        <div class="flex flex-column gap-2">
          <label for="companheiro-descricao" class="font-semibold">Descrição</label>
          <textarea pTextarea id="companheiro-descricao" formControlName="descricao" rows="3" maxlength="2000"
                    class="w-full"></textarea>
          @if (erroDe('descricao'); as texto) {
            <small class="p-error">{{ texto }}</small>
          }
        </div>

        @if (mestre) {
          <fieldset class="border-none p-0 m-0">
            <legend class="font-semibold p-0 mb-2">Atributos</legend>
            @if (falhaAtributos()) {
              <div class="flex flex-wrap align-items-center gap-2">
                <p-message severity="error">Não foi possível carregar os atributos.</p-message>
                <p-button label="Tentar novamente" [text]="true" (onClick)="carregarAtributos()" />
              </div>
            }
            @if (pontos(); as p) {
              <app-barra-saldo class="mb-3" tipo="atributo" [restantes]="sobraDeAtributo()" [total]="p.atributo.total" [semLimite]="semLimite" />
            }
            <div class="grid" formGroupName="atributos">
              @for (a of lista(); track a.id) {
                <div class="col-6 flex flex-column gap-2">
                  <label [for]="'companheiro-attr-' + a.id">{{ a.nome }} ({{ a.sigla }})</label>
                  <p-inputnumber [inputId]="'companheiro-attr-' + a.id" [formControlName]="'' + a.id"
                                 [min]="0" [max]="tetoDoCampo(atributos, a.id, sobraDeAtributo())" [useGrouping]="false" styleClass="w-full" inputStyleClass="w-full"
                                 (onInput)="aoDigitar(a.id, $event.value)" />
                  @if (abaixoDoModelo(a.id); as da) {
                    <small class="text-color-secondary">No nível {{ nivel }} o modelo já dá {{ da }}.</small>
                  }
                </div>
              }
            </div>
          </fieldset>
        }

        @if (comAptidoes) {
          <fieldset class="border-none p-0 m-0">
            <legend class="font-semibold p-0 mb-2">Aptidões</legend>
            @if (falhaAptidoes()) {
              <div class="flex flex-wrap align-items-center gap-2">
                <p-message severity="error">Não foi possível carregar as aptidões.</p-message>
                <p-button label="Tentar novamente" [text]="true" (onClick)="carregarAptidoes()" />
              </div>
            }
            @if (pontos()?.aptidao; as p) {
              <app-barra-saldo class="mb-3" tipo="aptidão" [restantes]="sobraDeAptidao()" [total]="p.total" [semLimite]="semLimite" />
            }
            <div class="grid" formGroupName="aptidoes">
              @for (a of listaAptidoes(); track a.id) {
                <div class="col-6 flex flex-column justify-content-between gap-2">
                  <label [for]="'companheiro-apt-' + a.id">{{ a.nome }}</label>
                  <p-inputnumber [inputId]="'companheiro-apt-' + a.id" [formControlName]="'' + a.id"
                                 [min]="0" [max]="tetoDoCampo(aptidoes, a.id, sobraDeAptidao())" [useGrouping]="false" styleClass="w-full" inputStyleClass="w-full"
                                 (onInput)="aoDigitarAptidao(a.id, $event.value)" />
                </div>
              }
            </div>
          </fieldset>
        }

        @if (!ficha) {
          <p class="m-0 text-color-secondary">Nasce no nível {{ nivel }}, o mesmo de {{ donoNome }}, com a vida cheia.</p>
        }
        }
      </form>
      <ng-template #footer>
        <p-button [label]="maximo() ? 'Fechar' : 'Cancelar'" severity="secondary" [outlined]="true"
                  [disabled]="enviando()" (onClick)="fechar()" />
        @if (!maximo()) {
          <p-button [label]="ficha ? 'Salvar' : 'Criar companheiro'" [loading]="enviando()"
                    (onClick)="enviar()" />
        }
      </ng-template>
    </p-dialog>

    <app-detalhe-gaveta [sobreposta]="true" [jogoId]="jogoId" tipo="companheiroModelo" [linhas]="modelos" [itens]="modelos"
      [daTela]="{ atributos: lista() }" [indice]="modeloVisto()" (indiceMudou)="modeloVisto.set($event)" (fechou)="modeloVisto.set(null)" />

    <p-confirmDialog />
  `,
  styles: [`
    app-barra-saldo { --placar-fundo: var(--p-dialog-background); --placar-topo: 0; }
    :host ::ng-deep p-inputnumber,
    :host ::ng-deep .p-inputnumber { width: 100%; }
    input, :host ::ng-deep p-inputnumber input, :host ::ng-deep p-select, :host ::ng-deep .ver-modelo { min-height: 44px; }
    :host ::ng-deep p-select .p-select-label { align-self: center; }
  `],
})
export class CompanheiroDialogoComponent implements OnInit {
  private readonly api = inject(FichasApiService);
  private readonly configApi = inject(ConfigApiService);
  private readonly toast = inject(ToastService);
  private readonly partes = inject(PartesJogoService);
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);
  private readonly confirmacao = inject(ConfirmationService);

  @Input() jogoId!: number;
  @Input() donoId!: number;
  @Input() donoNome = '';
  @Input() nivel = 1;
  /** O companheiro em edição; nulo cria um novo */
  @Input() ficha: Ficha | null = null;
  /** Só o Mestre mexe nos atributos */
  @Input() mestre = false;

  criado = output<number>();
  salvo = output<void>();
  fechou = output<void>();

  protected atributos = new FormRecord<FormControl<number | null>>({});
  protected aptidoes = new FormRecord<FormControl<number | null>>({});
  protected form = new FormGroup({
    nome: new FormControl('', { nonNullable: true, validators: [preenchido, Validators.maxLength(100)] }),
    tipo: new FormControl('', { nonNullable: true, validators: [preenchido, Validators.maxLength(40)] }),
    descricao: new FormControl('', { nonNullable: true }),
    atributos: this.atributos,
    aptidoes: this.aptidoes,
  });

  /** Só na edição e do Mestre; sem a resposta, quem confere é o servidor */
  protected pontos = signal<PontosDaFicha | null>(null);
  protected semLimite = false;
  private readonly mudou = toSignal(this.form.valueChanges);
  protected sobraDeAtributo = computed(() => {
    this.mudou();
    return this.sobra(this.pontos()?.atributo, this.atributos, this.lista(), this.antes);
  });
  protected sobraDeAptidao = computed(() => {
    this.mudou();
    return this.sobra(this.pontos()?.aptidao, this.aptidoes, this.listaAptidoes(), this.aptidoesAntes);
  });

  /** O saldo gravado menos o que mudou aqui */
  private sobra(
    saldo: SaldoDePontos | null | undefined, controles: FormRecord<FormControl<number | null>>,
    lista: { id: number }[], antes: Record<string, number>,
  ): number {
    return (saldo?.saldo ?? 0) - lista.reduce((s, { id }) => s + (controles.controls[id]?.value ?? 0) - (antes[id] ?? 0), 0);
  }

  /** Para no que ainda cabe; quem já passou só diminui */
  protected tetoDoCampo(controles: FormRecord<FormControl<number | null>>, id: number, sobra: number): number {
    if (this.semLimite || !this.pontos()) return 999;
    return Math.max(0, Math.min(999, (controles.controls[id]?.value ?? 0) + sobra));
  }

  /** Só na criação e do Mestre: "Do zero" não tem id */
  protected modelos: CompanheiroModeloConfig[] = [];
  /** Posição do modelo aberto só para ver */
  protected modeloVisto = signal<number | null>(null);
  protected opcoes = signal<{ id: number | null; nome: string }[]>([]);
  protected modeloId = signal<number | null>(null);
  /** O tipo que um modelo escreveu; o digitado à mão não se troca */
  private tipoDoModelo: string | null = null;

  /** Preenchido quando o dono já está no limite: não há o que preencher */
  protected maximo = signal<number | null>(null);
  protected lista = signal<Atributo[]>([]);
  protected enviando = signal(false);
  protected tentou = signal(false);
  protected erro = signal<string | null>(null);
  protected errosDeCampo = signal<Record<string, string>>({});
  protected falhaAtributos = signal(false);
  protected listaAptidoes = signal<{ id: number; nome: string }[]>([]);
  protected falhaAptidoes = signal(false);
  /** Parte dos pedidos passou e o da etapa não: repetir começa por ela */
  protected metadeSalva = signal<{ etapa: 'atributos' | 'aptidoes'; aviso: string } | null>(null);
  /** Depois de um POST sem resposta: o que o servidor já tem */
  protected jaCriados = signal<string[] | null>(null);

  /** O que os atributos valiam ao abrir; na criação, tudo zero */
  private antes: Record<string, number> = {};
  private aptidoesAntes: Record<string, number> = {};
  private gravouAtributos = false;
  /** Só na edição e do Mestre: é a única entrada para as aptidões de um companheiro */
  protected comAptidoes = false;

  ngOnInit(): void {
    if (this.ficha) {
      this.form.patchValue({
        nome: this.ficha.nome,
        tipo: this.ficha.tipoCompanheiro ?? '',
        descricao: this.ficha.descricao ?? '',
      });
    }
    if (!this.ficha) this.conferirLimite();
    if (!this.ficha && this.mestre) this.carregarModelos();
    if (this.mestre) this.carregarAtributos();
    this.semLimite = semLimiteDePontos(this.ficha);
    if (this.ficha && this.mestre) this.carregarPontos(this.ficha.id);
    this.comAptidoes = !!this.ficha && this.mestre && this.partes.ligada('APTIDOES', this.jogoId);
    if (this.comAptidoes) this.carregarAptidoes();
  }

  /** Mortos e abandonados não contam. Se a leitura falhar, quem recusa é o servidor. */
  private conferirLimite(): void {
    const limite = this.partes.limiteCompanheiros(this.jogoId);
    if (limite === null) return;
    this.api
      .listCompanheiros(this.jogoId, this.donoId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (lista) => {
          const vivos = lista.filter((c) => c.status !== 'MORTA' && c.status !== 'ABANDONADA').length;
          if (vivos >= limite) this.maximo.set(limite);
        },
        error: () => undefined,
      });
  }

  /** Sem os modelos, o diálogo segue "Do zero": a leitura que falha não avisa */
  private carregarModelos(): void {
    this.configApi
      .listCompanheiroModelos(this.jogoId, semToast())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (modelos) => {
          if (!modelos.length) return;
          this.modelos = modelos;
          this.opcoes.set([{ id: null, nome: 'Do zero' }, ...modelos]);
        },
        error: () => undefined,
      });
  }

  private get modelo(): CompanheiroModeloConfig | undefined {
    return this.modelos.find((m) => m.id === this.modeloId());
  }

  /** Em "Do zero", começa pelo primeiro */
  protected verModelo(): void {
    this.modeloVisto.set(Math.max(0, this.modelos.findIndex((m) => m.id === this.modeloId())));
  }

  protected escolherModelo(id: number | null): void {
    const atual = this.modeloId();
    if (id === atual) return;
    if (!this.mudados().length) {
      this.usarModelo(id);
      return;
    }
    // O select já mostra o novo; volta ao atual até a pessoa decidir
    this.modeloId.set(id);
    this.confirmacao.confirm({
      header: 'Trocar de modelo?',
      message: 'Ao trocar, os números que você mudou se perdem.',
      acceptButtonProps: { label: 'Trocar' },
      rejectButtonProps: { label: 'Manter os meus', severity: 'secondary', outlined: true },
      accept: () => {
        this.modeloId.set(atual);
        this.usarModelo(id);
      },
      reject: () => this.modeloId.set(atual),
    });
  }

  /** O nome fica; os atributos passam a ser os do modelo, e o tipo se ninguém o digitou */
  private usarModelo(id: number | null): void {
    this.modeloId.set(id);
    const tipo = this.form.controls.tipo;
    if (!tipo.value.trim() || tipo.value === this.tipoDoModelo) {
      this.tipoDoModelo = this.modelo?.nome ?? null;
      tipo.setValue(this.tipoDoModelo ?? '');
    }
    this.preencherAtributos();
  }

  private preencherAtributos(): void {
    for (const { id } of this.lista()) {
      const total = (this.modelo?.valoresAtributo.find((v) => v.atributoId === id)?.valorBase ?? 0) + this.crescimento(id);
      this.antes[id] = total;
      this.atributos.controls[id].setValue(total);
    }
  }

  /** O que o modelo soma até o nível do dono; o servidor guarda isso à parte da base */
  private crescimento(atributoId: number): number {
    const porNivel = this.modelo?.valoresAtributo.find((v) => v.atributoId === atributoId)?.porNivel ?? 0;
    return porNivel * (this.nivel - 1);
  }

  protected abaixoDoModelo(atributoId: number): number | null {
    const crescimento = this.crescimento(atributoId);
    const digitado = this.atributos.controls[atributoId]?.value ?? 0;
    return digitado < crescimento ? crescimento : null;
  }

  /** O p-inputnumber só entrega o valor ao sair do campo */
  protected aoDigitar(atributoId: number, valor: string | number | null | undefined): void {
    this.atributos.controls[atributoId]?.setValue(typeof valor === 'number' ? valor : null, { emitModelToViewChange: false });
  }

  protected aoDigitarAptidao(id: number, valor: string | number | null | undefined): void {
    this.aptidoes.controls[id]?.setValue(typeof valor === 'number' ? valor : null, { emitModelToViewChange: false });
  }

  private carregarPontos(id: number): void {
    this.api.getFichaResumo(id, semToast()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (resumo) => this.pontos.set(resumo.pontos ?? null),
      error: () => undefined,
    });
  }

  protected carregarAptidoes(): void {
    this.falhaAptidoes.set(false);
    this.api
      .getAptidoes(this.ficha!.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (lista) => {
          for (const a of lista) {
            this.aptidoesAntes[a.aptidaoConfigId] = a.base;
            this.aptidoes.addControl(String(a.aptidaoConfigId), new FormControl<number | null>(a.base));
          }
          this.listaAptidoes.set(lista.map((a) => ({ id: a.aptidaoConfigId, nome: a.aptidaoNome })));
        },
        error: () => this.falhaAptidoes.set(true),
      });
  }

  protected carregarAtributos(): void {
    this.falhaAtributos.set(false);
    // Na edição os valores vêm da ficha; na criação, só os nomes vêm da configuração
    const pedido: Observable<object[]> = this.ficha
      ? this.api.getAtributos(this.ficha.id)
      : this.configApi.listAtributos(this.jogoId);
    pedido.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (resposta) => {
        const lista = (resposta as Record<string, unknown>[]).map((a) => ({
          id: (a['atributoConfigId'] ?? a['id']) as number,
          nome: (a['atributoNome'] ?? a['nome']) as string,
          sigla: (a['atributoAbreviacao'] ?? a['abreviacao']) as string,
          base: (a['base'] as number | undefined) ?? 0,
        }));
        for (const a of lista) {
          this.antes[a.id] = a.base;
          this.atributos.addControl(String(a.id), new FormControl<number | null>(a.base));
        }
        this.lista.set(lista);
        // O modelo pode ter sido escolhido antes de os atributos chegarem
        if (this.modelo) this.preencherAtributos();
      },
      error: () => this.falhaAtributos.set(true),
    });
  }

  protected erroDe(campo: 'nome' | 'tipo' | 'descricao'): string | null {
    const doServidor = this.errosDeCampo()[campo];
    if (doServidor) return doServidor;
    if (!this.tentou() || campo === 'descricao' || this.form.controls[campo].disabled) return null;
    return this.form.controls[campo].errors ? `Informe o ${campo}.` : null;
  }

  protected enviar(): void {
    // Marcado na hora: o segundo toque de um toque duplo chega antes de a tela redesenhar
    if (this.enviando() || this.maximo()) return;
    this.tentou.set(true);
    if (!this.metadeSalva() && this.form.invalid) {
      document.getElementById(this.form.controls.nome.invalid ? 'companheiro-nome' : 'companheiro-tipo')?.focus();
      return;
    }
    this.erro.set(null);
    this.errosDeCampo.set({});
    this.jaCriados.set(null);
    this.enviando.set(true);

    const etapa = this.metadeSalva()?.etapa;
    if (!this.ficha) this.criar();
    else if (etapa === 'atributos') this.gravarAtributos(this.ficha.id);
    else if (etapa === 'aptidoes') this.gravarAptidoes(this.ficha.id);
    else this.salvar(this.ficha.id);
  }

  protected fechar(): void {
    if (this.enviando()) return;
    if (this.metadeSalva()) this.salvo.emit();
    else this.fechou.emit();
  }

  private mudados(): { atributoConfigId: number; base: number }[] {
    return this.lista()
      .map((a) => ({ atributoConfigId: a.id, base: this.atributos.controls[String(a.id)].value ?? 0 }))
      .filter((a) => a.base !== this.antes[a.atributoConfigId]);
  }

  private aptidoesMudadas(): { aptidaoConfigId: number; base: number }[] {
    return this.listaAptidoes()
      .map((a) => ({ aptidaoConfigId: a.id, base: this.aptidoes.controls[String(a.id)].value ?? 0 }))
      .filter((a) => a.base !== this.aptidoesAntes[a.aptidaoConfigId]);
  }

  private textos() {
    const { nome, tipo, descricao } = this.form.getRawValue();
    return { nome: nome.trim(), tipo: tipo.trim(), descricao: descricao.trim() };
  }

  private criar(): void {
    const { nome, tipo, descricao } = this.textos();
    // A tela mostra o total; o servidor recebe a base e soma o crescimento do modelo
    const atributos = this.mudados().map((a) => ({
      ...a,
      base: Math.max(0, a.base - this.crescimento(a.atributoConfigId)),
    }));
    const modelo = this.modelo;
    this.api
      .criarCompanheiro(this.donoId, {
        nome,
        ...(modelo && { modeloId: modelo.id }),
        ...(tipo !== modelo?.nome && { tipo }),
        ...(descricao && { descricao }),
        ...(atributos.length && { atributos }),
      }, semToast())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (ficha) => {
          this.enviando.set(false);
          this.toast.success(`${nome} criado.`);
          this.criado.emit(ficha.id);
        },
        error: (erro: ErroApi) => {
          this.falhou(erro);
          if (!erro.status || erro.status === 504) this.conferir();
        },
      });
  }

  /** Sem resposta não se repete o POST: ele pode ter chegado, e repetir criaria outro */
  private conferir(): void {
    this.erro.set('Sem resposta. Confira se ele já foi criado.');
    this.api
      .listCompanheiros(this.jogoId, this.donoId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (lista) => this.jaCriados.set(lista.map((c) => `${c.nome} · ${c.tipoCompanheiro}`)),
        error: () => undefined,
      });
  }

  private salvar(id: number): void {
    const { nome, tipo, descricao } = this.textos();
    this.api
      .updateFicha(id, { nome, tipoCompanheiro: tipo, descricao }, semToast())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.gravarAtributos(id),
        error: (erro) => this.falhou(erro),
      });
  }

  private gravarAtributos(id: number): void {
    const atributos = this.mestre ? this.mudados() : [];
    if (!atributos.length) {
      this.gravarAptidoes(id);
      return;
    }
    this.api
      .atualizarAtributos(id, atributos, semToast())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.gravouAtributos = true;
          this.gravarAptidoes(id);
        },
        error: (erro) => this.parou(erro, 'atributos',
          'Nome, tipo e descrição foram salvos. '
          + (this.aptidoesMudadas().length ? 'Os atributos e as aptidões não.' : 'Os atributos não.')),
      });
  }

  private gravarAptidoes(id: number): void {
    const aptidoes = this.aptidoesMudadas();
    if (!aptidoes.length) {
      this.terminar();
      return;
    }
    this.api
      .atualizarAptidoes(id, aptidoes, semToast())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.terminar(),
        error: (erro) => this.parou(erro, 'aptidoes',
          (this.gravouAtributos ? 'Nome, tipo, descrição e atributos' : 'Nome, tipo e descrição')
          + ' foram salvos. As aptidões não.'),
      });
  }

  /** Os textos já foram gravados: os campos deles travam */
  private parou(erro: ErroApi, etapa: 'atributos' | 'aptidoes', aviso: string): void {
    this.metadeSalva.set({ etapa, aviso });
    for (const campo of ['nome', 'tipo', 'descricao'] as const) this.form.controls[campo].disable();
    this.falhou(erro);
  }

  private terminar(): void {
    this.enviando.set(false);
    this.toast.success('Companheiro salvo.');
    this.salvo.emit();
  }

  private falhou(erro: ErroApi): void {
    this.enviando.set(false);
    // Sem o interceptor, a sessão expirada é tratada aqui, do mesmo jeito que lá
    if (erro.status === 401) {
      this.injector.get(AuthService).expirarSessao(this.router.url);
      this.toast.info('Sua sessão expirou. Faça login novamente.');
      this.router.navigate(['/login']);
      return;
    }
    const doServidor = erro.error?.errors ?? {};
    const campos: Record<string, string> = {};
    const semCampo: string[] = [];
    for (const [campo, texto] of Object.entries(doServidor)) {
      const nome = campo === 'tipoCompanheiro' ? 'tipo' : campo;
      if (['nome', 'tipo', 'descricao'].includes(nome)) campos[nome] = texto;
      else semCampo.push(texto);
    }
    this.errosDeCampo.set(campos);
    if (Object.keys(campos).length && !semCampo.length) return;
    this.erro.set(
      semCampo.join('; ') ||
      (erro.status === 0
        ? 'Sem conexão com o servidor. Verifique sua internet.'
        : (erro.error?.message ?? 'Não foi possível salvar. Tente de novo.')),
    );
  }
}
