import { ɵSIGNAL as SIGNAL } from '@angular/core';

/**
 * Só para specs: os testes rodam em JIT sem o plugin do Angular, que não registra
 * `input()` na definição do componente. Sem isto o pai não consegue passar valores.
 */
export function registrarInputs(componente: unknown, nomes: string[]): void {
  const definicao = (componente as { ɵcmp: { inputs: Record<string, unknown> } }).ɵcmp;
  // O objeto vazio do Angular é congelado: troca em vez de acrescentar
  definicao.inputs = {
    ...definicao.inputs,
    ...Object.fromEntries(nomes.map((n) => [n, [n, 1 /* InputFlags.SignalBased */, null]])),
  };
}

/** O mesmo para `output()`: sem isto o `(evento)` do pai não é ligado */
export function registrarOutputs(componente: unknown, nomes: string[]): void {
  const definicao = (componente as { ɵcmp: { outputs: Record<string, string> } }).ɵcmp;
  definicao.outputs = { ...definicao.outputs, ...Object.fromEntries(nomes.map((n) => [n, n])) };
}

/** Atribui direto em um input() do componente raiz do teste */
export function setInput(instancia: unknown, nome: string, valor: unknown): void {
  const sinal = (instancia as Record<string, Record<symbol, unknown>>)[nome];
  const no = sinal[SIGNAL as symbol] as { applyValueToInputSignal(n: unknown, v: unknown): void };
  no.applyValueToInputSignal(no, valor);
}
