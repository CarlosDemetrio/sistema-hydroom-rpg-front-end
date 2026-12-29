import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  Injector,
  input,
  output,
  signal,
  untracked,
  WritableSignal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { FieldsetModule } from 'primeng/fieldset';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { SkeletonModule } from 'primeng/skeleton';
import { TextareaModule } from 'primeng/textarea';
import { ToggleSwitchModule } from 'primeng/toggleswitch';

import {
  ClassePersonagem,
  GeneroConfig,
  IndoleConfig,
  PresencaConfig,
  Raca,
} from '@core/models/config.models';
import { APARENCIA_VAZIA } from '@core/calculo/aparencia';
import { classeServe, classesParaEscolher } from '@core/calculo/classe-da-raca';
import { Aparencia, CampoAparencia } from '@core/models/aparencia.model';
import { AjudaComponent } from '@shared/ajuda/ajuda.component';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { EfeitosEscolhaComponent } from '../efeitos-escolha/efeitos-escolha.component';
import { FormPasso1 } from '../../ficha-wizard.types';
import { AparenciaCamposComponent } from './aparencia-campos.component';
import { comLeitura, resumoDaClasse, resumoDaRaca } from './resumo-escolha';
import { DetalheCadastroComponent } from '@shared/components/detalhe-cadastro/detalhe-cadastro.component';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';

type Referencia = 'raca' | 'classe' | 'genero' | 'indole' | 'presenca';

interface Opcao {
  id: number;
  ordemExibicao: number;
}

const AVISO_EXCLUIDO: Record<Referencia, string> = {
  raca: 'A raça anterior foi excluída pelo Mestre. Escolha outra.',
  classe: 'A classe anterior foi excluída pelo Mestre. Escolha outra.',
  genero: 'O gênero anterior foi excluído pelo Mestre. Escolha outro.',
  indole: 'A índole anterior foi excluída pelo Mestre. Escolha outra.',
  presenca: 'A presença anterior foi excluída pelo Mestre. Escolha outra.',
};

const porOrdem = <T extends Opcao>(lista: T[]) =>
  [...lista].sort((a, b) => a.ordemExibicao - b.ordemExibicao);

const juntar = (nomes: string[]) =>
  nomes.length > 1 ? `${nomes.slice(0, -1).join(', ')} e ${nomes.at(-1)}` : nomes[0];

/**
 * Passo "Quem é" do assistente de ficha (dumb): nome, raça, classe, gênero,
 * índole, presença e a descrição. O assistente guarda e grava o que sai daqui.
 */
