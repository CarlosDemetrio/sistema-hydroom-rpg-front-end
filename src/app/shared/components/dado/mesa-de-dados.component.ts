import {
  ChangeDetectionStrategy, Component, ElementRef, Input, NgZone, OnDestroy, OnInit, ViewChild, effect, inject, untracked,
} from '@angular/core';

import type { DadoRolado } from '@core/calculo/sorteio';
import { ThemeService } from '@services/theme.service';
import { AparenciaDoDado, desenhoDe } from './aparencia-do-dado';
import { cabe } from './cabe-na-mesa';
import type { MesaA } from './desenho-dados';

const PRAZO_MS = 4000;
/** O pano muda aos poucos (girar o celular, entrar gente): espera assentar */
const ASSENTAR_MS = 200;
/** Para ver a cor escolhida: nada disto é sorteio */
const AMOSTRA: DadoRolado[] = [{ faces: 20, valor: 20, fora: false }];

interface Lance { dados: DadoRolado[]; direto: boolean }

/**
 * A mesa da animação. Recebe os dados já sorteados e avisa quando terminou: a promessa
 * sempre resolve, com ou sem desenho.
 */
@Component({
  selector: 'app-mesa-de-dados',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:visibilitychange)': 'aoEsconder()',
    '[style.height]': "lugar === 'centro' ? '100%' : null",
  },
  styles: `
    :host { display: block; }
    .palco { position: relative; height: 232px; cursor: pointer; }
    @media (min-width: 992px) { .palco { height: 400px; } }
    /* por cima da linha e da tabela da gaveta */
    .palco.linha { height: 100%; }
    :host ::ng-deep canvas { display: block; position: absolute !important; inset: 0; }
  `,
  template: `<div #palco class="palco overflow-hidden" [class]="lugar === 'mesa' ? 'surface-card border-1 surface-border border-round' : 'linha'" aria-hidden="true"></div>`,
})
export class MesaDeDadosComponent implements OnInit, OnDestroy {
  /** 'linha': dado menor, que para no canto esquerdo da linha de 72 px. 'centro': sem moldura, na altura de quem a contém */
  @Input() lugar: 'mesa' | 'linha' | 'centro' = 'mesa';
  private readonly tema = inject(ThemeService);
  private readonly zona = inject(NgZone);
  private readonly aparencia = inject(AparenciaDoDado);
  @ViewChild('palco', { static: true }) private palco!: ElementRef<HTMLElement>;

  private carregando?: Promise<MesaA | null>;
  private mesa?: MesaA;
  private lance?: Lance;
  private acabar: (() => void) | null = null;
  private naMesa?: DadoRolado[];
  private desenhando: Promise<unknown> = Promise.resolve();
  private emPrevia = false;
  private antesDaPrevia?: DadoRolado[];
  private tamanho = '';
  private observador?: ResizeObserver;
  private assentar?: ReturnType<typeof setTimeout>;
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

  /** Há dado desenhado: falso sem 3D */
  get temDado(): boolean {
    return this.naMesa !== undefined;
  }

  /** Espera o desenho em curso, que pode chegar depois de a rolagem ser pulada */
  desenhado(): Promise<boolean> {
    return this.desenhando.then(() => this.temDado);
  }

  /** Tira o dado e solta o 3D; a próxima rolagem abre de novo */
  limpar(): void {
    this.pular();
    this.naMesa = undefined;
    this.lance = undefined;
    this.mesa?.fecha();
  }

  ngOnInit(): void {
    if (typeof ResizeObserver === 'undefined') return;
    this.observador = new ResizeObserver(() => {
      if (this.medida() === this.tamanho) return;
      if (this.rolando) this.pular();
      if (this.lugar !== 'centro') return;
      clearTimeout(this.assentar);
      this.assentar = setTimeout(() => this.ajustar(), ASSENTAR_MS);
    });
    this.observador.observe(this.palco.nativeElement);
  }

  private medida(): string {
    const el = this.palco.nativeElement;
    return `${el.clientWidth}x${el.clientHeight}`;
  }

  /** O dado parado foi posto para o pano de antes: no novo, poderia ficar cortado */
  private ajustar(): void {
    const el = this.palco.nativeElement;
    if (this.morta || !this.naMesa || !el.clientWidth || !el.clientHeight || this.medida() === this.tamanho) return;
    this.pular();
    this.tamanho = this.medida();
    this.mesa?.fecha();
    this.parado(this.naMesa);
  }

  rolar(dados: DadoRolado[]): Promise<void> {
    this.pular();
    this.emPrevia = false;
    const medida = this.medida();
    if (this.lugar === 'centro' && this.naMesa && medida !== this.tamanho) this.mesa?.fecha();
    this.tamanho = medida;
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
      this.desenhando = this.zona.runOutsideAngular(() => this.desenhar(lance))
        .then((desenhou) => {
          if (desenhou && !lance.direto) navigator.vibrate?.(12);
        })
        // sem desenho, o resultado aparece direto
        .catch(() => undefined);
      void this.desenhando.finally(acabar);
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
    clearTimeout(this.assentar);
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
