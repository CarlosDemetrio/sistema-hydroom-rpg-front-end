import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { MenuItem } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { MenuModule } from 'primeng/menu';
import { TagModule } from 'primeng/tag';
import { AtoDeRenascimento, Ficha, FichaResumo, ehCompanheiro } from '@models/ficha.model';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { FaixaComponent } from '../../../../../../shared/components/tema/faixa.component';
import { EmblemaComponent } from '../../../../../../shared/components/tema/emblema.component';

import { VoltarDaTelaDirective } from '@shared/components/instalar/voltar-da-tela';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';
@Component({
  selector: 'app-ficha-header',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.deitado]': 'tela.deitado()' },
  imports: [VOLTAR_FECHA, NgTemplateOutlet, RouterLink, VoltarDaTelaDirective, FaixaComponent, EmblemaComponent, ButtonModule, MenuModule, TagModule],
  template: `
    <app-faixa [class.level-up-animating]="animandoLevelUp()">
      <p-button antes appVoltarDaTela icon="pi pi-arrow-left" severity="secondary" [text]="true" [rounded]="true"
        styleClass="toque" ariaLabel="Voltar" (onClick)="voltarClick.emit()" />
      <!-- Sem @if dentro de @if: o bloco de dentro não entraria no encaixe [emblema] da faixa -->
      @if (!tela.celular() && podeEditar()) {
        <button emblema type="button" class="escudo" aria-label="Retrato e imagens" (click)="retratoClick.emit()">
          <app-emblema chave="raca" [nome]="ficha().nome" [tamanho]="80" />
        </button>
      } @else if (!tela.celular()) {
        <app-emblema emblema chave="raca" [nome]="ficha().nome" />
      }
      <div titulo>
        <h1 [title]="ficha().titulo ? ficha().nome + ', ' + ficha().titulo : ficha().nome">{{ ficha().nome }}@if (ficha().titulo; as titulo) {<span class="titulo-ficha">, {{ titulo }}</span>}</h1>
        @if (companheiro()) {
          <p class="resumo">{{ ficha().tipoCompanheiro }}@if (ficha().donoNome; as dono) {&ngsp;· {{ tela.celular() ? 'de' : 'companheiro de' }}&ngsp;<a class="dono inline-flex align-items-center font-semibold" [routerLink]="[area(), 'fichas', ficha().donoFichaId]">{{ dono }}</a>}@if (!tela.celular()) {&ngsp;· nível {{ resumo().nivel }}}</p>
        } @else if (!tela.celular()) {
          <p class="resumo">{{ origem() }}</p>
        }
        @if (ficha().status !== 'ATIVA' || ficha().isNpc) {
          <div class="flex flex-wrap gap-2 mt-1">
            @if (etiqueta(); as tag) {
              <p-tag [value]="tag.rotulo" [severity]="tag.severidade" />
            }
            @if (ficha().isNpc) {
              <p-tag value="NPC" severity="secondary" />
            }
          </div>
        }
      </div>
      <div canto class="flex align-items-center gap-3">
        @if (tela.celular()) {
          <p class="nivel m-0 text-center">
            <strong>{{ resumo().nivel }}</strong>
            <span>Nível</span>
          </p>
        } @else {
          <p class="grande m-0"><i class="pi pi-heart-fill vida" aria-hidden="true"></i>
            <strong>{{ resumo().vidaAtual }}</strong>&ngsp;<span>Vida, de {{ resumo().vidaTotal }}</span></p>
          @if (resumo().essenciaTotal !== null) {
            <p class="grande m-0"><i class="pi pi-bolt essencia" aria-hidden="true"></i>
              <strong>{{ resumo().essenciaAtual }}</strong>&ngsp;<span>Essência, de {{ resumo().essenciaTotal }}</span></p>
          }
        }
        @if (!tela.celular() && gloria()) {
          <ng-container *ngTemplateOutlet="botaoGloria" />
        }
        @if (itens().length) {
          <p-button icon="pi pi-ellipsis-v" severity="secondary" [text]="true" [rounded]="true"
            styleClass="toque" ariaLabel="Ações da ficha" [loading]="resetando()"
            (onClick)="menu.toggle($event)" />
          <p-menu #menu [popup]="true" appendTo="body" [model]="itens()" />
        }
      </div>
      @if (tela.celular() && mostrarVida()) {
        <button type="button" class="linha-vida" (click)="vidaClick.emit()">
          <span><i class="pi pi-heart-fill vida" aria-hidden="true"></i>
            <strong>{{ resumo().vidaAtual }}</strong> de {{ resumo().vidaTotal }} de Vida</span>
          @if (resumo().essenciaTotal !== null) {
            <span><i class="pi pi-bolt essencia" aria-hidden="true"></i>
              <strong>{{ resumo().essenciaAtual }}</strong> de {{ resumo().essenciaTotal }} de Essência</span>
          }
        </button>
      }
      @if (tela.celular() && gloria()) {
        <ng-container *ngTemplateOutlet="botaoGloria" />
      }
    </app-faixa>
    <ng-template #botaoGloria>
      @if (gloria(); as g) {
        <button type="button" class="gloria" aria-haspopup="dialog" (click)="gloriaClick.emit()">
          <i class="pi" [class.pi-star]="!g.completa" [class.pi-check-circle]="g.completa" aria-hidden="true"></i>
          <span>Glória <strong>{{ g.noCiclo }}</strong> de {{ g.maximo }}@if (g.completa) {, completa}</span>
        </button>
      }
    </ng-template>
  `,
  styles: [`
    :host {
      display: block;
    }

    :host ::ng-deep .toque {
      min-width: 44px;
      min-height: 44px;
    }

    /* No celular o título longo tomava metade do topo: duas linhas, o resto fica no title e no leitor de tela */
    @media (max-width: 767px) {
      h1 {
        display: -webkit-box;
        -webkit-box-orient: vertical;
        -webkit-line-clamp: 2;
        overflow: hidden;
      }
    }

    /* Com a mesa ao lado sobra pouca largura: nome menor, em até duas linhas e sem cortar palavra.
       O nome inteiro fica no title e no texto que o leitor de tela lê. */
    :host-context(.lado-a-lado) { container: cabecalho / inline-size; }
    /* "app-faixa .nome": sem isto a regra da faixa com brasão (48px) ganha */
    :host-context(.lado-a-lado) ::ng-deep app-faixa .nome h1 {
      font-size: 1.75rem;
      display: -webkit-box;
      -webkit-box-orient: vertical;
      -webkit-line-clamp: 2;
      overflow: hidden;
      overflow-wrap: break-word;
    }

    /* Cabeçalho estreito: Vida, Essência e Glória descem inteiras, e o menu fica no alto */
    @container cabecalho (max-width: 1099px) {
      :host ::ng-deep .faixa { position: relative; padding-block: 8px 10px; }
      :host ::ng-deep .faixa > .flex { row-gap: 0 !important; }
      :host ::ng-deep .nome { padding-right: 52px; }
      :host [canto] { flex-basis: 100%; flex-wrap: wrap; column-gap: 24px !important; row-gap: 0 !important; }
      :host [canto] p-button { position: absolute; top: 8px; right: 16px; }
      .grande strong { font-size: 28px; }
    }

    /* Celular deitado: sobra pouca altura, o topo cede lugar à vida */
    :host(.deitado) ::ng-deep .faixa { padding-block: 2px; }
    :host(.deitado) ::ng-deep app-beira { display: none; }
    :host(.deitado) h1 {
      display: -webkit-box;
      -webkit-box-orient: vertical;
      -webkit-line-clamp: 1;
      overflow: hidden;
      font-size: 21px;
    }

    /* O escudo que leva às imagens: só o desenho, sem cara de botão */
    .escudo { display: flex; padding: 0; border: 0; background: none; cursor: pointer; }
    .escudo app-emblema { color: inherit; }

    .dono { min-height: 44px; color: inherit; overflow-wrap: anywhere; }

    /* Alvo de toque no celular; no computador sobraria um vão antes do nível */
    @media (max-width: 767px) {
      .dono { min-width: 44px; }
    }

    .titulo-ficha {
      font-size: .65em;
      font-weight: 400;
    }

    .nivel strong,
    .nivel span {
      display: block;
    }

    .nivel strong {
      font-size: 24px;
      line-height: 1;
    }

    .nivel span,
    .grande span {
      font-size: 14px;
      color: var(--app-faixa-apoio);
    }

    .grande strong {
      font-size: 36px;
      margin: 0 4px;
    }

    .gloria {
      display: flex;
      gap: 6px;
      align-items: center;
      min-height: 44px;
      padding: 0;
      border: 0;
      background: none;
      color: inherit;
      font: inherit;
      cursor: pointer;
    }

    .gloria strong {
      font-size: 20px;
    }

    @media (max-width: 767px) {
      .gloria { width: 100%; }
    }

    .linha-vida {
      display: flex;
      flex-wrap: wrap;
      gap: 4px 16px;
      width: 100%;
      min-height: 44px;
      align-items: center;
      padding: 0;
      border: 0;
      background: none;
      color: inherit;
      font: inherit;
      cursor: pointer;
    }

    .linha-vida strong {
      font-size: 20px;
    }

    /* sobre o verde, vida e essência usam o tom claro nos dois modos */
    .vida { color: var(--app-faixa-vida); }
    .essencia { color: var(--app-faixa-essencia); }

    @keyframes levelUpFlash {
      0%   { box-shadow: 0 0 0 0 var(--yellow-400); }
      50%  { box-shadow: 0 0 0 16px rgba(234, 179, 8, 0.3); }
      100% { box-shadow: 0 0 0 0 rgba(234, 179, 8, 0); }
    }

    .level-up-animating {
      animation: levelUpFlash 1.5s ease-out;
    }
  `],
})
export class FichaHeaderComponent {
  protected readonly tela = inject(TelaCelular);
  private readonly router = inject(Router);

