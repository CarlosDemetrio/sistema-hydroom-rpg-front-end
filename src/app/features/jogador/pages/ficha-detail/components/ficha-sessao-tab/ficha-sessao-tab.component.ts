import { TempoRealService } from '@core/services/tempo-real/tempo-real.service';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { filter, map, merge, switchMap } from 'rxjs';
import { NgTemplateOutlet } from '@angular/common';
import {
  afterRenderEffect,
  Injector,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
  ViewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ConfirmationService } from 'primeng/api';
import { AutoFocusModule } from 'primeng/autofocus';
import { ButtonModule } from 'primeng/button';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { RadioButtonModule } from 'primeng/radiobutton';
import { MessageModule } from 'primeng/message';
import { ProgressBarModule } from 'primeng/progressbar';
import { SkeletonModule } from 'primeng/skeleton';
import { TagModule } from 'primeng/tag';

import { Ficha, FichaAtributoResponse, FichaResumo, MembroEstado, OrigensDeUmNumero } from '@core/models/ficha.model';
import { FichaBusinessService } from '@core/services/business/ficha-business.service';
import { FichasApiService } from '@core/services/api/fichas-api.service';
import { ConfigStore } from '@core/stores/config.store';
import { dadoDaFicha } from '@shared/components/parcelas/dado-da-ficha';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { ToastService } from '@services/toast.service';
import { AjudaComponent } from '@shared/ajuda/ajuda.component';
import { GavetaDeTestesComponent } from '@shared/components/parcelas/gaveta-de-testes.component';
import { NumeroDeTesteComponent } from '@shared/components/parcelas/numero-de-teste.component';
import { UltimasAptidoesService } from '@core/services/ultimas-aptidoes.service';
import { GavetaDaContaComponent } from '@shared/components/parcelas/gaveta-da-conta.component';
import { contaDoNumero } from '@shared/components/parcelas/parcelas';
import { CompanheirosComponent } from '../companheiros/companheiros.component';
import { regraDoBonus } from '../regra-do-bonus';
import { RegrasJogoService } from '@core/services/regras/regras-jogo.service';
import { AvisoCargaComponent } from '@shared/components/carga/aviso-carga.component';
import { AcaoBarra, BarraAcoesComponent } from '@shared/components/barra-acoes/barra-acoes.component';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { GAVETA } from '@shared/gaveta/gaveta';
import { Acao, Efeito, FilaFicha, FilaSessaoService, Recusa, ZERAR_VIDA, pedido } from './fila-sessao.service';
import { CorpoComponent } from '@shared/components/corpo/corpo.component';
import { bloqueioDoGolpe, previaDoGolpe, restanteDaParte, textoDoGolpe } from '@shared/components/corpo/golpe';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';
import { ItensSemCatalogo } from './itens-sem-catalogo.service';
import { CondicaoAplicavel, DuracaoCondicao, FichaCondicao, ateQuando, comSinal as sinal } from '@core/models/condicao.model';
import { lerDado, textoDoDado } from '@core/calculo/dado-do-texto';
import type { Mao } from '@core/calculo/sorteio';
import { RolagensService } from '@core/services/rolagens.service';
import { IconeDadoComponent } from '@shared/components/dado/icone-dado.component';
import { Observable } from 'rxjs';
import { menos } from '@shared/sinal-de-menos';
import { pelosItens, soDoItem } from '@shared/utils/pelos-itens';
import { numeroDoBonus } from '@shared/components/acoes-do-numero/acoes-do-numero.component';

const CICLO_MS = 30_000;

const QUANTO_DURA: { valor: DuracaoCondicao; rotulo: string }[] = [
  { valor: 'RODADAS', rotulo: 'Por algumas rodadas' },
  { valor: 'ATE_DESCANSAR', rotulo: 'Até descansar' },
  { valor: 'ATE_RETIRAR', rotulo: 'Até retirar' },
];

type Recurso = 'vida' | 'essencia';
type Modo = 'tirar' | 'somar';

interface Dialogo {
  recurso: Recurso;
  /** null = os dois botões; vindo da barra, o modo já vem escolhido */
  modo: Modo | null;
}

const hora = (ms: number) =>
  new Date(ms).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

const percentual = (atual: number, total: number) =>
  total > 0 ? Math.round(Math.max(0, Math.min(100, (atual / total) * 100))) : 0;

const juntar = (nomes: string[]) =>
  nomes.length > 1 ? `${nomes.slice(0, -1).join(', ')} e ${nomes.at(-1)}` : (nomes[0] ?? '');
const comSinal = (n: number) => (n > 0 ? `+${n}` : `−${Math.abs(n)}`);

/** "−5 de vida", "dano de 9 em Braço direito" */
function descrever(e: Efeito): { curto: string; longo: string } {
  if (e.habilidade && e.essencia < 0) {
    return { curto: `${comSinal(e.essencia)} ${e.nome}`, longo: `usar ${e.nome} (${-e.essencia} de essência)` };
  }
  if (e.item) {
    return { curto: `${comSinal(e.item)} ${e.nome}`, longo: `${e.item < 0 ? 'usar' : 'repor'} ${Math.abs(e.item)} ${e.nome}` };
  }
  if (e.curarTudo) return { curto: 'curar tudo', longo: 'curar tudo' };
  // Nunca o número enviado: o servidor só corta em zero
  if (e.vida <= ZERAR_VIDA) return { curto: 'zerar a vida', longo: 'zerar a vida' };
  if (e.membro && e.nome) {
    const n = Math.abs(e.membro);
    return { curto: `${comSinal(e.membro)} ${e.nome}`, longo: `${e.membro < 0 ? 'dano' : 'cura'} de ${n} em ${e.nome}` };
  }
  const n = e.vida || e.essencia;
  const o = e.vida ? 'vida' : 'essência';
  return { curto: `${comSinal(n)} ${o}`, longo: `${comSinal(n)} de ${o}` };
}

/**
 * Cura guardada acima do total: o botão diz quanto volta, que não é quanto o número muda.
 * No dano vale o que apareceu.
 */
const oQueVolta = (mostrado: number, guardado = 0) =>
  guardado && (mostrado === 0 || (mostrado > 0 && guardado > mostrado)) ? guardado : mostrado;

/** Só enquanto o número segue cheio: depois de outra perda o desfazer tira o valor inteiro */
function porqueDaPenalidade(atual: number, total: number, mostrado: number, guardado = 0): string {
  if (atual < total || mostrado < 0 || guardado <= mostrado) return '';
  return mostrado
    ? `O número sobe só ${mostrado}: a penalidade está segurando o resto.`
    : 'O número não muda: a penalidade está segurando essa cura.';
}

export const descreverAcao = (a: Acao) => (a.tipo === 'DESFAZER' ? 'desfazer' : descrever(pedido(a)).longo);

