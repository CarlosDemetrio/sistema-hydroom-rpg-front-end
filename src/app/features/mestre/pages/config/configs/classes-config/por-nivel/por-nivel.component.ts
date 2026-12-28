import {
  ChangeDetectionStrategy, Component, computed, inject, input, output, signal, ViewChild,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MenuItem } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { InputNumberModule } from 'primeng/inputnumber';
import { Menu, MenuModule } from 'primeng/menu';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { SelectButtonModule } from 'primeng/selectbutton';
import { SkeletonModule } from 'primeng/skeleton';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';

import { AjudaComponent } from '@shared/ajuda/ajuda.component';
import { AjudaChave } from '@shared/ajuda/ajuda.textos';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { passosNoVoltar } from '@shared/voltar-fecha/passos-no-voltar';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';
import { Ganho, TipoDeGanho, porNivel } from './por-nivel';

export interface OpcaoDeGanho { id: number; nome: string; nivel?: number | null; titulo?: boolean; }
export interface PontosDeGanho { nivel: number; pontosAtributo: number; pontosVantagem: number; }

/** `id` é o da habilidade ou da vantagem escolhida; pontos não têm */
export type PorGanho =
  | { tipo: 'HABILIDADE'; id: number; nivel: number | null }
  | { tipo: 'VANTAGEM'; id: number; nivel: number }
  | { tipo: 'PONTOS'; pontos: PontosDeGanho };

export interface MudarGanho { ganho: Ganho; nivel: number | null; pontos?: PontosDeGanho; }

const ROTULOS: Record<TipoDeGanho, string> = { HABILIDADE: 'Habilidade', VANTAGEM: 'Vantagem', PONTOS: 'Pontos' };
const COLUNAS: Record<TipoDeGanho, string> = { HABILIDADE: 'Habilidades', VANTAGEM: 'Vantagens', PONTOS: 'Pontos' };

