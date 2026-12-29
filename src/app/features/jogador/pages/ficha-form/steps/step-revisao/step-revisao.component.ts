import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
  signal,
} from '@angular/core';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { PanelModule } from 'primeng/panel';
import { TagModule } from 'primeng/tag';
import { resumoDaAparencia } from '@core/calculo/aparencia';
import { Aparencia } from '@core/models/aparencia.model';
import { FichaVantagemResponse } from '@core/models/ficha.model';
import { KitInicial } from '@core/models/kit-inicial.model';
import { itensDoPersonagem, textoDoDinheiro, textoDoQueFalta } from '../../kit-inicial';
import { AjudaComponent } from '@shared/ajuda/ajuda.component';
import { Vital } from '@shared/components/barra-saldo/barra-saldo.component';
import {
  FichaAtributoEditavel,
  TipoAptidaoComAptidoes,
} from '../../ficha-wizard.types';
import { Carga } from '@core/models/carga.model';
import { AvisoCargaComponent } from '@shared/components/carga/aviso-carga.component';

/**
 * Versao de FormPasso1 usada na revisao — inclui os nomes resolvidos
 * para exibicao sem precisar de lookup adicional.
 */
export interface FormPasso1Revisao {
  nome: string;
  generoNome: string | null;
  racaNome: string | null;
  classeNome: string | null;
  indoleNome: string | null;
  presencaNome: string | null;
  isNpc: boolean;
}

export type NumeracaoPassos = Record<'identificacao' | 'atributos' | 'aptidoes' | 'vantagens', number> & {
  /** Só com kit inicial */
  equipamentos?: number;
};

const sobra = (n: number, tipo: string) =>
  n === 1
    ? `Sobra 1 ponto de ${tipo}. Fica guardado.`
    : `Sobram ${n} pontos de ${tipo}. Ficam guardados.`;

/**
 * Passo "Revisão" do assistente (dumb): resumo compacto, um bloco por passo com
 * "Editar". Concluir fica no rodapé do assistente.
 */