@Component({
  selector: 'app-ficha-sessao-tab',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    VOLTAR_FECHA,
    GavetaDaContaComponent,
    GavetaDeTestesComponent,
    NumeroDeTesteComponent,
    NgTemplateOutlet,
    FormsModule,
    RouterLink,
    AjudaComponent,
    AutoFocusModule,
    AvisoCargaComponent,
    BarraAcoesComponent,
    ButtonModule,
    CompanheirosComponent,
    ConfirmDialogModule,
    CorpoComponent,
    DialogModule,
    GAVETA,
    IconeDadoComponent,
    InputNumberModule,
    MessageModule,
    ProgressBarModule,
    RadioButtonModule,
    SkeletonModule,
    TagModule,
  ],
  providers: [ConfirmationService],
  template: `
    @if (estado(); as e) {
      <div class="sessao">
        @if (situacao() === 'recusada') {
          <p-message severity="error">
            <div class="flex flex-column gap-2">
              <span>Não foi salvo: {{ naoSalvas() }}. {{ fila()!.mensagem() }}</span>
              <div class="flex flex-wrap gap-2">
                <button pButton type="button" class="alvo" (click)="fila()!.repetir()">Tentar de novo</button>
                <button pButton type="button" class="alvo" severity="secondary" (click)="fila()!.descartar()">
                  Descartar
                </button>
              </div>
            </div>
          </p-message>
        }
        @if (recusas().length) {
          <p-message severity="error">
            <div class="flex flex-column gap-2">
              @for (texto of recusas(); track $index) {
                <span>{{ texto }}</span>
              }
              <button pButton type="button" class="alvo align-self-start" severity="secondary" (click)="fila()!.entendi()">
                Entendi
              </button>
            </div>
          </p-message>
        }

        <ng-template #paraRolar>
          <section class="cartao" aria-labelledby="sessao-rolar">
            <div class="flex align-items-center gap-1">
              <h3 id="sessao-rolar" class="titulo">Para rolar</h3>
              <app-ajuda chave="sessao.combate" />
            </div>
            @if (bonus().length) {
              <dl class="para-rolar">
                @for (b of bonus(); track b.nome) {
                  <div><dd [class.negativo]="b.valor < 0">@if (faces()) {<app-numero-de-teste [nome]="b.nome" [valor]="b.valor"
                      [dado]="faces()" (abrir)="bonusAberto.set(b.nome)" />} @else if (origensDosBonus().has(b.nome)) {<button type="button" class="tocavel"
                    [attr.aria-label]="b.nome + ': ' + b.texto + '. Ver de onde vem'" (click)="bonusAberto.set(b.nome)">{{ b.texto }}</button>} @else {{{ b.texto }}}</dd><dt>{{ b.nome }}</dt></div>
                }
              </dl>
            }
            @if (aptidoes().length) {
              <div class="flex align-items-center gap-1">
                <h4 class="subtitulo">Aptidões</h4>
                @if (e.aptidoesFavoritas) {
                  <app-ajuda chave="sessao.favoritas" />
                }
              </div>
              <ul class="lista">
                @for (a of ultimas(); track a.configId) {
                  <li class="aptidao">
                    <span class="nome">{{ a.nome }}</span>
                    <app-numero-de-teste [nome]="a.nome" [valor]="a.total" [dado]="faces()" [compacto]="true"
                      (abrir)="abrirAptidao(a.configId!)" />
                  </li>
                }
              </ul>
              <button pButton type="button" class="alvo" severity="secondary" [outlined]="true" (click)="testesAbertos.set(true)">
                {{ aptidoes().length === 1 ? 'Ver a aptidão' : 'Ver as ' + aptidoes().length + ' aptidões' }}
              </button>
            }
            <button type="button" class="abre" [attr.aria-expanded]="impetosAbertos()" (click)="alternarImpetos()">
              <i [class]="impetosAbertos() ? 'pi pi-chevron-down' : 'pi pi-chevron-right'" aria-hidden="true"></i>
              <span>Ímpetos</span>
            </button>
            @if (impetosAbertos()) {
              <dl class="impetos">
                @for (a of atributos(); track a.id) {
                  <div><dt>Ímpeto de {{ a.atributoNome }} ({{ a.atributoAbreviacao }})</dt>
                    <dd>{{ menos(a.impeto.toLocaleString('pt-BR')) }}</dd></div>
                }
              </dl>
              @if (erroAtributos()) {
                <button pButton type="button" class="alvo align-self-start" severity="secondary" (click)="carregarAtributos()">
                  Tentar novamente
                </button>
              }
            }
          </section>
        </ng-template>

        <ng-template #companheiros>
          @if (!companheiro() && companheirosLigados() && jogoId(); as jogo) {
            <app-companheiros [donoId]="fichaId()" [jogoId]="jogo" [podeAgir]="!somenteLeitura()" />
          }
        </ng-template>

        <div class="grid m-0 gap-3 lg:gap-0 lg:flex-nowrap">
          <div class="col-12 lg:col-6 p-0 lg:pr-2 flex flex-column gap-3">
            @if (condicoes().length) {
              <section class="cartao" aria-labelledby="sessao-condicoes"
                (focusin)="focoNasCondicoes = true" (focusout)="aoSairDasCondicoes($event)">
                <div class="flex flex-wrap align-items-center justify-content-between gap-2">
                  <div class="flex align-items-center gap-1">
                    <h3 id="sessao-condicoes" class="titulo" tabindex="-1">Condições</h3>
                    <app-ajuda chave="sessao.condicoes" />
                  </div>
                </div>
                @if (erroCondicao() && !escolhendoCondicao()) {
                  <p class="perdidos" role="alert">{{ erroCondicao() }}</p>
                }
                <ul class="lista">
                  @for (c of condicoes(); track c.id) {
                    @if (celular()) {
                    @let aberta = descricoesAbertas().has(c.id);
                    <li class="curta">
                      @if (c.descricao || c.podeRemover || (!somenteLeitura() && !soDoItem(c.id))) {
                      <button type="button" class="abre-condicao" [attr.aria-expanded]="aberta" (click)="alternarDescricao(c.id)">
                        <span class="quadrado" [style.background-color]="c.cor" aria-hidden="true"></span>
                        <span class="nome"><strong>{{ c.titulo }}</strong>@if (c.quando) { · {{ c.quando.toLowerCase() }}}</span>
                        <i [class]="aberta ? 'pi pi-chevron-up' : 'pi pi-chevron-down'" aria-hidden="true"></i>
                      </button>
                      } @else {
                        <span class="abre-condicao parada">
                        <span class="quadrado" [style.background-color]="c.cor" aria-hidden="true"></span>
                        <span class="nome"><strong>{{ c.titulo }}</strong>@if (c.quando) { · {{ c.quando.toLowerCase() }}}</span>
                        </span>
                      }
                      @if (c.efeitos.length || c.danoPorRodada) {
                        <span class="efeitos">
                          @for (ef of c.efeitos; track $index) {
                            <span [class.perda]="ef.valor < 0" [class.ganho]="ef.valor > 0">{{ ef.texto }}</span>
                          }
                          @if (c.danoPorRodada) {
                            <span class="perda">{{ c.danoPorRodada }} de dano por rodada</span>
                          }
                        </span>
                      }
                      @if (c.origem) {
                        <span class="block text-sm text-color-secondary">{{ c.origem }}</span>
                      }
                      @if (aberta) {
                        @if (c.descricao) {
                          <p class="m-0 text-sm text-color-secondary">{{ c.descricao }}</p>
                        }
                        @if (c.podeRemover) {
                          <button pButton type="button" class="alvo align-self-start" severity="secondary" [outlined]="true"
                            [attr.aria-label]="'Retirar ' + c.nome" [disabled]="enviandoCondicao()"
                            (click)="retirarCondicao(c.id)">
                            Retirar
                          </button>
                        } @else if (!somenteLeitura() && !soDoItem(c.id)) {
                          <span class="block text-sm text-color-secondary">Só o Mestre retira.</span>
                        }
                      }
                    </li>
                    } @else {
                    <li class="condicao">
                      <div class="nome">
                        <span class="flex align-items-center gap-2">
                          <span class="quadrado" [style.background-color]="c.cor" aria-hidden="true"></span>
                          <strong class="text-xl">{{ c.titulo }}</strong>
                        </span>
                        @if (c.quando) {
                          <span class="block">{{ c.quando }}</span>
                        }
                        @if (c.efeitos.length) {
                          <span class="efeitos">
                            @for (ef of c.efeitos; track $index) {
                              <span [class.perda]="ef.valor < 0" [class.ganho]="ef.valor > 0">{{ ef.texto }}</span>
                            }
                          </span>
                        }
                        @if (c.danoPorRodada) {
                          <span class="block font-semibold perda">{{ c.danoPorRodada }} de dano por rodada</span>
                        }
                        @if (c.descricao) {
                          @let longa = c.descricao.length > 90;
                          @let aberta = descricoesAbertas().has(c.id);
                          <p class="m-0 text-sm text-color-secondary" [class.cortado]="longa && !aberta">{{ c.descricao }}</p>
                          @if (longa) {
                            <button pButton type="button" class="alvo" severity="secondary" [text]="true"
                              [attr.aria-expanded]="aberta" [attr.aria-label]="(aberta ? 'Ler menos sobre ' : 'Ler tudo sobre ') + c.nome"
                              (click)="alternarDescricao(c.id)">
                              {{ aberta ? 'Ler menos' : 'Ler tudo' }}
                            </button>
                          }
                        }
                        @if (c.origem) {
                          <span class="block text-sm text-color-secondary">{{ c.origem }}</span>
                        }
                        @if (!c.podeRemover && !somenteLeitura() && !soDoItem(c.id)) {
                          <span class="block text-sm text-color-secondary">Só o Mestre retira.</span>
                        }
                      </div>
                      @if (c.podeRemover) {
                        <button pButton type="button" class="alvo" severity="secondary" [outlined]="true"
                          [attr.aria-label]="'Retirar ' + c.nome" [disabled]="enviandoCondicao()"
                          (click)="retirarCondicao(c.id)">
                          Retirar
                        </button>
                      }
                    </li>
                    }
                  }
                </ul>
              </section>
            }

            <section #cartaoVida class="cartao" aria-labelledby="sessao-vida">
              <ng-container *ngTemplateOutlet="cabecalho; context: {
                recurso: 'vida', titulo: 'Vida', atual: e.vidaAtual, total: e.vidaTotal,
                outro: !somenteLeitura() && !celular()
              }" />
              <p-progressbar [value]="vidaPercent()" [showValue]="false" styleClass="barra-vida"
                [attr.aria-label]="'Vida: ' + e.vidaAtual + ' de ' + e.vidaTotal" />

              <!-- Deitado não sobra altura: o aviso vai para depois dos botões -->
              <ng-template #avisoVida>
                @if (e.vidaTotal <= 0) {
                  <p class="aviso">
                    @if (causaDaVidaZerada(); as causa) {
                      A vida máxima está em 0 por causa de {{ causa }}. Ela volta quando a condição sair.
                    } @else {
                      A vida deste jogo está em 0. {{ isMestre() ? 'Ajuste as regras do jogo.' : 'Avise o Mestre.' }}
                    }
                  </p>
                } @else if (e.vidaAtual === 0) {
                  <p-tag severity="danger" icon="pi pi-times-circle" value="Sem vida" class="align-self-start" />
                }
                @if (perdidos().length) {
                  <p class="perdidos"><i class="pi pi-times-circle" aria-hidden="true"></i> Perdido: {{ perdidos() }}</p>
                }
              </ng-template>
              @if (!deitado()) {
                <ng-container *ngTemplateOutlet="avisoVida" />
              }
              @if (!somenteLeitura()) {
                <ng-container *ngTemplateOutlet="passos; context: { recurso: 'vida', nome: 'vida' }" />
              }
              @if (deitado()) {
                <ng-container *ngTemplateOutlet="avisoVida" />
              }
            </section>

            <!-- no DOM, e não por "order": a tela e o leitor seguem a mesma ordem -->
            @if (celular()) {
              <ng-container *ngTemplateOutlet="paraRolar" />
              <ng-container *ngTemplateOutlet="companheiros" />
            }

            @if (temEssencia()) {
              <section #cartaoEssencia class="cartao" aria-labelledby="sessao-essencia">
                <ng-container *ngTemplateOutlet="cabecalho; context: {
                  recurso: 'essencia', titulo: 'Essência', atual: e.essenciaAtual, total: e.essenciaTotal,
                  outro: !somenteLeitura() && !celular()
                }" />
                <p-progressbar [value]="essenciaPercent()" [showValue]="false" styleClass="barra-essencia"
                  [attr.aria-label]="'Essência: ' + e.essenciaAtual + ' de ' + e.essenciaTotal" />
                @if (!somenteLeitura()) {
                  <ng-container *ngTemplateOutlet="passos; context: { recurso: 'essencia', nome: 'essência' }" />
                }
              </section>
            }

            @if (e.dados?.length) {
              <section class="cartao" aria-labelledby="sessao-dados">
                <h3 id="sessao-dados" class="titulo">Meus dados</h3>
                <dl class="dados">
                  @for (d of e.dados; track $index) {
                    <div>
                      <dt>{{ d.nome || d.origem }}@if (d.origem && d.nome) {<span class="block text-sm text-color-secondary">{{ d.origem }}</span>}</dt>
                      <dd>@if (maoDo(d.dado); as mao) {<ng-container
                          *ngTemplateOutlet="botaoDeDado; context: { mao: mao, texto: d.dado, nome: d.nome || d.origem }" />} @else {{{ d.dado }}}</dd>
                    </div>
                  }
                </dl>
              </section>
            }

            @if (habilidades().length) {
              <section class="cartao" aria-labelledby="sessao-habilidades">
                <div class="flex align-items-center gap-1">
                  <h3 id="sessao-habilidades" class="titulo">Habilidades</h3>
                  <app-ajuda chave="ficha.habilidades" />
                </div>
                <ul class="lista">
                  @for (h of habilidades(); track h.id) {
                    @let custo = temEssencia() ? (h.custoEssencia ?? 0) : 0;
                    @let falta = custo > (e.essenciaAtual ?? 0);
                    <li class="habilidade">
                      <div class="nome">
                        @if (h.descricao) {
                          <button type="button" class="abre" [attr.aria-expanded]="habilidadeAberta() === h.id"
                            (click)="alternarHabilidade(h.id)">
                            <span>{{ h.nome }}</span>
                            <i [class]="habilidadeAberta() === h.id ? 'pi pi-chevron-up' : 'pi pi-chevron-down'"
                              aria-hidden="true"></i>
                          </button>
                        } @else {
                          <span class="block">{{ h.nome }}</span>
                        }
                        @if (h.danoEfeito) {
                          @if (maoDo(h.danoEfeito); as mao) {
                            <span class="block">
                              <ng-container *ngTemplateOutlet="botaoDeDado; context: { mao: mao, texto: h.danoEfeito, nome: h.nome }" />
                            </span>
                          } @else {
                            <span class="efeito">{{ h.danoEfeito }}</span>
                          }
                        }
                        @if (pelosItens(h.pelosItens); as origem) {
                          <span class="block text-sm text-color-secondary">{{ origem }}</span>
                        }
                        @if (custo) {
                          <span class="custo"><i class="pi pi-bolt" aria-hidden="true"></i> {{ custo }} de essência</span>
                        }
                        @if (custo && falta && !somenteLeitura()) {
                          <span class="perdidos text-sm" [id]="'falta-' + h.id">
                            Falta essência, {{ isMestre() ? 'tem' : 'você tem' }} {{ e.essenciaAtual }}
                          </span>
                        }
                        @if (habilidadeAberta() === h.id && h.descricao) {
                          <p class="descricao">{{ h.descricao }}</p>
                        }
                      </div>
                      @if (custo && !somenteLeitura()) {
                        <button pButton type="button" class="alvo" severity="secondary" [outlined]="true"
                          [attr.aria-label]="'Usar ' + h.nome" [attr.aria-describedby]="falta ? 'falta-' + h.id : null"
                          [disabled]="parado() || falta" (click)="usarHabilidade(h.id)">
                          Usar
                        </button>
                      }
                    </li>
                  }
                </ul>
              </section>
            }

            @if (itens().length) {
              <section class="cartao" aria-labelledby="sessao-consumiveis">
                <h3 id="sessao-consumiveis" class="titulo">Consumíveis</h3>
                <ul class="lista">
                  @for (i of consumiveis(); track i.id) {
                    <li class="consumivel">
                      <span class="nome">{{ i.nome }}</span>
                      @if (i.quantidade === 0) {
                        <p-tag severity="secondary" value="Acabou" />
                      }
                      <strong class="quantos">{{ i.quantidade }}</strong>
                      @if (!somenteLeitura()) {
                        <button pButton type="button" class="alvo" severity="secondary" [outlined]="true"
                          [attr.aria-label]="'Usar ' + i.nome" [disabled]="parado() || i.quantidade === 0"
                          (click)="usar(i.id)">
                          Usar
                        </button>
                      }
                    </li>
                  }
                </ul>
                @if (verTodos() || consumiveis().length < itens().length) {
                  <button pButton type="button" class="alvo align-self-start" severity="secondary" [text]="true"
                    [attr.aria-expanded]="verTodos()" (click)="verTodos.set(!verTodos())">
                    {{ verTodos() ? 'Ver menos' : 'Ver todos (' + itens().length + ')' }}
                  </button>
                }
              </section>
            }

            @if (e.carga; as carga) {
              <app-aviso-carga [carga]="carga" [comLinha]="true" />
            }

            @if (!celular()) {
              <div class="linha linha-fixa">
                <span aria-live="polite">{{ textoEstado() }}</span>
                <ng-container *ngTemplateOutlet="acoesDeEstado; context: { curto: false }" />
              </div>
              @if (!somenteLeitura()) {
                <div class="flex flex-wrap gap-2">
                  @if (isMestre()) {
                    <button pButton type="button" class="alvo" severity="secondary" [outlined]="true"
                      [disabled]="!!motivoRestaurar()" (click)="pedirRestauracao()">
                      Restaurar tudo
                    </button>
                  }
                  @if (curaTudo()) {
                    <button pButton type="button" class="alvo" severity="secondary" [outlined]="true"
                      [disabled]="parado()" (click)="pedirCurarTudo()">
                      Curar tudo
                    </button>
                  }
                  <button pButton type="button" class="alvo" severity="secondary" [outlined]="true"
                    [disabled]="parado()" (click)="pedirZerarVida()">
                    Zerar a vida
                  </button>
                </div>
              }
              @if (podeAdicionar()) {
                <button pButton type="button" class="alvo align-self-start" severity="secondary" [outlined]="true"
                  (click)="abrirCondicoes()">
                  Adicionar condição
                </button>
              }
            }
          </div>

          <div class="col-12 lg:col-6 p-0 lg:pl-2 flex flex-column gap-3">
            @if (!celular()) {
              <ng-container *ngTemplateOutlet="paraRolar" />
              <ng-container *ngTemplateOutlet="companheiros" />
            }

            @if (usaMembros()) {
              @if (e.membros.length) {
                <section class="cartao" aria-labelledby="sessao-membros">
                  <div class="flex align-items-center gap-1">
                    <h3 id="sessao-membros" class="titulo">Membros do corpo</h3>
                    <app-ajuda chave="sessao.membros" />
                  </div>
                  <app-corpo [membros]="e.membros" [comCorpoTodo]="false" [escolhido]="membroAberto()"
                    [travado]="somenteLeitura() || parado()" (escolher)="abrirMembro($event)" />
                  @if (motivoDosMembrosZerados(); as motivo) {
                    <p class="aviso">{{ motivo }}</p>
                  }
                </section>
              } @else if (isMestre()) {
                <section class="cartao">
                  <p class="m-0">Este jogo não tem membros do corpo.</p>
                  <a pButton class="alvo align-self-start" severity="secondary" routerLink="/mestre/config/membros-corpo" (click)="irParaOJogoDaFicha()">
                    Cadastrar
                  </a>
                </section>
              }
            }

          </div>
        </div>

        @if (celular() && !somenteLeitura() && ativa()) {
          <app-barra-acoes [principal]="aplicarDano()" [secundaria]="curar()" [mais]="mais()"
            rotulo="Ações da sessão">
            <div estado class="linha">
              <!-- invisível, e não removido: a linha não muda de altura nem o resto de lugar -->
              <span class="resumo" [class.vazio]="vidaAVista() && (!temEssencia() || essenciaAVista())">
                <span [class.no-cartao]="vidaAVista()">
                  <i class="pi pi-heart" aria-hidden="true"></i><span class="so-leitor">Vida</span> {{ e.vidaAtual }}/{{ e.vidaTotal }}
                </span>
                @if (temEssencia()) {
                  <span [class.no-cartao]="essenciaAVista()">
                    <i class="pi pi-bolt ml-2" aria-hidden="true"></i><span class="so-leitor">Essência</span> {{ e.essenciaAtual }}/{{ e.essenciaTotal }}
                  </span>
                }
              </span>
              <span class="mensagem" [class.inteira]="usado()" aria-live="polite">{{ aviso() ? '' : textoCurto() }}</span>
              <ng-container *ngTemplateOutlet="acoesDeEstado; context: { curto: true }" />
            </div>
          </app-barra-acoes>
        }
      </div>

      <p-dialog [header]="tituloDialogo()" [visible]="!!dialogo()" (visibleChange)="$event || dialogo.set(null)"
        [modal]="true" [draggable]="false" [style]="{ width: '24rem' }">
        @if (dialogo(); as d) {
          <div class="flex flex-column gap-3">
            <div class="flex flex-column gap-1">
              <label for="sessao-valor">Quanto</label>
              <p-inputnumber inputId="sessao-valor" inputmode="numeric" [min]="1" [max]="100000" [useGrouping]="false"
                [ngModel]="valor()" (ngModelChange)="valor.set($event)" (onInput)="valor.set(comoNumero($event.value))"
                (keydown.enter)="d.modo && confirmarValor(d.modo === 'somar')"
                [pAutoFocus]="true" styleClass="w-full" inputStyleClass="campo w-full" />
            </div>
            @if (d.recurso === 'vida' && usaMembros() && e.membros.length) {
              <app-corpo [membros]="e.membros" [escolhido]="onde() || null" (escolher)="onde.set($event ?? 0)" />
              @if (d.modo !== 'somar') {
                <p class="m-0" aria-live="polite">{{ previaNoDialogo() }}</p>
                @if (bloqueioNoDialogo(); as motivo) {
                  <p class="m-0">{{ motivo }}</p>
                  <button pButton type="button" class="alvo align-self-start" severity="secondary" [outlined]="true"
                    (click)="onde.set(0)">Usar Corpo todo</button>
                }
              }
            }
          </div>
        }
        <ng-template #footer>
          @if (dialogo(); as d) {
            <button pButton type="button" class="alvo" severity="secondary" [text]="true" (click)="dialogo.set(null)">
              Cancelar
            </button>
            @if (d.modo !== 'somar') {
              <button pButton type="button" class="alvo" [disabled]="!valor() || !!bloqueioNoDialogo()"
                (click)="confirmarValor(false)">
                {{ d.recurso === 'vida' ? 'Aplicar dano' : 'Gastar' }}
              </button>
            }
            @if (d.modo !== 'tirar') {
              <button pButton type="button" class="alvo" severity="success" [disabled]="!valor()" (click)="confirmarValor(true)">
                {{ d.recurso === 'vida' ? 'Curar' : 'Recuperar' }}
              </button>
            }
          }
        </ng-template>
      </p-dialog>

      <p-drawer position="bottom" appendTo="body" ariaCloseLabel="Fechar"
        [header]="membroNaGaveta()?.nome ?? ''" [style]="{ height: 'auto', maxHeight: '80dvh' }"
        [modal]="true" [dismissible]="true" [blockScroll]="true"
        [visible]="!!membroNaGaveta()" (visibleChange)="$event || fecharMembro()">
        <ng-template #content>
          @if (membroNaGaveta(); as m) {
            <div class="flex flex-column gap-2">
              <p class="m-0 text-xl font-bold">
                {{ m.vidaRestante }} / {{ m.vida }}
                @if (m.perdido) {
                  <p-tag severity="danger" icon="pi pi-times-circle" value="Perdido" class="ml-2" />
                }
              </p>
              @if (m.vida <= 0) {
                <p class="m-0 aviso">{{ motivoDosMembrosZerados() }}</p>
              } @else {
                @if (afetaVida()) {
                  <p class="m-0">Vida total {{ e.vidaAtual }} / {{ e.vidaTotal }}</p>
                }
                @if (bloqueioNaGaveta(); as motivo) {
                  <p class="m-0">{{ motivo }}</p>
                  <button pButton type="button" class="alvo align-self-start" severity="secondary" [outlined]="true"
                    (click)="usarCorpoTodo()">Usar Corpo todo</button>
                }
                <div class="passos tres">
                  <button pButton type="button" class="alvo" severity="secondary" [disabled]="!!bloqueioNaGaveta()"
                    (click)="aplicarNoMembro(1)">Dano 1</button>
                  <button pButton type="button" class="alvo" severity="secondary" [disabled]="!!bloqueioNaGaveta()"
                    (click)="aplicarNoMembro(5)">Dano 5</button>
                  <button pButton type="button" class="alvo" severity="secondary" [outlined]="true" (click)="abrirDoMembro(m)">Outro…</button>
                  <button pButton type="button" class="alvo" severity="success" [outlined]="true" (click)="aplicarNoMembro(-1)">Curar 1</button>
                  <button pButton type="button" class="alvo" severity="success" [outlined]="true" (click)="aplicarNoMembro(-5)">Curar 5</button>
                  <button pButton type="button" class="alvo" severity="success" [outlined]="true" [disabled]="!m.danoRecebido" (click)="curarMembro(m)">
                    Curar o membro
                  </button>
                </div>
                <p class="m-0 aviso">
                  {{ afetaVida() ? 'Dano aqui também sai da vida total.' : 'Neste jogo, dano no membro não sai da vida total.' }}
                </p>
              }
              <div class="linha">
                <span aria-live="polite">{{ textoEstado() }}</span>
                <ng-container *ngTemplateOutlet="acoesDeEstado; context: { curto: false }" />
              </div>
            </div>
          }
        </ng-template>
      </p-drawer>

      <p-drawer [position]="celular() ? 'bottom' : 'right'" appendTo="body" ariaCloseLabel="Fechar"
        header="Adicionar condição" [style]="celular() ? { height: 'auto', maxHeight: '88dvh' } : { width: '28rem' }"
        [modal]="true" [blockScroll]="true" [closable]="!enviandoCondicao()" [closeOnEscape]="!enviandoCondicao()"
        [dismissible]="!enviandoCondicao()" [visible]="escolhendoCondicao()"
        (visibleChange)="$event || escolhendoCondicao.set(false)">
        <ng-template #content>
          <div class="flex flex-column gap-2">
            @if (erroCondicao()) {
              <p class="perdidos" role="alert">{{ erroCondicao() }}</p>
            }
            @if (condicaoVista(); as c) {
              <button pButton type="button" class="alvo voltar-as-condicoes align-self-start gap-2" severity="secondary"
                [text]="true" [disabled]="enviandoCondicao()" (click)="voltarAsCondicoes()">
                <i class="pi pi-arrow-left" aria-hidden="true"></i> Voltar às condições
              </button>
              <h3 class="m-0 text-xl font-semibold">{{ c.nome }}</h3>
              @if (c.descricao) {
                <p class="m-0 descricao-condicao">{{ c.descricao }}</p>
              }
              @if (c.efeitos?.length || c.danoPorRodada) {
                <span class="efeitos">
                  @for (ef of c.efeitos; track $index) {
                    <span [class.perda]="ef.valor < 0" [class.ganho]="ef.valor > 0">{{ ef.alvoNome }} {{ sinalDe(ef.valor) }}</span>
                  }
                  @if (c.danoPorRodada) {
                    <span class="perda">{{ c.danoPorRodada }} de dano por rodada</span>
                  }
                </span>
              }
              <div class="flex flex-column" role="radiogroup" aria-labelledby="sessao-quanto-dura">
                <span id="sessao-quanto-dura" class="font-semibold">Quanto dura</span>
                @for (d of quantoDura; track d.valor) {
                  <label class="duracao flex align-items-center gap-2" [for]="'sessao-duracao-' + d.valor">
                    <p-radiobutton name="sessao-duracao" [inputId]="'sessao-duracao-' + d.valor" [value]="d.valor" [ngModel]="duracao()"
                      [ngModelOptions]="{ standalone: true }" [disabled]="enviandoCondicao()" (onClick)="duracao.set(d.valor)" />
                    <span>{{ d.rotulo }}</span>
                  </label>
                }
              </div>
              @if (duracao() === 'RODADAS') {
                <div class="flex flex-column gap-2">
                  <label for="sessao-rodadas">Quantas rodadas</label>
                  <p-inputnumber inputId="sessao-rodadas" inputmode="numeric" [min]="1" [max]="99" [useGrouping]="false"
                    [ngModel]="rodadas()" (ngModelChange)="rodadas.set($event)" (onInput)="rodadas.set(comoNumero($event.value))"
                    styleClass="w-full" inputStyleClass="campo w-full" />
                </div>
              }
              @if (faltamRodadas()) {
                <p class="m-0 aviso" id="sessao-falta-rodadas">Diga por quantas rodadas.</p>
              }
              <button pButton type="button" class="alvo" [disabled]="enviandoCondicao() || faltamRodadas()"
                [attr.aria-describedby]="faltamRodadas() ? 'sessao-falta-rodadas' : null" (click)="aplicarVista(c)">
                Aplicar {{ c.nome }}
              </button>
            } @else {
              @for (a of aplicaveis(); track a.condicaoId) {
                <button pButton type="button" class="alvo" severity="secondary" [outlined]="true"
                  [attr.data-condicao]="a.condicaoId" [disabled]="enviandoCondicao()" (click)="verCondicao(a)">
                  {{ a.nome }}
                </button>
              }
            }
          </div>
        </ng-template>
      </p-drawer>

      <p-confirmdialog [style]="{ width: '24rem' }" />

      <app-gaveta-da-conta [comLigacao]="comLigacao()" [conta]="contaNaGaveta()" [dado]="faces()"
        [daFicha]="daFicha()" [jogoId]="jogoDaFicha() ?? null" (fechar)="fecharConta()" />

      @if (aptidoes().length) {
        <app-gaveta-de-testes [comLigacao]="comLigacao()" titulo="Aptidões" [resumo]="resumo()" [jogoId]="jogoDaFicha()!" [aberta]="testesAbertos()"
          [favoritas]="estrelas()" (favoritar)="favoritar($event)" (usou)="usarAptidao($event)" (fechar)="fecharTestes()" />
      }
    } @else if (fila()?.erroLeitura()) {
      <div class="sessao">
        <p-message severity="error">Não foi possível carregar vida e essência.</p-message>
        <button pButton type="button" class="alvo align-self-start" (click)="ciclo()">Tentar novamente</button>
      </div>
    } @else {
      <div class="sessao" aria-busy="true">
        <p-skeleton height="9rem" />
        <p-skeleton height="9rem" />
        @for (i of [1, 2, 3]; track i) {
          <p-skeleton height="3rem" />
        }
      </div>
    }

    <ng-template #cabecalho let-recurso="recurso" let-titulo="titulo" let-atual="atual" let-total="total" let-outro="outro">
      <div class="flex align-items-center justify-content-between gap-2">
        <div class="flex align-items-center gap-1 nome-recurso">
          <h3 class="titulo" tabindex="-1" [id]="'sessao-' + recurso">{{ titulo }}</h3>
          @if (atualizando()) {
            <small class="atualizando">Atualizando…</small>
          }
          @if (recurso === 'vida') {
            <app-ajuda chave="sessao.vida" [valores]="valoresAjuda()" [conta]="contaDaVida()" [comLigacao]="comLigacao()" />
          } @else {
            <app-ajuda chave="sessao.essencia" />
          }
        </div>
        <strong class="grande">{{ atual }} / {{ total }}</strong>
        @if (outro) {
          <button pButton type="button" class="alvo" severity="secondary" [text]="true"
            [attr.aria-label]="'Outro valor de ' + (recurso === 'vida' ? 'vida' : 'essência')"
            [disabled]="parado()" (click)="abrirDialogo(recurso)">
            Outro…
          </button>
        }
      </div>
    </ng-template>

    <!-- só monta a mão e leva aos Dados: quem rola é a pessoa, e nada muda na ficha -->
    <ng-template #botaoDeDado let-mao="mao" let-texto="texto" let-nome="nome">
      <button pButton type="button" class="alvo dano gap-2" severity="secondary" [outlined]="true"
        [attr.aria-label]="rotuloDoDado(mao, nome)" (click)="montarDado(mao)">
        <app-icone-dado [faces]="mao.grupos.at(-1).faces" /><span>{{ texto }}</span>
      </button>
    </ng-template>

    <ng-template #passos let-recurso="recurso" let-nome="nome">
      <div class="passos">
        @for (n of [-5, -1, 1, 5]; track n) {
          <button pButton type="button" class="alvo passo" severity="secondary" [class.mais-um]="n === 1"
            [attr.aria-label]="(n < 0 ? 'Perder ' : 'Recuperar ') + (n < 0 ? -n : n) + ' de ' + nome"
            [disabled]="parado()" (click)="tocar(recurso, n)">
            {{ n < 0 ? '−' + -n : '+' + n }}
          </button>
        }
      </div>
    </ng-template>

    <ng-template #acoesDeEstado let-curto="curto">
      @if (aviso()) {
        <strong class="perdidos">{{ aviso() }}</strong>
      }
      @if (situacao() === 'falhou') {
        <button pButton type="button" class="alvo" severity="secondary" [text]="true" (click)="fila()!.tentarAgora()">
          {{ curto ? 'Tentar' : 'Tentar agora' }}
        </button>
      }
      @if (desfaz(); as d) {
        @if (!somenteLeitura()) {
          <button pButton type="button" class="alvo desfazer" severity="secondary" [outlined]="true"
            [attr.aria-label]="'Desfazer ' + d.longo" (click)="desfazer()">
            <i class="pi pi-undo" aria-hidden="true"></i>
            <span class="o-que">{{ curto ? d.curto : 'Desfazer ' + d.longo }}</span>
          </button>
          @if (d.porque) {
            <span class="w-full text-sm text-color-secondary">{{ d.porque }}</span>
          }
        }
      }
    </ng-template>
  `,
  styles: [`
    .sessao { display: flex; flex-direction: column; gap: 1rem; padding: 0.5rem 0; min-width: 0; }

    .cartao {
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
      min-width: 0;
      padding: 0.75rem;
      background: var(--app-surface-card);
      border: 1px solid var(--p-content-border-color);
      border-radius: var(--p-content-border-radius);
    }

    .titulo { margin: 0; font-size: 1.125rem; font-weight: 600; }
    /* Fora do fluxo: nada muda de lugar quando o sinal some */
    .nome-recurso { position: relative; }
    .atualizando {
      position: absolute;
      top: 100%;
      left: 0;
      white-space: nowrap;
      font-size: 0.75rem;
      line-height: 1;
      color: var(--app-text-secondary);
    }
    .grande { font-size: 2rem; line-height: 1.2; margin-left: auto; white-space: nowrap; }

    .alvo { min-height: 44px; min-width: 44px; justify-content: center; touch-action: manipulation; }

    .passos { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 0.5rem; }
    .passos.tres { grid-template-columns: repeat(3, minmax(0, 1fr)); }
    .passo { font-size: 1.25rem; font-weight: 700; }
    .mais-um { margin-left: 0.25rem; }

    :host ::ng-deep .barra-vida .p-progressbar-value { background: var(--app-vida); }
    :host ::ng-deep .barra-essencia .p-progressbar-value { background: var(--app-essencia); }
    :host ::ng-deep .barra-vida, :host ::ng-deep .barra-essencia { height: 0.75rem; }
    ::ng-deep input.campo { font-size: 16px; min-height: 44px; }

    .aviso { margin: 0; color: var(--app-text-secondary); }
    .perdidos { margin: 0; font-weight: 600; color: var(--app-perda); }

    .lista { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 0.25rem; }

    .abre {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      min-height: 44px;
      border: 0;
      background: transparent;
      color: inherit;
      font: inherit;
      text-align: left;
      cursor: pointer;
      touch-action: manipulation;
    }

    .abre { align-self: flex-start; padding: 0; }

    .para-rolar { margin: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(92px, 1fr)); gap: 0.5rem; text-align: center; }
    .para-rolar dd { margin: 0; font-size: 1.5rem; font-weight: 700; }
    .para-rolar dt { font-size: 0.875rem; overflow-wrap: anywhere; }
    .para-rolar .negativo { color: var(--app-perda); }
    .para-rolar .tocavel { min-width: 44px; min-height: 44px; padding: 0; border: 0; background: none; color: inherit; font: inherit; text-decoration: underline dotted; text-underline-offset: 4px; cursor: pointer; }
    .impetos { margin: 0; display: flex; flex-direction: column; gap: 0.25rem; }
    .impetos div { display: flex; justify-content: space-between; gap: 0.5rem; }
    .impetos dd { margin: 0; font-weight: 700; }
    .consumivel { display: flex; align-items: center; gap: 0.5rem; }
    .consumivel .nome { flex: 1 1 auto; min-width: 0; overflow-wrap: anywhere; }
    .consumivel .quantos { font-size: 1.5rem; min-width: 3ch; text-align: right; }
    .subtitulo { margin: 0.5rem 0 0; font-size: 1rem; font-weight: 600; }
    .aptidao { display: flex; align-items: center; gap: 0.5rem; min-height: 56px; }
    .aptidao .nome { flex: 1 1 auto; min-width: 0; overflow-wrap: anywhere; }
    .aptidao app-numero-de-teste { flex: none; width: 92px; }
    .habilidade {
      display: flex;
      align-items: flex-start;
      gap: 0.5rem;
      padding: 0.25rem 0;
      border-bottom: 1px solid var(--p-content-border-color);
    }
    .habilidade:last-child { border-bottom: 0; }
    .habilidade .nome { flex: 1 1 auto; min-width: 0; overflow-wrap: anywhere; }
    .habilidade .efeito { display: block; font-size: 1.25rem; font-weight: 700; }
    .habilidade .custo, .habilidade [id^='falta-'] { display: block; font-size: 0.875rem; }
    .habilidade .custo i { color: var(--app-essencia); }
    .dano { font-size: 1.25rem; font-weight: 700; text-align: left; max-width: 100%; }
    .dados dd { min-width: 0; }
    .duracao { min-height: 44px; cursor: pointer; }
    .descricao-condicao { white-space: pre-line; }
    .habilidade .descricao { margin: 0.25rem 0 0; white-space: pre-line; color: var(--app-text-secondary); }
    .condicao {
      display: flex;
      align-items: flex-start;
      gap: 0.5rem;
      padding: 0.25rem 0;
      border-bottom: 1px solid var(--p-content-border-color);
    }
    .condicao:last-child { border-bottom: 0; }
    .condicao .nome { flex: 1 1 auto; min-width: 0; overflow-wrap: anywhere; }
    /* O contorno mantém o quadrado visível em qualquer cor e tema */
    .cortado { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
    .curta { display: flex; flex-direction: column; border-bottom: 1px solid var(--p-content-border-color); }
    .curta:last-child { border-bottom: 0; }
    .abre-condicao {
      display: flex; align-items: center; gap: 0.5rem; width: 100%; min-height: 44px; padding: 0;
      border: 0; background: transparent; color: inherit; font: inherit; text-align: left; cursor: pointer;
    }
    .abre-condicao.parada { cursor: default; }
    .abre-condicao .nome { flex: 1 1 auto; min-width: 0; overflow-wrap: anywhere; }
    .curta .efeitos { font-size: 0.875rem; }
    .quadrado { width: 12px; height: 12px; flex: none; border: 1px solid var(--p-text-color); }
    .efeitos { display: flex; flex-wrap: wrap; column-gap: 0.75rem; font-weight: 600; font-size: 1.125rem; }
    .perda { color: var(--app-perda); }
    .ganho { color: var(--app-sucesso); }
    .dados { margin: 0; display: flex; flex-direction: column; gap: 0.5rem; }
    .dados div { display: flex; align-items: center; justify-content: space-between; gap: 0.5rem; }
    .dados dt { min-width: 0; overflow-wrap: anywhere; }
    .dados dd { margin: 0; font-size: 1.5rem; font-weight: 700; text-align: right; }

    .linha { display: flex; align-items: center; flex-wrap: wrap; gap: 0.25rem 0.5rem; width: 100%; min-height: 44px; }
    .linha .desfazer { margin-left: auto; min-width: 0; max-width: 60%; }
    .desfazer .o-que { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .linha .resumo { white-space: nowrap; font-weight: 700; }
    .linha .mensagem { flex: 1 1 0; min-width: 6rem; font-size: 0.875rem; color: var(--app-text-secondary); }

    .linha-fixa { position: sticky; bottom: 0; }
    .linha-fixa:has(button, span:not(:empty)) { background: var(--app-bg-solid); }

    /* Fora do fluxo: o que já está no cartão não empurra a mensagem para a direita */
    .linha .resumo.vazio, .no-cartao { position: absolute; visibility: hidden; }

    /* O contorno do Aura some nos temas de primária clara; a cor do texto já é legível em todos */
    :host ::ng-deep app-barra-acoes .secundaria { border-color: currentColor; }

    .linha .mensagem.inteira { flex-basis: 100%; }

    .so-leitor {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
    }

    /* Celular deitado: aperta o cartão para − e + de Vida ficarem acima da barra */
    @media (pointer: coarse) and (max-height: 500px) {
      .sessao { padding-top: 0; }
      .cartao { gap: 0.25rem; padding-top: 0.25rem; }
      .grande { font-size: 1.5rem; }
      :host ::ng-deep .barra-vida, :host ::ng-deep .barra-essencia { height: 0.5rem; }
    }
    /* Deitado, Vida passa à frente das Condições: − e + aparecem sem rolar */
    @media (orientation: landscape) and (max-height: 480px) {
      [aria-labelledby='sessao-vida'] { order: -1; }
    }
  `],
})
export class FichaSessaoTabComponent {
  protected readonly menos = menos;
  protected readonly pelosItens = pelosItens;
  protected readonly soDoItem = soDoItem;
  private readonly configuracao = inject(FichaBusinessService);
  private readonly injector = inject(Injector);
  /** A configuração abre no jogo do topo, que pode não ser o da ficha */
  protected irParaOJogoDaFicha(): void {
    const jogo = this.jogoId();
    if (jogo) this.configuracao.irParaConfiguracaoDoJogo(jogo);
  }

