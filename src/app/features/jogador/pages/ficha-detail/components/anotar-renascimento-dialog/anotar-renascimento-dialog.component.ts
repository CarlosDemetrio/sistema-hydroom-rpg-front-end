import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  OnInit,
  output,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ConfirmationService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { Dialog, DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { MessageModule } from 'primeng/message';

import { FichaResumo } from '@core/models/ficha.model';
import { Escada, EscadaApiService } from '@core/services/api/escada-api.service';
import { FichasApiService } from '@core/services/api/fichas-api.service';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';

/** A recusa do servidor por Glória que falta */
const RECUSA_DE_GLORIA = / de Glória\.$/;

/** O Mestre anota quantas vezes o personagem renasceu e ascendeu */
@Component({
  selector: 'app-anotar-renascimento-dialog',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    VOLTAR_FECHA,
    FormsModule,
    ButtonModule,
    CheckboxModule,
    ConfirmDialogModule,
    DialogModule,
    InputNumberModule,
    MessageModule,
  ],
  providers: [ConfirmationService],
  template: `
    <p-confirmdialog key="etapa" [style]="{ width: 'min(28rem, 92vw)' }" />

    <p-dialog #dialogo header="Renascimento e ascensão" [visible]="aberto()"
      (visibleChange)="aoMudarVisibilidade($event, dialogo)" [modal]="true" [draggable]="false" [resizable]="false" [focusOnShow]="false"
      [closable]="!enviando()" [closeOnEscape]="!enviando()"
      [style]="celular() ? { width: '100vw', height: '100dvh', maxHeight: '100dvh', margin: '0' } : { width: '30rem' }">
      <div class="flex flex-column gap-3">
        <p class="m-0 font-semibold">{{ nome() }}</p>

        <div class="flex align-items-center flex-wrap gap-2">
          <label for="etapa-renascimentos" class="rotulo">Renascimentos</label>
          <p-inputnumber inputId="etapa-renascimentos" [ngModel]="renascimentos()" (ngModelChange)="mudar('renascimentos', $event)"
            [showButtons]="true" buttonLayout="horizontal" incrementButtonIcon="pi pi-plus" decrementButtonIcon="pi pi-minus"
            [min]="0" [max]="limiteRenascimentos()" inputmode="numeric" inputStyleClass="numero" />
          <span class="apoio">de {{ limiteRenascimentos() }}</span>
        </div>

        <div class="flex align-items-center flex-wrap gap-2">
          <label for="etapa-ascensoes" class="rotulo">Ascensões</label>
          <p-inputnumber inputId="etapa-ascensoes" [ngModel]="ascensoes()" (ngModelChange)="mudar('ascensoes', $event)"
            [showButtons]="true" buttonLayout="horizontal" incrementButtonIcon="pi pi-plus" decrementButtonIcon="pi pi-minus"
            [min]="0" [max]="ascensaoLiberada() ? limiteAscensoes() : ascensoes()" inputmode="numeric" inputStyleClass="numero" />
          <span class="apoio">de {{ limiteAscensoes() }}</span>
        </div>
        @if (!ascensaoLiberada() && limiteAscensoes() > 0) {
          <p class="m-0 apoio">A ascensão vem depois do {{ limiteRenascimentos() }}º renascimento.</p>
        }

        @if (avisoAtual(); as aviso) {
          <p-message severity="warn">{{ aviso }}</p-message>
        }
        @if (avisoDoMeio()) {
          <p-message severity="warn">As etapas do meio não têm a Glória fechada.</p-message>
        }
        @if (pedeCaixa()) {
          <div class="marcar flex align-items-center gap-2">
            <p-checkbox inputId="etapa-passar" [binary]="true" [ngModel]="passarPorCima()"
              (ngModelChange)="passarPorCima.set($event)" />
            <label for="etapa-passar" class="marcar flex align-items-center flex-1">Passar mesmo assim</label>
          </div>
        }

        @if (mudou()) {
          <ul class="efeitos">
            @for (frase of efeitos(); track frase) {
              <li>{{ frase }}</li>
            }
          </ul>
        }

        @if (!online()) {
          <p-message severity="warn">Sem conexão. Conecte para salvar.</p-message>
        }
        @if (erro(); as mensagem) {
          <p-message severity="error">{{ mensagem }}</p-message>
        }
        <p-button class="align-self-start" label="Acertar também os pontos dos ciclos passados" severity="secondary"
          [text]="!conflito()" [outlined]="conflito()" [disabled]="enviando()"
          (onClick)="acertar.emit({ r: renascimentos(), a: ascensoes() })" />
      </div>
      <ng-template #footer>
        <button pButton type="button" class="alvo" [disabled]="!podeSalvar()" (click)="salvar()">Salvar</button>
        <button pButton type="button" class="alvo" severity="secondary" [text]="true" [disabled]="enviando()"
          (click)="tentarFechar()">
          Cancelar
        </button>
      </ng-template>
    </p-dialog>
  `,
  styles: [`
    .rotulo { flex: 0 0 9rem; }
    .apoio { color: var(--app-text-secondary); }
    .alvo { min-height: 44px; min-width: 44px; justify-content: center; touch-action: manipulation; }
    .marcar { min-height: 44px; }
    .efeitos { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 0.25rem; }
    ::ng-deep input.numero { width: 4rem; min-height: 44px; font-size: 16px; text-align: center; }
    :host ::ng-deep .p-inputnumber-button { min-width: 44px; min-height: 44px; }
  `],
  host: {
    '(window:online)': 'online.set(true)',
    '(window:offline)': 'online.set(false)',
  },
})
export class AnotarRenascimentoDialogComponent implements OnInit {
  fichaId = input.required<number>();
  jogoId = input.required<number>();
  nome = input.required<string>();
  resumo = input.required<FichaResumo>();

