import { DestroyRef, Directive, Injectable, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable, Subscription } from 'rxjs';
import { ConfirmationService } from 'primeng/api';

import {
  avisoDeEvolucao, corpoDoPut, fraseDeTodas, habilidadesDaClasse, juntarNomes, nivelRecusado, outrasClasses, resumoDe,
} from '@core/calculo/habilidades-da-classe';
import { HabilidadeConfig } from '@core/models/habilidade-config.model';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { ConfigLoadState } from '@shared/components/base-config/config-load-state.service';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { ToastService } from '@services/toast.service';
import { Ganho } from '../por-nivel/por-nivel';

/**
 * No formulário de habilidade embutido: ele é uma tela de configuração, e a situação de carga
 * dele não mexe na de Classes.
 */
@Directive({ selector: '[appCargaPropria]', providers: [ConfigLoadState] })
export class CargaPropria {}

/**
 * Habilidades dentro da edição da classe. Classe e nível são da habilidade: cada ação grava (ou
 * apaga) a própria habilidade. A confirmação usa o diálogo da tela de Classes.
 */
@Injectable()
export class HabilidadesDaClasse {
  private readonly api = inject(ConfigApiService);
  private readonly confirmacao = inject(ConfirmationService);
  private readonly partes = inject(PartesJogoService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  private readonly classeId = signal<number | null>(null);
  private jogoId = 0;
  /** As classes do jogo, para dizer quem mais usa */
  private readonly classes = signal<{ id?: number; nome: string }[]>([]);

  readonly todas = signal<HabilidadeConfig[] | null>(null);
  readonly erro = signal(false);
  readonly gravando = signal(false);
  readonly recusa = signal<string | null>(null);
  readonly criando = signal<{ classeId: number; nivel: number | null } | null>(null);
  private leitura?: Subscription;

  private readonly nomes = computed(() => new Map(this.classes().map((c) => [c.id!, c.nome])));
  private readonly daClasse = computed(() => habilidadesDaClasse(this.todas() ?? [], this.classeId()!));
  readonly deTodas = computed(() => fraseDeTodas(this.daClasse().deTodas));
  /** As de qualquer classe já valem para esta: pô-las numa lista tiraria das outras */
  readonly paraAdicionar = computed(() =>
    (this.todas() ?? []).filter((h) => h.classeIds?.length && !h.classeIds.includes(this.classeId()!)));
  readonly ganhos = computed((): Ganho[] => this.daClasse().grupos.flatMap((g) => g.habilidades.map((h) => ({
    tipo: 'HABILIDADE' as const,
    id: h.id,
    nivel: g.nivel,
    nome: h.nome,
    apoio: ['Habilidade', resumoDe(h, this.partes.ligada('ESSENCIA', this.jogoId))].filter(Boolean).join(' · '),
  }))));

  /** Nada de uma classe pode aparecer na outra; sem classe, não busca nada */
  abrir(classeId: number | null, jogoId: number): void {
    this.leitura?.unsubscribe();
    this.classeId.set(classeId);
    this.jogoId = jogoId;
    this.todas.set(null);
    this.erro.set(false);
    this.gravando.set(false);
    this.recusa.set(null);
    this.criando.set(null);
    if (classeId !== null) this.carregar();
  }

  definirClasses(classes: { id?: number; nome: string }[]): void {
    this.classes.set(classes);
  }

  carregar(depois?: () => void): void {
    this.leitura?.unsubscribe();
    this.erro.set(false);
    this.leitura = this.api.listHabilidades(this.jogoId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (lista) => {
        this.todas.set(lista);
        this.gravando.set(false);
        depois?.();
      },
      error: () => {
        this.gravando.set(false);
        this.erro.set(true);
      },
    });
  }

  mudarNivel(id: number, nivel: number | null, depois?: () => void): void {
    const h = this.achar(id);
    if (!h || this.recusar(h, nivel)) return;
    const avisos = [this.avisoDeOutras(h), avisoDeEvolucao(h.id, this.todas()!)].filter(Boolean);
    this.perguntarSe(avisos, 'Mudar nível', `Mudar o nível de ${h.nome}?`, () =>
      this.gravar(h, { nivelMinimo: nivel }, `Nível de ${h.nome} mudado`, depois));
  }

  tirar(id: number): void {
    const h = this.achar(id);
    if (!h) return;
    const outras = outrasClasses(h, this.classeId()!, this.nomes());
    const evolucao = avisoDeEvolucao(h.id, this.todas()!);
    if (!outras.length) {
      this.confirmar('Apagar habilidade',
        ['Só esta classe usa. Apagar a habilidade do jogo?', evolucao].filter(Boolean).join(' '), 'Sim, apagar',
        () => this.enviar(this.api.deleteHabilidade(this.jogoId, h.id), `${h.nome} apagada do jogo`));
      return;
    }
    const classeId = this.classeId();
    this.confirmar('Tirar da classe',
      [`Tirar ${h.nome} desta classe? Continua em ${juntarNomes(outras)}.`, evolucao].filter(Boolean).join(' '),
      'Sim, tirar',
      () => this.gravar(h, { classeIds: h.classeIds!.filter((c) => c !== classeId) }, `${h.nome} tirada da classe`));
  }

  adicionar(id: number, nivel: number | null, depois?: () => void): void {
    const h = this.achar(id);
    if (!h) return;
    const mudaNivel = nivel !== (h.nivelMinimo || null);
    if (mudaNivel && this.recusar(h, nivel)) return;
    const avisos = mudaNivel
      ? [this.avisoDeOutras(h), avisoDeEvolucao(h.id, this.todas()!)].filter(Boolean)
      : [];
    const classeId = this.classeId()!;
    this.perguntarSe(avisos, 'Adicionar', `O nível é da habilidade ${h.nome}.`, () =>
      this.gravar(h, { classeIds: [...h.classeIds!, classeId], nivelMinimo: nivel }, `${h.nome} adicionada`, depois));
  }

  criarNova(nivel: number | null): void {
    this.criando.set({ classeId: this.classeId()!, nivel });
  }

  /** O formulário fechou. `seCriou` roda se a lista voltar com uma habilidade a mais */
  criou(seCriou?: () => void): void {
    const antes = new Set((this.todas() ?? []).map((h) => h.id));
    this.criando.set(null);
    this.carregar(() => {
      if (this.todas()!.some((h) => !antes.has(h.id))) seCriou?.();
    });
  }

  private achar(id: number): HabilidadeConfig | undefined {
    return this.todas()?.find((h) => h.id === id);
  }

  private avisoDeOutras(h: HabilidadeConfig): string {
    const outras = outrasClasses(h, this.classeId()!, this.nomes());
    return outras.length ? `Muda também para ${juntarNomes(outras)}.` : '';
  }

  private recusar(h: HabilidadeConfig, nivel: number | null): boolean {
    this.recusa.set(nivelRecusado(h, nivel, this.todas()!));
    return this.recusa() !== null;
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
    this.enviar(this.api.updateHabilidade(this.jogoId, h.id, corpoDoPut(h, troca)), mensagem, depois);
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
