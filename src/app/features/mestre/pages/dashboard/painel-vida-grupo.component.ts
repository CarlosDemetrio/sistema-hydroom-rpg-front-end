import { ChangeDetectionStrategy, Component, computed, inject, output, signal } from '@angular/core';
import { MessageService, ToastMessageOptions } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { ToastModule } from 'primeng/toast';
import { firstValueFrom, timeout } from 'rxjs';

import { AcaoSessao } from '@core/models/ficha.model';
import { FichaItemService } from '@core/services/api/ficha-item.service';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';
import { JanelaDaCarteiraComponent } from '../../../jogador/pages/ficha-detail/components/carteira/janela-da-carteira.component';
import { novoId } from '../../../jogador/pages/ficha-detail/components/ficha-sessao-tab/fila-sessao.service';

interface Alvo {
  id: number;
  nome: string;
}

interface Envio {
  texto: string;
  /** Quem entrou, com o id que desfaz: repetir o desfazer não conta duas vezes */
  entraram: { alvo: Alvo; desfazer: AcaoSessao }[];
}

const CHAVE = 'painel-vida-grupo';
const PRAZO = 15_000;
const MAXIMO = 100_000;
const SEM_RESPOSTA = 'Sem resposta do servidor. Tentar de novo não conta duas vezes.';

/** Dano ou cura na vida de vários: um pedido por ficha, um id por ficha e por toque. */
@Component({
  selector: 'app-painel-vida-grupo',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [VOLTAR_FECHA, ButtonModule, InputTextModule, ToastModule, JanelaDaCarteiraComponent],
  template: `
    @if (alvos(); as lista) {
      <app-janela-da-carteira [titulo]="'Dano ou cura em ' + lista.length" [travada]="!!enviando()" (fechar)="fechar()">
        <form class="flex flex-column gap-3" (submit)="$event.preventDefault()">
          <p class="m-0" style="overflow-wrap: anywhere">{{ nomes() }}</p>
          <div class="flex flex-column gap-2">
            <label for="painel-grupo-quanto" class="font-semibold">Quanto em cada um</label>
            <input pInputText id="painel-grupo-quanto" class="w-full text-center text-2xl" inputmode="numeric"
              autocomplete="off" [readonly]="travado()" [value]="texto()" (input)="texto.set($any($event.target).value)" />
            @if (!quantia()) {
              <small class="text-sm text-color-secondary">Um número inteiro, de 1 a 100000.</small>
            }
          </div>
          @if (enviando(); as progresso) {
            <p class="m-0" aria-live="polite">{{ progresso }} de {{ total() }}…</p>
          } @else if (falhas().length) {
            <div role="alert">
              @for (f of falhas(); track f.alvo.id) {
                <p class="m-0" style="color: var(--app-perda)">{{ f.alvo.nome }}: {{ f.motivo }}</p>
              }
            </div>
          }
        </form>
        <div rodape class="flex justify-content-end flex-wrap gap-2">
          <p-button [label]="falhas().length ? 'Fechar' : 'Cancelar'" severity="secondary" [text]="true"
            [disabled]="!!enviando()" (onClick)="fechar()" />
          @if (falhas().length) {
            <p-button label="Tentar de novo" [loading]="!!enviando()" (onClick)="repetir()" />
          } @else {
            <p-button label="Cura" severity="secondary" [outlined]="true" [disabled]="!quantia() || !!enviando()"
              (onClick)="aplicar(1)" />
            <p-button label="Dano" severity="danger" [disabled]="!quantia() || !!enviando()" (onClick)="aplicar(-1)" />
          }
        </div>
      </app-janela-da-carteira>
    }

    <p-toast key="painel-vida-grupo" position="bottom-center">
      <ng-template let-message #message>
        <div class="flex flex-column gap-2 w-full">
          <span class="font-semibold">{{ message.summary }}</span>
          @if (avisoDoDesfazer()) {
            <span role="alert">{{ avisoDoDesfazer() }}</span>
          }
          <p-button label="Desfazer" severity="secondary" [outlined]="true" [loading]="desfazendo()"
            [style]="{ 'min-height': '44px' }" (onClick)="desfazer()" />
        </div>
      </ng-template>
    </p-toast>
  `,
})
export class PainelVidaGrupoComponent {
  private readonly api = inject(FichaItemService);
  private readonly mensagens = inject(MessageService);

  mudou = output<number>();
  resultado = output<{ entregues: number[]; falharam: number[] }>();