  ficha = input.required<Ficha>();
  resumo = input.required<FichaResumo>();
  /** No celular, vida e essência no topo; a aba Sessão já mostra grande */
  mostrarVida = input<boolean>(true);
  podeEditar = input<boolean>(false);
  /** Falso na ficha só para leitura: some só o "Editar" */
  mexe = input<boolean>(true);
  podeReabrir = input<boolean>(false);
  podeDeletar = input<boolean>(false);
  podeDuplicar = input<boolean>(false);
  mostrarBotaoVisibilidade = input<boolean>(false);
  podeResetar = input<boolean>(false);
  podeConcederXp = input<boolean>(false);
  podeMarcar = input<boolean>(false);
  podeCriarCompanheiro = input<boolean>(false);
  /** Regra do jogo: o companheiro recebe XP, em vez de acompanhar o dono */
  xpProprio = input<boolean>(false);
  resetando = input<boolean>(false);
  /** Nulo: ainda lendo ou falhou, e o item não aparece */
  emCena = input<boolean | null>(null);
  cenaClick = output<void>();
  animandoLevelUp = input<boolean>(false);
  /** Para onde leva o nome do dono de um companheiro */
  area = input<'/mestre' | '/jogador'>('/jogador');

  protected companheiro = computed(() => ehCompanheiro(this.ficha()));

