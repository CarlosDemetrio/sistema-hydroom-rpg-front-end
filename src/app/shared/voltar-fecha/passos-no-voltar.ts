import { DestroyRef, afterRenderEffect, inject, untracked } from '@angular/core';
import { Sobreposicao, VoltarFechaService } from './voltar-fecha.service';

/**
 * Passos dentro de um diálogo ou gaveta: cada um ganha a própria entrada, e o "voltar" do celular
 * desfaz o último antes de fechar o que está em volta. Chamar no construtor.
 *
 * @param quantos passos dados agora
 * @param desfazer volta um passo, como o botão da tela
 */
export function passosNoVoltar(quantos: () => number, desfazer: () => void): void {
  const voltar = inject(VoltarFechaService);
  const passos: Sobreposicao[] = [];
  const deixar = (n: number) => {
    while (passos.length > n) voltar.fechou(passos.pop()!);
  };
  // Depois de desenhar: a gaveta em volta se registra antes e fica embaixo na pilha
  afterRenderEffect(() => {
    const agora = quantos();
    deixar(agora);
    while (passos.length < agora) {
      const posicao = passos.length;
      const passo: Sobreposicao = { aberta: () => untracked(quantos) > posicao, fechar: desfazer };
      passos.push(passo);
      voltar.abriu(passo);
    }
  });
  inject(DestroyRef).onDestroy(() => deixar(0));
}
