import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, EventEmitter, Input, OnInit, Output, ViewChild,
  computed, inject, signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { finalize } from 'rxjs';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { RadioButtonModule } from 'primeng/radiobutton';
import { SelectModule } from 'primeng/select';
import { SelectButtonModule } from 'primeng/selectbutton';
import { ConexaoIa, CriarChaveIa, NivelConexaoIa } from '@core/models/ia.model';
import { IaApiService } from '@core/services/api/ia-api.service';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';
import { CopiavelComponent } from './copiavel.component';
import { CaminhoGuia, GUIAS, caminhoPorLogin, caminhosDe } from './guias-ia';

export interface JogoDoMestre {
  id: number;
  nome: string;
}

/**
 * Escolhas e, depois de criada a chave, o guia da IA escolhida. Quem se conecta por login vai direto ao
 * guia, sem chave: o jogo e o nível são escolhidos na tela de autorização.
 *
 * A chave vive só neste componente: a tela o destrói ao fechar, pelo `visibleChange`. No `onHide` o
 * diálogo já se soltou da máscara, que ficaria na página com a chave dentro. Nunca levar para serviço,
 * armazenamento do navegador, endereço ou aviso.
 *
 * Esc nunca fecha: o PrimeNG só lê `closeOnEscape` ao abrir, então uma condição aqui não valeria depois,
 * e a chave se perderia na tela ou no meio da criação.
 */
