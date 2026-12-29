import { ChangeDetectionStrategy, Component, ElementRef, ViewChild, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ConfirmationService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { SelectButtonModule } from 'primeng/selectbutton';

import { Mao, Rolagem, rolar } from '@core/calculo/sorteio';
import { RolagensService } from '@core/services/rolagens.service';
import { CorDosDadosComponent } from '@shared/components/dado/cor-dos-dados.component';
import { AcaoBarra, BarraAcoesComponent } from '@shared/components/barra-acoes/barra-acoes.component';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { IconeDadoComponent } from '@shared/components/dado/icone-dado.component';
import { MesaDeDadosComponent } from '@shared/components/dado/mesa-de-dados.component';
import { FaixaComponent } from '@shared/components/tema/faixa.component';
import { menos } from '@shared/sinal-de-menos';

const LIMITE = 30;
const SOMA_MAXIMA = 999;
const SEM_DADOS = 'Escolha um dado';

const quantosNa = (mao: Mao) => mao.grupos.reduce((s, g) => s + g.quantos, 0);
const comSinal = (n: number) => (n < 0 ? '−' : '+') + Math.abs(n);

/** "2d6 + 1d8 + 3, só o maior" */
function textoDaMao(mao: Mao): string {
  const dados = mao.grupos.map((g) => `${g.quantos}d${g.faces}`).join(' + ');
  const soma = mao.soma ? ` ${mao.soma < 0 ? '−' : '+'} ${Math.abs(mao.soma)}` : '';
  const vale = mao.vale === 'todos' || quantosNa(mao) < 2 ? '' : `, só o ${mao.vale}`;
  return dados + soma + vale;
}

/** A conta, por tipo de dado, em pedaços: o dado que não vale sai riscado */
function conta({ dados, soma }: Rolagem): { texto: string; fora: boolean }[] {
  const porFaces = new Map<number, Rolagem['dados']>();
  for (const d of dados) porFaces.set(d.faces, [...(porFaces.get(d.faces) ?? []), d]);
  const solto = (texto: string) => ({ texto, fora: false });
  const partes = [...porFaces].flatMap(([faces, lista], i) => [
    solto(`${i ? ' · ' : ''}d${faces}: `),
    ...lista.flatMap((d, j) => [...(j ? [solto(', ')] : []), { texto: String(d.valor), fora: d.fora }]),
  ]);
  return soma ? [...partes, solto(` · ${comSinal(soma)}`)] : partes;
}

/** Como ler os três dados de cada d1000 */
function casas({ dados }: Rolagem): string[] {
  return dados.filter((d) => d.faces === 1000).map(({ valor }) => (valor === 1000
    ? '000 vale 1000'
    : `${Math.floor(valor / 100) * 100} + ${Math.floor((valor % 100) / 10) * 10} + ${valor % 10} = ${valor}`));
}

/** Juntar dados de qualquer tipo, rolar e ver o total. Sem rede e sem mexer em nada do jogo. */
@Component({
  selector: 'app-dados',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, ButtonModule, ConfirmDialogModule, DialogModule, InputTextModule, SelectButtonModule, BarraAcoesComponent, FaixaComponent, IconeDadoComponent, MesaDeDadosComponent, CorDosDadosComponent],
  providers: [ConfirmationService],
  styles: `
    .tela { display: flex; flex-direction: column; gap: 14px; }
    .resultado { min-height: 100px; }
    .dadinhos { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 7px; }
    .dadinhos p-button:last-child { grid-column: span 2; }
    .dadinho { display: flex; flex-direction: column; align-items: center; gap: 2px; min-height: 44px; }
    .linha { min-height: 56px; }
    .nome-da-mao { min-height: 44px; padding: 0; border: 0; background: transparent; color: inherit; font: inherit;
      text-align: left; cursor: pointer; overflow-wrap: anywhere; }
    :host ::ng-deep .atalho button, :host ::ng-deep .guardadas .p-button { min-height: 44px; }
    @media (min-width: 992px) {
      .tela { display: grid; grid-template-columns: minmax(0, 1fr) 400px; gap: 14px 28px; align-items: start; }
      .montar { grid-column: 2; grid-row: 1 / span 3; }
      .palco, .ultimas { grid-column: 1; }
    }
  `,
  template: `
    <div class="p-3 md:p-5" style="max-width: 1280px">
      <app-faixa class="block -mx-3 -mt-3 md:-mx-5 md:-mt-5 mb-3">
        <h1 titulo>Dados</h1>
      </app-faixa>

      <div class="tela">
        <section class="palco" #palco aria-label="Resultado">
          <app-mesa-de-dados (click)="pular()" />
          <div class="flex justify-content-end">
            <p-button label="Cor dos dados" icon="pi pi-palette" severity="secondary" [text]="true" (onClick)="escolherCor(true)" />
          </div>
          @if (!quantos()) {
            <p class="m-0 text-center text-color-secondary">Toque nos dados para juntar e depois em Rolar.</p>
          }
          <div class="resultado text-center">
            <div role="status" class="text-5xl md:text-6xl font-bold">
              @if (resultado(); as r) { <span class="p-hidden-accessible">Total </span>{{ r.total }} }
            </div>
            @if (resultado(); as r) {
              <div class="conta text-color-secondary">@for (p of r.conta; track $index) {<span [class.line-through]="p.fora">{{ p.texto }}</span>}</div>
              @for (linha of r.casas; track $index) {
                <div class="text-lg">{{ linha }}</div>
              }
            }
            <div aria-live="polite" class="font-semibold">{{ milagre() }}</div>
          </div>
          <p class="m-0 text-center text-sm text-color-secondary">Só para brincar: o resultado não muda nada na ficha.</p>
        </section>

        <section class="montar flex flex-column gap-3" aria-label="Montar">
          @if (atalho(); as a) {
            <p-button class="atalho" [label]="a.rotulo" severity="secondary" [outlined]="true" [fluid]="true" (onClick)="mudar(a.mao)" />
          }
          <div class="dadinhos">
            @for (faces of tipos; track faces) {
              <p-button severity="secondary" [outlined]="true" [fluid]="true"
                [ariaLabel]="'Juntar um d' + faces" (onClick)="juntar(faces)">
                <span class="dadinho"><app-icone-dado [faces]="faces" />d{{ faces }}</span>
              </p-button>
            }
            <p-button severity="secondary" [outlined]="true" [fluid]="true"
              ariaLabel="Outro dado" (onClick)="abrirOutro()">
              <span class="dadinho"><app-icone-dado />Outro</span>
            </p-button>
          </div>

          @if (outro()) {
            <form class="linha flex flex-wrap align-items-center justify-content-between gap-2" (ngSubmit)="juntarOutro()">
              <label for="faces">Quantos lados</label>
              <span class="flex gap-2">
                <input pInputText id="faces" name="faces" inputmode="numeric" autocomplete="off" placeholder="2 a 1000"
                  style="width: 7rem" [ngModel]="lados()" (ngModelChange)="lados.set($event)" />
                <p-button type="submit" label="Juntar" severity="secondary" [outlined]="true" />
              </span>
            </form>
          }
          <div role="alert" class="text-sm" style="color: var(--app-perda)">{{ erro() }}</div>

          <div class="flex flex-wrap align-items-center gap-2" style="min-height: 44px">
            @for (g of mao().grupos; track g.faces) {
              <p-button [label]="g.quantos + 'd' + g.faces" icon="pi pi-minus" iconPos="right" severity="secondary"
                [outlined]="true" [ariaLabel]="'Tirar um d' + g.faces + ', tem ' + g.quantos" (onClick)="tirar(g.faces)" />
            } @empty {
              <span class="text-sm text-color-secondary">Nenhum dado escolhido</span>
            }
            @if (quantos()) {
              <p-button label="Limpar" severity="secondary" [text]="true" (onClick)="limpar()" />
            }
          </div>

          @if (quantos()) {
            <div class="guardadas flex">
              <p-button label="Guardar esta mão" severity="secondary" [text]="true" (onClick)="abrirGuardar()" />
            </div>
          }

          <div class="linha flex flex-wrap align-items-center justify-content-between gap-2">
            <span>Somar ao total</span>
            <span class="flex align-items-center gap-2">
              <p-button label="−1" ariaLabel="Menos 1" severity="secondary" [outlined]="true" (onClick)="somar(-1)" />
              <strong class="text-xl text-center" style="min-width: 3rem">{{ soma() }}</strong>
              <p-button label="+1" ariaLabel="Mais 1" severity="secondary" [outlined]="true" (onClick)="somar(1)" />
              <p-button label="+5" ariaLabel="Mais 5" severity="secondary" [outlined]="true" (onClick)="somar(5)" />
            </span>
          </div>

          @if (quantos() > 1) {
            <div class="linha flex flex-wrap align-items-center justify-content-between gap-2">
              <span id="o-que-vale">O que vale</span>
              <p-selectbutton ariaLabelledBy="o-que-vale" [options]="opcoes" optionLabel="rotulo" optionValue="valor"
                [allowEmpty]="false" [ngModel]="mao().vale" (ngModelChange)="valer($event)" />
            </div>
          }

          @if (!tela.celular()) {
            <p-button [label]="rotulo()" [fluid]="true" [disabled]="!quantos()" (onClick)="rolarAgora()" />
            @if (!quantos()) { <p class="m-0 text-sm text-center text-color-secondary">{{ semDados }}</p> }
          }

          @if (guardadas().length) {
            <div class="guardadas">
              <h2 class="text-2xl font-semibold m-0">Mãos guardadas</h2>
              <p class="m-0 text-sm text-color-secondary">Ficam neste aparelho.</p>
              <ul class="list-none p-0 m-0">
                @for (g of guardadas(); track g.nome) {
                  <li class="flex align-items-center gap-2 py-2 border-bottom-1 surface-border">
                    <button type="button" class="nome-da-mao flex-1 min-w-0" (click)="mudar(g.mao)">
                      <span class="block font-semibold">{{ g.nome }}</span>
                      @if (g.texto !== g.nome) {
                        <span class="block text-sm text-color-secondary">{{ g.texto }}</span>
                      }
                    </button>
                    <p-button label="Excluir" severity="secondary" [text]="true" [ariaLabel]="'Excluir ' + g.nome"
                      (onClick)="pedirExclusao(g.nome)" />
                  </li>
                }
              </ul>
            </div>
          }
        </section>

        @if (ultimas().length) {
          <section class="ultimas">
            <h2 class="text-2xl font-semibold m-0">Últimas rolagens</h2>
            <ul class="list-none p-0 m-0">
              @for (u of ultimas(); track u.entrada) {
                <li class="flex justify-content-between gap-3 py-2 border-bottom-1 surface-border">
                  <span class="min-w-0">
                    {{ u.entrada.texto }}
                    <small class="block text-sm text-color-secondary" style="overflow-wrap: anywhere">@for (p of u.conta; track $index) {<span [class.line-through]="p.fora">{{ p.texto }}</span>}</small>
                  </span>
                  <strong>{{ u.total }}</strong>
                </li>
              }
            </ul>
          </section>
        }
      </div>
    </div>

    <p-dialog header="Guardar mão" [visible]="guardando()" (visibleChange)="guardando.set($event)" [modal]="true"
      [draggable]="false" [resizable]="false" [style]="{ width: '28rem', maxWidth: '95vw' }" appendTo="body">
      <form class="flex flex-column gap-2" (ngSubmit)="guardar()">
        <label for="nome-da-mao" class="font-semibold">Nome</label>
        <input pInputText id="nome-da-mao" name="nome" maxlength="30" autocomplete="off" class="w-full"
          [ngModel]="nome()" (ngModelChange)="nome.set($event)" />
        <div role="alert" class="text-sm" style="color: var(--app-perda)">{{ erroAoGuardar() }}</div>
      </form>
      <ng-template #footer>
        <p-button label="Cancelar" severity="secondary" [text]="true" (onClick)="guardando.set(false)" />
        <p-button label="Guardar" (onClick)="guardar()" />
      </ng-template>
    </p-dialog>
    <p-confirmdialog key="maos" [style]="{ width: 'min(28rem, 92vw)' }" />

    @if (escolhendo()) {
      <app-cor-dos-dados (fechar)="escolherCor(false)" />
    }
    @if (tela.celular()) { <app-barra-acoes [principal]="acaoRolar()" /> }
  `,
})
export class DadosComponent {
  protected readonly tela = inject(TelaCelular);
  private readonly rolagens = inject(RolagensService);
  private readonly confirmacao = inject(ConfirmationService);
  // Decoradores: a consulta por sinal não funciona nos testes (JIT)
  @ViewChild(MesaDeDadosComponent, { static: true }) private mesa!: MesaDeDadosComponent;
  @ViewChild('palco', { static: true }) private palco!: ElementRef<HTMLElement>;

