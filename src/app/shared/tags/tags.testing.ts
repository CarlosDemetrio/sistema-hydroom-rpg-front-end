import { registrarInputs, registrarOutputs } from '@shared/components/distribuidor-pontos/signal-inputs.testing';
import { CabecalhoGrupoComponent } from './cabecalho-grupo.component';
import { CampoTagsComponent } from './campo-tags.component';
import { FiltroTagsComponent } from './filtro-tags.component';

/** Só para specs que renderizam uma tela com tags: o JIT não liga input() do filho. */
export function registrarTags(): void {
  registrarInputs(CampoTagsComponent, ['inputId', 'sugestoes', 'exemplos', 'ajudaTexto']);
  registrarInputs(FiltroTagsComponent, ['opcoes', 'selecionadas', 'agrupado', 'total']);
  registrarInputs(CabecalhoGrupoComponent, ['grupo']);
  registrarOutputs(CabecalhoGrupoComponent, ['alternar']);
  registrarOutputs(FiltroTagsComponent, ['mudou', 'agrupar']);
}