  private readonly filas = inject(FilaSessaoService);
  private readonly fichasApi = inject(FichasApiService);
  private readonly fichaBusiness = inject(FichaBusinessService);
  private readonly configStore = inject(ConfigStore);
  private readonly toast = inject(ToastService);
  private readonly confirmacao = inject(ConfirmationService);
  private readonly tela = inject(TelaCelular);

  fichaId = input.required<number>();
  jogoId = input<number>();
  resumo = input.required<FichaResumo>();
  isMestre = input<boolean>(false);
  /** Parcela que leva à configuração: só a ficha sabe de que jogo é */
  comLigacao = input(false);
  /** A própria ficha é de um companheiro: não tem os dela */
  companheiro = input(false);
  /** A aba está aberta: só então lê o servidor e monta a barra */
  ativa = input<boolean>(true);
  /** Vida, essência ou membros mudaram no servidor */
  estadoAlterado = output<void>();

  protected readonly fila = signal<FilaFicha | null>(null);
  protected readonly celular = this.tela.celular;
  protected readonly deitado = this.tela.deitado;

  protected readonly estado = computed(() => this.fila()?.estado() ?? null);
  protected readonly situacao = computed(() => this.fila()?.situacao() ?? 'parada');
  /** Sem saber se pode, só os números */
  protected readonly somenteLeitura = computed(() => {
    const ficha = this.fila()?.ficha();
    return !ficha || ficha.somenteLeitura || this.estado()?.podeEditar !== true;
  });
  /** Há um envio recusado: nada muda até a pessoa escolher */
  protected readonly parado = computed(() => this.situacao() === 'recusada');
  protected readonly naoSalvas = computed(() => (this.fila()?.naoSalvas() ?? []).map(descreverAcao).join(', '));
  protected readonly recusas = computed(() => (this.fila()?.recusas() ?? []).map((r: Recusa) =>
    r.parcial ? r.motivo : `Não entrou: ${descreverAcao(r.acao)}. ${r.motivo}`));
  /** Desde quando se espera a leitura: abertura da aba ou volta ao app */
  private readonly desde = signal(Date.now());
  /** Os números são os últimos vistos e o servidor ainda não respondeu. Sem rede ou com envio recusado pelo servidor, vale o outro aviso. */
  protected readonly atualizando = computed(() => {
    const fila = this.fila();
    return !!fila?.estado() && !['sem-conexao', 'falhou'].includes(fila.situacao()) && !fila.leituraFalhou()
      && (fila.lidoEm() ?? 0) < this.desde();
  });
  /** O servidor manda nulo com a essência desligada */
  protected readonly temEssencia = computed(() => this.estado()?.essenciaTotal != null);
  protected readonly usaMembros = computed(() => this.fila()?.regras().usaDanoPorMembro ?? true);
  protected readonly afetaVida = computed(() => this.fila()?.regras().danoMembroAfetaVidaTotal ?? true);

