import { MoedaConfig } from '@core/models/moeda-config.model';
import { registrarInputs } from '@shared/components/distribuidor-pontos/signal-inputs.testing';
import { CampoPrecoComponent } from './campo-preco.component';
import { PrecoComponent } from './preco.component';

/** Para telas que mostram ou pedem preço: o JIT dos testes não liga o input() dos filhos */
export function registrarPreco(): void {
  registrarInputs(PrecoComponent, ['valor', 'moedas']);
  registrarInputs(CampoPrecoComponent, ['inputId', 'rotulo', 'moedas']);
}

/** Só para specs */
export const moeda = (id: number, nome: string, valorBase: number | null, precoCatalogo = false) =>
  ({ id, nome, valorBase, precoCatalogo, cor: '#999999' }) as MoedaConfig;

/** As moedas de um jogo novo, da menor para a maior, com a do catálogo escolhida */
export const doJogo = (marcada: string): MoedaConfig[] =>
  [moeda(1, 'Bronze', 1), moeda(2, 'Prata', 100), moeda(3, 'Ouro', 10_000), moeda(4, 'Joia', 10_000_000)].map((m) => ({
    ...m,
    precoCatalogo: m.nome === marcada,
  }));
