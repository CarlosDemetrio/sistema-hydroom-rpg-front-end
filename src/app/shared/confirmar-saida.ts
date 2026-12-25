import { ConfirmationService } from '@openng/optimus-ui/api';

/** Sair apaga a fila da Sessão: com algo por enviar, pergunta antes. */
export function confirmarSaida(confirmacao: ConfirmationService, porEnviar: number, sair: () => void): void {
  if (porEnviar === 0) return sair();
  confirmacao.confirm({
    key: 'saida',
    header: 'Sair sem enviar?',
    message: porEnviar === 1
      ? '1 mudança ainda não foi enviada e será perdida.'
      : `${porEnviar} mudanças ainda não foram enviadas e serão perdidas.`,
    acceptLabel: 'Sair e perder',
    rejectLabel: 'Cancelar',
    acceptButtonStyleClass: 'p-button-danger',
    rejectButtonStyleClass: 'p-button-secondary p-button-outlined',
    accept: sair,
  });
}
