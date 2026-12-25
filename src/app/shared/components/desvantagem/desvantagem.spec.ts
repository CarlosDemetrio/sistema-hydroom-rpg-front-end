import { VantagemEfeito } from '@core/models/vantagem-efeito.model';
import { descricaoAlemDaConta, efeitosEmTexto } from './desvantagem';

const efeito = (extra: Partial<VantagemEfeito>): VantagemEfeito =>
  ({ id: 1, vantagemConfigId: 1, tipoEfeito: 'BONUS_ATRIBUTO', atributoAlvoNome: 'Vigor', dataCriacao: '', ...extra });

const porNivel = [efeito({ valorPorNivel: -2 })];
const fixo = [efeito({ valorFixo: -2 })];

describe('efeitosEmTexto', () => {
  it('vida e essência sem "Bônus em"', () => {
    const textos = efeitosEmTexto([
      efeito({ tipoEfeito: 'BONUS_VIDA', atributoAlvoNome: undefined, valorPorNivel: -5 }),
      efeito({ tipoEfeito: 'BONUS_ESSENCIA', atributoAlvoNome: undefined, valorFixo: -1 }),
    ]).map((e) => e.texto);
    expect(textos).toEqual(['−5 Vida por nível', '−1 Essência']);
  });
});

describe('descricaoAlemDaConta', () => {
  it.each(['-2 de Vigor', '−2 Vigor por nível', '-2 em vigor.', ' –2 de VIGOR por nivel '])(
    '"%s" repete a conta: some',
    (texto) => expect(descricaoAlemDaConta(texto, porNivel)).toBeNull(),
  );

  it('repete duas parcelas: some', () => {
    const efeitos = [...porNivel, efeito({ atributoAlvoNome: 'Força', valorFixo: 1 })];
    expect(descricaoAlemDaConta('-2 de Vigor e +1 de Força', efeitos)).toBeNull();
    expect(descricaoAlemDaConta('1 de Força, -2 Vigor', efeitos)).toBeNull();
  });

  it.each([
    ['outro número', '-3 de Vigor'],
    ['outro alvo', '-2 de Força'],
    ['sem o sinal de menos', '2 de Vigor'],
    ['condição a mais', '-2 de Vigor quando chove'],
    ['uma parte é outra coisa', '-2 de Vigor e não corre'],
    ['sigla que a tela não sabe ler', '-2 de VIG'],
    ['texto livre', 'Cansa com facilidade'],
  ])('%s: fica', (_caso, texto) => expect(descricaoAlemDaConta(texto, porNivel)).toBe(texto));

  it('"por nível" num efeito que é fixo diz outra coisa: fica', () => {
    expect(descricaoAlemDaConta('-2 de Vigor por nível', fixo)).toBe('-2 de Vigor por nível');
  });

  it('sem descrição não há o que mostrar; sem conta, a descrição fica', () => {
    expect(descricaoAlemDaConta(null, porNivel)).toBeNull();
    expect(descricaoAlemDaConta('-2 de Vigor', [])).toBe('-2 de Vigor');
  });
});
