/** O que o túnel e o proxy devolvem quando o servidor não responde, como durante uma publicação. */
export const servidorFora = (status: number): boolean =>
  (status >= 502 && status <= 504) || (status >= 520 && status <= 527) || status === 530;