@Component({
  selector: 'app-step-identificacao',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    VOLTAR_FECHA,
    FormsModule,
    RouterLink,
    ButtonModule,
    FieldsetModule,
    InputTextModule,
    MessageModule,
    SelectModule,
    SkeletonModule,
    TextareaModule,
    ToggleSwitchModule,
    AjudaComponent,
    AparenciaCamposComponent,
    EfeitosEscolhaComponent,
    DetalheCadastroComponent,
  ],
  styles: `
    /* O botão de abrir a descrição não é um .p-button: fora da regra global de toque */
    :host ::ng-deep .p-fieldset-toggle-button {
      min-height: 44px;
    }
  `,
  template: `
    <div class="flex align-items-center gap-1">
      <h2 class="text-xl font-bold my-2">Quem é</h2>
      <app-ajuda chave="criacao.quemE" />
    </div>

    @if (carregando()) {
      <div class="flex flex-column gap-3" aria-busy="true" aria-label="Carregando as opções">
        @for (campo of [1, 2, 3, 4, 5, 6]; track campo) {
          <p-skeleton height="44px" />
        }
      </div>
    } @else if (erroCarga()) {
      <p-message severity="error" styleClass="w-full">
        <div class="flex flex-column align-items-start gap-2">
          <span>Não foi possível carregar as opções do jogo.</span>
          <p-button
            label="Tentar novamente"
            icon="pi pi-refresh"
            (onClick)="recarregar.emit()"
          />
        </div>
      </p-message>
    } @else {
      @if (faltando().length) {
        <p-message severity="warn" styleClass="w-full mb-3">
          <div class="flex flex-column align-items-start gap-1">
            <span>
              Este jogo ainda não tem: {{ textoFaltando() }}. Sem isso não dá para criar um
              personagem.
            </span>
            @if (isMestre()) {
              @for (falta of faltando(); track falta.rota) {
                <a
                  class="inline-flex align-items-center font-semibold"
                  style="min-height: 44px"
                  [routerLink]="['/mestre/config', falta.rota]"
                  >Cadastrar {{ falta.nome }}</a
                >
              }
            } @else {
              <span class="font-semibold">Fale com o Mestre.</span>
            }
          </div>
        </p-message>
      }

      <div class="grid">
        @if (isMestre()) {
          <div class="col-12">
            <div class="flex align-items-center gap-2" style="min-height: 44px">
              <p-toggleswitch
                inputId="isNpc"
                class="flex-shrink-0"
                [ngModel]="isNpcLocal()"
                [disabled]="npcTravado()"
                (ngModelChange)="onIsNpcChange($event)"
              />
              <label for="isNpc" class="font-semibold flex-1">Este personagem é um NPC</label>
              <app-ajuda chave="criacao.npc" />
            </div>
            @if (npcTravado()) {
              <small class="block text-color-secondary">
                A ficha já foi criada: não dá mais para trocar entre personagem e NPC.
              </small>
            }
          </div>
        }

        <div class="col-12">
          <label for="nome" class="block font-semibold mb-2">Nome do personagem *</label>
          <input
            pInputText
            id="nome"
            autocomplete="off"
            type="text"
            class="w-full"
            autocapitalize="words"
            autocomplete="off"
            maxlength="100"
            placeholder="Como o personagem se chama"
            [invalid]="(mostrarErros() && !nomeLocal().trim()) || nomeLocal().trim().length === 1"
            [ngModel]="nomeLocal()"
            (ngModelChange)="onNomeChange($event)"
          />
          @if (mostrarErros() && !nomeLocal().trim()) {
            <p-message severity="error" variant="simple" size="small" data-erro>
              Escreva o nome do personagem.
            </p-message>
          }
          @if (nomeLocal().trim().length === 1) {
            <p-message severity="error" variant="simple" size="small">
              O nome precisa de pelo menos 2 letras.
            </p-message>
          }
        </div>

        <div class="col-12 md:col-6">
          <label for="raca" class="block font-semibold mb-2">Raça *</label>
          <p-select
            inputId="raca"
            optionLabel="leitura"
            filterBy="nome"
            optionValue="id"
            placeholder="Escolha a raça"
            emptyMessage="Nenhuma raça cadastrada"
            emptyFilterMessage="Nada encontrado"
            [fluid]="true"
            [filter]="racas().length > 8"
            [showClear]="true"
            [options]="racasNaLista()"
            [invalid]="mostrarErros() && racaIdLocal() === null"
            [ngModel]="racaIdLocal()"
            (ngModelChange)="onRacaChange($event)"
            scrollHeight="50vh"
          >
            <ng-template #selectedItem let-r>{{ r?.nome }}</ng-template>
            <ng-template #item let-r>
              <div class="flex flex-column" style="white-space: normal">
                <span class="font-semibold">{{ r.nome }}</span>
                <span class="text-sm text-color-secondary">{{ r.resumo }}</span>
              </div>
            </ng-template>
          </p-select>
          @if (mostrarErros() && racaIdLocal() === null) {
            <p-message severity="error" variant="simple" size="small" data-erro>Escolha a raça.</p-message>
          }
          @if (excluidos().has('raca')) {
            <p-message severity="warn" variant="simple" size="small">{{ avisos.raca }}</p-message>
          }
          @if (racaEscolhida(); as r) {
            <app-detalhe-cadastro class="mt-2" [nome]="r.nome" [imagem]="r.imagem" [descricao]="r.descricao" />
          }
          <app-efeitos-escolha [raca]="racaEscolhida()" [nivelFicha]="nivelFicha()" />
        </div>

        <div class="col-12 md:col-6">
          <label for="classe" class="block font-semibold mb-2">Classe *</label>
          <p-select
            inputId="classe"
            optionLabel="leitura"
            filterBy="nome"
            optionValue="id"
            placeholder="Escolha a classe"
            emptyMessage="Nenhuma classe disponível"
            emptyFilterMessage="Nada encontrado"
            [fluid]="true"
            [filter]="permitidas().length > 8"
            [showClear]="true"
            [disabled]="!racaIdLocal()"
            [options]="classesNaLista()"
            [invalid]="mostrarErros() && classeIdLocal() === null"
            [ngModel]="classeIdLocal()"
            (ngModelChange)="onClasseChange($event)"
            scrollHeight="50vh"
          >
            <ng-template #selectedItem let-c>{{ c?.nome }}</ng-template>
            <ng-template #item let-c>
              <div class="flex flex-column" style="white-space: normal">
                <span class="font-semibold">{{ c.nome }}</span>
                <span class="text-sm text-color-secondary">{{ resumoClasse(c) }}</span>
              </div>
            </ng-template>
          </p-select>
          @if (mostrarErros() && classeIdLocal() === null && racaIdLocal()) {
            <p-message severity="error" variant="simple" size="small" data-erro>Escolha a classe.</p-message>
          }
          @if (avisoTroca(); as aviso) {
            <p-message severity="warn" variant="simple" size="small">{{ aviso }}</p-message>
          }
          @if (excluidos().has('classe')) {
            <p-message severity="warn" variant="simple" size="small">{{ avisos.classe }}</p-message>
          }
          @if (!racaIdLocal()) {
            <small class="block mt-1 text-color-secondary">Escolha a raça primeiro.</small>
          } @else if (semClasseParaRaca()) {
            <p-message severity="warn" variant="simple" size="small">
              Nenhuma classe permitida para esta raça.
              {{ isMestre() ? 'Ajuste as classes da raça.' : 'Fale com o Mestre.' }}
            </p-message>
          }
          @if (classeEscolhida(); as c) {
            <app-detalhe-cadastro class="mt-2" [nome]="c.nome" [descricao]="c.descricao" />
          }
          <app-efeitos-escolha [classe]="classeEscolhida()" [nivelFicha]="nivelFicha()" />
        </div>

        @if (trioResumido(); as resumo) {
          <div class="col-12 flex align-items-center justify-content-between gap-2">
            <span class="min-w-0 text-sm">{{ resumo }}</span>
            <p-button
              class="flex-shrink-0"
              label="Mudar"
              ariaLabel="Mudar gênero, índole e presença"
              [text]="true"
              [style]="{ 'min-height': '44px' }"
              (onClick)="abrirTrio()"
            />
          </div>
        } @else {
          <div class="col-12 md:col-4">
            <label for="genero" class="block font-semibold mb-2">Gênero *</label>
            <p-select
              inputId="genero"
              optionLabel="nome"
              optionValue="id"
              placeholder="Escolha o gênero"
              emptyMessage="Nenhum gênero cadastrado"
              emptyFilterMessage="Nada encontrado"
              [fluid]="true"
              [filter]="generos().length > 8"
              [showClear]="true"
              [options]="generos()"
              [invalid]="mostrarErros() && generoIdLocal() === null"
              [ngModel]="generoIdLocal()"
              (ngModelChange)="onGeneroChange($event)"
            />
            @if (mostrarErros() && generoIdLocal() === null) {
              <p-message severity="error" variant="simple" size="small" data-erro>Escolha o gênero.</p-message>
            }
            @if (excluidos().has('genero')) {
              <p-message severity="warn" variant="simple" size="small">{{ avisos.genero }}</p-message>
            }
          </div>

          <div class="col-12 md:col-4">
            <label for="indole" class="block font-semibold mb-2">Índole *</label>
            <p-select
              inputId="indole"
              optionLabel="nome"
              optionValue="id"
              placeholder="Escolha a índole"
              emptyMessage="Nenhuma índole cadastrada"
              emptyFilterMessage="Nada encontrado"
              [fluid]="true"
              [filter]="indoles().length > 8"
              [showClear]="true"
              [options]="indoles()"
              [invalid]="mostrarErros() && indoleIdLocal() === null"
              [ngModel]="indoleIdLocal()"
              (ngModelChange)="onIndoleChange($event)"
            />
            @if (mostrarErros() && indoleIdLocal() === null) {
              <p-message severity="error" variant="simple" size="small" data-erro>Escolha a índole.</p-message>
            }
            @if (excluidos().has('indole')) {
              <p-message severity="warn" variant="simple" size="small">{{ avisos.indole }}</p-message>
            }
          </div>

          <div class="col-12 md:col-4">
            <label for="presenca" class="block font-semibold mb-2">Presença *</label>
            <p-select
              inputId="presenca"
              optionLabel="nome"
              optionValue="id"
              placeholder="Escolha a presença"
              emptyMessage="Nenhuma presença cadastrada"
              emptyFilterMessage="Nada encontrado"
              [fluid]="true"
              [filter]="presencas().length > 8"
              [showClear]="true"
              [options]="presencas()"
              [invalid]="mostrarErros() && presencaIdLocal() === null"
              [ngModel]="presencaIdLocal()"
              (ngModelChange)="onPresencaChange($event)"
            />
            @if (mostrarErros() && presencaIdLocal() === null) {
              <p-message severity="error" variant="simple" size="small" data-erro>Escolha a presença.</p-message>
            }
            @if (excluidos().has('presenca')) {
              <p-message severity="warn" variant="simple" size="small">{{ avisos.presenca }}</p-message>
            }
          </div>
        }

        <div class="col-12">
          <app-aparencia-campos
            [valor]="aparenciaLocal()"
            [raca]="racaEscolhida()"
            [isMestre]="isMestre()"
            [isNpc]="isNpcLocal()"
            [mostrarErros]="mostrarErrosAparencia()"
            [errosServidor]="errosAparencia()"
            [voltarPara]="voltarAparencia()"
            (mudou)="onAparenciaChange($event)"
          />
        </div>

        <div class="col-12">
          <p-fieldset
            legend="Descrição e história (opcional)"
            [toggleable]="true"
            [collapsed]="descricaoFechada()"
            (collapsedChange)="descricaoFechada.set(!!$event)"
          >
            <label for="descricao" class="block mb-2 text-color-secondary">
              Aparência, passado, jeito de ser.
            </label>
            <textarea
              pTextarea
              id="descricao"
              class="w-full"
              rows="4"
              maxlength="2000"
              [autoResize]="true"
              [ngModel]="descricaoLocal()"
              (ngModelChange)="onDescricaoChange($event)"
            ></textarea>
            <small class="block text-right text-color-secondary">
              {{ descricaoLocal()?.length ?? 0 }} de 2000
            </small>
          </p-fieldset>
        </div>
      </div>
    }
  `,
})
export class StepIdentificacaoComponent {
  jogoId = input.required<number>();
  generos = input.required<GeneroConfig[]>();
  racas = input.required<Raca[]>();
  classesFiltradas = input.required<ClassePersonagem[]>();
  indoles = input.required<IndoleConfig[]>();
  presencas = input.required<PresencaConfig[]>();
  isMestre = input<boolean>(false);
  dadosIniciais = input<FormPasso1 | null>(null);
  /** Só em ficha nova: preenche o que a pessoa ainda não tocou */
  aplicarPadroes = input(false);
  carregando = input(false);
  erroCarga = input(false);
  npcTravado = input(false);
  nivelFicha = input(1);
  /** O assistente liga quando a pessoa tenta avançar com campo faltando */
  mostrarErros = input(false);
  /** Só quando se tenta concluir: a aparência não tranca os outros passos */
  mostrarErrosAparencia = input(false);
  errosAparencia = input<Partial<Record<CampoAparencia, string>>>({});
  voltarAparencia = input<Partial<Record<CampoAparencia, number | string>>>({});

