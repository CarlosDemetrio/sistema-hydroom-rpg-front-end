import {
  ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, input, output, signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Observable, Subscription } from 'rxjs';
import { ConfirmationService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { InputNumberModule } from 'primeng/inputnumber';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { SkeletonModule } from 'primeng/skeleton';

import {
  avisoDeEvolucao, corpoDoPut, fraseDeTodas, habilidadesDaClasse, juntarNomes, nivelRecusado, outrasClasses, resumoDe,
} from '@core/calculo/habilidades-da-classe';
import { HabilidadeConfig } from '@core/models/habilidade-config.model';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { ConfigLoadState } from '@shared/components/base-config/config-load-state.service';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';
import { ToastService } from '@services/toast.service';
import { HabilidadesConfigComponent } from '../../habilidades-config/habilidades-config.component';

const limitar = (valor: string | number | null | undefined): number | null =>
  valor === null || valor === undefined || valor === '' ? null : Math.min(100, Math.max(1, Number(valor)));

/**
 * Habilidades dentro da edição da classe. Classe e nível são da habilidade: cada ação grava (ou
 * apaga) a própria habilidade. A confirmação usa o diálogo da tela de Classes.
 */
@Component({
  selector: 'app-classe-habilidades',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    VOLTAR_FECHA,
    FormsModule,
    ButtonModule,
    InputNumberModule,
    MessageModule,
    SelectModule,
    SkeletonModule,
    HabilidadesConfigComponent,
  ],
  // O formulário embutido é uma tela de configuração: a situação de carga dele não mexe na de Classes
  providers: [ConfigLoadState],
  styles: `
    :host ::ng-deep .p-inputnumber-input { min-height: 44px; width: 6rem; }
    :host ::ng-deep .p-button { min-height: 44px; }
    li { overflow-wrap: anywhere; }
  `,
  template: `
    @if (classeId() === null) {
      <p class="m-0 text-color-secondary">Salve a classe primeiro para ligar habilidades a ela.</p>
    } @else if (erro()) {
      <div role="alert" class="flex flex-column align-items-start gap-2">
        <span>Não foi possível carregar as habilidades.</span>
        <p-button label="Tentar novamente" icon="pi pi-refresh" severity="secondary" [outlined]="true"
          (onClick)="carregar()" />
      </div>
    } @else if (todas() === null) {
      <p-skeleton height="8rem" />
    } @else {
      <div class="flex flex-column gap-3">
        <small class="text-color-secondary">
          Quem já tem continua com ela; quem já passou do nível não a recebe sozinho, mas a vê como disponível na ficha.
        </small>

        @if (recusa(); as mensagem) {
          <p-message severity="error"><span role="alert">{{ mensagem }}</span></p-message>
        }

        @for (grupo of daClasse().grupos; track grupo.titulo) {
          <div class="flex flex-column gap-2">
            <h3 class="text-base font-semibold m-0">{{ grupo.titulo }}</h3>
            <ul class="list-none p-0 m-0 flex flex-column gap-2">
              @for (h of grupo.habilidades; track h.id) {
                <li class="flex flex-column gap-2 p-3 surface-100 border-round">
                  <div class="flex flex-column">
                    <span class="font-semibold">{{ h.nome }}</span>
                    @if (resumo(h); as texto) {
                      <span class="text-sm text-color-secondary">{{ texto }}</span>
                    }
                  </div>
                  <div class="flex flex-wrap align-items-center gap-2">
                    <label [for]="'habilidade-nivel-' + h.id" class="text-sm">Nível</label>
                    <p-inputnumber [inputId]="'habilidade-nivel-' + h.id" [ngModel]="nivelNaTela(h)" [min]="1" [max]="100"
                      [useGrouping]="false" inputmode="numeric" placeholder="Sem"
                      (ngModelChange)="rascunhar(h, $event)" (onInput)="rascunhar(h, $event.value)" />
                    @if (mudou(h)) {
                      <p-button label="Mudar nível" [ariaLabel]="'Mudar nível de ' + h.nome" [disabled]="gravando()"
                        (onClick)="mudarNivel(h)" />
                    }
                    <p-button class="ml-auto" label="Tirar" icon="pi pi-times" severity="danger" [text]="true"
                      [ariaLabel]="'Tirar ' + h.nome" [disabled]="gravando()" (onClick)="tirar(h)" />
                  </div>
                </li>
              }
            </ul>
          </div>
        } @empty {
          <div class="text-center p-3 text-color-secondary surface-50 border-round">
            Nenhuma habilidade só desta classe.
          </div>
        }

        @if (deTodas(); as frase) {
          <small class="text-color-secondary">{{ frase }}</small>
        }

        <div class="grid m-0">
          <div class="col-12 md:col-6 flex flex-column gap-1 px-0 md:pr-2">
            <label for="habilidade-existente" class="text-sm font-semibold">Adicionar habilidade</label>
            <p-select inputId="habilidade-existente" [options]="paraAdicionar()" optionLabel="nome" optionValue="id"
              [ngModel]="escolhida()" (ngModelChange)="escolher($event)" [filter]="true" filterBy="nome"
              [showClear]="true" appendTo="body" class="w-full" placeholder="Buscar pelo nome..."
              emptyMessage="Nenhuma outra habilidade" emptyFilterMessage="Nenhuma com esse nome" />
          </div>
          <div class="col-12 md:col-3 flex flex-column gap-1 px-0 md:pr-2">
            <label for="habilidade-nivel-novo" class="text-sm font-semibold">Nível em que ganha</label>
            <p-inputnumber inputId="habilidade-nivel-novo" [ngModel]="nivelNovo()" [min]="1" [max]="100"
              [useGrouping]="false" inputmode="numeric" placeholder="Sem nível"
              (ngModelChange)="definirNivelNovo($event)" (onInput)="definirNivelNovo($event.value)" />
          </div>
          <div class="col-12 md:col-3 flex align-items-end px-0">
            <p-button label="Adicionar" icon="pi pi-plus" class="w-full" styleClass="w-full"
              [disabled]="escolhida() === null || gravando()" (onClick)="adicionar()" />
          </div>
        </div>
        <p-button class="align-self-start" label="Criar nova" severity="secondary" [outlined]="true"
          (onClick)="criarNova()" />
      </div>

      @if (criando(); as pedido) {
        <app-habilidades-config [novaNaClasse]="pedido" (concluiu)="criou()" />
      }
    }
  `,
})
export class ClasseHabilidadesComponent implements OnInit {
  readonly classeId = input<number | null>(null);
  readonly jogoId = input.required<number>();
  /** As classes do jogo, para dizer quem mais usa */
  readonly classes = input<{ id?: number; nome: string }[]>([]);
  readonly totalMudou = output<number>();

