import {
  ChangeDetectionStrategy, Component, ElementRef, Input, NgZone, OnDestroy, OnInit, ViewChild, effect, inject, untracked,
} from '@angular/core';

import type { DadoRolado } from '@core/calculo/sorteio';
import { ThemeService } from '@services/theme.service';
import { AparenciaDoDado, desenhoDe } from './aparencia-do-dado';
import type { MesaA } from './desenho-dados';

const PRAZO_MS = 4000;
const PECAS_MAXIMAS = 12;
const DESENHAVEIS = [2, 4, 6, 8, 10, 12, 20, 100, 1000];
/** Quantos dados vão à mesa por cada dado sorteado */
const PECAS: Record<number, number> = { 100: 2, 1000: 3 };
/** Para ver a cor escolhida: nada disto é sorteio */
const AMOSTRA: DadoRolado[] = [{ faces: 20, valor: 20, fora: false }];

/** Ou a jogada inteira cabe na mesa, ou nada: nunca só parte dos dados. O d100 são duas peças, o d1000 três. */
function cabe(dados: DadoRolado[]): boolean {
  const pecas = dados.reduce((s, d) => s + (PECAS[d.faces] ?? 1), 0);
  return pecas <= PECAS_MAXIMAS && dados.every((d) => DESENHAVEIS.includes(d.faces));
}

interface Lance { dados: DadoRolado[]; direto: boolean }

/**
 * A mesa da animação. Recebe os dados já sorteados e avisa quando terminou: a promessa
 * sempre resolve, com ou sem desenho.
 */
@Component({
  selector: 'app-mesa-de-dados',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:visibilitychange)': 'aoEsconder()' },
  styles: `
    :host { display: block; }
    .palco { position: relative; height: 232px; cursor: pointer; }
    @media (min-width: 992px) { .palco { height: 400px; } }
    /* por cima da linha e da tabela da gaveta */
    .palco.linha { height: 100%; }
    :host ::ng-deep canvas { display: block; position: absolute !important; inset: 0; }
  `,
  template: `<div #palco class="palco overflow-hidden" [class]="lugar === 'linha' ? 'linha' : 'surface-card border-1 surface-border border-round'" aria-hidden="true"></div>`,
})
export class MesaDeDadosComponent implements OnInit, OnDestroy {
  /** 'linha': dado menor, que para no canto esquerdo da linha de 72 px */
  @Input() lugar: 'mesa' | 'linha' = 'mesa';
  private readonly tema = inject(ThemeService);
  private readonly zona = inject(NgZone);
  private readonly aparencia = inject(AparenciaDoDado);
  @ViewChild('palco', { static: true }) private palco!: ElementRef<HTMLElement>;

  private carregando?: Promise<MesaA | null>;
  private mesa?: MesaA;
  private lance?: Lance;
  private acabar: (() => void) | null = null;
  private naMesa?: DadoRolado[];
  private emPrevia = false;
  private antesDaPrevia?: DadoRolado[];
  private tamanho = '';
  private observador?: ResizeObserver;
  private morta = false;

  constructor() {
    effect(() => {
      this.tema.temaId();
      this.tema.isDarkMode();
      this.aparencia.escolha();
      untracked(() => this.redesenhar());
    });
  }

  get rolando(): boolean {
    return this.acabar !== null;
  }

  ngOnInit(): void {
    if (typeof ResizeObserver === 'undefined') return;
    const el = this.palco.nativeElement;
    this.observador = new ResizeObserver(() => {
      if (this.rolando && `${el.clientWidth}x${el.clientHeight}` !== this.tamanho) this.pular();
    });
    this.observador.observe(el);
  }

  rolar(dados: DadoRolado[]): Promise<void> {
    this.pular();
    this.emPrevia = false;
    const el = this.palco.nativeElement;
    this.tamanho = `${el.clientWidth}x${el.clientHeight}`;
    const lance = (this.lance = {
      dados,
      direto: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false,
    });
    return new Promise((resolver) => {
      const prazo = setTimeout(() => this.pular(), PRAZO_MS);
      const acabar = () => {
        clearTimeout(prazo);
        if (this.acabar === acabar) this.acabar = null;
        resolver();
      };
      this.acabar = acabar;
      void this.zona.runOutsideAngular(() => this.desenhar(lance))
        .then((desenhou) => {
          if (desenhou && !lance.direto) navigator.vibrate?.(12);
        })
        // sem desenho, o resultado aparece direto
        .catch(() => undefined)
        .finally(acabar);
    });
  }

  /** Resolve já; o dado que ainda não chegou aparece parado. */
  pular(): void {
    const acabar = this.acabar;
    if (!acabar) return;
    this.lance!.direto = true;
    this.mesa?.pular();
    acabar();
  }

  /** Um d20 parado enquanto a cor é escolhida; ao sair, volta o que estava na mesa. */
  previa(ligada: boolean): void {
    if (ligada === this.emPrevia) return;
    this.pular();
    this.emPrevia = ligada;
    if (ligada) {
      // o que foi rolado, mesmo que o 3D ainda esteja baixando
      this.antesDaPrevia = this.lance?.dados ?? this.naMesa;
      this.parado(AMOSTRA);
    } else if (this.antesDaPrevia) {
      this.parado(this.antesDaPrevia);
    } else {
      this.naMesa = undefined;
      this.lance = undefined;
      this.mesa?.fecha();
    }
  }

  protected aoEsconder(): void {
    if (document.hidden) this.pular();
  }

  ngOnDestroy(): void {
    this.morta = true;
    this.observador?.disconnect();
    this.acabar?.();
    this.mesa?.fecha();
  }

  private async desenhar(lance: Lance): Promise<boolean> {
    if (!cabe(lance.dados)) {
      this.naMesa = undefined;
      this.mesa?.fecha();
      return false;
    }
    const mesa = await this.carregar();
    if (!mesa || this.morta || lance !== this.lance) return false;
    this.naMesa = lance.dados;
    await mesa.rolar(lance.dados, this.tema.temaId(), lance.direto, desenhoDe(this.aparencia.escolha()));
    return true;
  }

  private carregar(): Promise<MesaA | null> {
    this.carregando ??= import('./desenho-dados')
      .then(({ TEM_3D, MesaA }) => {
        if (!TEM_3D || this.morta) return null;
        return (this.mesa = new MesaA(this.palco.nativeElement, this.lugar === 'linha'));
      })
      .catch((erro) => {
        this.carregando = undefined;
        throw erro;
      });
    return this.carregando;
  }

  private redesenhar(): void {
    const dados = this.naMesa;
    if (!dados || this.morta) return;
    this.pular();
    this.parado(dados);
  }

  private parado(dados: DadoRolado[]): void {
    const lance = (this.lance = { dados, direto: true });
    this.zona.runOutsideAngular(() => this.desenhar(lance)).catch(() => undefined);
  }
}