  protected readonly tipos = [2, 4, 6, 8, 10, 12, 20, 100];
  protected readonly semDados = SEM_DADOS;
  protected readonly opcoes = [
    { rotulo: 'Todos', valor: 'todos' },
    { rotulo: 'Só o maior', valor: 'maior' },
    { rotulo: 'Só o menor', valor: 'menor' },
  ];

  protected readonly mao = this.rolagens.mao.asReadonly();
  protected readonly outro = signal(false);
  protected readonly escolhendo = signal(false);
  protected readonly lados = signal('');
  protected readonly erro = signal('');
  private readonly animando = signal(false);
  protected readonly guardando = signal(false);
  protected readonly nome = signal('');
  protected readonly erroAoGuardar = signal('');
  protected readonly guardadas = computed(() =>
    this.rolagens.comNome().map(({ nome, mao }) => ({ nome, mao, texto: textoDaMao(mao) })));

  protected readonly quantos = computed(() => quantosNa(this.mao()));
  protected readonly soma = computed(() => (this.mao().soma ? comSinal(this.mao().soma) : '0'));
  protected readonly rotulo = computed(() => (this.quantos() ? `Rolar ${textoDaMao(this.mao())}` : 'Rolar'));
  protected readonly acaoRolar = computed<AcaoBarra>(() => ({
    id: 'rolar',
    rotulo: this.rotulo(),
    icone: 'pi pi-box',
    desabilitada: this.quantos() ? undefined : SEM_DADOS,
    executar: () => this.rolarAgora(),
  }));
  /** O total só aparece quando a animação termina, e some enquanto a mesa mostra o dado de amostra da cor */
  protected readonly resultado = computed(() => {
    const ultima = this.rolagens.ultima();
    if (!ultima || this.animando() || this.escolhendo()) return null;
    return { total: menos(ultima.rolagem.total), conta: conta(ultima.rolagem), casas: casas(ultima.rolagem) };
  });
  /** A mão do personagem da ficha que foi aberta */
  protected readonly atalho = computed(() => {
    const a = this.rolagens.atalho();
    if (!a) return null;
    const ascensao = a.daFicha.ascensao?.faces;
    const dados = ascensao ? [a.dado, ascensao] : [a.dado];
    const grupos = [...new Set(dados)].sort((x, y) => x - y)
      .map((faces) => ({ faces, quantos: dados.filter((d) => d === faces).length }));
    return {
      rotulo: `${dados.map((d) => `d${d}`).join(' + ')} · ${a.nome}`,
      mao: { grupos, soma: 0, vale: 'todos' } as Mao,
    };
  });
  /** Só para a mão exata do atalho; com dois dados iguais não se sabe qual é o do teste */
  protected readonly milagre = computed(() => {
    const a = this.rolagens.atalho();
    const ultima = this.rolagens.ultima();
    if (!a || !ultima || this.animando() || this.escolhendo()) return '';
    const ascensao = a.daFicha.ascensao?.faces;
    const { dados, soma } = ultima.rolagem;
    const saiu = dados.map((d) => d.faces).sort((x, y) => x - y).join();
    const esperado = (ascensao ? [a.dado, ascensao] : [a.dado]).sort((x, y) => x - y).join();
    if (ascensao === a.dado || soma || saiu !== esperado || dados.some((d) => d.fora)) return '';
    return dados.find((d) => d.faces === a.dado)!.valor === a.daFicha.sorte ? `Número da sorte de ${a.nome}!` : '';
  });
  protected readonly ultimas = computed(() => this.rolagens.ultimas().map((entrada) => ({
    entrada,
    total: menos(entrada.rolagem.total),
    conta: conta(entrada.rolagem),
  })));

