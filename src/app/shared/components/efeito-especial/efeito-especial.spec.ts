import { describe, expect, it } from 'vitest';
import { separarEfeitoEspecial } from './efeito-especial';

const PARAGRAFO = 'Efeito especial · Fio faminto: ao derrubar um inimigo, ataque de novo.';
const especial = { nome: 'Fio faminto', frase: 'ao derrubar um inimigo, ataque de novo.' };

describe('separarEfeitoEspecial', () => {
  it('tira o parágrafo do fim e mantém a história e o "Na mesa"', () => {
    const r = separarEfeitoEspecial(`Forjada no norte.\n\nNa mesa: corta corda.\n\n${PARAGRAFO}`);
    expect(r.texto).toBe('Forjada no norte.\n\nNa mesa: corta corda.');
    expect(r.especial).toEqual({ ...especial, contrapartida: null });
  });

  it('lê a contrapartida', () => {
    const r = separarEfeitoEspecial(`História.\n\n${PARAGRAFO}\n\nContrapartida: perde 1 de vida.`);
    expect(r.texto).toBe('História.');
    expect(r.especial).toEqual({ ...especial, contrapartida: 'perde 1 de vida.' });
  });

  it('só o efeito deixa o texto vazio', () => {
    expect(separarEfeitoEspecial(PARAGRAFO)).toEqual({ texto: '', especial: { ...especial, contrapartida: null } });
  });

  it('mantém o que o Mestre escreveu depois do efeito', () => {
    const r = separarEfeitoEspecial(`História.\n\n${PARAGRAFO}\n\nNota do Mestre.`);
    expect(r.texto).toBe('História.\n\nNota do Mestre.');
    expect(r.especial?.nome).toBe('Fio faminto');
  });

  it.each(['Espada comum.', 'Tem um Efeito especial · Nome: no meio da frase.'])('%s volta igual', (t) => {
    expect(separarEfeitoEspecial(t)).toEqual({ texto: t, especial: null });
  });

  it.each([null, undefined])('%s vira texto vazio', (t) => {
    expect(separarEfeitoEspecial(t)).toEqual({ texto: '', especial: null });
  });
});
