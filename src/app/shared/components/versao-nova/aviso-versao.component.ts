import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ButtonModule } from '@openng/optimus-ui/button';
import { MessageModule } from '@openng/optimus-ui/message';
import { ErroDeVersao, VersaoNovaService } from '@core/services/versao-nova.service';

const TEXTOS: Record<ErroDeVersao, string> = {
  digitado: 'Há uma versão nova. Salve o que está fazendo e atualize.',
  perder: 'Há texto que ainda não foi gravado. Atualizar agora apaga o que você digitou.',
  recusada: 'O servidor recusou uma mudança da Sessão. Abra a Sessão para tentar de novo ou descartar.',
  'sem-conexao': 'Sem conexão. Tente de novo.',
  pedaco: 'Não foi possível abrir a tela. Confira a conexão e tente de novo.',
};

/** A tela pedida não abriu por falta de um pedaço do app: aviso fixo, a pessoa decide. */
@Component({
  selector: 'app-aviso-versao',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonModule, MessageModule],
  template: `
    @if (versao.erro(); as erro) {
      <div class="fixed top-0 left-0 right-0 p-3" style="z-index: 1200">
        <p-message severity="warn" icon="pi pi-exclamation-triangle" styleClass="surface-card">
          <div class="flex flex-column md:flex-row align-items-start md:align-items-center gap-3">
            <span>{{ textos[erro] }}</span>
            <div class="flex flex-wrap gap-2">
              @switch (erro) {
                @case ('perder') {
                  <p-button label="Recarregar e perder o que digitei" severity="danger" [outlined]="true"
                    [style]="alvo" (onClick)="versao.recarregarPerdendo()" />
                }
                @case ('recusada') {
                  <p-button label="Recarregar e perder o que digitei" severity="danger" [outlined]="true"
                    [style]="alvo" (onClick)="versao.recarregarPerdendo()" />
                }
                @case ('digitado') {
                  <p-button label="Atualizar" [style]="alvo" (onClick)="versao.atualizar()" />
                }
                @default {
                  <p-button label="Tentar novamente" [style]="alvo" (onClick)="versao.atualizar()" />
                }
              }
              <p-button label="Agora não" severity="secondary" [text]="true" [style]="alvo"
                (onClick)="versao.agoraNao()" />
            </div>
          </div>
        </p-message>
      </div>
    }
  `,
})
export class AvisoVersaoComponent {
  protected readonly versao = inject(VersaoNovaService);
  protected readonly textos = TEXTOS;
  protected readonly alvo = { minHeight: '44px' };
}
