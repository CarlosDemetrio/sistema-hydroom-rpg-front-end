/**
 * Os blocos que só a Completa tem. Cada um é o próprio <section> do molde, porque `paginar` reparte
 * os filhos diretos; o título vem de quem usa. Valor vazio é espaço para escrever.
 */
import { ChangeDetectionStrategy, Component, Input, ViewEncapsulation } from '@angular/core';

import { desenhos } from '@shared/components/tema/desenhos';
import { FolhaCompleta, LinhaDeConta, Medida, ROTULOS_DA_APTIDAO } from './folha-completa';

/** O número grande cabe no emblema até com quatro algarismos ou mais */
export const letraDoEmblema = (total: string) => (total.length > 4 ? 16 : total.length > 3 ? 20 : 25);

@Component({
  // A paginação reparte os filhos diretos do molde: o bloco precisa ser a própria <section>
  // eslint-disable-next-line @angular-eslint/component-selector
  selector: 'section[app-completa-atributos]',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  template: `
    <ng-content />
    <div data-linhas>
      @for (grupo of dados.grupos; track $index) {
        <table class="contas de-atributos">
          <thead>
            <tr>
              <th scope="col">{{ emBranco ? 'Some a coluna e escreva o total no emblema' : 'O total está no emblema' }}</th>
              @for (a of grupo; track $index) {
                <th scope="col" class="atributo">
                  <svg viewBox="0 0 64 64">
                    <path [attr.d]="desenho().forma" />
                    @if (a.total) { <text x="32" y="33" dy=".32em" [attr.font-size]="letra(a.total)">{{ a.total }}</text> }
                  </svg>
                  <span class="nome">{{ a.nome }}</span>
                  <span class="impeto">{{ a.sigla }} · ímpeto</span>
                  @if (a.formulaImpeto) { <span class="formula">{{ a.formulaImpeto }}</span> }
                  @if (a.impeto) { <b>{{ a.impeto }}</b> } @else if (emBranco) { <div class="lapis"></div> }
                </th>
              }
            </tr>
          </thead>
          <tbody>
            @for (rotulo of dados.rotulos; track rotulo; let i = $index) {
              <tr>
                <th scope="row">{{ rotulo }}</th>
                @for (a of grupo; track $index) { <td>{{ a.valores[i] }}</td> }
              </tr>
            }
          </tbody>
        </table>
      }
    </div>
  `,
})
export class CompletaAtributosComponent {
  @Input({ required: true }) dados!: FolhaCompleta['atributos'];
  @Input() emBranco = false;
  protected readonly desenho = desenhos;
  protected readonly letra = letraDoEmblema;
}

@Component({
  // A paginação reparte os filhos diretos do molde: o bloco precisa ser a própria <section>
  // eslint-disable-next-line @angular-eslint/component-selector
  selector: 'section[app-completa-vida]',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  template: `
    @if (partes.length) {
      <table class="partes">
        <thead><tr><th scope="col">Parte do corpo@if (emBranco) { <div>arredonde para baixo</div> }</th><th scope="col">Da vida</th><th scope="col">Vida</th><th scope="col">Agora</th></tr></thead>
        <tbody>
          @for (p of partes; track $index) {
            <tr>
              <td>{{ p.nome }}</td>
              <td class="n">{{ p.porcentagem }}</td>
              @if (p.vida) { <td class="n total">{{ p.vida }}</td> } @else { <td class="lapis-celula"><div class="lapis"></div></td> }
              <td class="lapis-celula agora"><div class="lapis"></div></td>
            </tr>
          }
        </tbody>
      </table>
    }
    <div class="medidas">
      @for (m of medidas; track m.nome) {
        <div class="medida" [class.essencia]="m.essencia">
          <h2>{{ m.nome }}</h2>
          <div class="agora">
            @if (m.total) { <b>{{ m.total }}</b> } @else { <div class="lapis">Total</div> }
            <div class="lapis">Agora</div>
          </div>
          <dl class="parcelas">
            @for (p of m.parcelas; track p.rotulo) { <div><dt>{{ p.rotulo }}@if (emBranco && p.rotulo.includes('/')) {, para baixo}</dt><dd>{{ p.valor }}</dd></div> }
          </dl>
        </div>
      }
    </div>
  `,
})
export class CompletaVidaComponent {
  @Input({ required: true }) medidas!: Medida[];
  @Input({ required: true }) partes!: FolhaCompleta['partes'];
  /** Quem faz a conta à mão precisa saber para que lado arredondar */
  @Input() emBranco = false;
}

@Component({
  // A paginação reparte os filhos diretos do molde: o bloco precisa ser a própria <section>
  // eslint-disable-next-line @angular-eslint/component-selector
  selector: 'section[app-completa-bonus]',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  template: `
    <ng-content />
    <table class="contas de-bonus">
      <thead>
        <tr>
          <th scope="col">Bônus</th>
          @for (rotulo of dados.rotulos; track rotulo) { <th scope="col">{{ rotulo }}</th> }
          <th scope="col">Total</th>
        </tr>
      </thead>
      <tbody data-linhas>
        @for (b of dados.linhas; track $index) {
          <tr>
            <th scope="row">{{ b.nome }}@if (b.formula) { <small class="formula">{{ b.formula }}</small> }</th>
            @for (v of b.valores; track $index) { <td>{{ v }}</td> }
            <td class="total">{{ b.total }}</td>
          </tr>
        }
      </tbody>
    </table>
  `,
})
export class CompletaBonusComponent {
  @Input({ required: true }) dados!: FolhaCompleta['bonus'];
}

@Component({
  // A paginação reparte os filhos diretos do molde: o bloco precisa ser a própria <section>
  // eslint-disable-next-line @angular-eslint/component-selector
  selector: 'section[app-completa-aptidoes]',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  template: `
    <ng-content />
    <p class="legenda" data-uma-vez>Sorte: tirou 20 no dado, ganha 1 ponto nesta aptidão.</p>
    <ul class="contas-de-aptidao" data-linhas>
      @for (grupo of dados; track grupo.tipo) {
        <li class="cabecalho" data-prende>
          @for (lado of [grupo.tipo, '']; track $index) {
            <div class="linha">
              <h3>{{ lado }}</h3>
              @for (rotulo of rotulos; track rotulo) { <span [class.sorte]="rotulo === 'Sorte'">{{ rotulo }}</span> }
              <span class="total">Total</span>
            </div>
          }
        </li>
        @for (a of grupo.linhas; track $index) {
          <li class="linha">
            <span class="nome">{{ a.nome }}</span>
            @for (v of a.valores; track $index) { <span class="casa" [class.sorte]="$index === 1">{{ v }}</span> }
            <b class="casa total">{{ a.total }}</b>
          </li>
        }
      }
    </ul>
  `,
})
export class CompletaAptidoesComponent {
  @Input({ required: true }) dados!: { tipo: string; linhas: LinhaDeConta[] }[];
  protected readonly rotulos = ROTULOS_DA_APTIDAO;
}
