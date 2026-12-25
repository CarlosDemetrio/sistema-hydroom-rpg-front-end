/**
 * Equipamento Inicial de Classe.
 * Alinhado com backend ClasseEquipamentoInicialResponse record.
 *
 * Endpoint: GET/POST/PUT/DELETE /api/v1/configuracoes/{classes|racas}/{id}/equipamentos-iniciais
 */
export type DonoDoKit = 'classe' | 'raca';

export interface ClasseEquipamentoInicial {
  id: number;
  /** O servidor manda o par do dono da linha: classe ou raça */
  classeId?: number;
  classeNome?: string;
  racaId?: number;
  racaNome?: string;
  itemConfigId: number;
  itemConfigNome: string;
  itemRaridade: string;
  itemRaridadeCor: string;
  itemCategoria: string;
  obrigatorio: boolean;
  grupoEscolha?: number | null;
  quantidade: number;
  dataCriacao: string;
}

export interface CreateClasseEquipamentoInicialDto {
  itemConfigId: number;
  obrigatorio: boolean;
  grupoEscolha?: number | null;
  quantidade: number;
}