  /** Sem renascimento no jogo o resumo não traz Glória; companheiro não tem */
  protected gloria = computed(() => {
    const g = this.resumo().gloria;
    return !g || this.companheiro() ? null : { ...g, completa: g.noCiclo >= g.maximo };
  });

  retratoClick = output<void>();
  gloriaClick = output<void>();
  voltarClick = output<void>();
  vidaClick = output<void>();
  editarClick = output<void>();
  reabrirClick = output<void>();
  deletarClick = output<void>();
  duplicarClick = output<void>();
  visibilidadeClick = output<void>();
  tagsClick = output<void>();
  resetarClick = output<void>();
  concederXpClick = output<void>();
  renascimentoClick = output<void>();
  renascerClick = output<void>();
  desfazerClick = output<void>();
  /** O ato mais novo feito no aplicativo e ainda não desfeito */
  atoDesfazivel = input<AtoDeRenascimento | null>(null);
  marcarClick = output<'MORTA' | 'ABANDONADA'>();
  novoCompanheiroClick = output<void>();

  protected itens = computed<MenuItem[]>(() => {
    // Sem XP próprio, o XP de um companheiro vem do dono
    const recebeXp = !this.companheiro() || this.xpProprio();
    const comuns: MenuItem[] = [
      { visible: this.podeEditar() && this.mexe(), label: 'Editar', icon: 'pi pi-pencil', command: () => this.editarClick.emit() },
      // No celular o topo não tem escudo: é este o caminho até as imagens
      { visible: this.podeEditar(), label: 'Retrato e imagens', icon: 'pi pi-image', command: () => this.retratoClick.emit() },
      { visible: this.podeReabrir(), label: 'Reabrir criação', icon: 'pi pi-lock-open', command: () => this.reabrirClick.emit() },
      // podeEditar é o dono ou o Mestre do jogo, os mesmos que podem imprimir
      { visible: this.podeEditar(), label: 'Imprimir ou salvar em PDF', icon: 'pi pi-print', command: () => this.router.navigate(['/fichas', this.ficha().id, 'imprimir']) },
      { visible: this.podeDuplicar(), label: 'Duplicar', icon: 'pi pi-copy', command: () => this.duplicarClick.emit() },
      { visible: this.podeCriarCompanheiro(), label: 'Novo companheiro', icon: 'pi pi-user-plus', command: () => this.novoCompanheiroClick.emit() },
      { visible: recebeXp && this.podeConcederXp(), label: 'Conceder XP', icon: 'pi pi-plus', command: () => this.concederXpClick.emit() },
      { visible: this.podeConcederXp() && !!this.resumo().renascimento?.pode && !this.ficha().donoFichaId, label: this.resumo().renascimento?.proximo === 'ASCENSAO' ? 'Fazer ascender' : 'Renascer', icon: 'pi pi-sync', command: () => this.renascerClick.emit() },
      { visible: !this.atoDesfazivel() && this.podeConcederXp() && !!this.resumo().renascimento && !this.ficha().donoFichaId && ['ATIVA', 'RASCUNHO'].includes(this.ficha().status), label: 'Renascimento e ascensão', icon: 'pi pi-star', command: () => this.renascimentoClick.emit() },
      { visible: this.mostrarBotaoVisibilidade(), label: 'Visibilidade do NPC', icon: 'pi pi-eye', command: () => this.visibilidadeClick.emit() },
      { visible: this.mostrarBotaoVisibilidade(), label: 'Tags do NPC', icon: 'pi pi-tag', command: () => this.tagsClick.emit() },
      { visible: this.mostrarBotaoVisibilidade() && this.emCena() !== null, label: this.emCena() ? 'Tirar de cena' : 'Pôr em cena', icon: this.emCena() ? 'pi pi-eye-slash' : 'pi pi-users', command: () => this.cenaClick.emit() },
      { visible: this.podeResetar(), label: this.resumo().essenciaTotal === null ? 'Restaurar vida' : 'Restaurar vida e essência', icon: 'pi pi-refresh', command: () => this.resetarClick.emit() },
    ].filter((i) => i.visible);
    const desfazer: MenuItem[] = this.atoDesfazivel() && this.podeConcederXp()
      ? [{ label: this.atoDesfazivel()!.tipo === 'ASCENSAO' ? 'Desfazer ascensão' : 'Desfazer renascimento', icon: 'pi pi-undo', command: () => this.desfazerClick.emit() }]
      : [];
    const perigo: MenuItem[] = [
      { visible: this.podeMarcar(), label: 'Marcar como morto', icon: 'pi pi-times-circle', command: () => this.marcarClick.emit('MORTA') },
      { visible: this.podeMarcar(), label: 'Marcar como abandonado', icon: 'pi pi-sign-out', command: () => this.marcarClick.emit('ABANDONADA') },
      { visible: this.podeDeletar(), label: 'Excluir ficha', icon: 'pi pi-trash', command: () => this.deletarClick.emit() },
    ].filter((i) => i.visible);
    return [comuns, desfazer, perigo]
      .filter((grupo) => grupo.length)
      .flatMap((grupo, i) => (i ? [{ separator: true }, ...grupo] : grupo));
  });

  /** Ativa não leva etiqueta */
  protected etiqueta = computed<{ rotulo: string; severidade: 'warn' | 'danger' | 'secondary' } | null>(() => {
    switch (this.ficha().status) {
      case 'RASCUNHO':   return { rotulo: 'Rascunho', severidade: 'warn' };
      case 'MORTA':      return { rotulo: 'Morta', severidade: 'danger' };
      case 'ABANDONADA': return { rotulo: 'Abandonada', severidade: 'secondary' };
      default:           return null;
    }
  });

  /** Raça, classe, índole, presença (o que houver) e nível */
  protected origem = computed(() => {
    const f = this.ficha();
    return [f.racaNome, f.classeNome, f.indoleNome && `Índole ${f.indoleNome}`,
      f.presencaNome && `Presença ${f.presencaNome}`, `nível ${this.resumo().nivel}`]
      .filter(Boolean).join(', ');
  });
}
