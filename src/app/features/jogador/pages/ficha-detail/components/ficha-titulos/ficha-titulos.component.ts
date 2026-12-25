import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ConfirmationService } from '@openng/optimus-ui/api';
import { ButtonModule } from '@openng/optimus-ui/button';
import { ConfirmDialogModule } from '@openng/optimus-ui/confirmdialog';
import { Dialog, DialogModule } from '@openng/optimus-ui/dialog';
import { InputTextModule } from '@openng/optimus-ui/inputtext';
import { RadioButtonModule } from '@openng/optimus-ui/radiobutton';
import { SelectModule } from '@openng/optimus-ui/select';
import { SelectButtonModule } from '@openng/optimus-ui/selectbutton';
import { SkeletonModule } from '@openng/optimus-ui/skeleton';
import { TextareaModule } from '@openng/optimus-ui/textarea';
import { Observable } from 'rxjs';

import { FichaTitulo } from '@core/models/ficha-titulo.model';
import { VantagemConfig } from '@core/models/vantagem-config.model';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { FichasApiService } from '@core/services/api/fichas-api.service';
import { AjudaComponent } from '@shared/ajuda/ajuda.component';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';

const NENHUM = 'nenhum';
const chaveDe = (t: FichaTitulo) => `${t.tipo}-${t.id}`;

