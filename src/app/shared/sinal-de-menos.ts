/**
 * O p-inputnumber avisa "-" sozinho enquanto um número negativo é digitado. Quem grava isso como
 * vazio faz o campo ser limpo e perde o sinal ("-50" vira "50"): ignore e espere o primeiro algarismo.
 * O campo precisa também do (ngModelChange), que zera o valor se ele sair só com o "-".
 */
export const soSinalDeMenos = (valor: unknown): boolean => valor === '-';
