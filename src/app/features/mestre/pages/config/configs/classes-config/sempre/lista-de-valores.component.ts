import { ChangeDetectionStrategy, Component, computed, effect, input, output, signal, untracked, ViewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MenuItem } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { InputNumberModule } from 'primeng/inputnumber';
import { Menu, MenuModule } from 'primeng/menu';
import { SelectModule } from 'primeng/select';

import { passosNoVoltar } from '@shared/voltar-fecha/passos-no-voltar';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';
import { comSinal } from '../resumo-config';

export interface LinhaDeValor { id: number; nome: string; valor: number; apoio?: string | null; }

/**
 * Linhas com nome, valor e "Ações", mais o formulário de adicionar no lugar da lista.
 * A escolha e o valor novos são da tela, que grava.
 */
@Component({
  selector: 'app-lista-de-valores',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [VOLTAR_FECHA, FormsModule, ButtonModule, InputNumberModule, MenuModule, SelectModule],
  styles: `
    :host ::ng-deep .p-button { min-height: 44px; }
    :host ::ng-deep .p-inputnumber-button { flex: 0 0 44px; width: 44px; min-height: 44px; }
    :host ::ng-deep .p-inputnumber-input { min-height: 44px; flex: 1 1 0; width: 0; min-width: 0; }
    li { overflow-wrap: anywhere; }
  `,
  template: `
    @if (adicionando()) {
      <div class="flex flex-column gap-3" data-formulario>
        <p-button class="align-self-start" label="Voltar" icon="pi pi-angle-left" [text]="true" (onClick)="voltar()" />
        <div class="flex flex-column gap-1">
          <label [for]="chave() + '-id'" class="text-sm font-semibold">{{ rotulo() }}</label>
          <p-select [inputId]="chave() + '-id'" [options]="opcoes()" [ngModel]="escolha()"
            (ngModelChange)="escolhaMudou.emit($event)" optionLabel="nome" optionValue="id" [filter]="true"
            filterBy="nome" placeholder="Escolher..." appendTo="body" class="w-full" emptyMessage="Nada para pôr" />
        </div>
        <div class="flex flex-column gap-1">
          <label [for]="chave() + '-valor'" class="text-sm font-semibold">{{ rotuloValor() }}</label>
          <!-- Botões dos lados: o teclado do iOS não tem sinal de menos -->
          <p-inputnumber [inputId]="chave() + '-valor'" [ngModel]="valor()" (ngModelChange)="valorMudou.emit($event)"
            [step]="passo()" [minFractionDigits]="0" [maxFractionDigits]="casas()" [showButtons]="true"
            buttonLayout="horizontal" incrementButtonIcon="pi pi-plus" decrementButtonIcon="pi pi-minus"
            incrementButtonAriaLabel="Aumentar" decrementButtonAriaLabel="Diminuir" styleClass="w-full"
            inputStyleClass="w-full text-center" />
          @if (exemplo() && escolha() && valor()) {
            <small class="text-color-secondary">
              Exemplo no nível 5:
              <span [style.color]="valor()! < 0 ? 'var(--app-perda)' : null">{{ comSinal(valor()! * 5) }}</span>
            </small>
          }
        </div>
        <p-button class="align-self-start" label="Adicionar" icon="pi pi-plus" [disabled]="!podeAdicionar()"
          (onClick)="adicionar.emit()" />
      </div>
    } @else {
      <div class="flex flex-column gap-2">
        <ul class="list-none p-0 m-0 flex flex-column gap-2">
          @for (linha of linhas(); track linha.id) {
            <li class="p-3 surface-100 border-round">
              @if (mudando()?.id === linha.id) {
                <div class="flex flex-column gap-2" data-formulario>
                  <label [for]="chave() + '-novo'" class="font-semibold">{{ linha.nome }}</label>
                  <p-inputnumber [inputId]="chave() + '-novo'" [ngModel]="mudando()!.valor"
                    (ngModelChange)="digitar(linha.id, $event)" (onInput)="digitar(linha.id, $event.value)"
                    [step]="passo()" [minFractionDigits]="0" [maxFractionDigits]="casas()" [showButtons]="true"
                    buttonLayout="horizontal" incrementButtonIcon="pi pi-plus" decrementButtonIcon="pi pi-minus"
                    incrementButtonAriaLabel="Aumentar" decrementButtonAriaLabel="Diminuir" styleClass="w-full"
                    inputStyleClass="w-full text-center" />
                  <div class="flex gap-2">
                    <p-button label="Mudar valor" [disabled]="!podeMudar()" (onClick)="confirmarMudanca()" />
                    <p-button label="Cancelar" severity="secondary" [outlined]="true" (onClick)="mudando.set(null)" />
                  </div>
                </div>
              } @else {
                <div class="flex justify-content-between align-items-center gap-2">
                  <div class="flex flex-column min-w-0">
                    <span class="font-semibold">{{ linha.nome }}</span>
                    <span class="text-sm" [style.color]="linha.valor < 0 ? 'var(--app-perda)' : null">
                      {{ comSinal(linha.valor) }}{{ sufixo() }}
                    </span>
                    @if (linha.apoio) {
                      <code class="text-xs text-color-secondary">{{ linha.apoio }}</code>
                    }
                  </div>
                  <p-button class="flex-shrink-0" styleClass="white-space-nowrap" label="Ações" severity="secondary" [text]="true" [ariaLabel]="'Ações de ' + linha.nome"
                    (onClick)="abrirAcoes(linha, $event)" />
                </div>
              }
            </li>
          } @empty {
            <li class="text-center p-3 text-color-secondary surface-50 border-round">{{ vazio() }}</li>
          }
        </ul>
        @if (!opcoes().length && semOpcoes()) {
          <small class="text-color-secondary">{{ semOpcoes() }}</small>
        }
        <p-button class="align-self-start" [label]="botao()" icon="pi pi-plus" severity="secondary" [outlined]="true"
          (onClick)="adicionando.set(true)" />
      </div>
    }
    <p-menu #menu [model]="acoes()" [popup]="true" appendTo="body" />
  `,
})
export class ListaDeValoresComponent {
  /** Começo dos ids dos campos */
  readonly chave = input('valor');
  readonly linhas = input<LinhaDeValor[]>([]);
  readonly opcoes = input<{ id?: number; nome: string }[]>([]);
  readonly escolha = input<number | null>(null);
  readonly valor = input<number | null>(null);
  readonly rotulo = input('');
  readonly rotuloValor = input('Valor');
  readonly botao = input('Adicionar');
  readonly sufixo = input('');
  readonly vazio = input('');
  /** Dito quando tudo do jogo já está na lista */
  readonly semOpcoes = input('');
  readonly passo = input(1);
  readonly casas = input(0);
  readonly exemplo = input(false);
  readonly aceitaZero = input(true);

