import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { CardModule } from 'primeng/card';
import { DividerModule } from 'primeng/divider';
import { MultiSelectModule } from 'primeng/multiselect';
import { TagModule } from 'primeng/tag';
import { ToastModule } from 'primeng/toast';
import { ToggleSwitchModule } from 'primeng/toggleswitch';
import { MessageService } from 'primeng/api';
import { forkJoin } from 'rxjs';
import {
  JogadorAcessoItem,
  NpcVisibilidadeUpdate,
} from '@core/models/ficha.model';
import { FichaVisibilidadeApiService } from '@core/services/api/ficha-visibilidade.api.service';
import { JogosApiService } from '@core/services/api/jogos-api.service';
import { Participante } from '@core/models/participante.model';
import { AjudaComponent } from '@shared/ajuda';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';

interface ParticipanteOption {
  label: string;
  value: number;
  nomePersonagem: string;
}

/**
 * NpcVisibilidadeComponent — DUMB/SMART hybrid
 *
 * Painel de controle de visibilidade de NPC para o Mestre.
 * - Toggle global: o NPC aparece na lista de todos os jogadores
 * - MultiSelect: quais jogadores veem o nome e as imagens com o NPC escondido
 * - Botão "Salvar" habilitado somente quando há alterações pendentes
 *
 * Inputs:
 * - fichaId: ID do NPC (obrigatório)
 * - jogoId: ID do jogo (obrigatório) para carregar participantes aprovados
 * - visivelGlobalmente: estado inicial (sincronizado da ficha)
 *
 * Output:
 * - visibilidadeAtualizada: emitido ao salvar com sucesso
 */
@Component({
  selector: 'app-npc-visibilidade',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [MessageService],
  imports: [
    VOLTAR_FECHA,
    FormsModule,
    ButtonModule,
    CardModule,
    DividerModule,
    MultiSelectModule,
    TagModule,
    ToastModule,
    ToggleSwitchModule,
    RouterLink,
    AjudaComponent,
  ],
  template: `
    <p-toast key="npc-vis" />

    <div class="flex flex-column gap-3" aria-label="Painel de visibilidade do NPC">

      <!-- No diálogo quem dá o título e a ajuda é o cabeçalho dele -->
      @if (comBotao()) {
        <div class="flex align-items-center gap-2">
          <i class="pi pi-eye text-primary" aria-hidden="true"></i>
          <span class="font-semibold text-lg">Visibilidade para Jogadores</span>
          <app-ajuda chave="ficha.visibilidade" />
        </div>

        <p-divider />
      }

      <!-- Toggle: Visível globalmente (a linha inteira é o alvo do toque) -->
      <label
        class="flex align-items-center justify-content-between gap-3 cursor-pointer"
        style="min-height: 44px"
        for="visivel-global"
      >
        <span class="flex flex-column gap-1">
          <span class="font-medium">Visível globalmente</span>
          <span class="text-sm text-color-secondary">
            Aparece na lista de todos os jogadores
          </span>
        </span>
        <p-toggleswitch
          inputId="visivel-global"
          [ngModel]="visivelGlobalmenteLocal()"
          (ngModelChange)="onToggleGlobal($event)"
          [disabled]="estado() !== 'ok' || salvando()"
        />
      </label>

      <!-- Liberação por jogador: vale com o NPC escondido; os números são sempre só do Mestre -->
        <div class="flex flex-column gap-2">
          <label class="font-medium" for="jogadores-acesso">
            Quem vê o nome e as imagens
          </label>
          <span class="text-sm text-color-secondary">Vale para o NPC que não está visível para todos.</span>
          <p-multiselect
            inputId="jogadores-acesso"
            [options]="participantesOptions()"
            [ngModel]="jogadoresSelecionados()"
            (ngModelChange)="onJogadoresChange($event)"
            optionLabel="label"
            optionValue="value"
            placeholder="Selecionar jogadores..."
            emptyMessage="Nenhum jogador aprovado neste jogo"
            [loading]="estado() === 'carregando'"
            [disabled]="estado() !== 'ok' || salvando()"
            [showClear]="true"
            [fluid]="true"
            appendTo="body"
          />

          @if (semJogadores()) {
            <span class="text-sm text-color-secondary">
              Nenhum jogador aprovado neste jogo ainda.
              <a [routerLink]="['/mestre/jogos', jogoId()]" class="text-primary">Ver participantes</a>
            </span>
          }

          <!-- Quem já tem acesso (o que está salvo) -->
          @if (jogadoresComAcessoDetalhado().length > 0) {
            <div class="flex flex-column gap-2 mt-1">
              <span class="text-xs text-color-secondary font-medium uppercase">
                Com acesso atual ({{ jogadoresComAcessoDetalhado().length }})
              </span>
              @for (jogador of jogadoresComAcessoDetalhado(); track jogador.jogadorId) {
                <div class="flex align-items-center flex-wrap gap-2">
                  <p-tag value="Acesso" severity="success" [rounded]="true" styleClass="text-xs" />
                  <span class="text-sm">{{ jogador.jogadorNome }}</span>
                  <span class="text-sm text-color-secondary">
                    ({{ jogador.nomePersonagem || 'sem ficha neste jogo' }})
                  </span>
                </div>
              }
            </div>
          }
        </div>

      <p-divider />

      @switch (estado()) {
        @case ('carregando') {
          <span class="text-sm text-color-secondary" role="status">
            Carregando quem já tem acesso. Salvar libera em seguida.
          </span>
        }
        @case ('erro') {
          <div class="flex flex-column gap-2" role="alert">
            <span class="text-sm">
              Não foi possível carregar quem tem acesso. Nada será gravado.
            </span>
            <p-button
              label="Tentar novamente"
              icon="pi pi-refresh"
              severity="secondary"
              [outlined]="true"
              [fluid]="true"
              (onClick)="tentarNovamente()"
            />
          </div>
        }
      }

      @if (comBotao()) {
        <p-button
          label="Salvar visibilidade"
          icon="pi pi-save"
          [fluid]="true"
          [disabled]="!podeSalvar()"
          [loading]="salvando()"
          (onClick)="salvar()"
        />
      }
    </div>
  `,
})
export class NpcVisibilidadeComponent {
  // ---- Inputs ----
  fichaId = input.required<number>();
  jogoId = input.required<number>();
  visivelGlobalmente = input<boolean>(false);
  /** false quando o botão fica no rodapé do diálogo */
  comBotao = input(true);