@Component({
  selector: 'app-conectar-ia',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    VOLTAR_FECHA, FormsModule, ButtonModule, DialogModule, InputTextModule, MessageModule, RadioButtonModule,
    SelectModule, SelectButtonModule, CopiavelComponent,
  ],
  template: `
    <p-dialog
      [visible]="true"
      (visibleChange)="fechou.emit()"
      [header]="noGuia() ? 'Conectar ' + guia().nome : 'Conectar uma IA'"
      [modal]="true"
      [draggable]="false"
      [resizable]="false"
      [closable]="!criando()"
      [closeOnEscape]="false"
      [style]="{ width: '60rem', maxWidth: '95vw' }"
    >
      @if (noGuia()) {
        <div class="flex flex-column gap-4">
          @if (chave(); as segredo) {
            <section class="flex flex-column gap-2">
              <h2 #titulo tabindex="-1" class="text-2xl font-semibold m-0" style="outline: 0">Sua chave</h2>
              <app-copiavel [texto]="segredo" rotulo="chave" />
              <p-message severity="warn" icon="pi pi-exclamation-triangle">
                Não será mostrada de novo. Não cole em conversa nem mande a ninguém.
              </p-message>
            </section>
          }

          <section class="flex flex-column gap-3">
            @if (chave()) {
              <h2 class="text-2xl font-semibold m-0">Agora, na sua IA</h2>
            } @else {
              <h2 #titulo tabindex="-1" class="text-2xl font-semibold m-0" style="outline: 0">Na sua IA</h2>
            }
            @if (guia().aviso; as aviso) { <p class="m-0">{{ aviso }}</p> }
            @if (chave() && caminhos().length > 1) {
              <div class="flex flex-column align-items-start gap-2">
                <span id="rotulo-caminho" class="font-semibold">Por onde conectar</span>
                <p-selectbutton ariaLabelledBy="rotulo-caminho" [options]="caminhos()" optionLabel="nome" [allowEmpty]="false"
                  [ngModel]="caminho()" (ngModelChange)="caminhoEscolhido.set($event)" />
              </div>
            }
            <ol class="flex flex-column gap-3 m-0 pl-4">
              @for (passo of caminho().passos; track passo.texto) {
                <li>
                  <p class="m-0">{{ passo.texto }}</p>
                  @if (passo.copiar; as copiar) {
                    <app-copiavel class="block mt-2" [texto]="copiar({ endereco, chave: chave() ?? '' })" [rotulo]="passo.rotulo ?? 'texto'" />
                  }
                </li>
              }
              @if (!chave()) {
                <li>Aqui no site, escolha o jogo e o que ela pode fazer, e toque em Autorizar.</li>
              }
            </ol>
            <p class="text-sm text-color-secondary m-0">
              {{ guia().testado ? 'Funciona. Conferido em ' : 'Passos conferidos na documentação em ' }}{{ guia().conferidoEm }}.
              {{ guia().testado ? '' : 'Os nomes dos botões podem mudar.' }}
            </p>
          </section>
        </div>
      } @else {
        <form id="form-conectar-ia" class="grid" (ngSubmit)="criar()">
          @if (erro()) {
            <div id="ia-erro" class="col-12"><p-message severity="error" icon="pi pi-times-circle">{{ erro() }}</p-message></div>
          }
          @if (!porLogin()) {
          <div class="col-12 md:col-6 flex flex-column gap-4">
            <div class="flex flex-column gap-2">
              <label for="ia-jogo" class="font-semibold">Jogo</label>
              <p-select inputId="ia-jogo" name="jogo" [options]="jogos" optionLabel="nome" optionValue="id"
                placeholder="Escolha o jogo" [fluid]="true" [(ngModel)]="jogoId" />
              @if (faltaJogo()) { <small id="ia-falta-jogo" class="erro" role="alert">Escolha o jogo.</small> }
            </div>

            <div class="flex flex-column gap-2" role="radiogroup" aria-labelledby="ia-nivel">
              <span id="ia-nivel" class="font-semibold">O que ela pode fazer</span>
              @for (opcao of niveis; track opcao.valor) {
                <label class="flex align-items-center gap-3 cursor-pointer" style="min-height: 44px" [for]="'nivel-' + opcao.valor">
                  <p-radiobutton name="nivel" [inputId]="'nivel-' + opcao.valor" [value]="opcao.valor" [(ngModel)]="nivel" />
                  <span class="flex flex-column">
                    <span>{{ opcao.nome }}</span>
                    <span class="text-sm text-color-secondary">{{ opcao.faz }}</span>
                  </span>
                </label>
              }
            </div>

            <div class="flex flex-column gap-2">
              <span id="ia-dias" class="font-semibold">A chave vale por</span>
              <p-selectbutton name="dias" ariaLabelledBy="ia-dias" [options]="validades" optionLabel="nome" optionValue="dias"
                [allowEmpty]="false" [fluid]="true" [(ngModel)]="dias" />
            </div>
          </div>
          }

          <div class="col-12 md:col-6 flex flex-column gap-4">
            <div class="flex flex-column gap-2" role="radiogroup" aria-labelledby="ia-qual">
              <span id="ia-qual" class="font-semibold">Qual IA</span>
              @for (opcao of guias; track opcao.id) {
                <label class="flex align-items-center gap-3 cursor-pointer" style="min-height: 44px" [for]="'ia-' + opcao.id">
                  <p-radiobutton name="ia" [inputId]="'ia-' + opcao.id" [value]="opcao.id" [ngModel]="guiaId()"
                    (ngModelChange)="escolherIa($event)" />
                  <span class="flex flex-column">
                    <span>{{ opcao.nome }}</span>
                    <span class="text-sm text-color-secondary">{{ opcao.resumo }}</span>
                  </span>
                </label>
              }
            </div>

            @if (temLogin()) {
              <div class="flex flex-column align-items-start gap-2">
                <span id="ia-entrada" class="font-semibold">Como conectar</span>
                <p-selectbutton name="entrada" ariaLabelledBy="ia-entrada" [options]="entradas" optionLabel="nome" optionValue="login"
                  [allowEmpty]="false" [ngModel]="querLogin()" (ngModelChange)="querLogin.set($event)" />
              </div>
            }

            @if (!porLogin()) {
              <div class="flex flex-column gap-2">
                <label for="ia-nome" class="font-semibold">Nome na sua lista</label>
                <input id="ia-nome" name="nome" pInputText class="w-full" maxlength="60" autocomplete="off" [(ngModel)]="nome" />
                @if (faltaNome()) { <small id="ia-falta-nome" class="erro" role="alert">Dê um nome à conexão.</small> }
              </div>
            }
          </div>
        </form>
      }

      <ng-template #footer>
        @if (noGuia()) {
          @if (!chave()) {
            <p-button label="Voltar" severity="secondary" [text]="true" [style]="{ minHeight: '44px' }"
              (onClick)="guiaDoLogin.set(false)" />
          }
          <p-button label="Concluir" [style]="{ minHeight: '44px' }" (onClick)="fechou.emit()" />
        } @else {
          <p-button label="Cancelar" severity="secondary" [text]="true" [style]="{ minHeight: '44px' }"
            [disabled]="criando()" (onClick)="fechou.emit()" />
          <p-button [label]="porLogin() ? 'Ver os passos' : 'Criar chave'" [style]="{ minHeight: '44px' }" [loading]="criando()"
            (onClick)="criar()" />
        }
      </ng-template>
    </p-dialog>
  `,
  styles: `.erro { color: var(--app-perda); }`,
})
export class ConectarIaComponent implements OnInit {
  // Decorators: o Vitest compila em JIT e não liga input() pelo template
  @Input({ required: true }) jogos: JogoDoMestre[] = [];
  @Input({ required: true }) endereco = '';
  /** O jogo em que a pessoa está, já escolhido. */
  @Input() jogoAtual: number | null = null;
  @Output() readonly criada = new EventEmitter<ConexaoIa>();
  @Output() readonly fechou = new EventEmitter<void>();

