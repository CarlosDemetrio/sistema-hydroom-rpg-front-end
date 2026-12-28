import { VantagemDisponivel } from '@core/models/ficha.model';

/** O servidor escreve o requisito para o dono; o Mestre lê sobre o personagem */
export function sobreOPersonagem(frase: string): string {
  return frase.replace(/([Vv])ocê (está|tem|continua)/g,
    (_, v: string, verbo: string) => `${v === 'V' ? 'O' : 'o'} personagem ${verbo}`);
}

export function situacaoParaOMestre(s: VantagemDisponivel): VantagemDisponivel {
  return { ...s, motivos: s.motivos.map(sobreOPersonagem) };
}

/** Os motivos do servidor que são requisito; os outros falam de ponto, nível ou de quem concede */
const REQUISITO = /^(Requer |Tem um requisito)/;

/**
 * A vantagem comprada que perdeu um requisito. Só raça e classe (`foraDoPerfil`) impedem concluir
 * a ficha; o requisito só impede subir o nível dela. `null`: a irregularidade é de raça ou classe,
 * ou não há.
 */
export function requisitoPorCumprir(s: VantagemDisponivel | null | undefined, mestre = false): string | null {
  if (!s?.irregular || s.foraDoPerfil !== false) return null;
  const faltas = s.motivos.filter((m) => REQUISITO.test(m));
  const frase = `${faltas.join('. ') || 'Requer algo que a ficha ainda não cumpre'}. Você continua com ela, mas não sobe de nível até cumprir.`;
  return mestre ? sobreOPersonagem(frase) : frase;
}