/** O que a classe ou a raça dá em cada nível. Só desenha e pergunta: quem grava é a tela. */
@Component({
  selector: 'app-por-nivel',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    VOLTAR_FECHA, NgTemplateOutlet, FormsModule, ButtonModule, InputNumberModule, MenuModule,
    MessageModule, AjudaComponent, SelectModule, SelectButtonModule, SkeletonModule, TableModule, TagModule,
  ],
  styles: `
    :host ::ng-deep .p-inputnumber-input { min-height: 44px; }
    :host ::ng-deep .p-button, :host ::ng-deep .p-togglebutton { min-height: 44px; }
    li { overflow-wrap: anywhere; }
    /* Na tabela, "anywhere" encolhe a coluna até partir a palavra no meio */
    td { overflow-wrap: break-word; }
    .nome { background: none; border: 0; padding: 0; min-height: 44px; text-align: left; cursor: pointer;
      color: var(--p-primary-color); font: inherit; font-weight: 600; text-decoration: underline; }
  `,
  template: `
    <ng-template #linha let-g>
      <div class="flex justify-content-between align-items-center gap-2" [attr.data-ganho]="g.tipo">
        <div class="flex flex-column min-w-0">
          @if (g.tipo === 'PONTOS') {
            <span class="font-semibold">{{ g.nome }}</span>
          } @else {
            <button type="button" class="nome" (click)="abrir.emit(g)">{{ g.nome }}</button>
          }
          @if (g.apoio) {
            <span class="text-sm text-color-secondary">{{ g.apoio }}</span>
          }
        </div>
        <p-button class="flex-shrink-0" styleClass="white-space-nowrap" label="Ações" severity="secondary" [text]="true" [ariaLabel]="'Ações de ' + g.nome + nivelFalado(g)"
          [disabled]="gravando()" (onClick)="abrirAcoes(g, $event)" />
      </div>
    </ng-template>

    @if (form(); as f) {
      <div class="flex flex-column gap-3" data-formulario>
        <p-button class="align-self-start" label="Voltar" icon="pi pi-angle-left" [text]="true" (onClick)="fechar()" />
        @if (!f.ganho) {
          <div class="flex flex-column gap-1">
            <span class="flex align-items-center gap-1">
              <span id="ganho-oque" class="text-sm font-semibold">O quê</span>
              <!-- Sem tabela na tela, o "?" fica aqui -->
              @if ((tela.celular() || !niveis().length) && ajudas()[f.tipo]; as ajuda) {
                <app-ajuda [chave]="ajuda.chave" [valores]="ajuda.valores ?? {}" />
              }
            </span>
            <p-selectbutton ariaLabelledBy="ganho-oque" [options]="opcoesDeTipo()" optionLabel="nome" optionValue="valor"
              [allowEmpty]="false" [ngModel]="f.tipo" (ngModelChange)="trocarTipo($event)" />
          </div>
        } @else {
          <span class="font-semibold">{{ f.ganho.nome }}</span>
        }

        @if (recusa(); as mensagem) {
          <p-message severity="error"><span role="alert">{{ mensagem }}</span></p-message>
        }
        @if (f.aviso) {
          <p-message severity="info"><span role="status">{{ f.aviso }}</span></p-message>
        }

        @if (f.tipo !== 'PONTOS' && !f.ganho) {
          <div class="flex flex-column gap-1">
            <label for="ganho-escolha" class="text-sm font-semibold">{{ f.tipo === 'HABILIDADE' ? 'Habilidade' : 'Vantagem' }}</label>
            <p-select inputId="ganho-escolha" [options]="opcoesDoTipo()" optionLabel="nome" optionValue="id"
              [ngModel]="f.escolha" (ngModelChange)="escolher($event)" [filter]="true" filterBy="nome"
              [showClear]="true" appendTo="body" class="w-full" placeholder="Buscar pelo nome..."
              emptyMessage="Nada para pôr" emptyFilterMessage="Nenhuma com esse nome">
              <ng-template #item let-o>
                <span class="flex-1 min-w-0 mr-2">{{ o.nome }}</span>
                @if (o.titulo) {
                  <p-tag severity="secondary" value="Título" />
                }
              </ng-template>
            </p-select>
          </div>
        }

        <div class="flex flex-column gap-1">
          <label for="ganho-nivel" class="text-sm font-semibold">Nível</label>
          <p-inputnumber inputId="ganho-nivel" [ngModel]="f.nivel" [min]="1" [max]="100" [useGrouping]="false"
            inputmode="numeric" [placeholder]="f.tipo === 'HABILIDADE' ? 'Sem nível' : ''"
            (ngModelChange)="mudarCampo('nivel', $event)" (onInput)="mudarCampo('nivel', $event.value)" />
        </div>

        @if (f.tipo === 'PONTOS') {
          <div class="grid m-0">
            <div class="col-6 flex flex-column gap-1 pl-0">
              <label for="ganho-atributo" class="text-sm font-semibold">Pontos de atributo</label>
              <p-inputnumber inputId="ganho-atributo" [ngModel]="f.atributo" [min]="0" [fluid]="true"
                (ngModelChange)="mudarCampo('atributo', $event)" (onInput)="mudarCampo('atributo', $event.value)" />
            </div>
            <div class="col-6 flex flex-column gap-1 pr-0">
              <label for="ganho-vantagem" class="text-sm font-semibold">Pontos de vantagem</label>
              <p-inputnumber inputId="ganho-vantagem" [ngModel]="f.vantagem" [min]="0" [fluid]="true"
                (ngModelChange)="mudarCampo('vantagem', $event)" (onInput)="mudarCampo('vantagem', $event.value)" />
            </div>
          </div>
        }

        <div class="flex flex-column sm:flex-row gap-2">
          <p-button [label]="rotuloDeEnvio()" icon="pi pi-check" [disabled]="!podeEnviar() || gravando()"
            (onClick)="enviar()" />
          @if (f.tipo === 'HABILIDADE' && !f.ganho) {
            <p-button label="Criar nova" severity="secondary" [outlined]="true" (onClick)="criarNova.emit(f.nivel)" />
          }
        </div>
      </div>
    } @else {
      <div class="flex flex-column gap-3">
        @if (emTodoNivel(); as texto) {
          <div class="flex flex-wrap align-items-center gap-2">
            <span>{{ texto }}</span>
            <p-button label="Mudar" [text]="true" ariaLabel="Mudar o que vale em todo nível" (onClick)="irParaSempre.emit()" />
          </div>
        }
        @if (erro(); as mensagem) {
          <p-message severity="error">
            <div class="flex flex-wrap align-items-center gap-3">
              <span role="alert">{{ mensagem }}</span>
              <p-button label="Tentar novamente" icon="pi pi-refresh" size="small" severity="secondary"
                [outlined]="true" (onClick)="tentarNovamente.emit()" />
            </div>
          </p-message>
        }
        @if (recusa(); as mensagem) {
          <p-message severity="error"><span role="alert">{{ mensagem }}</span></p-message>
        }
        @if (tipos().length) {
          <p-button class="align-self-start" label="Adicionar" icon="pi pi-plus" (onClick)="adicionar()" />
        }

        @if (carregando()) {
          <p-skeleton height="4rem" />
        }
        @if (niveis().length) {
          @if (tela.celular()) {
            @for (n of niveis(); track n.nivel) {
              <section class="flex flex-column gap-2" [attr.data-nivel]="n.nivel ?? 'sem'">
                <h3 class="text-base font-semibold m-0">{{ titulo(n.nivel) }}</h3>
                <ul class="list-none p-0 m-0 flex flex-column gap-2">
                  @for (g of n.ganhos; track g.tipo + g.id) {
                    <li class="p-3 surface-100 border-round">
                      <ng-container *ngTemplateOutlet="linha; context: { $implicit: g }" />
                    </li>
                  }
                </ul>
              </section>
            }
          } @else {
            <p-table [value]="niveis()">
              <ng-template #header>
                <tr>
                  <th scope="col" style="width: 7rem">Nível</th>
                  @for (c of colunas(); track c.valor) {
                    <th scope="col">
                      <span class="flex align-items-center gap-1">
                        {{ c.titulo }}
                        @if (ajudas()[c.valor]; as ajuda) {
                          <app-ajuda [chave]="ajuda.chave" [valores]="ajuda.valores ?? {}" />
                        }
                      </span>
                    </th>
                  }
                </tr>
              </ng-template>
              <ng-template #body let-n>
                <tr [attr.data-nivel]="n.nivel ?? 'sem'">
                  <th scope="row" class="text-left">{{ n.nivel ?? 'Sem nível' }}</th>
                  @for (c of colunas(); track c.valor) {
                    <td class="vertical-align-top">
                      @for (g of doTipo(n.ganhos, c.valor); track g.id) {
                        <ng-container *ngTemplateOutlet="linha; context: { $implicit: g }" />
                      }
                    </td>
                  }
                </tr>
              </ng-template>
            </p-table>
          }
        } @else if (!carregando() && !erro()) {
          <div class="text-center p-3 text-color-secondary surface-50 border-round">{{ vazio() }}</div>
        }

        @if (rodape()) {
          <small class="text-color-secondary">{{ rodape() }}</small>
        }
        <small class="text-color-secondary">
          Os pontos que todo personagem ganha por nível ficam em
          <!-- Quem navega é a tela: ela pergunta antes de perder o digitado -->
          <a class="font-semibold" style="color: var(--p-primary-color)" href="/mestre/config/niveis"
            (click)="$event.preventDefault(); irPara.emit('niveis')">Níveis</a> e em
          <a class="font-semibold" style="color: var(--p-primary-color)" href="/mestre/config/pontos-vantagem"
            (click)="$event.preventDefault(); irPara.emit('pontos-vantagem')">Pontos de vantagem</a>.
        </small>
      </div>
    }
    <p-menu #menu [model]="acoes()" [popup]="true" appendTo="body" />
  `,
})
export class PorNivelComponent {
  readonly ganhos = input<Ganho[]>([]);
  readonly tipos = input<TipoDeGanho[]>([]);
  readonly opcoes = input<Partial<Record<TipoDeGanho, OpcaoDeGanho[]>>>({});
  readonly emTodoNivel = input('');
  readonly rodape = input('');
  readonly vazio = input('Ainda não dá nada por nível.');
  readonly carregando = input(false);
  readonly erro = input<string | null>(null);
  readonly gravando = input(false);
  readonly recusa = input<string | null>(null);
  /** O "?" de cada tipo de ganho */
  readonly ajudas = input<Partial<Record<TipoDeGanho, { chave: AjudaChave; valores?: Record<string, string | null> }>>>({});