/** Títulos do personagem: o Mestre dá e retira; o dono escolhe qual aparece junto do nome. */
@Component({
  selector: 'app-ficha-titulos',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    VOLTAR_FECHA,
    FormsModule, AjudaComponent, ButtonModule, ConfirmDialogModule, DialogModule, InputTextModule,
    RadioButtonModule, SelectModule, SelectButtonModule, SkeletonModule, TextareaModule,
  ],
  providers: [ConfirmationService],
  template: `
    @if (isMestre() || titulos()?.length || falhou()) {
      <section aria-label="Títulos">
        <div class="flex align-items-center gap-1">
          <h3 class="text-xl font-semibold m-0">Títulos</h3>
          <app-ajuda chave="ficha.titulos" />
        </div>

        @if (falhou()) {
          <div role="alert" class="flex flex-column align-items-start gap-2">
            <span>Não foi possível carregar os títulos.</span>
            <p-button label="Tentar novamente" severity="secondary" [outlined]="true" (onClick)="carregar()" />
          </div>
        } @else if (titulos() === null) {
          <div aria-busy="true"><p-skeleton height="3rem" /></div>
        } @else {
          <ul class="list-none m-0 p-0">
            @for (t of titulos(); track t.tipo + t.id) {
              <li class="flex align-items-center gap-3 py-2 border-bottom-1 surface-border linha">
                @if (podeEditar()) {
                  <p-radiobutton [inputId]="idDe(chave(t))" [name]="nomeDoGrupo()" [value]="chave(t)"
                    [ngModel]="marcado()" (ngModelChange)="escolher($event)" [disabled]="gravando()" />
                }
                <label class="flex-1 min-w-0 quebra" [for]="podeEditar() ? idDe(chave(t)) : null">
                  <span class="block font-semibold">{{ t.nome }}</span>
                  @if (t.descricao) {
                    <span class="block text-sm text-color-secondary">{{ t.descricao }}</span>
                  }
                  @if (t.exibido) {
                    <span class="block text-sm text-color-secondary">Aparece junto do nome</span>
                  }
                </label>
                @if (isMestre()) {
                  <p-button label="Retirar" severity="secondary" [text]="true" [ariaLabel]="'Retirar ' + t.nome"
                    [loading]="retirando() === chave(t)" (onClick)="pedirRetirada(t)" />
                }
              </li>
            } @empty {
              <li class="text-color-secondary py-2">Sem títulos</li>
            }
            @if (podeEditar() && titulos()!.length) {
              <li class="flex align-items-center gap-3 py-2 linha">
                <p-radiobutton [inputId]="idDe('nenhum')" [name]="nomeDoGrupo()" value="nenhum"
                  [ngModel]="marcado()" (ngModelChange)="escolher($event)" [disabled]="gravando()" />
                <label class="flex-1" [for]="idDe('nenhum')">Nenhum</label>
              </li>
            }
          </ul>
          @if (isMestre()) {
            <p-button class="block mt-3" label="Dar título" icon="pi pi-plus" severity="secondary"
              [outlined]="true" [fluid]="true" (onClick)="abrir()" />
          }
        }
      </section>
    }

    @if (isMestre()) {
      <p-dialog header="Dar título" [visible]="aberto()" (visibleChange)="aoMudarVisivel($event)" [modal]="true"
        [draggable]="false" [resizable]="false" [style]="{ width: '30rem', maxWidth: '95vw' }" appendTo="body">
        @if (aberto()) {
          <div class="flex flex-column gap-3">
            <p-selectbutton ariaLabel="De onde vem o título" [options]="modos" optionLabel="rotulo" optionValue="id"
              [allowEmpty]="false" [fluid]="true" [ngModel]="modo()" (ngModelChange)="modo.set($event)" />
            @if (modo() === 'jogo' && erroConfigs()) {
              <div role="alert" class="flex flex-column align-items-start gap-2">
                <span>Não foi possível carregar os títulos do jogo.</span>
                <p-button label="Tentar novamente" severity="secondary" [outlined]="true" (onClick)="lerConfigs()" />
              </div>
            } @else if (modo() === 'jogo') {
              <div class="flex flex-column gap-2">
                <label for="titulo-do-jogo" class="font-semibold">Título</label>
                <p-select inputId="titulo-do-jogo" class="w-full" [options]="paraDar()" optionLabel="nome"
                  optionValue="id" placeholder="Escolha" appendTo="body" [filter]="true" filterBy="nome"
                  [loading]="configs() === null" emptyMessage="Nenhum título para dar"
                  [ngModel]="escolhido()" (ngModelChange)="escolhido.set($event)" />
              </div>
            } @else {
              <div class="flex flex-column gap-2">
                <label for="titulo-nome" class="font-semibold">Nome *</label>
                <input id="titulo-nome" pInputText class="w-full" maxlength="100" autocomplete="off"
                  placeholder="Ex: o Matador de Dragões" [ngModel]="nome()" (ngModelChange)="nome.set($event)" />
              </div>
              <div class="flex flex-column gap-2">
                <label for="titulo-descricao" class="font-semibold">Descrição</label>
                <textarea id="titulo-descricao" pTextarea class="w-full" rows="3" maxlength="500"
                  [ngModel]="descricao()" (ngModelChange)="descricao.set($event)"></textarea>
                <small class="text-color-secondary">
                  Sem bônus nem penalidade. Para ter efeito, cadastre em Vantagens.
                </small>
              </div>
            }
            @if (falta()) {
              <small class="text-color-secondary">{{ falta() }}</small>
            }
          </div>
        }
        <ng-template #footer>
          <p-button label="Cancelar" severity="secondary" [text]="true" (onClick)="fechar()" />
          <p-button label="Dar título" [loading]="salvando()" [disabled]="!!falta() || salvando()" (onClick)="dar()" />
        </ng-template>
      </p-dialog>
      <p-confirmdialog key="titulos" [style]="{ width: 'min(28rem, 92vw)', overflowWrap: 'anywhere' }"
        [position]="tela.celular() ? 'bottom' : 'center'" />
    }
  `,
  styles: `
    :host { display: block; max-width: 720px; }
    :host:empty { display: none; }
    .quebra { overflow-wrap: anywhere; }
    .linha { min-height: 44px; }
    label { min-height: 44px; display: flex; flex-direction: column; justify-content: center; }
    :host ::ng-deep .p-button { min-height: 44px; }
  `,
})
export class FichaTitulosComponent {
  private readonly api = inject(FichasApiService);
  private readonly configApi = inject(ConfigApiService);
  private readonly confirmacao = inject(ConfirmationService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly tela = inject(TelaCelular);

  fichaId = input.required<number>();
  jogoId = input.required<number>();
  isMestre = input(false);
  /** Dono ou Mestre: pode escolher qual aparece */
  podeEditar = input(false);
  /** Muda quando outra pessoa mexe na ficha */
  recarregar = input(0);

  exibidoMudou = output<string | null>();
  /** Um título entrou ou saiu: os números da ficha podem ter mudado */
  titulosMudaram = output<void>();

  protected readonly modos = [
    { id: 'jogo', rotulo: 'Do jogo' },
    { id: 'criar', rotulo: 'Criar na hora' },
  ];

  protected readonly titulos = signal<FichaTitulo[] | null>(null);
  protected readonly falhou = signal(false);
  protected readonly gravando = signal(false);
  protected readonly retirando = signal<string | null>(null);

  protected readonly aberto = signal(false);
  protected readonly salvando = signal(false);
  protected readonly modo = signal<'jogo' | 'criar'>('jogo');
  protected readonly configs = signal<VantagemConfig[] | null>(null);
  protected readonly erroConfigs = signal(false);
  protected readonly escolhido = signal<number | null>(null);
  protected readonly nome = signal('');
  protected readonly descricao = signal('');
  private readonly dialogo = viewChild(Dialog);

  /** O botão de escolha marcado */
  protected readonly marcado = computed(() => {
    const exibido = this.titulos()?.find((t) => t.exibido);
    return exibido ? chaveDe(exibido) : NENHUM;
  });

  /** Os títulos do jogo que a ficha ainda não tem */
  protected readonly paraDar = computed(() => {
    const tem = new Set(this.titulos()?.filter((t) => t.tipo === 'CADASTRADO').map((t) => t.nome));
    return (this.configs() ?? []).filter((c) => c.tipoVantagem === 'TITULO' && !tem.has(c.nome));
  });

  protected readonly falta = computed(() => {
    if (this.modo() === 'criar') return this.nome().trim() ? '' : 'Escreva o nome do título.';
    if (this.erroConfigs()) return 'Tente de novo ou crie na hora.';
    if (this.configs() === null) return 'Carregando os títulos do jogo.';
    if (!this.paraDar().length) {
      return 'Nenhum título do jogo para dar. Crie na hora ou cadastre em Vantagens, no tipo Título.';
    }
    return this.escolhido() === null ? 'Escolha o título.' : '';
  });

  protected readonly chave = chaveDe;

  /** Só a resposta do último pedido da lista vale */
  private pedido = 0;
  /** Muda ao abrir, ao fechar e ao trocar de ficha */
  private sessao = 0;
  private fichaCarregada: number | null = null;

  constructor() {
    effect(() => {
      const id = this.fichaId();
      this.recarregar();
      untracked(() => {
        if (id !== this.fichaCarregada) {
          this.fichaCarregada = id;
          this.titulos.set(null);
          this.gravando.set(false);
          this.retirando.set(null);
          this.descartar();
        }
        this.carregar();
      });
    });
  }

  protected idDe(chave: string): string {
    return `titulo-${this.fichaId()}-${chave}`;
  }

  protected nomeDoGrupo(): string {
    return `titulo-${this.fichaId()}`;
  }

  protected carregar(): void {
    const pedido = ++this.pedido;
    this.falhou.set(false);
    this.api.getTitulos(this.fichaId()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (lista) => {
        if (pedido !== this.pedido) return;
        this.titulos.set(lista);
        this.exibidoMudou.emit(lista.find((t) => t.exibido)?.nome ?? null);
      },
      error: () => {
        // Numa releitura, o que está na tela continua valendo
        if (pedido === this.pedido && this.titulos() === null) this.falhou.set(true);
      },
    });
  }