  @ViewChild('titulo') protected set titulo(titulo: ElementRef<HTMLElement> | undefined) {
    // O formulário deu lugar à chave: sem isto, no celular a tela ficava rolada no meio do guia
    titulo?.nativeElement.focus();
  }

  private readonly api = inject(IaApiService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly guias = GUIAS;
  protected readonly niveis: { valor: NivelConexaoIa; nome: string; faz: string }[] = [
    { valor: 'PROPOR', nome: 'Lê e propõe', faz: 'Monta mudanças; só você aplica, aqui no site' },
    { valor: 'LEITURA', nome: 'Só lê', faz: 'Consulta as regras e tira dúvidas' },
  ];
  protected readonly validades = ([30, 90, 180] as const).map((dias) => ({ dias, nome: `${dias} dias` }));

  protected readonly chave = signal<string | null>(null);
  protected jogoId: number | null = null;
  protected nivel: NivelConexaoIa = 'PROPOR';
  protected dias: CriarChaveIa['dias'] = 90;
  protected nome = GUIAS[0].nome;

  protected readonly guiaId = signal(GUIAS[0].id);
  protected readonly guia = computed(() => GUIAS.find((g) => g.id === this.guiaId())!);
  protected readonly entradas = [{ login: true, nome: 'Com login' }, { login: false, nome: 'Com chave' }];
  protected readonly querLogin = signal(true);
  protected readonly temLogin = computed(() => !!caminhoPorLogin(this.guia()));
  protected readonly porLogin = computed(() => this.temLogin() && this.querLogin());
  protected readonly guiaDoLogin = signal(false);
  protected readonly noGuia = computed(() => this.chave() !== null || this.guiaDoLogin());
  protected readonly caminhos = computed(() =>
    this.guiaDoLogin() ? [caminhoPorLogin(this.guia())!] : caminhosDe(this.guia(), false));
  protected readonly caminhoEscolhido = signal<CaminhoGuia | null>(null);
  protected readonly caminho = computed(() => this.caminhoEscolhido() ?? this.caminhos()[0]);

  protected readonly criando = signal(false);
  protected readonly erro = signal('');
  protected readonly faltaJogo = signal(false);
  protected readonly faltaNome = signal(false);

  ngOnInit(): void {
    this.jogoId = (this.jogos.find((j) => j.id === this.jogoAtual) ?? (this.jogos.length === 1 ? this.jogos[0] : null))?.id ?? null;
  }

  /** O nome acompanha a IA até a pessoa escrever o dela. */
  protected escolherIa(id: string): void {
    const seguia = !this.nome.trim() || this.nome === this.guia().nome;
    this.guiaId.set(id);
    if (seguia) this.nome = this.guia().nome;
  }

  protected criar(): void {
    if (this.criando()) return;
    if (this.porLogin()) {
      this.guiaDoLogin.set(true);
      return;
    }
    const nome = this.nome.trim();
    this.faltaJogo.set(this.jogoId === null);
    this.faltaNome.set(!nome);
    if (this.jogoId === null || !nome) {
      this.mostrar(this.jogoId === null ? 'ia-falta-jogo' : 'ia-falta-nome');
      return;
    }

    this.erro.set('');
    this.criando.set(true);
    this.api.criarChave(this.jogoId, { nome, nivel: this.nivel, dias: this.dias }).pipe(
      finalize(() => this.criando.set(false)),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: ({ conexao, chave }) => {
        this.chave.set(chave);
        this.criada.emit(conexao);
      },
      error: (e: HttpErrorResponse) => {
        this.erro.set(e.error?.message
          ?? 'Não deu para confirmar se a chave foi criada. Feche e confira a lista antes de tentar de novo.');
        this.mostrar('ia-erro');
      },
    });
  }

  /** No celular o formulário rola, e o botão fica longe do aviso. */
  private mostrar(id: string): void {
    setTimeout(() => document.getElementById(id)?.scrollIntoView?.({ block: 'center' }));
  }
}
