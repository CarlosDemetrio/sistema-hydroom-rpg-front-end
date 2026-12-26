/**
 * O que os specs usam do Node (eles rodam no Vitest). Só o tsconfig.spec.json enxerga:
 * no app estes nomes continuam sem existir. Sai daqui se o @types/node virar dependência.
 */
declare module 'node:fs' {
  export function readFileSync(caminho: string): Uint8Array;
  export function readFileSync(caminho: string, codificacao: 'utf8'): string;
  export function readdirSync(caminho: string, opcoes?: { recursive?: boolean }): string[];
  export function existsSync(caminho: string): boolean;
}

declare module 'node:path' {
  export function join(...partes: string[]): string;
  export function resolve(...partes: string[]): string;
}

declare module 'node:crypto' {
  export function createHash(algoritmo: 'sha256'): {
    update(dados: Uint8Array | string): { digest(formato: 'hex'): string };
  };
}

declare const process: { cwd(): string; env: Record<string, string | undefined> };
declare const __dirname: string;
