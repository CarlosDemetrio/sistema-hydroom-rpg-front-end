import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  OnInit,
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
import {
  JogadorAcessoItem,
  NpcVisibilidadeUpdate,
} from '@core/models/ficha.model';
import { FichaVisibilidadeApiService } from '@core/services/api/ficha-visibilidade.api.service';
import { JogosApiService } from '@core/services/api/jogos-api.service';
import { Participante } from '@core/models/participante.model';
import { AjudaComponent } from '@shared/ajuda';

interface ParticipanteOption {
  label: string;
  value: number;
  nomePersonagem: string;
}

/**
 * NpcVisibilidadeComponent — DUMB/SMART hybrid
 *
 * Painel de controle de visibilidade de NPC para o Mestre.
 * - Toggle global: todos os jogadores veem os stats
 * - MultiSelect: quais jogadores têm acesso granular
 * - Botão "Salvar" habilitado somente quando há alterações pendentes
 *
 * Inputs:
 * - fichaId: ID do NPC (obrigatório)
 * - jogoId: ID do jogo (obrigatório) para carregar participantes aprovados
 * - visivelGlobalmente: estado inicial (sincronizado da ficha)
 * - jogadoresComAcesso: quem já tem acesso (pode chegar depois do painel aberto)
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

      <!-- Header -->
      <div class="flex align-items-center gap-2">
        <i class="pi pi-eye text-primary" aria-hidden="true"></i>
        <span class="font-semibold text-lg">Visibilidade para Jogadores</span>
        <app-ajuda chave="ficha.visibilidade" />
      </div>

      <p-divider />

      <!-- Toggle: Visível globalmente (a linha inteira é o alvo do toque) -->
      <label
        class="flex align-items-center justify-content-between gap-3 cursor-pointer"
        style="min-height: 44px"
        for="visivel-global"
      >
        <span class="flex flex-column gap-1">
          <span class="font-medium">Visível globalmente</span>
          <span class="text-sm text-color-secondary">
            Todos os jogadores veem os stats deste NPC
          </span>
        </span>
        <p-toggleswitch
          inputId="visivel-global"
          [ngModel]="visivelGlobalmenteLocal()"
          (ngModelChange)="onToggleGlobal($event)"
        />
      </label>

      <!-- Acesso por jogador (somente quando não visível globalmente) -->
      @if (!visivelGlobalmenteLocal()) {
        <div class="flex flex-column gap-2">
          <label class="font-medium" for="jogadores-acesso">
            Jogadores com acesso aos stats
          </label>
          <p-multiselect
            inputId="jogadores-acesso"
            [options]="participantesOptions()"
            [ngModel]="jogadoresSelecionados()"
            (ngModelChange)="onJogadoresChange($event)"
            optionLabel="label"
            optionValue="value"
            placeholder="Selecionar jogadores..."
            emptyMessage="Nenhum jogador aprovado neste jogo"
            [loading]="carregandoParticipantes()"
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
                  @if (jogador.nomePersonagem) {
                    <span class="text-sm text-color-secondary">({{ jogador.nomePersonagem }})</span>
                  }
                </div>
              }
            </div>
          }
        </div>
      } @else {
        <div class="flex align-items-center gap-2 p-3 border-1 surface-border border-round">
          <i class="pi pi-info-circle text-primary" aria-hidden="true"></i>
          <span class="text-sm text-color-secondary">
            Todos os jogadores aprovados podem ver os stats deste NPC.
          </span>
        </div>
      }

      <p-divider />

      <p-button
        label="Salvar visibilidade"
        icon="pi pi-save"
        [fluid]="true"
        [disabled]="!houveAlteracao()"
        [loading]="salvando()"
        (onClick)="salvar()"
      />
    </div>
  `,
})
export class NpcVisibilidadeComponent implements OnInit {
  // ---- Inputs ----
  fichaId = input.required<number>();
  jogoId = input.required<number>();
  visivelGlobalmente = input<boolean>(false);
  jogadoresComAcesso = input<JogadorAcessoItem[]>([]);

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
  protected salvando = signal<boolean>(false);
  protected carregandoParticipantes = signal<boolean>(false);
  protected participantes = signal<Participante[]>([]);
  private participantesCarregados = signal<boolean>(false);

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
        this.jogadoresComAcesso().find(j => j.jogadorId === id) ?? {
          jogadorId: id,
          jogadorNome: this.participantes().find(p => p.usuarioId === id)?.nomeUsuario ?? 'Jogador',
          nomePersonagem: '',
        },
    )
  );

  protected semJogadores = computed(
    () => this.participantesCarregados() && this.participantesOptions().length === 0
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

  constructor() {
    // A lista de quem tem acesso costuma chegar depois de o painel abrir.
    effect(() => {
      const global = this.visivelGlobalmente();
      const ids = this.jogadoresComAcesso().map(j => j.jogadorId);
      untracked(() => this.receberDoServidor(global, ids));
    });
  }

  ngOnInit(): void {
    this.carregarParticipantes();
  }

  /** Adota o estado salvo, mantendo por cima o que o Mestre mudou e ainda não salvou. */
  private receberDoServidor(global: boolean, ids: number[]): void {
    const antes = this.jogadoresOriginais();
    const selecionados = this.jogadoresSelecionados();
    const marcados = selecionados.filter(id => !antes.includes(id));
    const desmarcados = antes.filter(id => !selecionados.includes(id));

    this.jogadoresSelecionados.set(
      [...new Set([...ids, ...marcados])].filter(id => !desmarcados.includes(id))
    );
    this.jogadoresOriginais.set(ids);

    if (this.visivelGlobalmenteLocal() === this.visivelOriginal()) {
      this.visivelGlobalmenteLocal.set(global);
    }
    this.visivelOriginal.set(global);
  }

  private carregarParticipantes(): void {
    this.carregandoParticipantes.set(true);
    this.jogosApi.listParticipantes(this.jogoId(), 'APROVADO').subscribe({
      next: (lista) => {
        this.participantes.set(lista);
        this.participantesCarregados.set(true);
        this.carregandoParticipantes.set(false);
      },
      error: () => {
        this.carregandoParticipantes.set(false);
        // O interceptor avisa; o toggle global continua funcionando.
      },
    });
  }

  protected onToggleGlobal(value: boolean): void {
    this.visivelGlobalmenteLocal.set(value);
    // Ao ativar visibilidade global, limpamos a seleção granular local
    if (value) {
      this.jogadoresSelecionados.set([]);
    }
  }

  protected onJogadoresChange(ids: number[]): void {
    this.jogadoresSelecionados.set(ids ?? []);
  }

  protected salvar(): void {
    if (!this.houveAlteracao() || this.salvando()) return;

    const fichaId = this.fichaId();
    const visivelGlobalmente = this.visivelGlobalmenteLocal();
    const jogadoresSelecionados = this.jogadoresSelecionados();

    this.salvando.set(true);

    // Se o toggle global mudou, envia PATCH primeiro
    if (visivelGlobalmente !== this.visivelOriginal()) {
      this.visibilidadeApi.atualizarGlobal(fichaId, visivelGlobalmente).subscribe({
        next: () => {
          this.visivelOriginal.set(visivelGlobalmente);
          this.sincronizarAcessosGranulares(fichaId, jogadoresSelecionados, visivelGlobalmente);
        },
        // A mensagem de erro é do interceptor.
        error: () => this.salvando.set(false),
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
    // O back recusa a lista se houver quem já não participa do jogo.
    const ids = this.participantesCarregados()
      ? idsSelecionados.filter(id =>
          this.participantes().some(p => p.usuarioId === id && p.status === 'APROVADO'))
      : idsSelecionados;
    const originais = this.jogadoresOriginais();

    if (ids.length === originais.length && ids.every(id => originais.includes(id))) {
      this.finalizarSalvamento(visivelGlobalmente, ids);
      return;
    }

    this.visibilidadeApi.atualizarVisibilidade(fichaId, { jogadoresIds: ids, substituir: true }).subscribe({
      next: () => this.finalizarSalvamento(visivelGlobalmente, ids),
      error: () => this.salvando.set(false),
    });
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