  protected readonly vidaPercent = computed(() => percentual(this.estado()?.vidaAtual ?? 0, this.estado()?.vidaTotal ?? 0));
  protected readonly essenciaPercent = computed(() =>
    percentual(this.estado()?.essenciaAtual ?? 0, this.estado()?.essenciaTotal ?? 0));

  protected readonly perdidos = computed(() =>
    this.usaMembros()
      ? (this.estado()?.membros ?? []).filter((m) => m.perdido).map((m) => m.nome).join(', ')
      : '');

  private readonly partes = inject(PartesJogoService);
  /** Desligada no jogo da ficha, o bloco nem existe e a lista não é pedida */
  protected companheirosLigados = computed(() => this.partes.ligada('COMPANHEIROS', this.jogoId()));
  /** O estado guardado no aparelho pode ser de antes de o Mestre desligar a parte */
  protected readonly habilidades = computed(() => {
    const jogoId = this.fila()?.ficha()?.jogoId;
    return jogoId && this.partes.ligada('HABILIDADES', jogoId) ? (this.estado()?.habilidades ?? []) : [];
  });
  protected readonly habilidadeAberta = signal<number | null>(null);

  /** Como nas habilidades: o guardado pode ser de antes de a parte ser desligada */
  private readonly condicoesLigadas = computed(() => {
    const jogoId = this.fila()?.ficha()?.jogoId;
    return !!jogoId && this.partes.ligada('CONDICOES', jogoId);
  });
  protected readonly condicoes = computed(() =>
    (this.condicoesLigadas() ? (this.estado()?.condicoes ?? []) : []).map((c: FichaCondicao) => {
      // A que só vem de item dura enquanto ele estiver equipado: não há prazo a dizer
      const quando = soDoItem(c.id) ? '' : ateQuando(c.duracaoTipo, c.rodadasRestantes);
      const doItem = pelosItens(c.pelosItens);
      return {
        ...c,
        origem: doItem && (soDoItem(c.id) ? `${doItem}. Sai ao desequipar.` : doItem),
        titulo: c.acumulos > 1 ? `${c.nome} ×${c.acumulos}` : c.nome,
        quando: quando.charAt(0).toUpperCase() + quando.slice(1),
        efeitos: c.efeitos.map((e) => ({ valor: e.valor, texto: `${e.alvoNome} ${sinal(e.valor)}` })),
      };
    }));
  protected readonly aplicaveis = computed(() => (this.condicoesLigadas() ? (this.estado()?.aplicaveis ?? []) : []));
  protected readonly podeAdicionar = computed(() => !this.somenteLeitura() && this.aplicaveis().length > 0);
  /** Condições que tiram de Vida ou de um atributo, que entra na conta dela */
  protected readonly causaDaVidaZerada = computed(() => {
    const atributos = new Set(this.configStore.atributos().map((a) => a.nome));
    return (this.condicoesLigadas() ? (this.estado()?.condicoes ?? []) : [])
      .filter((c) => c.efeitos.some((e) => e.valor < 0 && (e.alvoNome === 'Vida' || atributos.has(e.alvoNome))))
      .map((c) => c.nome)
      .join(', ');
  });
  protected focoNasCondicoes = false;
  private condicoesVistas: number[] = [];

