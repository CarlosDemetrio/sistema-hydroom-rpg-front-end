import { ChangeDetectionStrategy, Component } from '@angular/core';

import { BeiraComponent } from './beira.component';

/**
 * Faixa verde do topo, com a beira de escamas. Vale para toda tela.
 * Fica fora da área com recuo, para encostar no cabeçalho.
 *
 * Tudo entra por encaixe:
 *   [antes]    botão de voltar
 *   [emblema]  <app-emblema>, na tela de um personagem
 *   [titulo]   um bloco com o <h1> e, se houver, o resumo (<p class="resumo">)
 *   [canto]    botão de ícone à direita
 *   [acoes]    botões da tela
 *   (resto)    linha livre embaixo, como vida e essência
 */
@Component({
  selector: 'app-faixa',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [BeiraComponent],
  template: `
    <div class="faixa">
      <div class="flex flex-wrap align-items-center gap-3">
        <ng-content select="[antes]" />
        <ng-content select="[emblema]" />
        <div class="nome flex-1">
          <ng-content select="[titulo]" />
        </div>
        <ng-content select="[canto]" />
        <ng-content select="[acoes]" />
      </div>
      <ng-content />
    </div>
    <app-beira />
  `,
  styles: [`
    :host {
      display: block;
      /* botões de texto e com borda lidos sobre o verde */
      --p-button-text-primary-color: var(--app-traco);
      --p-button-text-secondary-color: var(--app-faixa-texto);
      --p-button-outlined-primary-color: var(--app-traco);
      --p-button-outlined-primary-border-color: var(--app-traco);
      --p-button-outlined-secondary-color: var(--app-faixa-texto);
      --p-button-outlined-secondary-border-color: var(--app-faixa-apoio);
      --p-button-text-primary-hover-background: rgb(255 255 255 / .1);
      --p-button-text-secondary-hover-background: rgb(255 255 255 / .1);
      --p-button-outlined-primary-hover-background: rgb(255 255 255 / .1);
      --p-button-outlined-secondary-hover-background: rgb(255 255 255 / .1);
      /* apertado: sem isto o Aura pinta o fundo claro e o texto da faixa some */
      --p-button-text-primary-active-background: rgb(255 255 255 / .16);
      --p-button-text-secondary-active-background: rgb(255 255 255 / .16);
      --p-button-outlined-primary-active-background: rgb(255 255 255 / .16);
      --p-button-outlined-secondary-active-background: rgb(255 255 255 / .16);
      /* foco de teclado que se vê sobre o verde */
      --p-button-primary-focus-ring-color: var(--app-traco);
      --p-button-secondary-focus-ring-color: var(--app-traco);
      --ajuda-cor: var(--app-faixa-texto);
      --ajuda-foco: var(--app-traco);
    }
    :host ::ng-deep a:focus-visible { outline: 2px solid var(--app-traco); outline-offset: 2px; }
    .faixa { background: var(--app-faixa); color: var(--app-faixa-texto); padding: 8px 16px 12px; }
    .nome { min-width: 8rem; }
    :host ::ng-deep h1 { font-size: 30px; line-height: 1.2; margin: 0; overflow-wrap: anywhere; }
    :host ::ng-deep .resumo { color: var(--app-faixa-apoio); margin: 0; }
    :host ::ng-deep [emblema] { width: 64px !important; height: 64px !important; --emblema-fundo: var(--app-traco); color: var(--app-faixa); }
    @media (min-width: 768px) {
      .faixa { padding: 12px 24px 16px; }
      :host ::ng-deep h1 { font-size: 36px; }
      :host ::ng-deep [emblema] { width: 80px !important; height: 80px !important; }
      :host ::ng-deep [emblema] ~ .nome h1 { font-size: 48px; }
    }
  `],
})
export class FaixaComponent {}
