import { DestroyRef, Injector, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { JogosApiService } from '@core/services/api/jogos-api.service';
import { ToastService } from '@services/toast.service';

/** Baixa as configurações do jogo em arquivo: em Meus jogos e dentro do jogo. */
export function exportadorDeConfiguracoes(): (jogo: { id: number; nome: string }) => void {
  const injetor = inject(Injector);
  const destroyRef = inject(DestroyRef);
  return (jogo) => {
    const toast = injetor.get(ToastService);
    injetor.get(JogosApiService).exportarConfig(jogo.id).pipe(takeUntilDestroyed(destroyRef)).subscribe({
      next: (config) => {
        const link = document.createElement('a');
        link.href = URL.createObjectURL(new Blob([JSON.stringify(config, null, 2)], { type: 'application/json' }));
        link.download = `configuracoes-${jogo.nome.replace(/[\\/:*?"<>|]+/g, '-')}.json`;
        link.click();
        URL.revokeObjectURL(link.href);
        toast.success('Arquivo de configurações baixado');
      },
      // O erro já aparece pelo interceptor
      error: () => undefined,
    });
  };
}
