import { TipoRequisito } from '@core/models/item-config.model';
import { comparavel } from '@core/calculo/aparencia';

/** Tipos de requisito que apontam para um cadastro */
export type TipoComAlvo = Exclude<TipoRequisito, 'NIVEL'>;

export const CADASTRO_DO_REQUISITO: Record<TipoComAlvo, { rotulo: string; escolha: string; oQue: string; tela: string; rota: string }> = {
  ATRIBUTO: { rotulo: 'Atributo', escolha: 'o atributo', oQue: 'um atributo', tela: 'Atributos', rota: '/mestre/config/atributos' },
  BONUS: { rotulo: 'Bônus', escolha: 'o bônus', oQue: 'um bônus', tela: 'Bônus', rota: '/mestre/config/bonus' },
  APTIDAO: { rotulo: 'Aptidão', escolha: 'a aptidão', oQue: 'uma aptidão', tela: 'Aptidões', rota: '/mestre/config/aptidoes' },
  VANTAGEM: { rotulo: 'Vantagem', escolha: 'a vantagem', oQue: 'uma vantagem', tela: 'Vantagens', rota: '/mestre/config/vantagens' },
  CLASSE: { rotulo: 'Classe', escolha: 'a classe', oQue: 'uma classe', tela: 'Classes', rota: '/mestre/config/classes' },
  RACA: { rotulo: 'Raça', escolha: 'a raça', oQue: 'uma raça', tela: 'Raças', rota: '/mestre/config/racas' },
};

/** Raça e classe não têm quantidade */
export const pedeValor = (tipo: TipoRequisito) => tipo !== 'RACA' && tipo !== 'CLASSE';

/** O `alvo` é guardado como texto, com este limite no servidor */
const LIMITE_DO_ALVO = 50;

export interface Alvo {
  nome: string;
  sigla?: string | null;
}

export interface OpcaoDeAlvo {
  label: string;
  value: string;
  disabled: boolean;
  chaves: string[];
}

/** Vai o nome; comprido demais, a sigla; sem sigla, a opção aparece desligada com o motivo */
export function opcoesDeAlvo(cadastro: Alvo[]): OpcaoDeAlvo[] {
  return cadastro.map(({ nome, sigla }) => {
    const cabe = nome.length <= LIMITE_DO_ALVO;
    const value = cabe ? nome : sigla || nome;
    const disabled = !cabe && !sigla;
    return {
      label: disabled ? `${nome} (nome longo e sem sigla)` : nome,
      value,
      disabled,
      chaves: [nome, sigla].filter((c): c is string => !!c).map(comparavel),
    };
  });
}

/** A opção que o texto gravado aponta, por nome ou sigla; nenhuma: o alvo foi excluído ou renomeado */
export function acharAlvo(opcoes: OpcaoDeAlvo[], alvo: string | null | undefined): OpcaoDeAlvo | undefined {
  const texto = comparavel(alvo ?? '');
  return texto ? opcoes.find((o) => o.chaves.includes(texto)) : undefined;
}
