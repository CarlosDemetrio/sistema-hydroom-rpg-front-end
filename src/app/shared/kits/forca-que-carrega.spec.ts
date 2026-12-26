import { expect, it } from 'vitest';
import { forcaQueCarrega } from './forca-que-carrega';

// O servidor arredonda em 2 casas: 10 * 2 / 3 = 6,67, que cabe em Força 10
it('a força arredonda como o servidor', () => {
  expect(forcaQueCarrega('total * 2 / 3', 6.67)).toBe(10);
});