  readonly por = output<PorGanho>();
  readonly mudar = output<MudarGanho>();
  readonly tirar = output<Ganho>();
  readonly abrir = output<Ganho>();
  readonly criarNova = output<number | null>();
  readonly irParaSempre = output<void>();
  readonly irPara = output<'niveis' | 'pontos-vantagem'>();
  readonly tentarNovamente = output<void>();
  /** Qualquer mexida no formulário: a tela apaga a recusa */
  readonly mexeu = output<void>();

  protected readonly tela = inject(TelaCelular);
  @ViewChild('menu') private menu?: Menu;
  protected readonly acoes = signal<MenuItem[]>([]);

  protected readonly form = signal<{
    tipo: TipoDeGanho; ganho: Ganho | null; escolha: number | null;
    nivel: number | null; atributo: number; vantagem: number; aviso?: string;
  } | null>(null);
  private inicial = '';

  protected readonly niveis = computed(() => porNivel(this.ganhos()));
  protected readonly colunas = computed(() => (['HABILIDADE', 'VANTAGEM', 'PONTOS'] as const)
    .filter((tipo) => this.tipos().includes(tipo) || this.ganhos().some((g) => g.tipo === tipo))
    .map((valor) => ({ valor, titulo: COLUNAS[valor] })));
  protected readonly opcoesDeTipo = computed(() => this.tipos().map((valor) => ({ valor, nome: ROTULOS[valor] })));
  protected readonly opcoesDoTipo = computed(() => this.opcoes()[this.form()?.tipo ?? 'PONTOS'] ?? []);

