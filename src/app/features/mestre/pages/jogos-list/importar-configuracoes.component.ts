import { ChangeDetectionStrategy, Component, DestroyRef, EventEmitter, Input, Output, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { DialogModule } from 'primeng/dialog';
import { MessageModule } from 'primeng/message';
import { JogosApiService } from '@core/services/api/jogos-api.service';
import { ToastService } from '@services/toast.service';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';
import { ArquivoLido, lerConfiguracoes, oQueEntra, paraEnviar } from './configuracoes-arquivo';

type Jogo = { id: number; nome: string };

/** Janela "Importar em <jogo>": aberta enquanto houver jogo. */
@Component({
  selector: 'app-importar-configuracoes',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [VOLTAR_FECHA, FormsModule, ButtonModule, CheckboxModule, DialogModule, MessageModule],
  template: `
    <p-dialog [visible]="importando() !== null" (visibleChange)="$event || fecharImportacao()"
      [header]="'Importar em ' + (importando()?.nome ?? '')" [modal]="true" [draggable]="false" [resizable]="false"
      [closable]="!enviando()" [closeOnEscape]="!enviando()" [style]="{ width: '38rem', maxWidth: '95vw' }">
      <div class="flex flex-column gap-3">
        @if (avisos().length) {
          <p class="m-0 font-semibold" role="status">Configurações importadas. Confira:</p>
          @for (aviso of avisos(); track aviso) { <p class="m-0">{{ aviso }}</p> }
        } @else {
          <p class="m-0">Escolha o arquivo exportado de outro jogo. Nada entra antes de você conferir.</p>
          <input #campo type="file" accept=".json,application/json" hidden (change)="lerArquivo(campo)" />
          <p-button class="align-self-start" label="Escolher arquivo" icon="pi pi-upload" severity="secondary"
            [outlined]="true" [disabled]="enviando()" [style]="{ minHeight: '44px' }" (onClick)="campo.click()" />
          @if (arquivoRecusado()) {
            <p class="m-0" role="alert">“{{ nomeDoArquivo() }}” não é um arquivo de configurações exportado daqui.</p>
          }
          @if (arquivo(); as a) {
            <h2 class="text-2xl font-semibold m-0">O que vai entrar</h2>
            <p class="m-0 text-sm text-color-secondary">{{ nomeDoArquivo() }}</p>
            <ul class="m-0 pl-3 flex flex-column gap-2">
              @for (linha of entram(); track linha) { <li>{{ linha }}</li> } @empty { <li>Nenhum cadastro.</li> }
            </ul>
            <p class="m-0">Cadastros que já existem não são apagados. O que tem o mesmo nome fica como está, e o que você
              tinha excluído e está no arquivo volta.</p>
            @if (a.regrasOuMoedas) {
              <div class="flex align-items-center gap-2" style="min-height: 44px">
                <p-checkbox inputId="importar-completo" [binary]="true" [disabled]="enviando()"
                  [ngModel]="completo()" (ngModelChange)="completo.set($event)" />
                <label for="importar-completo" class="flex-1 cursor-pointer py-2">Trazer também as regras do jogo e as moedas</label>
              </div>
              <p class="m-0 text-sm text-color-secondary">Substitui as regras deste jogo (partes ligadas, renascimento, carga,
                tabela de NPC e influência) pelas do arquivo. As moedas padrão que você não mudou podem dar lugar às do
                arquivo, e os preços dos itens podem ser convertidos.</p>
            }
            @if (!completo() && a.itensComPreco) {
              <p-message severity="warn" icon="pi pi-exclamation-triangle">Os itens novos entram com o mesmo número do arquivo, sem conversão. Se as moedas deste jogo forem outras, confira os preços.</p-message>
            }
            @if (!completo() && a.dinheiroInicial) {
              <p-message severity="warn" icon="pi pi-exclamation-triangle">No dinheiro inicial de classes e raças novas, moeda que este jogo não tem fica de fora.</p-message>
            }
          }
        }
      </div>
      <ng-template #footer>
        <p-button [label]="avisos().length ? 'Fechar' : 'Cancelar'" severity="secondary" [text]="true"
          [disabled]="enviando()" (onClick)="fecharImportacao()" />
        @if (arquivo() && !avisos().length) {
          <p-button label="Importar neste jogo" [loading]="enviando()" (onClick)="importar()" />
        }
      </ng-template>
    </p-dialog>
  `,
})
export class ImportarConfiguracoesComponent {
  private readonly jogosApi = inject(JogosApiService);
  private readonly toastService = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly importando = signal<Jogo | null>(null);

  // Decorator: o Vitest compila em JIT e não liga input() pelo template
  @Input({ required: true }) set jogo(jogo: Jogo | null) {
    if (jogo) this.reiniciar();
    this.importando.set(jogo);
  }
  @Output() readonly fechou = new EventEmitter<void>();

  protected readonly arquivo = signal<ArquivoLido | null>(null);
  protected readonly arquivoRecusado = signal(false);
  protected readonly nomeDoArquivo = signal('');
  protected readonly enviando = signal(false);
  protected readonly avisos = signal<string[]>([]);
  /** Desligado: o uso de todo dia é levar cadastros novos a um jogo em andamento */
  protected readonly completo = signal(false);
  private readonly pedido = computed(() => {
    const arquivo = this.arquivo();
    return arquivo ? paraEnviar(arquivo, this.completo()) : null;
  });
  protected readonly entram = computed(() => oQueEntra(this.pedido() ?? {}));

  private reiniciar(): void {
    this.completo.set(false);
    this.arquivo.set(null);
    this.arquivoRecusado.set(false);
    this.avisos.set([]);
    this.enviando.set(false);
  }

  protected fecharImportacao(): void {
    if (!this.enviando()) this.fechou.emit();
  }

  protected async lerArquivo(campo: HTMLInputElement): Promise<void> {
    const escolhido = campo.files?.[0];
    if (!escolhido) return;
    const lido = lerConfiguracoes(await escolhido.text());
    // Escolher o mesmo arquivo de novo, já corrigido, precisa disparar outra vez
    campo.value = '';
    this.completo.set(false);
    this.nomeDoArquivo.set(escolhido.name);
    this.arquivo.set(lido);
    this.arquivoRecusado.set(!lido);
  }

  protected importar(): void {
    const jogo = this.importando();
    const pedido = this.pedido();
    if (!jogo || !pedido || this.enviando()) return;
    this.enviando.set(true);
    this.jogosApi.importarConfig(jogo.id, pedido).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (resposta) => {
        this.enviando.set(false);
        this.toastService.success('Configurações importadas');
        if (resposta?.avisos?.length) this.avisos.set(resposta.avisos);
        else this.fechou.emit();
      },
      // O erro já aparece pelo interceptor; o arquivo escolhido continua na tela
      error: () => this.enviando.set(false),
    });
  }
}