  private readonly api = inject(ConfigApiService);
  private readonly confirmacao = inject(ConfirmationService);
  private readonly partes = inject(PartesJogoService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly todas = signal<HabilidadeConfig[] | null>(null);
  protected readonly erro = signal(false);
  protected readonly gravando = signal(false);
  protected readonly recusa = signal<string | null>(null);
  protected readonly escolhida = signal<number | null>(null);
  protected readonly nivelNovo = signal<number | null>(null);
  protected readonly criando = signal<{ classeId: number; nivel: number | null } | null>(null);
  /** Níveis digitados e ainda não gravados, por habilidade */
  private readonly rascunhos = signal<ReadonlyMap<number, number | null>>(new Map());
  private leitura?: Subscription;

  private readonly nomes = computed(() => new Map(this.classes().map((c) => [c.id!, c.nome])));
  protected readonly daClasse = computed(() => habilidadesDaClasse(this.todas() ?? [], this.classeId()!));
  protected readonly deTodas = computed(() => fraseDeTodas(this.daClasse().deTodas));
  /** As de qualquer classe já valem para esta: pô-las numa lista tiraria das outras */
  protected readonly paraAdicionar = computed(() =>
    (this.todas() ?? []).filter((h) => h.classeIds?.length && !h.classeIds.includes(this.classeId()!)));

  ngOnInit(): void {
    if (this.classeId() !== null) this.carregar();
  }

  /** O que foi escolhido para adicionar e não entrou, ou nível digitado sem gravar */
  temPendencia(): boolean {
    return this.escolhida() !== null
      || (this.todas() ?? []).some((h) => h.classeIds?.includes(this.classeId()!) && this.mudou(h));
  }

  protected carregar(): void {
    this.leitura?.unsubscribe();
    this.erro.set(false);
    this.leitura = this.api.listHabilidades(this.jogoId()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (lista) => {
        this.todas.set(lista);
        this.gravando.set(false);
        this.totalMudou.emit(this.daClasse().total);
      },
      error: () => {
        this.gravando.set(false);
        this.erro.set(true);
      },
    });
  }

  protected resumo(h: HabilidadeConfig): string {
    return resumoDe(h, this.partes.ligada('ESSENCIA', this.jogoId()));
  }

  protected nivelNaTela(h: HabilidadeConfig): number | null {
    const rascunhos = this.rascunhos();
    return rascunhos.has(h.id) ? rascunhos.get(h.id)! : (h.nivelMinimo || null);
  }

  protected rascunhar(h: HabilidadeConfig, valor: string | number | null | undefined): void {
    this.recusa.set(null);
    this.rascunhos.update((atuais) => new Map(atuais).set(h.id, limitar(valor)));
  }

  protected mudou(h: HabilidadeConfig): boolean {
    return this.nivelNaTela(h) !== (h.nivelMinimo || null);
  }