  protected async rolarAgora(): Promise<void> {
    const mesa = this.mesa;
    // Tocar de novo no meio só pula: não sorteia outra vez
    if (mesa.rolando) return mesa.pular();
    if (!this.quantos()) return;

    // Sorteia e guarda antes de qualquer movimento
    const rolagem = rolar(this.mao());
    this.animando.set(true);
    this.rolagens.registrar(textoDaMao(this.mao()), rolagem);
    this.palco.nativeElement.scrollIntoView?.({ block: 'nearest' });
    await mesa.rolar(rolagem.dados);
    this.animando.set(false);
  }

  protected escolherCor(aberto: boolean): void {
    this.escolhendo.set(aberto);
    this.mesa.previa(aberto);
    if (aberto) this.palco.nativeElement.scrollIntoView?.({ block: 'start' });
  }

  protected pular(): void {
    this.mesa.pular();
  }

  protected juntar(faces: number): void {
    if (this.quantos() >= LIMITE) {
      this.erro.set(`Até ${LIMITE} dados por vez.`);
      return;
    }
    const grupos = this.mao().grupos.filter((g) => g.faces !== faces);
    const quantos = (this.mao().grupos.find((g) => g.faces === faces)?.quantos ?? 0) + 1;
    this.mudar({ grupos: [...grupos, { faces, quantos }].sort((a, b) => a.faces - b.faces) });
  }

