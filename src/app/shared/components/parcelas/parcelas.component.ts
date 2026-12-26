import { ChangeDetectionStrategy, Component, Injector, computed, inject, input } from '@angular/core';
import { Router, UrlTree } from '@angular/router';

import { VoltarFechaService } from '@shared/voltar-fecha/voltar-fecha.service';
import { Parcela, configDaParcela } from './parcelas';
import { menos } from '@shared/sinal-de-menos';

export const comSinal = (n: number) => (n > 0 ? `+${n}` : menos(n));

/** A soma de um total, parcela por parcela. */
@Component({
  selector: 'app-parcelas',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    /* A linha inteira é o alvo: o link se estica por cima dela */
    .com-ligacao { position: relative; min-height: 44px; align-items: center; }
    .ligacao { color: inherit; text-decoration: none; }
    .ligacao::after { content: ''; position: absolute; inset: 0; }
    .ligacao:focus-visible::after { outline: 2px solid var(--p-primary-color); outline-offset: -2px; }
  `,
  template: `
    @if (parcelas(); as lista) {
      <dl class="m-0">
        @for (p of lista; track $index) {
          @let destino = destinos()[$index];
          <div class="flex justify-content-between gap-3 py-2 border-bottom-1 surface-border" [class.com-ligacao]="destino">
            <dt class="min-w-0">
              @if (destino) {
                <a class="ligacao" [href]="destino.href" (click)="ir($event, destino.url)"
                  [attr.aria-label]="p.rotulo + ', ' + sinal(p.valor) + '. Abrir em Configurações'">{{ p.rotulo }}</a>
              } @else {
                {{ p.rotulo }}
              }
              @if (p.conta) {
                <small class="block text-color-secondary">{{ p.conta }}</small>
              }
            </dt>
            <dd class="m-0 font-semibold white-space-nowrap" [style.color]="p.valor < 0 ? 'var(--app-perda)' : null">
              {{ sinal(p.valor) }}
              @if (destino) {
                <i class="pi pi-angle-right ml-2 text-color-secondary" aria-hidden="true"></i>
              }
            </dd>
          </div>
        }
        <div class="flex justify-content-between gap-3 py-2 text-xl font-semibold">
          <dt>Total</dt>
          <dd class="m-0">{{ total() }}</dd>
        </div>
      </dl>
    } @else {
      <p class="m-0">Sem detalhes desta conta. Total: {{ total() }}.</p>
    }
  `,
})
export class ParcelasComponent {
  readonly parcelas = input.required<Parcela[] | null>();
  readonly total = input.required<number>();
  /** O nome do número somado: diz para onde vai a fórmula */
  readonly numero = input('');
  /** Só para o Mestre do jogo da ficha */
  readonly comLigacao = input(false);
  protected readonly sinal = comSinal;

  // Pedidos só quando há ligação: a conta também aparece onde não há rotas
  private readonly injector = inject(Injector);
  protected readonly destinos = computed(() => {
    const lista = this.parcelas();
    if (!lista || !this.comLigacao()) return [];
    const router = this.injector.get(Router);
    return lista.map((p) => {
      const config = configDaParcela(p, this.numero());
      if (!config) return null;
      const url = router.createUrlTree(['/mestre/config', config.tela], {
        queryParams: config.busca ? { busca: config.busca } : {},
      });
      return { url, href: router.serializeUrl(url) };
    });
  });

  protected ir(evento: MouseEvent, url: UrlTree): void {
    // Abrir em outra aba é com o navegador
    if (evento.button !== 0 || evento.ctrlKey || evento.metaKey || evento.shiftKey) return;
    evento.preventDefault();
    const voltar = this.injector.get(VoltarFechaService);
    const router = this.injector.get(Router);
    // Gaveta aberta tem entrada no histórico: navegar antes de devolvê-la estraga o "voltar"
    voltar.fecharTudo();
    voltar.depois(() => void router.navigateByUrl(url));
  }
}
