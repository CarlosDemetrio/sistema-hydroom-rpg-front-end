import { Input, Output, signal } from '@angular/core';

import { Conflito, Participante } from '@core/models/conflito.model';
import { EmptyStateComponent } from '@shared/components/empty-state.component';
import { PageHeaderComponent } from '@shared/components/page-header/page-header.component';

// Os testes rodam em JIT, que não liga input() nem output() pelo template
Output()(EmptyStateComponent.prototype, 'action');
for (const nome of ['icon', 'message', 'description', 'actionLabel']) {
  Input({ isSignal: true, alias: nome } as Input)(EmptyStateComponent.prototype, nome);
}
for (const nome of ['title', 'subtitle', 'backRoute', 'ajuda', 'ajudaValores']) {
  Input({ isSignal: true, alias: nome } as Input)(PageHeaderComponent.prototype, nome);
}

export const tela = { celular: signal(false), deitado: signal(false), muitoLarga: signal(false) };

export const lutador = (fichaId: number, nome: string, lado: 'A' | 'B', extra: Partial<Participante> = {}): Participante => ({
  fichaId, nome, nivel: 3, lado, vidaAntes: 24, vidaDepois: 24, vidaTotal: 24, iniciativa: 1, ataque: 7,
  magico: false, defesa: 3, reducaoFisica: 0, reducaoMagica: 0, arma: '1D6', magias: 0, ...extra,
});

export const conflito = (extra: Partial<Conflito> = {}): Conflito => ({
  id: 5, nomeA: 'Goblins', nomeB: 'Guardas', vencedor: 'A', rodadas: 4, peloLimite: false, estado: 'NAO_APLICADO',
  criadoEm: '2026-12-26T16:04:00', aplicadoPor: null, aplicadoEm: null, desfeitoEm: null, naoMudaram: [],
  participantes: [lutador(1, 'Grub', 'A', { vidaDepois: 10 }), lutador(2, 'Tomas', 'B', { vidaDepois: 0 })],
  ...extra,
});
