import { ConfirmationService } from 'primeng/api';

/**
 * Pergunta antes de perder o que foi preenchido num diálogo. Compara o retrato de quando abriu com o
 * de agora: pega também o que não marca o formulário como mexido (fórmula, cor, listas à parte).
 */
export class Descarte {
  private retrato = '';

  constructor(
    private readonly confirmacao: ConfirmationService,
    private readonly valores: () => unknown,
  ) {}

  /** Chamar quando o diálogo termina de abrir */
  guardar(): void {
    this.retrato = JSON.stringify(this.valores());
  }

  mudou(): boolean {
    return JSON.stringify(this.valores()) !== this.retrato;
  }

  /** `dialogo`: o p-dialog que já se escondeu sozinho (X, Esc, voltar) e volta enquanto pergunta */
  fechar(fechar: () => void, dialogo?: { visible: boolean }): void {
    if (!this.mudou()) return fechar();
    this.perguntar(fechar);
    if (dialogo) dialogo.visible = true;
  }

  perguntar(descartar: () => void): void {
    this.confirmacao.confirm({
      header: 'Descartar as alterações?',
      message: 'O que você preencheu ainda não foi salvo.',
      acceptButtonProps: { label: 'Descartar' },
      rejectButtonProps: { label: 'Continuar editando', severity: 'secondary', outlined: true },
      accept: descartar,
    });
  }
}