  protected aoSairDasCondicoes(evento: FocusEvent): void {
    const para = evento.relatedTarget as Node | null;
    if (para && !(evento.currentTarget as Node).contains(para)) this.focoNasCondicoes = false;
  }

  /** O botão que tinha o foco saiu com a condição: vai para o título, ou para o da Vida */
  private devolverFocoDasCondicoes(): void {
    const ativo = document.activeElement;
    if (ativo && ativo !== document.body) return;
    const titulo = this.elemento.nativeElement.querySelector<HTMLElement>('#sessao-condicoes')
      ?? this.elemento.nativeElement.querySelector<HTMLElement>('#sessao-vida');
    titulo?.focus({ preventScroll: true });
  }

  protected readonly descricoesAbertas = signal<ReadonlySet<number>>(new Set());
  protected alternarDescricao(id: number): void {
    this.descricoesAbertas.update((abertas) => {
      const novas = new Set(abertas);
      if (!novas.delete(id)) novas.add(id);
      return novas;
    });
  }

  protected readonly escolhendoCondicao = signal(false);
  protected readonly enviandoCondicao = signal(false);
  protected readonly erroCondicao = signal('');

  protected readonly verTodos = signal(false);
  /**
   * Item sem catálogo não é consumível daqui; o que ainda não foi conferido espera.
   * Sem nenhuma classificação da ficha, mostra todos.
   */
  private readonly semCatalogo = inject(ItensSemCatalogo);
  protected readonly itens = computed(() => {
    const conhecidos = this.semCatalogo.da(this.fichaId());
    const itens = this.estado()?.itens ?? [];
    return Object.keys(conhecidos).length ? itens.filter((i) => conhecidos[i.id] === false) : itens;
  });
  /** Fechado, os quatro primeiros que ainda têm */
  protected readonly consumiveis = computed(() => {
    const itens = this.itens();
    return this.verTodos() ? itens : itens.filter((i) => i.quantidade > 0).slice(0, 4);
  });