  readonly alvos = signal<Alvo[] | null>(null);
  readonly texto = signal('');
  readonly enviando = signal(0);
  readonly total = signal(0);
  readonly falhas = signal<{ alvo: Alvo; motivo: string }[]>([]);
  readonly desfazendo = signal(false);
  readonly avisoDoDesfazer = signal('');
  readonly quantia = computed(() => {
    const t = this.texto().trim();
    const n = /^\d+$/.test(t) ? Number(t) : 0;
    return n >= 1 && n <= MAXIMO ? n : 0;
  });
  protected readonly travado = computed(() => !!this.enviando() || this.falhas().length > 0);
  protected readonly nomes = computed(() => this.alvos()?.map((a) => a.nome).join(', ') ?? '');

  /** O toque em curso: um id fixo por ficha até a janela fechar */
  private acoes = new Map<number, AcaoSessao>();
  private envio: Envio | null = null;
  private aviso: ToastMessageOptions | null = null;
  private abertura = 0;

  abrir(alvos: Alvo[]): void {
    if (this.enviando()) return;
    this.abertura++;
    this.acoes = new Map();
    this.texto.set('');
    this.falhas.set([]);
    this.alvos.set(alvos);
  }

  fechar(): void {
    if (this.enviando()) return;
    this.alvos.set(null);
  }

  aplicar(sinal: 1 | -1): Promise<void> {
    const valor = sinal * this.quantia();
    const alvos = this.alvos();
    if (!valor || !alvos || this.enviando()) return Promise.resolve();
    this.acoes = new Map(alvos.map((a) => [a.id, { id: novoId(), tipo: 'VIDA', valor }]));
    this.envio = { texto: `${Math.abs(valor)} de ${valor < 0 ? 'dano' : 'cura'}`, entraram: [] };
    return this.enviar(alvos);
  }

  repetir(): Promise<void> {
    return this.enviando() ? Promise.resolve() : this.enviar(this.falhas().map((f) => f.alvo));
  }

  private async enviar(alvos: Alvo[]): Promise<void> {
    const envio = this.envio!;
    const abertura = this.abertura;
    const falhas: { alvo: Alvo; motivo: string }[] = [];
    const entregues: number[] = [];
    this.total.set(alvos.length);
    for (const [indice, alvo] of alvos.entries()) {
      this.enviando.set(indice + 1);
      const acao = this.acoes.get(alvo.id)!;
      try {
        const { resultados } = await firstValueFrom(this.api.agir(alvo.id, acao).pipe(timeout(PRAZO)));
        const motivo = resultados[0]?.motivo;
        if (motivo) falhas.push({ alvo, motivo });
        else {
          entregues.push(alvo.id);
          envio.entraram.push({ alvo, desfazer: { id: novoId(), tipo: 'DESFAZER', alvo: acao.id } });
        }
      } catch (erro) {
        const { status, error } = erro as { status?: number; error?: { message?: string } };
        // Sessão vencida: o interceptor já levou ao login
        if (status === 401) break;
        const recusou = !!status && status < 500 && ![408, 409, 429].includes(status);
        falhas.push({ alvo, motivo: recusou ? (error?.message ?? 'O servidor não aceitou.') : SEM_RESPOSTA });
      }
    }
    this.enviando.set(0);
    if (abertura !== this.abertura) return;
    this.falhas.set(falhas);
    entregues.forEach((id) => this.mudou.emit(id));
    this.resultado.emit({ entregues, falharam: falhas.map((f) => f.alvo.id) });
    if (entregues.length) this.avisar(envio);
    if (!falhas.length) this.alvos.set(null);
  }

  private avisar(envio: Envio): void {
    this.avisoDoDesfazer.set('');
    this.tirarAviso();
    this.aviso = { key: CHAVE, severity: 'success', summary: `${envio.texto} em ${envio.entraram.length}`, life: 10_000 };
    this.mensagens.add(this.aviso);
  }

  /** Ao sair, o aviso desliza para longe do mouse e o p-toast rearma o tempo, trazendo-o de volta; fixo, não rearma. */
  private tirarAviso(): void {
    if (this.aviso) this.aviso.sticky = true;
    this.mensagens.clear(CHAVE);
  }

  async desfazer(): Promise<void> {
    const envio = this.envio;
    if (!envio || this.desfazendo()) return;
    this.desfazendo.set(true);
    const sobraram: Envio['entraram'] = [];
    const motivos: string[] = [];
    for (const item of envio.entraram) {
      try {
        const { resultados } = await firstValueFrom(this.api.agir(item.alvo.id, item.desfazer).pipe(timeout(PRAZO)));
        const motivo = resultados[0]?.motivo;
        if (motivo) {
          sobraram.push(item);
          motivos.push(`${item.alvo.nome}: ${motivo}`);
        }
        this.mudou.emit(item.alvo.id);
      } catch {
        sobraram.push(item);
        motivos.push(`${item.alvo.nome}: ${SEM_RESPOSTA}`);
      }
    }
    envio.entraram = sobraram;
    this.desfazendo.set(false);
    this.avisoDoDesfazer.set(motivos.join(' '));
    if (!sobraram.length) this.tirarAviso();
  }
}