  // ---- Outputs ----
  visibilidadeAtualizada = output<NpcVisibilidadeUpdate>();

  // ---- Services ----
  private readonly visibilidadeApi = inject(FichaVisibilidadeApiService);
  private readonly jogosApi = inject(JogosApiService);
  private readonly messageService = inject(MessageService);

  // ---- Estado local (espelha os inputs com alterações pendentes) ----
  protected visivelGlobalmenteLocal = signal<boolean>(false);
  protected jogadoresSelecionados = signal<number[]>([]);

  // ---- Estado auxiliar ----
  readonly salvando = signal<boolean>(false);
  /** Só com 'ok' dá para editar e salvar: a lista enviada substitui a gravada. */
  protected estado = signal<'carregando' | 'erro' | 'ok'>('carregando');
  protected participantes = signal<Participante[]>([]);
  /** Lista de acessos deste NPC, como o servidor a devolveu. */
  private acessos = signal<JogadorAcessoItem[]>([]);
  private tentativa = signal(0);
  /** Muda a cada recarga; um salvamento começado antes não segue adiante. */
  private geracao = 0;

  // ---- Estado original (para detectar alterações) ----
  private visivelOriginal = signal<boolean>(false);
  private jogadoresOriginais = signal<number[]>([]);

  // ---- Computed ----
  protected participantesOptions = computed<ParticipanteOption[]>(() =>
    this.participantes()
      .filter(p => p.status === 'APROVADO' && p.role === 'JOGADOR')
      .map(p => ({
        label: p.nomeUsuario,
        value: p.usuarioId,
        nomePersonagem: '',
      }))
  );

  protected jogadoresComAcessoDetalhado = computed<JogadorAcessoItem[]>(() =>
    this.jogadoresOriginais().map(
      id =>
        this.acessos().find(j => j.jogadorId === id) ?? {
          jogadorId: id,
          jogadorNome: this.participantes().find(p => p.usuarioId === id)?.nomeUsuario ?? 'Jogador',
          nomePersonagem: null,
        },
    )
  );

  protected semJogadores = computed(
    () => this.estado() === 'ok' && this.participantesOptions().length === 0
  );

  protected houveAlteracao = computed<boolean>(() => {
    const globalMudou = this.visivelGlobalmenteLocal() !== this.visivelOriginal();
    const idsSelecionados = [...this.jogadoresSelecionados()].sort((a, b) => a - b);
    const idsOriginais = [...this.jogadoresOriginais()].sort((a, b) => a - b);
    const jogadoresMudaram =
      idsSelecionados.length !== idsOriginais.length ||
      idsSelecionados.some((id, idx) => id !== idsOriginais[idx]);
    return globalMudou || jogadoresMudaram;
  });

  readonly podeSalvar = computed(() => this.estado() === 'ok' && this.houveAlteracao());

  constructor() {
    effect(onCleanup => {
      const fichaId = this.fichaId();
      const jogoId = this.jogoId();
      this.tentativa();

      const carga = untracked(() => this.carregar(fichaId, jogoId));
      onCleanup(() => carga.unsubscribe());
    });
  }