  formChanged = output<FormPasso1>();
  racaSelecionada = output<number | null>();
  /** O que a tela preencheu sozinha: não conta como preenchido pela pessoa */
  padroesAplicados = output<Partial<FormPasso1>>();
  recarregar = output<void>();

  nomeLocal = signal('');
  generoIdLocal = signal<number | null>(null);
  racaIdLocal = signal<number | null>(null);
  classeIdLocal = signal<number | null>(null);
  indoleIdLocal = signal<number | null>(null);
  presencaIdLocal = signal<number | null>(null);
  isNpcLocal = signal(false);
  descricaoLocal = signal<string | null>(null);
  aparenciaLocal = signal<Aparencia>(APARENCIA_VAZIA);

  protected readonly resumoClasse = resumoDaClasse;
  /** O leitor de tela fala o rótulo da opção: ele leva junto o que ela dá */
  protected readonly racasNaLista = computed(() => {
    const soCom = this.soComOMestre();
    return [...this.racas()]
      .sort((a, b) => Number(soCom.has(a.id)) - Number(soCom.has(b.id)))
      .map((r) => comLeitura(r, soCom.has(r.id) ? `Só com o Mestre · ${resumoDaRaca(r)}` : resumoDaRaca(r)));
  });
  /** Raças que o jogador não consegue levar adiante sozinho */
  private readonly soComOMestre = computed(() => new Set(
    this.isMestre() || !this.classesFiltradas().length ? [] : this.racas()
      .filter((r) => !classesParaEscolher(this.classesFiltradas(), r, false, null).length)
      .map((r) => r.id)));
  protected readonly classesNaLista = computed(() => this.permitidas().map((c) => comLeitura(c, resumoDaClasse(c))));
  protected readonly avisos = AVISO_EXCLUIDO;
  protected readonly excluidos = signal<ReadonlySet<Referencia>>(new Set());
  protected readonly avisoTroca = signal<string | null>(null);
  protected readonly descricaoFechada = signal(true);
  /** Classe que saiu na troca de raça, à espera das opções da raça nova */
  private readonly classeRecusada = signal<string | null>(null);
  private readonly tocados = new Set<Referencia>();
  private readonly tela = inject(TelaCelular);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  /** Aberto a pedido, ou porque a pessoa mexeu num dos três: não recolhe mais neste passo */
  private readonly trioAberto = signal(false);