  protected tirar(faces: number): void {
    this.mudar({
      grupos: this.mao().grupos
        .map((g) => (g.faces === faces ? { faces, quantos: g.quantos - 1 } : g))
        .filter((g) => g.quantos),
    });
  }

  protected limpar(): void {
    this.mudar({ grupos: [], soma: 0, vale: 'todos' });
  }

  protected somar(passo: number): void {
    this.mudar({ soma: Math.max(-SOMA_MAXIMA, Math.min(SOMA_MAXIMA, this.mao().soma + passo)) });
  }

  protected valer(vale: Mao['vale']): void {
    this.mudar({ vale });
  }

  protected abrirOutro(): void {
    this.outro.update((aberto) => !aberto);
    this.lados.set('');
    this.erro.set('');
  }

  protected juntarOutro(): void {
    const faces = Number(this.lados());
    if (!Number.isInteger(faces) || faces < 2 || faces > 1000) {
      this.erro.set('Escolha de 2 a 1000 lados.');
      return;
    }
    this.outro.set(false);
    this.lados.set('');
    this.juntar(faces);
  }

  protected abrirGuardar(): void {
    this.nome.set(textoDaMao(this.mao()).slice(0, 30));
    this.erroAoGuardar.set('');
    this.guardando.set(true);
  }

  protected guardar(): void {
    const nome = this.nome().trim();
    if (!nome) {
      this.erroAoGuardar.set('Dê um nome à mão.');
      return;
    }
    if (!this.rolagens.guardarComNome(nome, this.mao())) {
      this.erroAoGuardar.set('Você já tem 12 mãos guardadas. Exclua uma antes.');
      return;
    }
    this.guardando.set(false);
  }

  protected pedirExclusao(nome: string): void {
    this.confirmacao.confirm({
      key: 'maos',
      header: 'Excluir mão',
      message: `Excluir a mão ${nome}?`,
      acceptLabel: 'Excluir',
      rejectLabel: 'Cancelar',
      acceptButtonStyleClass: 'p-button-danger',
      rejectButtonStyleClass: 'p-button-secondary p-button-outlined',
      accept: () => this.rolagens.excluirGuardada(nome),
    });
  }

  protected mudar(parte: Partial<Mao>): void {
    this.mesa.pular();
    this.erro.set('');
    this.rolagens.mao.update((mao) => ({ ...mao, ...parte }));
    this.rolagens.ultima.set(null);
  }
}