  /** Muda na hora; o servidor tem a palavra final na releitura */
  protected escolher(chave: string): void {
    const id = this.fichaId();
    const lista = this.titulos();
    if (!lista || this.gravando()) return;
    const titulo = lista.find((t) => chaveDe(t) === chave) ?? null;
    const meu = ++this.pedido;
    this.titulos.set(lista.map((t) => ({ ...t, exibido: t === titulo })));
    this.exibidoMudou.emit(titulo?.nome ?? null);
    this.gravando.set(true);
    const voltar = () => {
      if (id !== this.fichaId()) return;
      this.gravando.set(false);
      this.carregar();
    };
    this.api
      .exibirTitulo(id, titulo && { tipo: titulo.tipo, id: titulo.id })
      .pipe(takeUntilDestroyed(this.destroyRef))
      // o interceptor avisa o motivo da recusa
      .subscribe({
        error: () => {
          // sem rede a releitura também falha: volta já ao que estava salvo
          if (id === this.fichaId() && meu === this.pedido) {
            this.titulos.set(lista);
            this.exibidoMudou.emit(lista.find((t) => t.exibido)?.nome ?? null);
          }
          voltar();
        },
        complete: voltar,
      });
  }

  protected abrir(): void {
    this.sessao++;
    this.modo.set('jogo');
    this.escolhido.set(null);
    this.nome.set('');
    this.descricao.set('');
    this.salvando.set(false);
    this.aberto.set(true);
    this.lerConfigs();
  }