  constructor() {
    passosNoVoltar(() => (this.form() ? 1 : 0), () => this.fechar());
  }

  /** Há formulário aberto com algo mudado? */
  temPendencia(): boolean {
    return !!this.form() && JSON.stringify(this.form()) !== this.inicial;
  }

  fechar(): void {
    this.form.set(null);
    this.mexeu.emit();
  }

  private abrirForm(dados: NonNullable<ReturnType<PorNivelComponent['form']>>): void {
    this.inicial = JSON.stringify(dados);
    this.form.set(dados);
    this.mexeu.emit();
  }

  adicionar(tipo: TipoDeGanho = this.tipos()[0]): void {
    this.abrirForm({ tipo, ganho: null, escolha: null, nivel: tipo === 'HABILIDADE' ? null : 1, atributo: 0, vantagem: 0 });
  }

  editar(ganho: Ganho): void {
    const { atributo, vantagem } = ganho.pontos ?? { atributo: 0, vantagem: 0 };
    this.abrirForm({ tipo: ganho.tipo, ganho, escolha: ganho.id, nivel: ganho.nivel, atributo, vantagem });
  }

  /** O nível digitado vale para o outro tipo; o sugerido, não */
  protected trocarTipo(tipo: TipoDeGanho): void {
    const antes = this.form()!;
    const sugerido = antes.tipo === 'HABILIDADE' ? null : 1;
    this.adicionar(tipo);
    if (antes.nivel !== sugerido) this.mudarCampo('nivel', antes.nivel);
  }