  /** No celular, gênero, índole e presença já resolvidos cabem numa linha */
  protected readonly trioResumido = computed(() => {
    if (!this.tela.celular() || this.trioAberto()) return null;
    const excluidos = this.excluidos();
    if (excluidos.has('genero') || excluidos.has('indole') || excluidos.has('presenca')) return null;
    const nome = (lista: { id: number; nome: string }[], id: number | null) =>
      lista.find((o) => o.id === id)?.nome;
    const genero = nome(this.generos(), this.generoIdLocal());
    const indole = nome(this.indoles(), this.indoleIdLocal());
    const presenca = nome(this.presencas(), this.presencaIdLocal());
    return genero && indole && presenca
      ? `${genero} · Índole ${indole} · Presença ${presenca}`
      : null;
  });

  protected readonly racaEscolhida = computed(
    () => this.racas().find((r) => r.id === this.racaIdLocal()) ?? null,
  );

  /** O filtro do assistente chega um ciclo depois da troca: a raça filtra aqui também */
  protected readonly permitidas = computed(() =>
    classesParaEscolher(this.classesFiltradas(), this.racaEscolhida(), this.isMestre(), this.classeIdLocal()),
  );

  protected readonly classeEscolhida = computed(
    () => this.classesFiltradas().find((c) => c.id === this.classeIdLocal()) ?? null,
  );