  protected readonly desfaz = computed(() => {
    const efeito = this.fila()?.proximoDesfazer();
    const estado = this.estado();
    if (!efeito || !estado || this.parado()) return null;
    // Sem dano por membro, o desfazer só devolve o que a tela mostra
    const visivel = {
      ...efeito,
      vida: oQueVolta(efeito.vida, efeito.vidaGuardada),
      membro: this.usaMembros() ? efeito.membro : 0,
      membroGuardado: this.usaMembros() ? efeito.membroGuardado : 0,
      essencia: this.temEssencia() ? oQueVolta(efeito.essencia, efeito.essenciaGuardada) : 0,
    };
    if (!(visivel.vida || visivel.essencia || visivel.membro || visivel.item || visivel.curarTudo)) return null;
    // Só sobre o que se acabou de fazer: some na ação seguinte e não volta ao recarregar
    const porque = !this.acabouDeAgir() ? '' : porqueDaPenalidade(estado.vidaAtual, estado.vidaTotal, efeito.vida, efeito.vidaGuardada)
      || (this.temEssencia()
        ? porqueDaPenalidade(estado.essenciaAtual!, estado.essenciaTotal!, efeito.essencia, efeito.essenciaGuardada)
        : '');
    return { ...descrever(visivel), porque };
  });

  protected readonly valoresAjuda = computed(() => ({
    atributoVida: this.configStore.atributos().find((a) => a.id === this.configStore.atributoVidaId())?.nome,
  }));

  // ---- aviso de membro perdido, diálogo, gaveta e combate ----
  protected readonly aviso = signal('');
  protected readonly dialogo = signal<Dialogo | null>(null);
  protected readonly valor = signal<number | null>(null);
  protected readonly onde = signal(0);
  protected readonly membroAberto = signal<number | null>(null);
  protected readonly impetosAbertos = signal(false);
  protected readonly atributos = signal<FichaAtributoResponse[]>([]);
  protected readonly erroAtributos = signal(false);

  protected readonly membroNaGaveta = computed(() =>
    this.usaMembros()
      ? (this.estado()?.membros.find((m) => m.membroCorpoConfigId === this.membroAberto()) ?? null)
      : null);

  /** O que passa do membro continua na vida: só com o dano no membro tirando dela */
  private readonly continua = computed(() =>
    !!this.fila()?.regras().danoExcedenteContinua && this.afetaVida());
  private readonly membroDoDialogo = computed(() => {
    const dialogo = this.dialogo();
    if (dialogo?.recurso !== 'vida' || dialogo.modo === 'somar' || !this.usaMembros()) return null;
    return this.estado()?.membros.find((m) => m.membroCorpoConfigId === this.onde()) ?? null;
  });
  protected readonly bloqueioNoDialogo = computed(() => bloqueioDoGolpe(this.membroDoDialogo(), this.continua()));
  protected readonly previaNoDialogo = computed(() => {
    const valor = this.valor();
    return valor ? previaDoGolpe(this.membroDoDialogo(), valor, this.continua()) : null;
  });
  protected readonly bloqueioNaGaveta = computed(() => bloqueioDoGolpe(this.membroNaGaveta(), this.continua()));

  protected readonly tituloDialogo = computed(() => (this.dialogo()?.recurso === 'essencia' ? 'Essência' : 'Vida'));

  protected readonly bonus = computed(() =>
    Object.entries(this.resumo().bonusTotais ?? {})
      .map(([nome, valor]) => ({ nome, valor, texto: valor ? comSinal(valor) : '0' })));

  protected readonly origensDosBonus = computed(
    () => new Map((this.resumo().origens?.bonus ?? []).map((b) => [b.nome, b])));
  protected readonly bonusAberto = signal<string | null>(null);
  protected readonly bonusNaGaveta = computed(() => {
    // O total é o que está no botão, nunca outro
    const tocado = this.bonus().find((b) => b.nome === this.bonusAberto());
    if (!tocado) return null;
    const bonus = this.origensDosBonus().get(tocado.nome);
    if (bonus) {
      const conta = contaDoNumero({ ...bonus, total: tocado.valor }, () =>
        regraDoBonus(this.injector.get(RegrasJogoService), this.fila()?.ficha()?.jogoId, bonus.configId, this.resumo()));
      return { ...conta, numero: numeroDoBonus(bonus) };
    }
    // Sem origem no servidor só há o que mostrar com o dado
    return this.faces() ? { nome: tocado.nome, total: tocado.valor, parcelas: null } : null;
  });
  protected readonly daFicha = computed(() => {
    const jogoId = this.jogoId();
    return dadoDaFicha(this.resumo(), !!jogoId && this.partes.ligada('PROSPECCAO', jogoId));
  });
  // ---- aptidões à mão ----
  private readonly ultimasUsadas = inject(UltimasAptidoesService);
  protected readonly jogoDaFicha = computed(() => this.fila()?.ficha()?.jogoId ?? null);
  /** O jogo é o da ficha: antes de ela chegar não há dado, nem o do jogo do topo */
  protected readonly faces = computed(() => {
    const jogoId = this.jogoDaFicha();
    return jogoId ? this.partes.dadoDosTestes(jogoId) : null;
  });
  protected readonly aptidoes = computed<OrigensDeUmNumero[]>(() => {
    const jogoId = this.jogoDaFicha();
    return jogoId && this.partes.ligada('APTIDOES', jogoId) ? (this.resumo().origens?.aptidoes ?? []) : [];
  });
  private readonly porTotal = computed(() =>
    [...this.aptidoes()].sort((a, b) => b.total - a.total).map((a) => a.configId!));

  /** No celular duas, para a Essência não descer tanto */
  private readonly lugaresDeAptidao = computed(() => (this.celular() ? 2 : 4));

  /** As linhas só mudam depois que a gaveta fecha */
  private readonly usos = signal(0);
  protected readonly ultimas = computed(() => {
    this.usos();
    const porId = new Map(this.aptidoes().map((a) => [a.configId, a]));
    return this.ultimasUsadas
      .ids(this.fichaId(), this.porTotal(), this.lugaresDeAptidao(), this.favoritas() ?? [])
      .map((id) => porId.get(id)!);
  });

  // ---- favoritas ----
  /** Toques que o estado lido ainda não mostra */
  private readonly marcas = signal<ReadonlyMap<number, boolean>>(new Map());
  private readonly marcando = new Set<number>();
  /** Nulo com servidor antigo */
  private readonly favoritas = computed(() => {
    const lidas = this.estado()?.aptidoesFavoritas;
    if (!lidas) return null;
    const marcas = this.marcas();
    const novas = [...marcas].filter(([id, favorita]) => favorita && !lidas.includes(id)).map(([id]) => id);
    return [...lidas.filter((id) => marcas.get(id) !== false), ...novas];
  });
  /** Sem internet ou só leitura, sem estrela */
  protected readonly estrelas = computed(() =>
    this.somenteLeitura() || this.situacao() === 'sem-conexao' || this.fila()?.leituraFalhou() ? null : this.favoritas());

  private marcar(id: number, favorita: boolean | null): void {
    this.marcas.update((antes) => {
      const marcas = new Map(antes);
      if (favorita === null) marcas.delete(id);
      else marcas.set(id, favorita);
      return marcas;
    });
  }

  protected favoritar({ id, favorita }: { id: number; favorita: boolean }): void {
    const fila = this.fila();
    if (!fila || this.marcando.has(id)) return;
    this.marcando.add(id);
    this.marcar(id, favorita);
    this.fichasApi.favoritarAptidao(this.fichaId(), id, favorita).subscribe({
      next: () => {
        this.marcando.delete(id);
        if (this.fila() === fila) fila.lerDeNovo();
      },
      error: (e: { error?: { message?: string } }) => {
        this.marcando.delete(id);
        if (this.fila() === fila) this.marcar(id, null);
        this.toast.error(e.error?.message ?? 'Não deu para guardar a favorita. Confira a conexão.');
      },
    });
  }

  // ---- o dado do texto ----
  private readonly rolagens = inject(RolagensService);
  private readonly router = inject(Router);
  private readonly podeRolar = computed(() => {
    const jogoId = this.jogoDaFicha();
    return !!jogoId && this.partes.ligada('ROLAR_DADOS', jogoId);
  });

  protected maoDo(texto: string | null): Mao | null {
    return this.podeRolar() ? lerDado(texto) : null;
  }

  protected rotuloDoDado(mao: Mao, nome: string): string {
    return `Rolar ${textoDoDado(mao)}, dano de ${nome}`;
  }

  protected montarDado(mao: Mao): void {
    this.rolagens.mao.set(mao);
    this.rolagens.ultima.set(null);
    void this.router.navigate(['/dados']);
  }

  protected readonly testesAbertos = signal(false);
  protected readonly aptidaoAberta = signal<number | null>(null);
  protected readonly contaNaGaveta = computed(() => {
    if (this.aptidaoAberta() === null) return this.bonusNaGaveta();
    const aptidao = this.aptidoes().find((a) => a.configId === this.aptidaoAberta());
    return aptidao ? contaDoNumero(aptidao) : null;
  });

  protected usarAptidao(id: number): void {
    this.ultimasUsadas.usar(this.fichaId(), id, this.porTotal(), this.lugaresDeAptidao());
  }

  protected abrirAptidao(id: number): void {
    this.usarAptidao(id);
    this.aptidaoAberta.set(id);
  }

  protected fecharConta(): void {
    this.bonusAberto.set(null);
    this.aptidaoAberta.set(null);
    this.usos.update((n) => n + 1);
  }

  protected fecharTestes(): void {
    this.testesAbertos.set(false);
    this.usos.update((n) => n + 1);
  }

  /** Só a conta que fecha com o total que está na tela */
  protected readonly contaDaVida = computed(() => {
    const vida = this.resumo().origens?.vida;
    return vida?.origens.length && vida.total === this.estado()?.vidaTotal ? contaDoNumero(vida) : null;
  });

  /** "0 / 0" num membro diz o motivo ali mesmo: a parte da vida arredonda para baixo */
  protected readonly motivoDosMembrosZerados = computed(() => {
    const estado = this.estado();
    const zerados = (estado?.membros ?? []).filter((m) => m.vida <= 0);
    if (!zerados.length) return '';
    if (estado!.vidaTotal <= 0) return 'Os membros estão em 0 / 0 porque a vida máxima está em 0.';
    return `${juntar(zerados.map((m) => m.nome))}: cada membro aguenta uma parte da vida máxima (${estado!.vidaTotal}), arredondada para baixo. Aqui a parte dá menos de 1.`;
  });

  protected readonly textoEstado = computed(() => this.comUsado(this.texto(false)));
  protected readonly textoCurto = computed(() => this.comUsado(this.texto(true)));