  protected tentarNovamente(): void {
    this.tentativa.update(n => n + 1);
  }

  /** Descarta o que era de antes e busca os acessos e os participantes. */
  private carregar(fichaId: number, jogoId: number) {
    const global = this.visivelGlobalmente();
    this.geracao++;
    this.estado.set('carregando');
    this.salvando.set(false);
    this.participantes.set([]);
    this.acessos.set([]);
    this.jogadoresSelecionados.set([]);
    this.jogadoresOriginais.set([]);
    this.visivelGlobalmenteLocal.set(global);
    this.visivelOriginal.set(global);

    return forkJoin({
      visibilidade: this.visibilidadeApi.listarVisibilidade(fichaId),
      participantes: this.jogosApi.listParticipantes(jogoId, 'APROVADO'),
    }).subscribe({
      next: ({ visibilidade, participantes }) => {
        const ids = visibilidade.jogadoresComAcesso.map(j => j.jogadorId);
        this.participantes.set(participantes);
        this.acessos.set(visibilidade.jogadoresComAcesso);
        this.jogadoresSelecionados.set(ids);
        this.jogadoresOriginais.set(ids);
        this.visivelGlobalmenteLocal.set(visibilidade.visivelGlobalmente);
        this.visivelOriginal.set(visibilidade.visivelGlobalmente);
        this.estado.set('ok');
      },
      error: () => this.estado.set('erro'),
    });
  }

  protected onToggleGlobal(value: boolean): void {
    this.visivelGlobalmenteLocal.set(value);
  }

  protected onJogadoresChange(ids: number[]): void {
    this.jogadoresSelecionados.set(ids ?? []);
  }

  salvar(): void {
    if (this.estado() !== 'ok' || !this.houveAlteracao() || this.salvando()) return;

    const fichaId = this.fichaId();
    const visivelGlobalmente = this.visivelGlobalmenteLocal();
    const jogadoresSelecionados = this.jogadoresSelecionados();

    this.salvando.set(true);
    const geracao = this.geracao;

    // Se o toggle global mudou, envia PATCH primeiro
    if (visivelGlobalmente !== this.visivelOriginal()) {
      this.visibilidadeApi.atualizarGlobal(fichaId, visivelGlobalmente).subscribe({
        next: () => {
          if (geracao !== this.geracao) return;
          this.visivelOriginal.set(visivelGlobalmente);
          this.sincronizarAcessosGranulares(fichaId, jogadoresSelecionados, visivelGlobalmente);
        },
        error: () => this.encerrarComErro(geracao),
      });
    } else {
      this.sincronizarAcessosGranulares(fichaId, jogadoresSelecionados, visivelGlobalmente);
    }
  }

  private sincronizarAcessosGranulares(
    fichaId: number,
    idsSelecionados: number[],
    visivelGlobalmente: boolean,
  ): void {
    const originais = this.jogadoresOriginais();
    const mesmos = (a: number[], b: number[]) => a.length === b.length && a.every(id => b.includes(id));

    // A lista só vai quando o Mestre a mudou: o envio substitui o que está gravado.
    if (mesmos(idsSelecionados, originais)) {
      this.finalizarSalvamento(visivelGlobalmente, originais);
      return;
    }

    // O back recusa a lista se houver quem já não participa do jogo.
    const ids = idsSelecionados.filter(id =>
      this.participantes().some(p => p.usuarioId === id && p.status === 'APROVADO'));

    if (mesmos(ids, originais)) {
      this.finalizarSalvamento(visivelGlobalmente, ids);
      return;
    }

    const geracao = this.geracao;
    this.visibilidadeApi.atualizarVisibilidade(fichaId, { jogadoresIds: ids, substituir: true }).subscribe({
      next: resposta => {
        if (geracao !== this.geracao) return;
        this.acessos.set(resposta.jogadoresComAcesso);
        this.finalizarSalvamento(visivelGlobalmente, ids);
      },
      error: () => this.encerrarComErro(geracao),
    });
  }

  /** A mensagem de erro é do interceptor. */
  private encerrarComErro(geracao: number): void {
    if (geracao === this.geracao) this.salvando.set(false);
  }

  private finalizarSalvamento(
    visivelGlobalmente: boolean,
    jogadoresComAcesso: number[],
  ): void {
    this.salvando.set(false);
    this.visivelOriginal.set(visivelGlobalmente);
    this.jogadoresOriginais.set([...jogadoresComAcesso]);
    this.jogadoresSelecionados.set([...jogadoresComAcesso]);

    this.messageService.add({
      key: 'npc-vis',
      severity: 'success',
      summary: 'Visibilidade salva',
      detail: 'Visibilidade do NPC atualizada.',
    });

    this.visibilidadeAtualizada.emit({
      visivelGlobalmente,
      jogadoresComAcesso,
    });
  }
}