  protected readonly faltando = computed(() => {
    const racaRestringe = !!this.racaEscolhida()?.classesPermitidas?.length;
    return [
      { nome: 'raças', rota: 'racas', falta: !this.racas().length },
      { nome: 'classes', rota: 'classes', falta: !this.classesFiltradas().length && !racaRestringe },
      { nome: 'gêneros', rota: 'generos', falta: !this.generos().length },
      { nome: 'índoles', rota: 'indoles', falta: !this.indoles().length },
      { nome: 'presenças', rota: 'presencas', falta: !this.presencas().length },
    ].filter((c) => c.falta);
  });

  protected readonly textoFaltando = computed(() => juntar(this.faltando().map((c) => c.nome)));

  protected readonly semClasseParaRaca = computed(
    () => !this.permitidas().length && !this.faltando().some((c) => c.rota === 'classes'),
  );

  constructor() {
    effect(() => {
      const dados = this.dadosIniciais();
      if (!dados) return;
      untracked(() => {
        // Raça ou classe vindas de fora (troca desfeita): o aviso da troca não vale mais
        if (dados.racaId !== this.racaIdLocal() || dados.classeId !== this.classeIdLocal()) {
          this.avisoTroca.set(null);
          this.classeRecusada.set(null);
        }
        this.nomeLocal.set(dados.nome);
        this.generoIdLocal.set(dados.generoId);
        this.racaIdLocal.set(dados.racaId);
        this.classeIdLocal.set(dados.classeId);
        this.indoleIdLocal.set(dados.indoleId);
        this.presencaIdLocal.set(dados.presencaId);
        this.isNpcLocal.set(dados.isNpc);
        this.descricaoLocal.set(dados.descricao);
        this.aparenciaLocal.set(dados.aparencia ?? APARENCIA_VAZIA);
        if (dados.descricao) this.descricaoFechada.set(false);
      });
    });

    effect(() => this.limparExcluidos());
    effect(() => this.substituirClasse());
    effect(() => this.preencherPadroes());
  }

