import { ChangeDetectionStrategy, Component, computed, input, model } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { SelectButtonModule } from 'primeng/selectbutton';
import { TextareaModule } from 'primeng/textarea';

import { CondicaoConfig } from '@core/models/condicao.model';
import { HabilidadeConfig } from '@core/models/habilidade-config.model';
import { VantagemConfig } from '@core/models/vantagem-config.model';
import { Dadiva, ErroDadiva, TipoDadiva } from './dadiva';

/**
 * Os campos de "Dá vantagem", "Dá condição" e "Dá habilidade". Só preenche: quem usa decide
 * quando conferir e para onde enviar (cadastro do item e "Dar efeito" da ficha).
 */
@Component({
  selector: 'app-campos-dadiva',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, InputNumberModule, InputTextModule, SelectModule, SelectButtonModule, TextareaModule],
  template: `
    @switch (tipo()) {
      @case ('DA_VANTAGEM') {
        @if (opcoesDeVantagem().length) {
          <div class="flex flex-column gap-2">
            <label for="dadiva-vantagem" class="font-semibold text-sm">Vantagem *</label>
            <p-select inputId="dadiva-vantagem" appendTo="body" [fluid]="true" [filter]="true" filterBy="nome"
              emptyFilterMessage="Nada encontrado" [options]="opcoesDeVantagem()" optionLabel="nome" optionValue="id"
              placeholder="Escolha" [invalid]="!!erroDe('alvo')" [ngModel]="valor().vantagemId"
              (ngModelChange)="escolherVantagem($event)" />
            @if (erroDe('alvo'); as mensagem) {
              <small role="alert" style="color: var(--app-perda)">{{ mensagem }}</small>
            }
          </div>
          <div class="flex flex-column gap-2">
            <label for="dadiva-nivel" class="font-semibold text-sm">Nível *</label>
            <p-input-number inputId="dadiva-nivel" inputmode="numeric" [fluid]="true" [min]="1" [max]="maximo()"
              [maxFractionDigits]="0" [invalid]="!!erroDe('nivel')" [ngModel]="valor().nivel"
              (ngModelChange)="mudar({ nivel: $event })" (onInput)="mudar({ nivel: numero($event.value) })" />
            @if (erroDe('nivel'); as mensagem) {
              <small role="alert" style="color: var(--app-perda)">{{ mensagem }}</small>
            }
            @if (valor().vantagemId) {
              <small class="text-color-secondary">Vai até {{ maximo() }}. Quem já tem fica com o maior nível: não soma.</small>
            }
          </div>
          <p class="m-0 text-sm text-color-secondary">Vale só com o item equipado. Não gasta pontos.</p>
        } @else if (carregado()) {
          <p class="m-0 text-color-secondary">Nenhuma vantagem cadastrada neste jogo.</p>
        }
      }
      @case ('DA_CONDICAO') {
        @if (condicoes().length) {
          <div class="flex flex-column gap-2">
            <label for="dadiva-condicao" class="font-semibold text-sm">Condição *</label>
            <p-select inputId="dadiva-condicao" appendTo="body" [fluid]="true" [filter]="condicoes().length > 8"
              filterBy="nome" emptyFilterMessage="Nada encontrado" [options]="condicoes()" optionLabel="nome"
              optionValue="id" placeholder="Escolha" [invalid]="!!erroDe('alvo')" [ngModel]="valor().condicaoId"
              (ngModelChange)="mudar({ condicaoId: $event })">
              <ng-template #selectedItem let-condicao>
                <span class="flex align-items-center gap-2">
                  <span aria-hidden="true" class="flex-shrink-0" style="width: 12px; height: 12px" [style.background]="condicao.cor"></span>
                  <span>{{ condicao.nome }}</span>
                </span>
              </ng-template>
              <ng-template #item let-condicao>
                <span class="flex align-items-center gap-2">
                  <span aria-hidden="true" class="flex-shrink-0" style="width: 12px; height: 12px" [style.background]="condicao.cor"></span>
                  <span>{{ condicao.nome }}</span>
                </span>
              </ng-template>
            </p-select>
            @if (erroDe('alvo'); as mensagem) {
              <small role="alert" style="color: var(--app-perda)">{{ mensagem }}</small>
            }
          </div>
          <p class="m-0 text-sm text-color-secondary">Vale só com o item equipado.</p>
        } @else if (carregado()) {
          <p class="m-0 text-color-secondary">Nenhuma condição cadastrada neste jogo.</p>
        }
      }
      @case ('DA_HABILIDADE') {
        <p-selectbutton [fluid]="true" [options]="origens" optionLabel="label" optionValue="value" [allowEmpty]="false"
          ariaLabel="De onde vem a habilidade" [ngModel]="valor().origem" (ngModelChange)="mudar({ origem: $event })" />
        @if (valor().origem === 'ITEM') {
          <div class="flex flex-column gap-2">
            <label for="dadiva-nome" class="font-semibold text-sm">Nome *</label>
            <input id="dadiva-nome" pInputText maxlength="100" autocomplete="off" class="w-full"
              [attr.aria-invalid]="!!erroDe('alvo')" [class.ng-invalid]="!!erroDe('alvo')" [class.ng-dirty]="!!erroDe('alvo')"
              [ngModel]="valor().nome" (ngModelChange)="mudar({ nome: $event })" />
            @if (erroDe('alvo'); as mensagem) {
              <small role="alert" style="color: var(--app-perda)">{{ mensagem }}</small>
            }
          </div>
          <div class="flex flex-column gap-2">
            <label for="dadiva-dano" class="font-semibold text-sm">Dano ou efeito</label>
            <input id="dadiva-dano" pInputText maxlength="500" autocomplete="off" class="w-full"
              [ngModel]="valor().dano" (ngModelChange)="mudar({ dano: $event })" />
            <small class="text-color-secondary">Dado, conta ou texto.</small>
          </div>
          <div class="flex flex-column gap-2">
            <label for="dadiva-custo" class="font-semibold text-sm">Custo de essência</label>
            <p-input-number inputId="dadiva-custo" inputmode="numeric" [fluid]="true" [min]="0" [maxFractionDigits]="0"
              [invalid]="!!erroDe('custo')" [ngModel]="valor().custo" (ngModelChange)="mudar({ custo: $event })"
              (onInput)="mudar({ custo: numero($event.value) })" />
            @if (erroDe('custo'); as mensagem) {
              <small role="alert" style="color: var(--app-perda)">{{ mensagem }}</small>
            }
            <small class="text-color-secondary">Vazio, não gasta.</small>
          </div>
          <div class="flex flex-column gap-2">
            <label for="dadiva-descricao" class="font-semibold text-sm">Descrição</label>
            <textarea id="dadiva-descricao" pTextarea rows="3" maxlength="1000" class="w-full" [autoResize]="true"
              [ngModel]="valor().descricao" (ngModelChange)="mudar({ descricao: $event })"></textarea>
          </div>
        } @else if (habilidades().length) {
          <div class="flex flex-column gap-2">
            <label for="dadiva-habilidade" class="font-semibold text-sm">Habilidade *</label>
            <p-select inputId="dadiva-habilidade" appendTo="body" [fluid]="true" [filter]="habilidades().length > 8"
              filterBy="nome" emptyFilterMessage="Nada encontrado" [options]="habilidades()" optionLabel="nome"
              optionValue="id" placeholder="Escolha" [invalid]="!!erroDe('alvo')" [ngModel]="valor().habilidadeId"
              (ngModelChange)="mudar({ habilidadeId: $event })" />
            @if (erroDe('alvo'); as mensagem) {
              <small role="alert" style="color: var(--app-perda)">{{ mensagem }}</small>
            }
          </div>
        } @else if (carregado()) {
          <p class="m-0 text-color-secondary">Nenhuma habilidade cadastrada neste jogo.</p>
          @if (erroDe('alvo'); as mensagem) {
            <small role="alert" style="color: var(--app-perda)">{{ mensagem }}</small>
          }
        }
        <p class="m-0 text-sm text-color-secondary">Vale só com o item equipado.</p>
      }
    }
  `,
  host: { class: 'flex flex-column gap-3' },
})
export class CamposDadivaComponent {
  readonly tipo = input.required<TipoDadiva>();
  readonly valor = model.required<Dadiva>();
  readonly vantagens = input<VantagemConfig[]>([]);
  readonly condicoes = input<CondicaoConfig[]>([]);
  readonly habilidades = input<HabilidadeConfig[]>([]);
  /** Antes da resposta não dá para dizer que um cadastro está vazio */
  readonly carregado = input(true);
  readonly erro = input<ErroDadiva | null>(null);

  protected readonly origens = [
    { label: 'Da lista do jogo', value: 'LISTA' },
    { label: 'Só deste item', value: 'ITEM' },
  ];

  /** Título tem regra própria e não vem de item */
  protected readonly opcoesDeVantagem = computed(() => this.vantagens().filter((v) => v.tipoVantagem !== 'TITULO'));
  protected readonly maximo = computed(() =>
    this.vantagens().find((v) => v.id === this.valor().vantagemId)?.nivelMaximo ?? 1);

  protected erroDe(campo: ErroDadiva['campo']): string | null {
    const erro = this.erro();
    return erro?.campo === campo ? erro.mensagem : null;
  }

  protected mudar(mudanca: Partial<Dadiva>): void {
    this.valor.update((atual) => ({ ...atual, ...mudanca }));
  }

  protected escolherVantagem(id: number): void {
    const maximo = this.vantagens().find((v) => v.id === id)?.nivelMaximo ?? 1;
    this.mudar({ vantagemId: id, nivel: Math.min(this.valor().nivel ?? 1, maximo) });
  }

  protected numero(valor: unknown): number | null {
    const n = parseInt(String(valor ?? ''), 10);
    return Number.isFinite(n) ? n : null;
  }
}
