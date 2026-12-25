import { ChangeDetectionStrategy, Component, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from '@openng/optimus-ui/button';
import { InputTextModule } from '@openng/optimus-ui/inputtext';
import { SelectModule } from '@openng/optimus-ui/select';
import { SelectButtonModule } from '@openng/optimus-ui/selectbutton';

import { Moeda, MovimentoDaCarteira } from '@core/models/carteira.model';
import { CarteiraApiService } from '@core/services/api/carteira-api.service';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';
import { Falha, emNumero, enviar, lerQuantidade } from '../../../jogador/pages/ficha-detail/components/carteira/envio';
import { JanelaDaCarteiraComponent } from '../../../jogador/pages/ficha-detail/components/carteira/janela-da-carteira.component';
import { novoId } from '../../../jogador/pages/ficha-detail/components/ficha-sessao-tab/fila-sessao.service';

interface Alvo {
  id: number;
  nome: string;
}

/** Dar ou tirar dinheiro de um ou vários: um pedido por ficha, cada um com o seu id. */
@Component({
  selector: 'app-painel-dinheiro',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    VOLTAR_FECHA,
    FormsModule,
    ButtonModule,
    InputTextModule,
    SelectModule,
    SelectButtonModule,
    JanelaDaCarteiraComponent,
  ],
  template: `
    <app-janela-da-carteira titulo="Dinheiro" [travada]="!!enviando()" (fechar)="fechar.emit()">
      <form class="flex flex-column gap-3" (submit)="$event.preventDefault(); confirmar()">
        <p-selectbutton [fluid]="true" [options]="modos" [allowEmpty]="false" [disabled]="travado()"
          [ngModel]="modo()" [ngModelOptions]="{ standalone: true }" (ngModelChange)="modo.set($event)" />
        <div class="flex flex-column gap-2">
          <label for="painel-moeda" class="font-semibold">Moeda</label>
          <p-select inputId="painel-moeda" appendTo="body" optionLabel="nome" optionValue="id" [options]="moedas()"
            [disabled]="travado()" [ngModel]="moedaId()" [ngModelOptions]="{ standalone: true }"
            (ngModelChange)="moedaId.set($event)" />
        </div>
        <div class="flex flex-column gap-2">
          <label for="painel-quantidade" class="font-semibold">Quantidade para cada um</label>
          <input pInputText id="painel-quantidade" class="w-full text-center text-2xl" inputmode="numeric"
            autocomplete="off" [readonly]="travado()" [value]="texto()" (input)="texto.set($any($event.target).value)" />
          @if (!quantidade()) {
            <small role="alert" style="color: var(--app-perda, var(--p-red-500))">
              Diga um número inteiro, a partir de 1.
            </small>
          }
        </div>
        <div class="flex flex-column gap-2">
          <label for="painel-motivo" class="font-semibold">Motivo (opcional)</label>
          <input pInputText id="painel-motivo" class="w-full" maxlength="200" autocomplete="off"
            [readonly]="travado()" [value]="motivo()" (input)="motivo.set($any($event.target).value)" />
        </div>
        <div>
          <span class="block text-sm text-color-secondary">Personagens ({{ alvos().length }})</span>
          <p class="m-0" style="overflow-wrap: anywhere">{{ nomes() }}</p>
        </div>

        @if (enviando(); as progresso) {
          <p class="m-0" aria-live="polite">Enviando {{ progresso }} de {{ total() }}…</p>
        } @else if (falhas().length > 0) {
          <div role="alert">
            @if (entregues() > 0) {
              <p class="m-0">{{ modo() === 'Dar' ? 'Entregue a' : 'Tirado de' }} {{ contar(entregues()) }}.</p>
            }
            @for (f of falhas(); track f.alvo.id) {
              <p class="m-0" style="color: var(--app-perda, var(--p-red-500))">{{ f.alvo.nome }}: {{ f.falha.texto }}</p>
            }
            @if (haIncerta()) {
              <p class="m-0 text-sm text-color-secondary">Se fechar, confira a ficha antes de enviar de novo.</p>
            }
          </div>
        }
      </form>

      <div rodape class="flex justify-content-end flex-wrap gap-2">
        <p-button [label]="falhas().length > 0 ? 'Fechar' : 'Cancelar'" severity="secondary" [text]="true"
          [disabled]="!!enviando()" (onClick)="fechar.emit()" />
        <p-button [label]="rotulo()" [loading]="!!enviando()" [disabled]="!!enviando() || !quantidade()"
          (onClick)="confirmar()" />
      </div>
    </app-janela-da-carteira>
  `,
})
export class PainelDinheiroComponent implements OnInit {
  moedas = input.required<Moeda[]>();
  alvos = input.required<Alvo[]>();
  fechar = output<void>();
  resultado = output<{ entregues: number[]; falharam: number[]; tirou: boolean }>();