@Component({
  selector: 'app-step-revisao',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AvisoCargaComponent,ButtonModule, MessageModule, PanelModule, TagModule, AjudaComponent],
  template: `
    <div class="flex align-items-center gap-1">
      <h2 class="text-xl font-bold my-2">Revisão</h2>
      <app-ajuda chave="criacao.revisao" />
    </div>

    <p class="text-lg font-bold m-0" style="overflow-wrap: anywhere">{{ cabecalho() }}</p>
    @if (formPasso1().isNpc) {
      <p-tag severity="info" value="NPC" />
    }
    @if (vitais().length) {
      <p class="mt-1 mb-0 text-color-secondary">
        @for (vital of vitais(); track vital.nome; let ultimo = $last) {
          {{ vital.nome }} <strong>{{ vital.depois }}</strong>{{ ultimo ? '' : ' · ' }}
        }
      </p>
    }

    <app-aviso-carga class="block mt-2" [carga]="carga()" [comLinha]="true" />

    @if (pendencias() || excessos().length || faltaNoKit()) {
      <h3 class="text-xl font-semibold mt-3 mb-0">{{ naEdicao() ? 'Falta para salvar' : 'Falta para finalizar' }}</h3>
    }

    @if (pendencias()) {
      <p-message severity="warn" styleClass="w-full mt-2">
        <div class="flex flex-wrap align-items-center gap-2">
          <span>{{ pendencias() }}</span>
          <p-button
            label="Voltar e preencher"
            severity="secondary"
            [outlined]="true"
            (onClick)="preencher.emit()"
          />
        </div>
      </p-message>
    }

    @for (e of excessos(); track e.nome) {
      <p-message severity="warn" styleClass="w-full mt-2">
        <div class="flex flex-wrap align-items-center gap-2">
          <span>{{ e.texto }}</span>
          <p-button [label]="'Ir para ' + e.nome" severity="secondary" [outlined]="true"
            [style]="{ minHeight: '44px' }" (onClick)="editarPasso.emit(e.passo)" />
        </div>
      </p-message>
    }

    @if (faltaNoKit()) {
      <p-message severity="warn" styleClass="w-full mt-2">
        <div class="flex flex-wrap align-items-center gap-2">
          <span>{{ faltaNoKit() }}</span>
          <p-button
            label="Voltar e escolher"
            severity="secondary"
            [outlined]="true"
            (onClick)="escolher.emit()"
          />
        </div>
      </p-message>
    }

    @if (sobras().length) {
      <h3 class="text-xl font-semibold mt-3 mb-0">Pode deixar para depois</h3>
    }

    @for (aviso of sobras(); track aviso.tipo) {
      <p-message severity="secondary" styleClass="w-full mt-2">
        <div class="flex flex-wrap align-items-center gap-2">
          <span>{{ aviso.texto }}</span>
          <p-button
            label="Voltar e usar"
            severity="secondary"
            [outlined]="true"
            [ariaLabel]="'Voltar e usar pontos de ' + aviso.tipo"
            (onClick)="editarPasso.emit(aviso.passo)"
          />
        </div>
      </p-message>
    }

    <div class="grid mt-2">
      <div class="col-12 md:col-6">
        <p-panel header="Quem é">
          <ng-template #icons>
            <p-button
              label="Editar"
              icon="pi pi-pencil"
              ariaLabel="Editar quem é"
              [text]="true"
              (onClick)="editarPasso.emit(numeracao().identificacao)"
            />
          </ng-template>
          <p class="m-0">{{ detalhes() }}</p>
          @if (linhaDaAparencia()) {
            <p class="mt-2 mb-0" style="overflow-wrap: anywhere">{{ linhaDaAparencia() }}</p>
          }
          @if (aparencia()?.origem?.trim()) {
            <p class="mt-2 mb-0" style="overflow-wrap: anywhere">Origem: {{ aparencia()!.origem }}</p>
          }
          @if (formPasso2().descricao) {
            <p class="mt-2 mb-0 text-color-secondary line-height-3" style="white-space: pre-line; overflow-wrap: anywhere">{{ formPasso2().descricao }}</p>
          }
        </p-panel>
      </div>

      <div class="col-12 md:col-6">
        <p-panel [header]="'Atributos (' + totalAtributos() + ')'">
          <ng-template #icons>
            <p-button
              label="Editar"
              icon="pi pi-pencil"
              ariaLabel="Editar atributos"
              [text]="true"
              (onClick)="editarPasso.emit(numeracao().atributos)"
            />
          </ng-template>
          <div class="flex flex-wrap gap-2">
            @for (atributo of atributosVisiveis(); track atributo.atributoConfigId) {
              <p-tag severity="secondary" [value]="atributo.atributoAbreviacao + ' ' + atributo.base" />
            } @empty {
              <span class="text-color-secondary">Nenhum ponto distribuído.</span>
            }
          </div>
          @if (atributosOcultos()) {
            <p-button
              [label]="verTodos() ? 'Ver menos' : 'Ver todos'"
              [ariaLabel]="verTodos() ? 'Ver menos atributos' : 'Ver todos os atributos'"
              styleClass="mt-1"
              [text]="true"
              (onClick)="verTodos.set(!verTodos())"
            />
          }
        </p-panel>
      </div>

      @if (comAptidoes()) {
      <div class="col-12 md:col-6">
        <p-panel [header]="'Aptidões (' + totalAptidoes() + ')'">
          <ng-template #icons>
            <p-button
              label="Editar"
              icon="pi pi-pencil"
              ariaLabel="Editar aptidões"
              [text]="true"
              (onClick)="editarPasso.emit(numeracao().aptidoes)"
            />
          </ng-template>
          <div class="flex flex-wrap gap-2">
            @for (aptidao of aptidoesComPontos(); track aptidao.aptidaoConfigId) {
              <p-tag severity="secondary" [value]="aptidao.aptidaoNome + ' ' + aptidao.base" />
            } @empty {
              <span class="text-color-secondary">Nenhum ponto distribuído.</span>
            }
          </div>
        </p-panel>
      </div>

      }

      <div class="col-12 md:col-6">
        <p-panel [header]="'Vantagens (' + vantagensCompradas().length + ')'">
          <ng-template #icons>
            <p-button
              label="Editar"
              icon="pi pi-pencil"
              ariaLabel="Editar vantagens"
              [text]="true"
              (onClick)="editarPasso.emit(numeracao().vantagens)"
            />
          </ng-template>
          <div class="flex flex-wrap gap-2">
            @for (vantagem of vantagensCompradas(); track vantagem.id) {
              <p-tag
                [severity]="vantagem.tipoVantagem === 'DESVANTAGEM' ? 'danger' : 'secondary'"
                [value]="(vantagem.tipoVantagem === 'DESVANTAGEM' ? 'Desvantagem: ' : '') + vantagem.nomeVantagem + ' nv ' + vantagem.nivelAtual"
              />
            } @empty {
              <span class="text-color-secondary">Nenhuma vantagem.</span>
            }
          </div>
        </p-panel>
      </div>

      @if (mostraKit()) {
        <div class="col-12 md:col-6">
          <p-panel header="Equipamentos">
            <ng-template #icons>
              <p-button
                label="Editar"
                icon="pi pi-pencil"
                ariaLabel="Editar equipamentos"
                [text]="true"
                (onClick)="editarEquipamentos()"
              />
            </ng-template>
            @if (dinheiro(); as texto) {
              <p class="mt-0">{{ texto }}</p>
            }
            @if (nadaEquipado()) {
              <p class="mt-0">Nada começa equipado.</p>
            }
            <ul class="list-none p-0 m-0 flex flex-column gap-2">
              @for (item of itensEntregues(); track item.origem + item.equipamentoId) {
                <li class="flex flex-wrap align-items-center gap-2">
                  <span style="overflow-wrap: anywhere">
                    {{ item.quantidade > 1 ? item.nome + ' ×' + item.quantidade : item.nome }}
                  </span>
                  @if (item.equipado && item.podeEquipar) {
                    <p-tag severity="secondary" value="equipado" />
                  }
                  @if (item.equipado && !item.podeEquipar) {
                    <span class="w-full text-sm" style="color: var(--app-perda)">
                      vai para a mochila: {{ item.motivos.join(', ') }}
                    </span>
                  }
                </li>
              } @empty {
                <li class="text-color-secondary">Nenhum item.</li>
              }
            </ul>
          </p-panel>
        </div>
      }
    </div>

    @if (avisoFinalizar()) {
      <p class="mb-0 text-color-secondary">Ao finalizar, só o Mestre desfaz compras de vantagens.</p>
    }
  `,
})
export class StepRevisaoComponent {
  readonly formPasso1 = input.required<FormPasso1Revisao>();
  readonly formPasso2 = input.required<{ descricao: string | null }>();
  readonly atributos = input.required<FichaAtributoEditavel[]>();
  readonly aptidoesAgrupadas = input.required<TipoAptidaoComAptidoes[]>();
  readonly vantagensCompradas = input.required<FichaVantagemResponse[]>();
  /** O que sobra de verdade, calculado por quem carrega o saldo */
  readonly pontosAtributoNaoUsados = input.required<number>();
  readonly pontosAptidaoNaoUsados = input.required<number>();
  readonly pontosVantagemNaoUsados = input.required<number>();
  readonly criando = input.required<boolean>();
  readonly vitais = input<Vital[]>([]);
  /** Parte desligada no jogo: sem bloco nem aviso */
  readonly comAptidoes = input(true);
  readonly numeracao = input<NumeracaoPassos>({
    identificacao: 1,
    atributos: 3,
    aptidoes: 4,
    vantagens: 5,
  });

