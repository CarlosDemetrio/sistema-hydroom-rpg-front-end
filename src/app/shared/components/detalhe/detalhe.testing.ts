import { registrarInputs, registrarOutputs } from '../distribuidor-pontos/signal-inputs.testing';
import { DetalheCadastroComponent } from '../detalhe-cadastro/detalhe-cadastro.component';
import { DetalheConteudoComponent } from './detalhe-conteudo.component';
import { DetalheGavetaComponent } from './detalhe-gaveta.component';
import { ContextoDetalhe, Detalhe } from './detalhe.model';

export const contexto = (extra: Record<string, unknown> = {}): ContextoDetalhe =>
  ({ dados: null, porNivel: false, ligada: () => true, podeEditar: true, ...extra }) as ContextoDetalhe;

/** O que se lê no detalhe: título da seção e o texto de cada linha */
export const secoes = (d: Detalhe): [string, string[]][] =>
  d.secoes.map((s) => [s.titulo, (s.linhas ?? []).map((l) => l.texto)]);

/** Para telas com a gaveta: o JIT dos testes não liga o input() dos filhos */
export function registrarGaveta(): void {
  registrarInputs(DetalheGavetaComponent, [
    'jogoId', 'tipo', 'linhas', 'itens', 'indice', 'podeEditar', 'editando', 'moedas', 'daTela', 'sobreposta', 'jogador',
  ]);
  registrarOutputs(DetalheGavetaComponent, ['indiceMudou', 'editar', 'fechou']);
  registrarInputs(DetalheConteudoComponent, ['detalhe', 'comLigacoes']);
  registrarOutputs(DetalheConteudoComponent, ['abrir']);
  registrarInputs(DetalheCadastroComponent, ['nome', 'imagem', 'descricao']);
}

/** A gaveta aberta por cima: o que se lê, o título e os botões dela */
export const gavetaAberta = {
  titulo: () => document.querySelector('.p-drawer h2')?.textContent?.trim() ?? null,
  texto: () => (document.querySelector('.p-drawer')?.textContent ?? '').replace(/\s+/g, ' '),
  tocar: (rotulo: string) => document.querySelector<HTMLButtonElement>(`.p-drawer button[aria-label="${rotulo}"]`)!.click(),
};