  private readonly api = inject(CarteiraApiService);

  protected readonly modos = ['Dar', 'Tirar'];
  protected readonly modo = signal('Dar');
  protected readonly moedaId = signal<number | null>(null);
  protected readonly texto = signal('1');
  protected readonly motivo = signal('');
  protected readonly enviando = signal(0);
  protected readonly total = signal(0);
  protected readonly entregues = signal(0);
  protected readonly falhas = signal<{ alvo: Alvo; falha: Falha }[]>([]);
  /** Um id fixo por ficha enquanto o diálogo existir */
  private readonly ids = new Map<number, string>();

  protected readonly quantidade = computed(() => lerQuantidade(this.texto()));
  /** Depois de uma falha, repetir manda exatamente o mesmo pedido */
  protected readonly travado = computed(() => !!this.enviando() || this.falhas().length > 0);
  protected readonly haIncerta = computed(() => this.falhas().some((f) => f.falha.incerta));
  protected readonly nomes = computed(() => this.alvos().map((a) => a.nome).join(', '));
  protected readonly rotulo = computed(() => {
    if (this.falhas().length > 0) return 'Tentar novamente';
    const moeda = this.moedas().find((m) => m.id === this.moedaId());
    const quanto = this.quantidade() ? `${emNumero(this.quantidade())} ` : '';
    return `${this.modo()} ${quanto}${moeda?.nome ?? ''}`;
  });

  ngOnInit(): void {
    this.moedaId.set(this.moedas()[0].id);
    this.alvos().forEach((a) => this.ids.set(a.id, novoId()));
  }

  protected contar(total: number): string {
    return total === 1 ? '1 personagem' : `${total} personagens`;
  }

  /** Um por vez. Falha não para a fila; "Tentar novamente" só repete quem faltou. */
  protected async confirmar(): Promise<void> {
    if (this.enviando() || !this.quantidade()) return;
    const alvos = this.falhas().length > 0 ? this.falhas().map((f) => f.alvo) : this.alvos();
    const valor = this.modo() === 'Tirar' ? -this.quantidade() : this.quantidade();
    const motivo = this.motivo().trim();
    const falhas: { alvo: Alvo; falha: Falha }[] = [];
    const entregues: number[] = [];
    this.total.set(alvos.length);

    for (const [indice, alvo] of alvos.entries()) {
      this.enviando.set(indice + 1);
      const pedido: MovimentoDaCarteira = {
        id: this.ids.get(alvo.id)!,
        ...(motivo ? { motivo } : {}),
        itens: [{ moedaId: this.moedaId()!, valor }],
      };
      const resposta = await enviar(this.api.movimentar(alvo.id, pedido));
      // O interceptor já levou ao login: seguir só trocaria a tela guardada
      if (resposta.falha?.sessaoVencida) return;
      if (resposta.falha) falhas.push({ alvo, falha: resposta.falha });
      else entregues.push(alvo.id);
    }

    this.enviando.set(0);
    this.entregues.update((n) => n + entregues.length);
    this.falhas.set(falhas);
    this.resultado.emit({ entregues, falharam: falhas.map((f) => f.alvo.id), tirou: valor < 0 });
    if (falhas.length === 0) this.fechar.emit();
  }
}