  protected lerConfigs(): void {
    const sessao = this.sessao;
    this.configs.set(null);
    this.erroConfigs.set(false);
    this.configApi.listVantagens(this.jogoId()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (configs) => {
        if (sessao === this.sessao) this.configs.set(configs);
      },
      error: () => {
        if (sessao === this.sessao) this.erroConfigs.set(true);
      },
    });
  }

  private descartar(): void {
    this.sessao++;
    this.aberto.set(false);
  }

  /** O que foi escrito não some calado */
  protected fechar(): void {
    if (!this.nome().trim() && !this.descricao().trim()) return this.descartar();
    this.confirmacao.confirm({
      key: 'titulos',
      header: 'Descartar o título?',
      message: 'O que você escreveu ainda não foi dado ao personagem.',
      acceptButtonProps: { label: 'Descartar' },
      rejectButtonProps: { label: 'Continuar escrevendo', severity: 'secondary', outlined: true },
      accept: () => this.descartar(),
    });
  }

  protected aoMudarVisivel(visivel: boolean): void {
    if (visivel || !this.aberto()) return;
    this.fechar();
    // o p-dialog já se escondeu sozinho: mostra de novo enquanto pergunta
    const dialogo = this.dialogo();
    if (this.aberto() && dialogo) dialogo.visible = true;
  }

  protected dar(): void {
    if (this.falta() || this.salvando()) return;
    const id = this.fichaId();
    const nome = this.nome().trim();
    const descricao = this.descricao().trim();
    const vantagemConfigId = this.escolhido();
    let pedido: Observable<unknown>;
    if (this.modo() === 'criar') {
      pedido = this.api.criarTitulo(id, { nome, ...(descricao && { descricao }) });
    } else {
      if (vantagemConfigId === null) return;
      pedido = this.api.comprarVantagem(id, { vantagemConfigId });
    }
    const sessao = this.sessao;
    this.salvando.set(true);
    pedido.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        if (id !== this.fichaId()) return;
        if (sessao === this.sessao) this.descartar();
        this.mudou();
      },
      error: () => {
        if (sessao === this.sessao) this.salvando.set(false);
      },
    });
  }

  protected pedirRetirada(titulo: FichaTitulo): void {
    const id = this.fichaId();
    this.confirmacao.confirm({
      key: 'titulos',
      header: 'Retirar título',
      message: `Retirar "${titulo.nome}" deste personagem?`,
      acceptButtonProps: { label: 'Retirar', severity: 'danger' },
      rejectButtonProps: { label: 'Cancelar', severity: 'secondary', outlined: true },
      accept: () => this.retirar(id, titulo),
    });
  }

  private retirar(id: number, titulo: FichaTitulo): void {
    if (id !== this.fichaId()) return;
    this.retirando.set(chaveDe(titulo));
    const pedido = titulo.tipo === 'AVULSO'
      ? this.api.removerTitulo(id, titulo.id)
      : this.api.revogarVantagem(id, titulo.id);
    const fim = () => {
      if (id === this.fichaId()) this.retirando.set(null);
    };
    pedido.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        if (id !== this.fichaId()) return;
        fim();
        this.mudou();
      },
      error: fim,
    });
  }

  private mudou(): void {
    this.carregar();
    this.titulosMudaram.emit();
  }
}
