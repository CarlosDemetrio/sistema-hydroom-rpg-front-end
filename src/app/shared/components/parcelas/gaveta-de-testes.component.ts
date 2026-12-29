import {
  ChangeDetectionStrategy, Component, DOCUMENT, computed, effect, inject, input, output, signal, untracked,
} from '@angular/core';
import { ButtonDirective } from 'primeng/button';
import { InputText } from 'primeng/inputtext';

import { FichaResumo, OrigensDeUmNumero } from '@core/models/ficha.model';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { ConfigStore } from '@core/stores/config.store';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { GAVETA } from '@shared/gaveta/gaveta';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';
import { ContaComDadoComponent } from './conta-com-dado.component';
import { dadoDaFicha } from './dado-da-ficha';
import { NumeroDeTesteComponent } from './numero-de-teste.component';
import { contaDoNumero } from './parcelas';
import { comSinal } from './parcelas.component';

interface Aberto {
  tipo: 'bonus' | 'aptidao';
  /** Nome do bônus, ou configId da aptidão */
  chave: string | number;
}

const semAcento = (texto: string) => texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** O que se testa numa ficha: a lista e, na mesma gaveta, a conta de um número. */
@Component({
  selector: 'app-gaveta-de-testes',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    VOLTAR_FECHA, GAVETA, ButtonDirective, InputText, ContaComDadoComponent, NumeroDeTesteComponent,
  ],
  template: `
    <p-drawer
      [position]="tela.celular() ? 'bottom' : 'right'"
      [header]="cabecalho()"
      ariaCloseLabel="Fechar"
      appendTo="body"
      [style]="tela.celular() ? { height: '85dvh' } : { width: '448px' }"
      [modal]="true"
      [blockScroll]="true"
      [visible]="aberta()"
      (visibleChange)="$event || fechar.emit()"
    >
      <ng-template #header>
        @if (conta()) {
          <button pButton type="button" severity="secondary" [text]="true" class="voltar-aos-testes"
            style="min-width: 44px; min-height: 44px" [attr.aria-label]="comBonus() ? 'Voltar aos testes' : 'Voltar às aptidões'"
            (click)="voltarALista()"><i class="pi pi-arrow-left" aria-hidden="true"></i></button>
        }
      </ng-template>
      <ng-template #content>
        @if (conta(); as c) {
          <app-conta-com-dado [conta]="c" [dado]="faces()" [daFicha]="daFicha()" [jogoId]="jogoId()" [comLigacao]="comLigacao()" />
        } @else {
          <div class="flex flex-column gap-3">
            @if (comBonus() && bonus().length) {
              <ul class="bonus list-none p-0 m-0">
                @for (b of bonus(); track b.nome) {
                  <li class="min-w-0 text-center" [attr.data-teste]="'bonus-' + b.nome">
                    <app-numero-de-teste [nome]="b.nome" [valor]="b.total" [dado]="faces()" (abrir)="abrir('bonus', b.nome)" />
                    <span class="block mt-1 text-sm text-color-secondary">{{ b.nome }}</span>
                  </li>
                }
              </ul>
            }
            <input pInputText type="search" inputmode="search" class="w-full" style="font-size: 16px; min-height: 44px"
              placeholder="Buscar aptidão" aria-label="Buscar aptidão"
              [value]="busca()" (input)="busca.set($any($event.target).value)" />
            @for (grupo of grupos(); track grupo.tipo) {
              <section>
                @if (grupo.tipo) {
                  <h3 class="m-0 text-sm text-color-secondary uppercase">{{ grupo.tipo }}</h3>
                }
                <ul class="list-none p-0 m-0">
                  @for (a of grupo.linhas; track a.configId) {
                    <li class="linha flex align-items-center gap-2" [attr.data-teste]="'aptidao-' + a.configId">
                      @if (favoritas(); as marcadas) {
                        @let favorita = marcadas.includes(a.configId!);
                        <button pButton type="button" severity="secondary" [text]="true" class="estrela flex-shrink-0"
                          [attr.aria-pressed]="favorita" [attr.aria-label]="'Marcar ' + a.nome + ' como favorita'"
                          (click)="favoritar.emit({ id: a.configId!, favorita: !favorita })">
                          <i [class]="favorita ? 'pi pi-star-fill' : 'pi pi-star'" aria-hidden="true"></i>
                        </button>
                      }
                      <span class="flex-1 min-w-0">{{ a.nome }}</span>
                      <app-numero-de-teste class="flex-shrink-0" style="width: 92px" [nome]="a.nome" [valor]="a.total"
                        [dado]="faces()" [compacto]="true" (abrir)="abrir('aptidao', a.configId!)" />
                    </li>
                  }
                </ul>
              </section>
            } @empty {
              <p class="m-0 text-color-secondary">Nenhuma aptidão com "{{ busca() }}"</p>
            }
          </div>
        }
      </ng-template>
    </p-drawer>
  `,
  styles: `
    .bonus { display: grid; grid-template-columns: repeat(auto-fill, minmax(92px, 1fr)); gap: 7px; }
    .linha { min-height: 56px; border-bottom: 1px solid var(--p-content-border-color); }
    .estrela { width: 44px; height: 44px; justify-content: center; }
  `,
})
export class GavetaDeTestesComponent {
  readonly titulo = input.required<string>();
  readonly resumo = input.required<FichaResumo>();
  /** O jogo da ficha, não o do topo */
  readonly jogoId = input.required<number>();
  readonly comLigacao = input(false);
  readonly comBonus = input(false);
  readonly aberta = input(false);
  /** Ids das favoritas; nulo não mostra estrela */
  readonly favoritas = input<number[] | null>(null);
  readonly favoritar = output<{ id: number; favorita: boolean }>();
  readonly fechar = output<void>();
  /** Id (configId) da aptidão cujo número foi aberto */
  readonly usou = output<number>();