  onNomeChange(valor: string): void {
    this.nomeLocal.set(valor ?? '');
    this.emitirFormChanged();
  }

  onGeneroChange(id: number | null): void {
    this.trioAberto.set(true);
    this.escolher('genero', this.generoIdLocal, id);
    this.emitirFormChanged();
  }

  onRacaChange(id: number | null): void {
    // A exceção do Mestre vale para a raça em que foi dada
    if (id !== this.racaIdLocal()) {
      this.aparenciaLocal.update((a) => ({ ...a, foraDaRacaLiberado: false }));
    }
    this.escolher('raca', this.racaIdLocal, id);
    this.avisoTroca.set(null);
    this.classeRecusada.set(null);

    const raca = this.racaEscolhida();
    const classe = this.classesFiltradas().find((c) => c.id === this.classeIdLocal());
    // Sai antes de emitir: o assistente não pode receber de volta a classe proibida
    if (raca && classe && !classeServe(classe, raca)) {
      this.classeIdLocal.set(null);
      this.classeRecusada.set(classe.nome);
      this.avisoTroca.set(`${classe.nome} não é permitido para ${raca.nome}. Escolha outra classe.`);
    }

    this.racaSelecionada.emit(id);
    this.emitirFormChanged();
  }

  onClasseChange(id: number | null): void {
    this.escolher('classe', this.classeIdLocal, id);
    this.avisoTroca.set(null);
    this.classeRecusada.set(null);
    this.emitirFormChanged();
  }

  onIndoleChange(id: number | null): void {
    this.trioAberto.set(true);
    this.escolher('indole', this.indoleIdLocal, id);
    this.emitirFormChanged();
  }

  onPresencaChange(id: number | null): void {
    this.trioAberto.set(true);
    this.escolher('presenca', this.presencaIdLocal, id);
    this.emitirFormChanged();
  }

  protected abrirTrio(): void {
    this.trioAberto.set(true);
    afterNextRender(() => this.host.nativeElement.querySelector<HTMLElement>('#genero')?.focus(), {
      injector: this.injector,
    });
  }

  onIsNpcChange(valor: boolean): void {
    this.isNpcLocal.set(valor);
    this.emitirFormChanged();
  }

  onDescricaoChange(valor: string): void {
    // Texto vazio apaga no servidor; nulo manteria o antigo
    this.descricaoLocal.set(valor ?? '');
    this.emitirFormChanged();
  }

  onAparenciaChange(aparencia: Aparencia): void {
    this.aparenciaLocal.set(aparencia);
    this.emitirFormChanged();
  }

  private escolher(campo: Referencia, alvo: WritableSignal<number | null>, id: number | null): void {
    this.tocados.add(campo);
    this.excluidos.update((atual) => new Set([...atual].filter((c) => c !== campo)));
    alvo.set(id);
  }

  /** Lista vazia não prova exclusão: pode ser carga que falhou */
  private limparExcluidos(): void {
    if (this.carregando() || this.erroCarga()) return;

    this.soltarClasseProibida();

    const campos: [Referencia, WritableSignal<number | null>, Opcao[]][] = [
      ['raca', this.racaIdLocal, this.racas()],
      ['classe', this.classeIdLocal, this.classesFiltradas()],
      ['genero', this.generoIdLocal, this.generos()],
      ['indole', this.indoleIdLocal, this.indoles()],
      ['presenca', this.presencaIdLocal, this.presencas()],
    ];
    const sumidos = campos.filter(([, alvo, lista]) => {
      const id = alvo();
      return id !== null && lista.length > 0 && !lista.some((o) => o.id === id);
    });
    if (!sumidos.length) return;

    untracked(() => {
      for (const [, alvo] of sumidos) alvo.set(null);
      this.excluidos.update((atual) => new Set([...atual, ...sumidos.map(([campo]) => campo)]));
      if (sumidos.some(([campo]) => campo === 'raca')) this.racaSelecionada.emit(null);
      this.emitirFormChanged();
    });
  }

