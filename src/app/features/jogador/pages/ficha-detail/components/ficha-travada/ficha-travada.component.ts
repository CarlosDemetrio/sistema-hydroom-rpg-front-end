import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { TagModule } from 'primeng/tag';

import { Ficha, miniaturaDoAvatar } from '@models/ficha.model';
import { FichaImagem } from '@core/models/ficha-imagem.model';
import { FichaBusinessService } from '@core/services/business/ficha-business.service';
import { emSilencio } from '@core/services/tempo-real/leitura-calada';
import { VoltarDaTelaDirective } from '@shared/components/instalar/voltar-da-tela';
import { EmblemaComponent } from '@shared/components/tema/emblema.component';
import { FaixaComponent } from '@shared/components/tema/faixa.component';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';
import { ImagemCardComponent } from '../imagem-card/imagem-card.component';

/** Menor arrasto, em pixels, que passa de imagem. */
const ARRASTO = 40;

/** FichaTravadaComponent — SMART: o que o Jogador vê de um NPC, só o nome e as imagens. */
@Component({
  selector: 'app-ficha-travada',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    VOLTAR_FECHA, VoltarDaTelaDirective, FaixaComponent, EmblemaComponent, ImagemCardComponent,
    ButtonModule, DialogModule, TagModule,
  ],
  template: `
    <app-faixa>
      <p-button antes appVoltarDaTela icon="pi pi-arrow-left" severity="secondary" [text]="true" [rounded]="true"
        [style]="{ minWidth: '44px', minHeight: '44px' }" ariaLabel="Voltar" (onClick)="voltar.emit()" />
      <app-emblema emblema [nome]="ficha().nome" [foto]="foto()" />
      <div titulo>
        <h1>{{ ficha().nome }}</h1>
        <p-tag value="NPC" severity="secondary" />
      </div>
    </app-faixa>

    @if (falhou()) {
      <div class="p-3 flex flex-column align-items-start gap-2" role="alert">
        <span>Não foi possível carregar as imagens.</span>
        <p-button label="Tentar novamente" severity="secondary" [outlined]="true" (onClick)="carregar()" />
      </div>
    } @else if (imagens().length) {
      <div class="grid m-0 p-2">
        @for (imagem of imagens(); track imagem.id) {
          <div class="col-6 md:col-4 lg:col-3">
            <app-imagem-card [imagem]="imagem" (expandir)="abrir($event)" />
          </div>
        }
      </div>
    } @else if (carregado()) {
      <p class="p-3 m-0 text-color-secondary">O Mestre ainda não mostrou imagens.</p>
    }

    <p-dialog
      [header]="ficha().nome"
      [visible]="aberta() !== null"
      (visibleChange)="$event || fechar()"
      [modal]="true"
      [draggable]="false"
      [resizable]="false"
      [style]="{ width: '56rem' }"
    >
      @if (aberta(); as imagem) {
        <div class="palco flex justify-content-center" (touchstart)="tocou($event)" (touchend)="soltou($event)"
          (keydown.arrowleft)="passar(-1)" (keydown.arrowright)="passar(1)">
          <img class="ampliada" [src]="imagem.url" [alt]="'Imagem de ' + ficha().nome" />
        </div>
      }
      <ng-template #footer>
        @if (imagens().length > 1) {
          <div class="flex align-items-center justify-content-between gap-3 w-full">
            <p-button icon="pi pi-chevron-left" severity="secondary" [outlined]="true" ariaLabel="Imagem anterior"
              [style]="{ minWidth: '44px', minHeight: '44px' }" (onClick)="passar(-1)" />
            <span class="text-sm text-color-secondary" aria-live="polite">{{ posicao() + 1 }} de {{ imagens().length }}</span>
            <p-button icon="pi pi-chevron-right" severity="secondary" [outlined]="true" ariaLabel="Próxima imagem"
              [style]="{ minWidth: '44px', minHeight: '44px' }" (onClick)="passar(1)" />
          </div>
        }
      </ng-template>
    </p-dialog>
  `,
  styles: `
    .palco { touch-action: pan-y pinch-zoom; }
    .ampliada { max-width: 100%; max-height: 70dvh; object-fit: contain; }
  `,
})
export class FichaTravadaComponent {
  private readonly fichas = inject(FichaBusinessService);

  ficha = input.required<Ficha>();
  voltar = output<void>();

  protected foto = computed(() => miniaturaDoAvatar(this.ficha()));
  protected imagens = signal<FichaImagem[]>([]);
  protected falhou = signal(false);
  /** A primeira leitura já respondeu: só então dá para dizer que não há imagem */
  protected carregado = signal(false);
  private abertaId = signal<number | null>(null);
  protected posicao = computed(() => this.imagens().findIndex((i) => i.id === this.abertaId()));
  /** A imagem que o Mestre recolheu some da tela ampliada também */
  protected aberta = computed(() => this.imagens()[this.posicao()] ?? null);
  /** Onde o dedo desceu; nulo quando o gesto teve mais de um (pinça) */
  private toque: number | null = null;

  constructor() {
    // A ficha relida (aviso do Mestre) traz outro objeto: as imagens são relidas junto
    effect(() => {
      this.ficha();
      untracked(() => this.carregar());
    });
  }

  protected carregar(): void {
    this.falhou.set(false);
    this.fichas.loadImagens(this.ficha().id).pipe(emSilencio()).subscribe({
      next: (imagens) => {
        this.imagens.set(imagens);
        this.carregado.set(true);
      },
      error: () => this.falhou.set(this.imagens().length === 0),
    });
  }

  protected abrir(imagem: FichaImagem): void {
    this.abertaId.set(imagem.id);
  }

  protected fechar(): void {
    this.abertaId.set(null);
  }

  /** Dá a volta nas pontas */
  protected passar(sentido: 1 | -1): void {
    const total = this.imagens().length;
    if (!this.aberta()) return;
    this.abertaId.set(this.imagens()[(this.posicao() + sentido + total) % total].id);
  }

  protected tocou(evento: TouchEvent): void {
    this.toque = evento.touches.length === 1 ? evento.changedTouches[0].clientX : null;
  }

  protected soltou(evento: TouchEvent): void {
    if (this.toque === null) return;
    const andou = evento.changedTouches[0].clientX - this.toque;
    if (Math.abs(andou) >= ARRASTO) this.passar(andou < 0 ? 1 : -1);
  }
}