  readonly escolhaMudou = output<number | null>();
  readonly valorMudou = output<number | null>();
  readonly adicionar = output<void>();
  readonly mudarValor = output<{ id: number; valor: number }>();
  readonly tirar = output<number>();
  /** Saiu do formulário sem adicionar */
  readonly desistiu = output<void>();

  protected readonly comSinal = comSinal;
  protected readonly adicionando = signal(false);
  protected readonly mudando = signal<{ id: number; valor: number | null } | null>(null);
  protected readonly acoes = signal<MenuItem[]>([]);
  @ViewChild('menu') private menu?: Menu;

  constructor() {
    passosNoVoltar(() => (this.adicionando() ? 1 : 0), () => this.voltar());
    // Só o que esta lista mostra: gravar na outra relê o registro inteiro e não pode fechar nada aqui.
    // A ordem não conta: o servidor não devolve sempre a mesma. Recusado, o conteúdo não muda e o digitado fica.
    const conteudo = computed(() => this.linhas().map((l) => `${l.id}:${l.valor}`).sort().join());
    effect(() => {
      conteudo();
      untracked(() => {
        this.adicionando.set(false);
        this.mudando.set(null);
      });
    });
  }

  /** "Mudar valor" aberto e digitado; o formulário de adicionar quem sabe é a tela */
  temPendencia(): boolean {
    const m = this.mudando();
    return !!m && m.valor !== this.linhas().find((l) => l.id === m.id)?.valor;
  }

  protected voltar(): void {
    this.adicionando.set(false);
    this.desistiu.emit();
  }

  protected podeAdicionar(): boolean {
    return !!this.escolha() && this.valor() !== null && (this.aceitaZero() || !!this.valor());
  }

  protected digitar(id: number, valor: string | number | null | undefined): void {
    this.mudando.set({ id, valor: valor === null || valor === undefined || valor === '' ? null : Number(valor) });
  }

  protected podeMudar(): boolean {
    const valor = this.mudando()?.valor;
    return valor !== null && valor !== undefined && (this.aceitaZero() || !!valor) && this.temPendencia();
  }

  protected confirmarMudanca(): void {
    if (this.podeMudar()) this.mudarValor.emit({ id: this.mudando()!.id, valor: this.mudando()!.valor! });
  }

  protected abrirAcoes(linha: LinhaDeValor, evento: Event): void {
    this.acoes.set([
      { label: 'Mudar valor', icon: 'pi pi-pencil', command: () => this.mudando.set({ id: linha.id, valor: linha.valor }) },
      { label: 'Tirar', icon: 'pi pi-times', command: () => this.tirar.emit(linha.id) },
    ]);
    this.menu!.toggle(evento);
  }
}