  fechado = output<void>();
  salvo = output<void>();
  /** Abrir a tela dos pontos com os números escolhidos */
  acertar = output<{ r: number; a: number }>();

  private readonly api = inject(FichasApiService);
  private readonly escadaApi = inject(EscadaApiService);
  private readonly partes = inject(PartesJogoService);
  private readonly confirmacao = inject(ConfirmationService);
  protected readonly celular = inject(TelaCelular).celular;

  /** O que estava anotado ao abrir: releitura em segundo plano não troca a conta no meio */
  private readonly antes = linkedSignal<number, FichaResumo>({
    source: () => this.fichaId(),
    computation: () => this.resumo(),
  });
  protected readonly renascimentos = linkedSignal(() => this.antes().renascimento?.renascimentos ?? 0);
  protected readonly ascensoes = linkedSignal(() => this.antes().renascimento?.ascensoes ?? 0);
  protected readonly limiteRenascimentos = computed(() => this.antes().renascimento?.limiteRenascimentos ?? 0);
  protected readonly limiteAscensoes = computed(() => this.antes().renascimento?.limiteAscensoes ?? 0);
  protected readonly ascensaoLiberada = computed(() => this.renascimentos() >= this.limiteRenascimentos());

  protected readonly aberto = signal(true);
  protected readonly online = signal(navigator.onLine);
  protected readonly enviando = signal(false);
  protected readonly erro = signal<string | null>(null);
  protected readonly passarPorCima = signal(false);
  private readonly recusada = signal(false);
  /** O servidor não deixou mudar por aqui: o caminho é a tela dos pontos */
  protected readonly conflito = signal(false);
  private readonly escada = signal<Escada | null>(null);

  private readonly deltaRenascimentos = computed(
    () => this.renascimentos() - (this.antes().renascimento?.renascimentos ?? 0));
  private readonly deltaAscensoes = computed(
    () => this.ascensoes() - (this.antes().renascimento?.ascensoes ?? 0));
  protected readonly mudou = computed(() => this.deltaRenascimentos() !== 0 || this.deltaAscensoes() !== 0);

  /** A Glória só é cobrada ao avançar a partir da 1ª ascensão */
  private readonly cobra = computed(() => {
    const gloria = this.antes().gloria;
    return this.deltaAscensoes() > 0 && !!gloria && gloria.paraAscender > 0;
  });
  protected readonly avisoAtual = computed(() => {
    const atual = this.antes().renascimento?.ascensoes ?? 0;
    const gloria = this.antes().gloria;
    if (!this.cobra() || atual < 1 || gloria!.noCiclo >= gloria!.paraAscender) return null;
    return `A ${atual}ª ascensão tem ${gloria!.noCiclo} de ${gloria!.paraAscender} de Glória.`;
  });
  /** Etapas puladas ainda não têm Glória nenhuma */
  protected readonly avisoDoMeio = computed(() =>
    this.cobra() && this.ascensoes() > Math.max(this.antes().renascimento?.ascensoes ?? 0, 1) + (this.antes().renascimento?.ascensoes ? 1 : 0));
  protected readonly pedeCaixa = computed(() => !!this.avisoAtual() || this.avisoDoMeio() || this.recusada());