  /** A raça restringe e a classe gravada ficou de fora: existe, só não vale mais aqui */
  private soltarClasseProibida(): void {
    const raca = this.racaEscolhida();
    const id = this.classeIdLocal();
    if (!raca || id === null) return;
    // O assistente já tira da lista o que a raça não aceita: aí só resta conferir a lista da raça
    const classe = this.classesFiltradas().find((c) => c.id === id) ?? ({ id } as ClassePersonagem);
    if (classeServe(classe, raca)) return;

    untracked(() => {
      this.classeIdLocal.set(null);
      this.avisoTroca.set(`A classe anterior não é permitida para ${raca.nome}. Escolha outra.`);
      this.emitirFormChanged();
    });
  }

  /** A tela nunca escolhe uma insólita sozinha */
  private semInsolitas(): ClassePersonagem[] {
    return this.permitidas().filter((c) => !c.insolita);
  }

  private substituirClasse(): void {
    const recusada = this.classeRecusada();
    const opcoes = porOrdem(this.semInsolitas());
    const npc = this.isNpcLocal();
    if (recusada === null || !opcoes.length) return;

    untracked(() => {
      this.classeRecusada.set(null);
      if (!npc && opcoes.length > 1) return;
      this.classeIdLocal.set(opcoes[0].id);
      this.avisoTroca.set(`Mudamos para ${opcoes[0].nome}.`);
      this.emitirFormChanged();
    });
  }

  private preencherPadroes(): void {
    if (!this.aplicarPadroes() || this.carregando() || this.erroCarga()) return;

    const npc = this.isNpcLocal();
    // Jogador só recebe raça e classe quando não há o que escolher
    const unica = <T extends Opcao>(lista: T[]) =>
      npc || lista.length === 1 ? porOrdem(lista)[0] : undefined;
    const primeira = <T extends Opcao>(lista: T[]) => porOrdem(lista)[0];
    const vago = (campo: Referencia, alvo: WritableSignal<number | null>) =>
      alvo() === null && !this.tocados.has(campo) && !this.excluidos().has(campo);

    const novos: [WritableSignal<number | null>, Opcao | undefined, Referencia][] = [];
    if (vago('raca', this.racaIdLocal)) novos.push([this.racaIdLocal, unica(this.racas()), 'raca']);
    if (this.racaIdLocal() !== null && this.classeRecusada() === null && vago('classe', this.classeIdLocal)) {
      novos.push([this.classeIdLocal, unica(this.semInsolitas()), 'classe']);
    }
    if (vago('genero', this.generoIdLocal)) novos.push([this.generoIdLocal, primeira(this.generos()), 'genero']);
    if (vago('indole', this.indoleIdLocal)) novos.push([this.indoleIdLocal, primeira(this.indoles()), 'indole']);
    if (vago('presenca', this.presencaIdLocal)) {
      novos.push([this.presencaIdLocal, primeira(this.presencas()), 'presenca']);
    }

    const aplicaveis = novos.filter(([, opcao]) => opcao);
    if (!aplicaveis.length) return;

    untracked(() => {
      for (const [alvo, opcao, campo] of aplicaveis) {
        alvo.set(opcao!.id);
        if (campo === 'raca') this.racaSelecionada.emit(opcao!.id);
      }
      this.padroesAplicados.emit(
        Object.fromEntries(aplicaveis.map(([, opcao, campo]) => [`${campo}Id`, opcao!.id])),
      );
      this.emitirFormChanged();
    });
  }

  private emitirFormChanged(): void {
    this.formChanged.emit({
      nome: this.nomeLocal(),
      generoId: this.generoIdLocal(),
      racaId: this.racaIdLocal(),
      classeId: this.classeIdLocal(),
      indoleId: this.indoleIdLocal(),
      presencaId: this.presencaIdLocal(),
      isNpc: this.isNpcLocal(),
      descricao: this.descricaoLocal(),
      aparencia: this.aparenciaLocal(),
    });
  }
}
