import { Anotacao } from '@models/anotacao.model';

/** Quem vê a anotação, em texto. Vazio quando não há o que dizer. */
export function quemVe(anotacao: Anotacao, papel: 'MESTRE' | 'JOGADOR', userId: number): string {
  if (anotacao.tipoAnotacao !== 'MESTRE') {
    // Nota antiga que o Mestre criou como "Jogador": fica só com ele, e a tela diz isso.
    return papel === 'MESTRE' && anotacao.autorId === userId ? 'O jogador não vê esta anotação' : '';
  }
  if (papel !== 'MESTRE') return 'Do Mestre';
  return anotacao.visivelParaJogador ? 'Visível ao jogador' : 'Só Mestre';
}

/** Aparência do texto escrito no editor, na lista e na leitura. */
export const ESTILOS_TEXTO = `
  .texto-anotacao { line-height: 1.5; overflow-wrap: anywhere; }
  :host ::ng-deep .texto-anotacao h1, :host ::ng-deep .texto-anotacao h2, :host ::ng-deep .texto-anotacao h3 { font-size: 1.214rem; font-weight: 600; margin: 0 0 7px; }
  :host ::ng-deep .texto-anotacao p { margin: 0 0 7px; }
  :host ::ng-deep .texto-anotacao ul, :host ::ng-deep .texto-anotacao ol { padding-left: 1.5rem; margin: 0 0 7px; }
  :host ::ng-deep .texto-anotacao ul { list-style: disc; }
  :host ::ng-deep .texto-anotacao ol { list-style: decimal; }
  :host ::ng-deep .texto-anotacao blockquote {
    border-left: 3px solid var(--p-content-border-color);
    padding-left: 14px;
    margin: 0 0 7px;
    color: var(--p-text-muted-color);
  }
`;