  /** O item usado toma o lugar do "Salvo"; um problema de envio continua dito ao lado */
  private comUsado(estado: string): string {
    const usado = this.usado();
    if (!usado) return estado;
    return ['sem-conexao', 'falhou', 'recusada'].includes(this.situacao()) ? `${usado} ${estado}` : usado;
  }

  // ---- barra do celular ----
  protected readonly aplicarDano = computed<AcaoBarra>(() => ({
    id: 'dano', rotulo: 'Aplicar dano', icone: 'pi pi-bolt', desabilitada: this.motivoParado(),
    executar: () => this.abrirDialogo('vida', 'tirar'),
  }));
  protected readonly curar = computed<AcaoBarra>(() => ({
    id: 'curar', rotulo: 'Curar', icone: 'pi pi-heart', desabilitada: this.motivoParado(),
    executar: () => this.abrirDialogo('vida', 'somar'),
  }));
  private readonly motivoParado = computed(() => (this.parado() ? 'Resolva o aviso acima' : undefined));
  /** Só o `false` do servidor tira o botão do jogador */
  protected readonly curaTudo = computed(() => this.isMestre() || this.estado()?.podeCurarTudo !== false);
  protected readonly motivoRestaurar = computed(() => {
    if (this.parado()) return 'Resolva o aviso acima';
    if (this.situacao() === 'sem-conexao') return 'Sem conexão';
    if (this.situacao() === 'salvando' || this.fila()?.restaurando()) return 'Aguarde o salvamento';
    return undefined;
  });
  protected readonly mais = computed<AcaoBarra[]>(() => {
    const condicao: AcaoBarra[] = this.podeAdicionar()
      ? [{ id: 'condicao', rotulo: 'Adicionar condição', icone: 'pi pi-exclamation-circle', executar: () => this.abrirCondicoes() }]
      : [];
    const acoes: AcaoBarra[] = !this.temEssencia() ? [] : [
      { id: 'gastar', rotulo: 'Gastar essência', icone: 'pi pi-minus', desabilitada: this.motivoParado(),
        executar: () => this.abrirDialogo('essencia', 'tirar') },
      { id: 'recuperar', rotulo: 'Recuperar essência', icone: 'pi pi-plus', desabilitada: this.motivoParado(),
        executar: () => this.abrirDialogo('essencia', 'somar') },
    ];
    if (this.isMestre()) {
      acoes.push({
        id: 'restaurar', rotulo: 'Restaurar tudo', icone: 'pi pi-refresh',
        desabilitada: this.motivoRestaurar(), executar: () => this.pedirRestauracao(),
      });
    }
    if (this.curaTudo()) {
      acoes.push({ id: 'curar-tudo', rotulo: 'Curar tudo', icone: 'pi pi-heart-fill', desabilitada: this.motivoParado(),
        executar: () => this.pedirCurarTudo() });
    }
    acoes.push(
      { id: 'zerar', rotulo: 'Zerar a vida', icone: 'pi pi-times-circle', desabilitada: this.motivoParado(),
        executar: () => this.pedirZerarVida() },
      ...condicao,
    );
    return acoes;
  });

  // ---- o que a linha de baixo repete ----
  private readonly elemento = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly cartaoDaVida = signal<Element | undefined>(undefined);
  private readonly cartaoDaEssencia = signal<Element | undefined>(undefined);
  @ViewChild('cartaoVida') set aoDesenharVida(ref: ElementRef<Element> | undefined) {
    this.cartaoDaVida.set(ref?.nativeElement);
  }
  @ViewChild('cartaoEssencia') set aoDesenharEssencia(ref: ElementRef<Element> | undefined) {
    this.cartaoDaEssencia.set(ref?.nativeElement);
  }
  private readonly redimensoes = signal(0);
  protected readonly vidaAVista = signal(false);
  protected readonly essenciaAVista = signal(false);

  /** Sem o observador, a linha mostra sempre os dois */
  private observarCartoes(aoSair: (limpar: () => void) => void): void {
    // A barra nasce e morre com a só leitura, e a altura coberta muda junto
    this.somenteLeitura();
    this.redimensoes();
    // O número, e não o cartão: com só os botões na tela ele não estaria em lugar nenhum
    const vida = this.cartaoDaVida()?.querySelector('.grande');
    const essencia = this.cartaoDaEssencia()?.querySelector('.grande');
    if (typeof IntersectionObserver !== 'function' || !this.celular() || !this.ativa() || !vida) return;
    // O que o rodapé cobre não conta como à vista
    const barra = this.elemento.nativeElement.querySelector('app-barra-acoes .barra, app-barra-acoes > div');
    const coberto = barra ? Math.max(0, Math.round(window.innerHeight - barra.getBoundingClientRect().top)) : 0;
    const observador = new IntersectionObserver((entradas) => {
      for (const entrada of entradas) {
        // Cortado pela metade não se lê: só conta inteiro
        (entrada.target === vida ? this.vidaAVista : this.essenciaAVista).set(entrada.intersectionRatio >= 0.99);
      }
    }, { rootMargin: `0px 0px -${coberto}px 0px`, threshold: 0.99 });
    observador.observe(vida);
    if (essencia) observador.observe(essencia);
    const refazer = () => this.redimensoes.update((n) => n + 1);
    window.addEventListener('resize', refazer);
    aoSair(() => {
      observador.disconnect();
      window.removeEventListener('resize', refazer);
    });
  }

  private versaoVista = 0;
  private fichaLida = false;

  private readonly tempo = inject(TempoRealService);

  constructor() {
    this.ouvirCanal();
    // Retirada aqui ou por outra pessoa: o foco não fica no corpo da página
    effect(() => {
      const ids = this.condicoes().map((c) => c.id);
      const saiu = this.condicoesVistas.some((id) => !ids.includes(id));
      this.condicoesVistas = ids;
      if (saiu && this.focoNasCondicoes) setTimeout(() => this.devolverFocoDasCondicoes());
    });
    afterRenderEffect((aoSair) => this.observarCartoes(aoSair));

    effect(() => {
      const id = this.fichaId();
      untracked(() => this.abrir(id));
    });

    // O que o estado já mostra deixa de ser marca local, e o outro aparelho volta a valer
    effect(() => {
      const lidas = this.estado()?.aptidoesFavoritas;
      if (!lidas) return;
      untracked(() => {
        for (const [id, favorita] of this.marcas()) if (lidas.includes(id) === favorita) this.marcar(id, null);
      });
    });

    // Cada leitura do estado com item novo confere a mochila; falhando, a próxima tenta de novo
    effect(() => {
      const ids = this.estado()?.itens?.map((i) => i.id) ?? [];
      untracked(() => this.semCatalogo.conferir(this.fichaId(), ids));
    });

    // Lê ao abrir, a cada 30 s com a tela visível e ao voltar para o app
    effect((aoSair) => {
      if (!this.fila() || !this.ativa()) return;
      const reabrir = () => {
        this.desde.set(Date.now());
        this.ciclo();
      };
      untracked(reabrir);
      const lerSeVisivel = () => {
        if (document.visibilityState !== 'hidden') this.ciclo();
      };
      const aoVoltar = () => {
        if (document.visibilityState !== 'hidden') reabrir();
      };
      // Com o canal ligado quem manda ler é o evento; o relógio é a reserva
      const relogio = setInterval(() => {
        if (!this.tempo.conectado()) lerSeVisivel();
      }, CICLO_MS);
      document.addEventListener('visibilitychange', aoVoltar);
      window.addEventListener('online', lerSeVisivel);
      aoSair(() => {
        clearInterval(relogio);
        document.removeEventListener('visibilitychange', aoVoltar);
        window.removeEventListener('online', lerSeVisivel);
      });
    });

    effect(() => {
      const versao = this.fila()?.versao() ?? 0;
      if (versao > this.versaoVista) untracked(() => this.estadoAlterado.emit());
      this.versaoVista = versao;
    });

    effect(() => {
      const fila = this.fila();
      const mudanca = fila?.mudancaExterna();
      if (!fila || !mudanca) return;
      untracked(() => {
        const quem = this.isMestre() ? 'A vida mudou' : 'Sua vida mudou';
        this.toast.info(`${quem}: ${mudanca.de} → ${mudanca.para}.`, undefined, undefined, 'rodape');
        fila.mudancaExterna.set(null);
      });
    });

    effect(() => {
      if (!this.temEssencia() && this.dialogo()?.recurso === 'essencia') untracked(() => this.dialogo.set(null));
    });

    // Regra desligada com a gaveta aberta: fecha de vez
    effect(() => {
      if (!this.usaMembros()) untracked(() => this.membroAberto.set(null));
    });

    // Parte desligada com a gaveta aberta: ela não fica ali, vazia
    effect(() => {
      if (!this.condicoesLigadas()) untracked(() => this.escolhendoCondicao.set(false));
    });
    // Deixou de poder mudar (ficha morta, envio recusado): fecha o que estava aberto
    effect(() => {
      if (this.somenteLeitura() || this.parado()) {
        untracked(() => {
          this.dialogo.set(null);
          this.membroAberto.set(null);
        });
      }
    });
  }

  private abrir(fichaId: number): void {
    const fila = this.filas.abrir(fichaId);
    this.versaoVista = fila.versao();
    this.fila.set(fila);
    this.dialogo.set(null);
    this.membroAberto.set(null);
    this.impetosAbertos.set(false);
    this.verTodos.set(false);
    this.descricoesAbertas.set(new Set());
    this.novaAcao(false);
    this.focoNasCondicoes = false;
    this.testesAbertos.set(false);
    this.aptidaoAberta.set(null);
    this.habilidadeAberta.set(null);
    this.escolhendoCondicao.set(false);
    this.enviandoCondicao.set(false);
    this.erroCondicao.set('');
    this.condicaoAberta.set(null);
    this.marcas.set(new Map());
    this.marcando.clear();
    this.atributos.set([]);
    this.aviso.set('');

    this.fichaLida = false;
  }

  /** Repetida a cada ciclo até responder uma vez: traz o jogo das regras */
  private lerFicha(fila: FilaFicha): void {
    // Com o jogo já conhecido, as regras não esperam a ficha
    const jogoId = untracked(() => this.jogoId());
    if (jogoId) fila.lerRegras(jogoId);
    fila.lerFicha().subscribe({
      next: (ficha) => {
        // Resposta atrasada da ficha anterior não marca a atual como lida
        if (this.fila() === fila) this.fichaLida = true;
        this.definirDados(fila, ficha, ficha.jogoId !== jogoId);
      },
      error: () => {
        // Sem rede vale o que ficou guardado
      },
    });
  }

  protected comoNumero(valor: unknown): number | null {
    return Number(valor) || null;
  }

  /**
   * Aqui só o estado de combate, na hora. A ficha é relida uma vez pela casca, que a entrega
   * em `atualizarFicha`. Regra mudada também o muda: essência desligada vem nula.
   */
  private ouvirCanal(): void {
    const regrasDaFicha = this.tempo.versoesDasRegras().pipe(
      filter((e) => e !== 'tudo' && e.jogoId === this.fila()?.ficha()?.jogoId),
      map(() => 'estado' as const),
    );
    toObservable(this.fichaId)
      .pipe(switchMap((id) => merge(this.tempo.ficha(id), regrasDaFicha)), takeUntilDestroyed())
      .subscribe((parte) => {
        if (this.ativa() && parte !== 'prospeccao' && parte !== 'anotacoes' && parte !== 'imagens') {
          this.fila()?.ler();
        }
      });
  }

