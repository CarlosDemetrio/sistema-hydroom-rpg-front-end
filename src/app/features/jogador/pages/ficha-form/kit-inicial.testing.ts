import { ItemDoKit, KitInicial } from '@core/models/kit-inicial.model';

export const itemDoKit = (equipamentoId: number, nome: string, extra: Partial<ItemDoKit> = {}): ItemDoKit => ({
  origem: 'CLASSE',
  origemNome: 'Guerreiro',
  equipamentoId,
  itemConfigId: equipamentoId + 100,
  fichaItemId: equipamentoId + 1000,
  nome,
  quantidade: 1,
  descricao: null,
  propriedades: null,
  peso: 1.36,
  categoria: 'ARMA',
  raridadeNome: 'Comum',
  raridadeCor: '#9d9d9d',
  efeitos: [],
  equipavel: true,
  podeEquipar: true,
  motivos: [],
  equipado: false,
  ...extra,
});

export const SEM_KIT: KitInicial = {
  temKit: false,
  editavel: true,
  pulado: false,
  podePular: false,
  pendencias: [],
  fixos: [],
  grupos: [],
};

export const kitDeGuerreiro = (extra: Partial<KitInicial> = {}): KitInicial => ({
  ...SEM_KIT,
  temKit: true,
  fixos: [itemDoKit(1, 'Couro Batido', { categoria: 'ARMADURA', efeitos: ['+2 Defesa'], equipado: true })],
  grupos: [
    {
      origem: 'CLASSE',
      origemNome: 'Guerreiro',
      grupo: 1,
      escolhidoId: null,
      opcoes: [
        itemDoKit(2, 'Espada Longa', { fichaItemId: null }),
        itemDoKit(3, 'Machado', { fichaItemId: null }),
      ],
    },
  ],
  ...extra,
});