  protected readonly tela = inject(TelaCelular);
  private readonly partes = inject(PartesJogoService);
  private readonly configStore = inject(ConfigStore);
  private readonly document = inject(DOCUMENT);

  protected readonly busca = signal('');
  private readonly aberto = signal<Aberto | null>(null);

  protected readonly faces = computed(() => this.partes.dadoDosTestes(this.jogoId()));
  protected readonly daFicha = computed(() => dadoDaFicha(this.resumo(), this.partes.ligada('PROSPECCAO', this.jogoId())));

  protected readonly bonus = computed(() => Object.entries(this.resumo().bonusTotais ?? {}).map(([nome, total]) =>
    ({ nome, total, origens: this.resumo().origens?.bonus?.find((b) => b.nome === nome)?.origens ?? [] })));
  private readonly aptidoes = computed<OrigensDeUmNumero[]>(() => this.resumo().origens?.aptidoes ?? []);

  /** Nulo mostra a lista, também quando o número aberto deixa de existir */
  protected readonly conta = computed(() => {
    const aberto = this.aberto();
    if (!aberto) return null;
    const numero = aberto.tipo === 'bonus'
      ? this.bonus().find((b) => b.nome === aberto.chave)
      : this.aptidoes().find((a) => a.configId === aberto.chave);
    return numero ? contaDoNumero(numero) : null;
  });

  protected readonly cabecalho = computed(() => {
    const c = this.conta();
    if (!c) return this.titulo();
    return this.faces() ? `${c.nome} ${comSinal(c.total)}` : c.nome;
  });

  protected readonly grupos = computed(() => {
    // O resumo não traz o tipo; vem das regras do jogo, quando já carregadas
    const tipos = new Map((this.configStore.aptidoes?.() ?? []).map((c) => [c.id, c.tipoAptidaoNome]));
    const temTipo = this.aptidoes().some((a) => tipos.get(a.configId!));
    const termo = semAcento(this.busca().trim());
    const grupos = new Map<string, OrigensDeUmNumero[]>();
    for (const a of this.aptidoes()) {
      if (!semAcento(a.nome).includes(termo)) continue;
      const tipo = temTipo ? (tipos.get(a.configId!) ?? 'Outras') : '';
      grupos.set(tipo, [...(grupos.get(tipo) ?? []), a]);
    }
    return [...grupos].map(([tipo, linhas]) => ({ tipo, linhas }));
  });

  constructor() {
    effect(() => {
      if (this.aberta()) return;
      untracked(() => {
        this.aberto.set(null);
        this.busca.set('');
      });
    });
  }

  protected abrir(tipo: Aberto['tipo'], chave: string | number): void {
    this.aberto.set({ tipo, chave });
    if (tipo === 'aptidao') this.usou.emit(chave as number);
    this.focar('.voltar-aos-testes');
  }

  protected voltarALista(): void {
    const { tipo, chave } = this.aberto()!;
    this.aberto.set(null);
    this.focar(`[data-teste="${tipo}-${chave}"] button`);
  }

  private focar(seletor: string): void {
    setTimeout(() => this.document.querySelector<HTMLElement>(seletor)?.focus());
  }
}