  atualizarFicha(ficha: Ficha): void {
    const fila = this.fila();
    if (!fila) return;
    this.fichaLida = true;
    this.definirDados(fila, ficha);
  }

  private definirDados(fila: FilaFicha, ficha: Ficha, lerRegras = true): void {
    fila.definirFicha({ jogoId: ficha.jogoId, somenteLeitura: !this.fichaBusiness.canEdit(ficha) });
    if (lerRegras) fila.lerRegras(ficha.jogoId);
  }

  protected ciclo(): void {
    const fila = this.fila();
    if (!fila) return;
    const ficha = fila.ficha();
    if (!this.fichaLida || !ficha) this.lerFicha(fila);
    else fila.lerRegras(ficha.jogoId);
    fila.ler();
  }

  private texto(curto: boolean): string {
    const fila = this.fila();
    if (!fila) return '';
    const n = fila.pendentes();
    const lido = fila.lidoEm();
    switch (fila.situacao()) {
      case 'sem-conexao':
        if (n) {
          return curto
            ? `Sem conexão · ${n} guardada${n > 1 ? 's' : ''}`
            : `Sem conexão. ${n} mudança${n > 1 ? 's guardadas' : ' guardada'} neste aparelho.`;
        }
        return lido ? `Sem conexão. Última leitura às ${hora(lido)}` : 'Sem conexão.';
      case 'falhou':
        return 'Não salvou.';
      case 'recusada':
        return 'Não salvou.';
    }
    if (fila.restaurando() || n) return 'Salvando…';
    if (fila.leituraFalhou() && lido) return `Última leitura às ${hora(lido)}`;
    const salvo = fila.salvoEm();
    if (!salvo) return '';
    return curto ? '✓ Salvo' : `✓ Salvo às ${hora(salvo)}`;
  }

  /** O topo da pilha é desta visita à tela, e não de antes nem de um desfazer */
  private readonly acabouDeAgir = signal(false);
  /** O que o último "Usar" de item fez */
  protected readonly usado = signal('');

  private novaAcao(agiu = true): void {
    this.aviso.set('');
    this.usado.set('');
    this.acabouDeAgir.set(agiu);
  }

  protected tocar(recurso: Recurso, delta: number): void {
    this.novaAcao();
    this.fila()?.aplicar({ [recurso]: delta });
  }

  protected usar(id: number): void {
    this.novaAcao();
    const item = this.itens().find((i) => i.id === id);
    this.fila()?.aplicar({ item: { id, quantidade: -1 } });
    if (item && !this.parado()) this.usado.set(`Usou 1 ${item.nome}. O efeito não é aplicado sozinho.`);
  }

  protected usarHabilidade(id: number): void {
    this.novaAcao();
    this.fila()?.aplicar({ habilidade: { id } });
  }

  protected alternarHabilidade(id: number): void {
    this.habilidadeAberta.update((aberta) => (aberta === id ? null : id));
  }

  protected abrirCondicoes(): void {
    this.erroCondicao.set('');
    this.condicaoAberta.set(null);
    this.escolhendoCondicao.set(true);
  }

  /** Fora da fila de vida: sem rede mostra o erro e não repete sozinho */
  protected aplicarCondicao(condicaoId: number, duracaoTipo?: DuracaoCondicao, rodadas?: number | null): void {
    this.novaAcao(false);
    this.mudarCondicao(this.fichasApi.aplicarCondicao(this.fichaId(),
      { condicaoId, ...(duracaoTipo && { duracaoTipo }), ...(rodadas && { rodadas }) }));
  }

  // ---- ver a condição antes de aplicar ----
  protected readonly quantoDura = QUANTO_DURA;
  protected readonly sinalDe = sinal;
  private readonly condicaoAberta = signal<number | null>(null);
  /** Saiu da lista, volta para a lista */
  protected readonly condicaoVista = computed(() =>
    this.aplicaveis().find((a) => a.condicaoId === this.condicaoAberta()) ?? null);
  protected readonly duracao = signal<DuracaoCondicao>('RODADAS');
  protected readonly rodadas = signal<number | null>(null);
  protected readonly faltamRodadas = computed(() => this.duracao() === 'RODADAS' && !((this.rodadas() ?? 0) >= 1));

  protected verCondicao(condicao: CondicaoAplicavel): void {
    // Servidor antigo não diz o que ela faz: aplica direto
    if (!condicao.duracaoTipo) return this.aplicarCondicao(condicao.condicaoId);
    this.erroCondicao.set('');
    this.duracao.set(condicao.duracaoTipo);
    this.rodadas.set(condicao.duracaoRodadas ?? null);
    this.condicaoAberta.set(condicao.condicaoId);
    this.focarNaGaveta('.voltar-as-condicoes');
  }

  protected voltarAsCondicoes(): void {
    const id = this.condicaoAberta();
    this.condicaoAberta.set(null);
    this.focarNaGaveta(`[data-condicao="${id}"]`);
  }

  /** A gaveta é anexada ao corpo da página, fora deste elemento */
  private focarNaGaveta(seletor: string): void {
    setTimeout(() => this.elemento.nativeElement.ownerDocument.querySelector<HTMLElement>(seletor)?.focus());
  }

  protected aplicarVista(condicao: CondicaoAplicavel): void {
    const tipo = this.duracao();
    const rodadas = tipo === 'RODADAS' ? this.rodadas() : null;
    const mudou = tipo !== condicao.duracaoTipo || (tipo === 'RODADAS' && rodadas !== condicao.duracaoRodadas);
    if (mudou) this.aplicarCondicao(condicao.condicaoId, tipo, rodadas);
    else this.aplicarCondicao(condicao.condicaoId);
  }

  protected retirarCondicao(id: number): void {
    this.novaAcao(false);
    this.mudarCondicao(this.fichasApi.retirarCondicao(this.fichaId(), id));
  }

  private mudarCondicao(pedidoDaCondicao: Observable<unknown>): void {
    const fila = this.fila();
    if (!fila || this.enviandoCondicao()) return;
    this.enviandoCondicao.set(true);
    this.erroCondicao.set('');
    pedidoDaCondicao.subscribe({
      next: () => {
        if (this.fila() !== fila) return;
        this.enviandoCondicao.set(false);
        this.escolhendoCondicao.set(false);
        fila.lerDeNovo();
        this.estadoAlterado.emit();
      },
      error: (e: { status?: number; error?: { message?: string } }) => {
        if (this.fila() !== fila) return;
        this.enviandoCondicao.set(false);
        this.erroCondicao.set(e.error?.message
          ?? 'Não deu para confirmar. Confira a conexão e as condições antes de tocar de novo.');
        fila.lerDeNovo();
      },
    });
  }

  protected desfazer(): void {
    this.novaAcao(false);
    this.fila()?.desfazer();
  }

  protected abrirMembro(id: number | null): void {
    this.membroAberto.set(id);
  }

  protected fecharMembro(): void {
    this.membroAberto.set(null);
  }

  protected curarMembro(m: MembroEstado): void {
    this.aplicarNoMembro(-Math.min(m.danoRecebido, m.vida));
  }

  protected usarCorpoTodo(): void {
    this.membroAberto.set(null);
    this.abrirDialogo('vida');
  }

  protected aplicarNoMembro(dano: number): void {
    const id = this.membroAberto();
    if (id !== null) this.ferir(id, dano);
  }

  protected abrirDoMembro(membro: MembroEstado): void {
    this.membroAberto.set(null);
    this.abrirDialogo('vida', null);
    this.onde.set(membro.membroCorpoConfigId);
  }

  private ferir(id: number, dano: number): void {
    this.novaAcao();
    const parte = () => this.estado()?.membros.find((m) => m.membroCorpoConfigId === id);
    const antes = parte();
    const continua = this.continua();
    this.fila()?.aplicar({ membro: { id, dano } });
    if (dano <= 0 || !antes || this.parado() || bloqueioDoGolpe(antes, continua)) return;
    const depois = parte();
    const entrou = Math.min(dano, restanteDaParte(antes));
    // Calculado no aparelho: vale sem internet
    this.aviso.set(textoDoGolpe({
      nome: antes.nome, dano, entrou, continuou: continua && dano > entrou,
      perdida: !!depois && depois.vida > 0 && restanteDaParte(depois) === 0,
    }) ?? '');
  }

  protected abrirDialogo(recurso: Recurso, modo: Modo | null = null): void {
    this.valor.set(null);
    this.onde.set(0);
    this.dialogo.set({ recurso, modo });
  }

  protected confirmarValor(somar: boolean): void {
    const dialogo = this.dialogo();
    const valor = this.valor();
    if (!dialogo || !valor || valor < 1) return;
    const delta = somar ? valor : -valor;
    const membro = dialogo.recurso === 'vida' && this.usaMembros() ? this.onde() : 0;
    // Enter num campo com o dano travado: o diálogo fica
    if (!somar && this.bloqueioNoDialogo()) return;
    if (membro) this.ferir(membro, -delta);
    else this.tocar(dialogo.recurso, delta);
    this.dialogo.set(null);
  }

  protected pedirCurarTudo(): void {
    const fila = this.fila();
    this.confirmacao.confirm({
      header: 'Curar tudo',
      message: `Encher a vida e curar todas as partes de ${this.resumo().nome}? A essência e as condições não mudam.`,
      acceptLabel: 'Curar tudo',
      acceptButtonStyleClass: '',
      rejectLabel: 'Cancelar',
      rejectButtonStyleClass: 'p-button-secondary p-button-outlined',
      accept: () => {
        this.novaAcao();
        fila?.aplicar({ curarTudo: true });
      },
    });
  }

  protected pedirZerarVida(): void {
    const fila = this.fila();
    this.confirmacao.confirm({
      header: 'Zerar a vida',
      message: `Levar a vida de ${this.resumo().nome} a 0? As partes do corpo não mudam.`,
      acceptLabel: 'Zerar a vida',
      acceptButtonStyleClass: 'p-button-danger',
      rejectLabel: 'Cancelar',
      rejectButtonStyleClass: 'p-button-secondary p-button-outlined',
      accept: () => {
        if (!this.estado()?.vidaAtual) return;
        this.novaAcao();
        fila?.aplicar({ vida: ZERAR_VIDA });
      },
    });
  }

  protected pedirRestauracao(): void {
    const partes = [
      'vida',
      ...(this.temEssencia() ? ['essência'] : []),
      ...(this.usaMembros() && this.estado()?.membros.length ? ['membros'] : []),
    ];
    const oQue = partes.length > 1 ? `${partes.slice(0, -1).join(', ')} e ${partes.at(-1)}` : partes[0];
    const fila = this.fila();
    this.confirmacao.confirm({
      header: 'Restaurar tudo',
      message: `Restaurar ${oQue} de ${this.resumo().nome} ao máximo?`,
      acceptLabel: 'Restaurar',
      acceptButtonStyleClass: '',
      rejectLabel: 'Cancelar',
      rejectButtonStyleClass: 'p-button-secondary p-button-outlined',
      accept: () => fila?.restaurar(() =>
        this.toast.error('Não foi possível confirmar a restauração. Confira os valores.')),
    });
  }

  protected alternarImpetos(): void {
    this.impetosAbertos.update((aberto) => !aberto);
    if (this.impetosAbertos() && !this.atributos().length) this.carregarAtributos();
  }

  protected carregarAtributos(): void {
    this.erroAtributos.set(false);
    this.fichasApi.getAtributos(this.fichaId()).subscribe({
      next: (atributos) => this.atributos.set(atributos),
      error: () => this.erroAtributos.set(true),
    });
  }
}