  protected readonly efeitos = computed(() => {
    const frases: string[] = [];
    const nome = this.nome();
    const escada = this.escada();
    const gloria = this.antes().gloria;
    // Sem Glória no ciclo e sem renascimento anterior, o jogo não está usando essa parte
    const usaGloria = !!gloria && (gloria.noCiclo > 0 || (this.antes().renascimento?.renascimentos ?? 0) > 0);
    const faltaram = gloria ? gloria.maximo - gloria.noCiclo : 0;
    if (this.deltaRenascimentos() > 0 && usaGloria && faltaram > 0) {
      const [verbo, resto] = faltaram === 1 ? ['Faltou', 'Ele não volta'] : ['Faltaram', 'Eles não voltam'];
      frases.push(`${verbo} ${faltaram} de Glória neste ciclo. ${resto}; o que já ganhou continua.`);
    }
    if (this.deltaAscensoes() !== 0) {
      const dado = escada?.ascensao[this.ascensoes() - 1]?.dado;
      if (dado) frases.push(`${nome} passa a rolar 1 ${dado.nome} junto do d20.`);
    }
    if (this.deltaRenascimentos() !== 0 && escada?.ganhaCom20 && this.partes.ligada('PROSPECCAO', this.jogoId())) {
      const etapa = escada.renascimento[this.renascimentos() - 1];
      const maximo = etapa?.maximo ?? etapa?.dado?.faces ?? 0;
      if (etapa?.dado && maximo > 0) {
        frases.push(`Com um 20, ${nome} passa a ganhar ${etapa.dado.nome}, até ${maximo} por sessão.`);
      }
    }
    const soma = this.deltaRenascimentos() + this.deltaAscensoes();
    if (soma !== 0) {
      const numeros = ['Vida'];
      if (this.antes().essenciaTotal !== null) numeros.push('essência');
      if (this.antes().ameacaTotal !== null) numeros.push('ameaça');
      const lista = numeros.length > 1 ? `${numeros.slice(0, -1).join(', ')} e ${numeros.at(-1)}` : numeros[0];
      const verbo = soma > 0 ? 'sobe' : 'desce';
      frases.push(numeros.length > 1
        ? `${lista} ${verbo}m ${Math.abs(soma)} cada.`
        : `${lista} ${verbo} ${Math.abs(soma)}.`);
    }
    frases.push('Nível, XP e pontos não mudam aqui.');
    return frases;
  });

  protected readonly podeSalvar = computed(() =>
    this.mudou() && this.online() && !this.enviando() && (!this.pedeCaixa() || this.passarPorCima()));

  ngOnInit(): void {
    // Sem a escada somem as frases de dado; salvar continua
    this.escadaApi.buscar(this.jogoId()).subscribe({ next: (e) => this.escada.set(e), error: () => {} });
  }

  protected mudar(qual: 'renascimentos' | 'ascensoes', valor: number | null): void {
    const sinal = qual === 'renascimentos' ? this.renascimentos : this.ascensoes;
    if (valor === null || valor === sinal()) return;
    sinal.set(valor);
    this.passarPorCima.set(false);
    this.recusada.set(false);
    this.erro.set(null);
  }

  protected salvar(): void {
    if (!this.podeSalvar()) return;
    this.enviando.set(true);
    this.erro.set(null);
    this.conflito.set(false);
    this.api.anotarRenascimentos(this.fichaId(), {
      renascimentos: this.renascimentos(),
      ascensoes: this.ascensoes(),
      ...(this.pedeCaixa() ? { passarPorCima: true } : {}),
    }).subscribe({
      next: () => this.salvo.emit(),
      error: (falha: { status?: number; error?: { message?: string } }) => {
        this.enviando.set(false);
        const mensagem = falha.error?.message ?? 'Não foi possível salvar. Tente de novo.';
        this.erro.set(mensagem);
        this.conflito.set(falha.status === 409);
        if (RECUSA_DE_GLORIA.test(mensagem)) this.recusada.set(true);
      },
    });
  }

  protected tentarFechar(): void {
    if (!this.mudou()) {
      this.fechado.emit();
      return;
    }
    this.confirmacao.confirm({
      key: 'etapa',
      header: 'Descartar as mudanças?',
      message: 'O que você mudou e não salvou será perdido.',
      acceptLabel: 'Descartar',
      rejectLabel: 'Continuar editando',
      rejectButtonStyleClass: 'p-button-secondary p-button-outlined',
      accept: () => this.fechado.emit(),
      reject: () => this.aberto.set(true),
    });
  }

  protected aoMudarVisibilidade(visivel: boolean, dialogo: Dialog): void {
    if (visivel) return;
    // O p-dialog liga o Esc só ao abrir e não relê o closeOnEscape: desfaz o fechamento
    if (this.enviando()) {
      dialogo.visible = true;
      return;
    }
    this.aberto.set(false);
    this.tentarFechar();
  }
}