  readonly kit = input<KitInicial | null>(null);
  /** Personagem já criado: o kit não se escolhe mais e não há o passo dele */
  readonly naEdicao = input(false);
  readonly aparencia = input<Aparencia | null>(null);
  /** "Falta em Quem é: …", vazio quando nada impede concluir */
  readonly pendencias = input('');
  /** Jogador num rascunho: finalizar tira dele o desfazer */
  readonly avisoFinalizar = input(false);
  readonly carga = input<Carga | null>(null);
  readonly excessos = input<{ nome: string; passo: number; texto: string }[]>([]);

  readonly preencher = output<void>();
  readonly editarPasso = output<number>();
  readonly escolher = output<void>();
  readonly abrirMochila = output<void>();
  readonly confirmar = output<void>();

  protected readonly verTodos = signal(false);

  protected readonly mostraKit = computed(() => !!this.kit()?.temKit && !this.kit()!.pulado);
  protected readonly dinheiro = computed(() => textoDoDinheiro(this.kit()));
  protected readonly faltaNoKit = computed(() => (this.naEdicao() ? '' : textoDoQueFalta(this.kit())));
  protected readonly itensEntregues = computed(() => {
    const kit = this.kit();
    return kit ? itensDoPersonagem(kit).filter((i) => i.fichaItemId !== null) : [];
  });
  /** Só quando havia o que vestir */
  protected readonly nadaEquipado = computed(() => {
    const itens = this.itensEntregues();
    return (
      !itens.some((i) => i.equipado && i.podeEquipar) &&
      itens.some((i) => i.equipavel && i.podeEquipar)
    );
  });