  protected mudarNivel(h: HabilidadeConfig): void {
    const nivel = this.nivelNaTela(h);
    if (this.recusar(h, nivel)) return;
    const avisos = [this.avisoDeOutras(h), avisoDeEvolucao(h.id, this.todas()!)].filter(Boolean);
    this.perguntarSe(avisos, 'Mudar nível', `Mudar o nível de ${h.nome}?`, () =>
      this.gravar(h, { nivelMinimo: nivel }, `Nível de ${h.nome} mudado`, () => this.esquecerRascunho(h.id)));
  }

  protected tirar(h: HabilidadeConfig): void {
    const outras = outrasClasses(h, this.classeId()!, this.nomes());
    const evolucao = avisoDeEvolucao(h.id, this.todas()!);
    if (!outras.length) {
      this.confirmar('Apagar habilidade',
        ['Só esta classe usa. Apagar a habilidade do jogo?', evolucao].filter(Boolean).join(' '), 'Sim, apagar',
        () => this.enviar(this.api.deleteHabilidade(this.jogoId(), h.id), `${h.nome} apagada do jogo`));
      return;
    }
    this.confirmar('Tirar da classe',
      [`Tirar ${h.nome} desta classe? Continua em ${juntarNomes(outras)}.`, evolucao].filter(Boolean).join(' '),
      'Sim, tirar',
      () => this.gravar(h, { classeIds: h.classeIds!.filter((id) => id !== this.classeId()) }, `${h.nome} tirada da classe`));
  }

  protected escolher(id: number | null): void {
    this.recusa.set(null);
    this.escolhida.set(id);
    this.nivelNovo.set(this.todas()?.find((h) => h.id === id)?.nivelMinimo || null);
  }

  protected definirNivelNovo(valor: string | number | null | undefined): void {
    this.recusa.set(null);
    this.nivelNovo.set(limitar(valor));
  }

  protected adicionar(): void {
    const h = this.todas()?.find((o) => o.id === this.escolhida());
    if (!h) return;
    const nivel = this.nivelNovo();
    const mudaNivel = nivel !== (h.nivelMinimo || null);
    if (mudaNivel && this.recusar(h, nivel)) return;
    const avisos = mudaNivel
      ? [this.avisoDeOutras(h), avisoDeEvolucao(h.id, this.todas()!)].filter(Boolean)
      : [];
    this.perguntarSe(avisos, 'Adicionar', `O nível é da habilidade ${h.nome}.`, () =>
      this.gravar(h, { classeIds: [...h.classeIds!, this.classeId()!], nivelMinimo: nivel }, `${h.nome} adicionada`,
        () => this.escolher(null)));
  }

  protected criarNova(): void {
    this.criando.set({ classeId: this.classeId()!, nivel: this.nivelNovo() });
  }

  protected criou(): void {
    this.criando.set(null);
    this.carregar();
  }

  private avisoDeOutras(h: HabilidadeConfig): string {
    const outras = outrasClasses(h, this.classeId()!, this.nomes());
    return outras.length ? `Muda também para ${juntarNomes(outras)}.` : '';
  }

  private recusar(h: HabilidadeConfig, nivel: number | null): boolean {
    this.recusa.set(nivelRecusado(h, nivel, this.todas()!));
    return this.recusa() !== null;
  }

  private esquecerRascunho(id: number): void {
    this.rascunhos.update((atuais) => {
      const novos = new Map(atuais);
      novos.delete(id);
      return novos;
    });
  }

  private perguntarSe(avisos: string[], acao: string, pergunta: string, fazer: () => void): void {
    if (!avisos.length) return fazer();
    this.confirmar(acao, `${pergunta} ${avisos.join(' ')}`, acao, fazer);
  }

  private confirmar(header: string, message: string, acceptLabel: string, accept: () => void): void {
    this.confirmacao.confirm({
      header,
      message,
      acceptLabel,
      accept,
      icon: 'pi pi-exclamation-triangle',
      rejectLabel: 'Cancelar',
      acceptButtonProps: { severity: 'danger' },
      rejectButtonProps: { severity: 'secondary', outlined: true },
    });
  }

  private gravar(
    h: HabilidadeConfig, troca: Parameters<typeof corpoDoPut>[1], mensagem: string, depois?: () => void,
  ): void {
    this.enviar(this.api.updateHabilidade(this.jogoId(), h.id, corpoDoPut(h, troca)), mensagem, depois);
  }

  /** Recusa do servidor: o interceptor já diz o motivo */
  private enviar(pedido: Observable<unknown>, mensagem: string, depois?: () => void): void {
    this.gravando.set(true);
    pedido.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.toast.success(mensagem, 'Sucesso');
        depois?.();
        this.carregar();
      },
      error: () => this.gravando.set(false),
    });
  }
}