  protected escolher(id: number | null): void {
    const nivel = this.opcoesDoTipo().find((o) => o.id === id)?.nivel;
    this.form.update((f) => f && {
      ...f, escolha: id, nivel: f.tipo === 'HABILIDADE' ? nivel || null : f.nivel,
    });
    this.mexeu.emit();
  }

  protected mudarCampo(campo: 'nivel' | 'atributo' | 'vantagem', valor: string | number | null | undefined): void {
    const numero = valor === null || valor === undefined || valor === '' ? null : Number(valor);
    this.form.update((f) => f && {
      ...f,
      [campo]: campo === 'nivel' ? (numero === null ? null : Math.min(100, Math.max(1, numero))) : numero ?? 0,
    });
    this.mexeu.emit();
  }

  protected rotuloDeEnvio(): string {
    const f = this.form()!;
    if (f.ganho) return f.tipo === 'PONTOS' ? 'Salvar nível' : 'Mudar nível';
    return f.nivel === null ? 'Pôr sem nível' : `Pôr no nível ${f.nivel}`;
  }

  protected podeEnviar(): boolean {
    const f = this.form()!;
    if (f.tipo !== 'PONTOS' && f.escolha === null) return false;
    if (f.tipo !== 'HABILIDADE' && !(f.nivel! >= 1)) return false;
    return !f.ganho || f.tipo === 'PONTOS' || f.nivel !== f.ganho.nivel;
  }

  protected enviar(): void {
    const f = this.form();
    if (!f || !this.podeEnviar()) return;
    const pontos = { nivel: f.nivel!, pontosAtributo: f.atributo, pontosVantagem: f.vantagem };
    if (f.ganho) {
      this.mudar.emit({ ganho: f.ganho, nivel: f.nivel, ...(f.tipo === 'PONTOS' ? { pontos } : {}) });
    } else if (f.tipo === 'PONTOS') {
      const jaTem = this.ganhos().find((g) => g.tipo === 'PONTOS' && g.nivel === f.nivel);
      if (jaTem) return this.editarComDigitado(jaTem, f.atributo, f.vantagem);
      this.por.emit({ tipo: 'PONTOS', pontos });
    } else if (f.tipo === 'VANTAGEM') {
      this.por.emit({ tipo: 'VANTAGEM', id: f.escolha!, nivel: f.nivel! });
    } else {
      this.por.emit({ tipo: 'HABILIDADE', id: f.escolha!, nivel: f.nivel });
    }
  }

  /** O nível já dá pontos: abre a edição dele sem perder o que foi digitado */
  private editarComDigitado(ganho: Ganho, atributo: number, vantagem: number): void {
    this.editar(ganho);
    const jaDa = ganho.pontos?.atributo || ganho.pontos?.vantagem ? ganho.nome : 'um registro sem pontos a mais';
    const aviso = `O nível ${ganho.nivel} já dá ${jaDa}.`;
    this.inicial = JSON.stringify({ ...this.form()!, aviso });
    // Campo deixado em zero fica com o que o nível já dava
    this.form.update((f) => f && { ...f, aviso, atributo: atributo || f.atributo, vantagem: vantagem || f.vantagem });
  }

  protected abrirAcoes(ganho: Ganho, evento: Event): void {
    this.acoes.set([
      { label: ganho.tipo === 'PONTOS' ? 'Mudar pontos' : 'Mudar nível', icon: 'pi pi-pencil', command: () => this.editar(ganho) },
      { label: 'Tirar', icon: 'pi pi-times', command: () => this.tirar.emit(ganho) },
    ]);
    this.menu!.toggle(evento);
  }

  protected titulo(nivel: number | null): string {
    return nivel === null ? 'Sem nível: o Mestre entrega' : `Nível ${nivel}`;
  }

  protected nivelFalado(g: Ganho): string {
    return g.nivel === null ? '' : `, nível ${g.nivel}`;
  }

  protected doTipo(ganhos: Ganho[], tipo: TipoDeGanho): Ganho[] {
    return ganhos.filter((g) => g.tipo === tipo);
  }
}