  protected readonly cabecalho = computed(() => {
    const f = this.formPasso1();
    return [f.nome, f.racaNome, f.classeNome].filter(Boolean).join(' · ');
  });

  protected readonly detalhes = computed(() => {
    const f = this.formPasso1();
    return [f.generoNome, f.indoleNome && `Índole ${f.indoleNome}`, f.presencaNome && `Presença ${f.presencaNome}`]
      .filter(Boolean)
      .join(' · ');
  });

  protected readonly linhaDaAparencia = computed(() => {
    const a = this.aparencia();
    return a ? resumoDaAparencia(a) : '';
  });

  private readonly atributosComPontos = computed(() => this.atributos().filter((a) => a.base > 0));
  protected readonly atributosVisiveis = computed(() =>
    this.verTodos() ? this.atributos() : this.atributosComPontos(),
  );
  protected readonly atributosOcultos = computed(
    () => this.atributos().length > this.atributosComPontos().length,
  );
  protected readonly totalAtributos = computed(() =>
    this.atributos().reduce((s, a) => s + a.base, 0),
  );

  protected readonly aptidoesComPontos = computed(() =>
    this.aptidoesAgrupadas()
      .flatMap((g) => g.aptidoes)
      .filter((a) => a.base > 0),
  );
  protected readonly totalAptidoes = computed(() =>
    this.aptidoesComPontos().reduce((s, a) => s + a.base, 0),
  );

  protected editarEquipamentos(): void {
    const passo = this.numeracao().equipamentos;
    if (this.naEdicao() || !passo) this.abrirMochila.emit();
    else this.editarPasso.emit(passo);
  }

  protected readonly sobras = computed(() =>
    [
      { tipo: 'atributo', n: this.pontosAtributoNaoUsados(), passo: this.numeracao().atributos },
      { tipo: 'aptidão', n: this.pontosAptidaoNaoUsados(), passo: this.numeracao().aptidoes },
      { tipo: 'vantagem', n: this.pontosVantagemNaoUsados(), passo: this.numeracao().vantagens },
    ]
      .filter((s) => s.n > 0 && (s.tipo !== 'aptidão' || this.comAptidoes()))
      .map((s) => ({ ...s, texto: sobra(s.n, s.tipo) })),
  );
}
