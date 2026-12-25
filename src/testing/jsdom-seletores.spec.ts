import { acelerarSeletores, exigencia } from './jsdom-seletores';

describe('Atalho de seletores do jsdom', () => {
  it('está ligado na preparação dos testes (se falhar, o jsdom mudou por dentro e os testes voltaram a ser lentos)', () => {
    expect(acelerarSeletores(document)).toBe(true);
  });

  it.each([
    ['.a.b', [{ classes: ['a', 'b'], tag: null }]],
    ['.x > button.a:not(.b, .c):hover', [{ classes: ['a'], tag: 'button' }]],
    ['.a, li', [{ classes: ['a'], tag: null }, { classes: [], tag: 'li' }]],
  ])('sabe o que %s exige', (seletor, esperado) => {
    expect(exigencia(seletor)).toEqual(esperado);
  });

  it.each(['*', ':root', '[hidden]', '.a, *', '.ação', '.a\\:b', '[title="a, b"]', '&.a', '.a)'])(
    'deixa %s com o motor original',
    (seletor) => expect(exigencia(seletor)).toBeNull(),
  );

  it('dá o mesmo estilo que as regras pedem', () => {
    document.head.innerHTML = `<style>
      .pai .alvo { display: flex }
      .outro.alvo { visibility: hidden }
      span:is(.alvo, .nada) { color: rgb(1, 2, 3) }
      .alvo:not(.solto) { position: sticky }
      [data-x] { pointer-events: none }
    </style>`;
    document.body.innerHTML = '<div class="pai"><span class="alvo" data-x></span></div><p class="alvo solto"></p>';

    const dentro = getComputedStyle(document.querySelector('span')!);
    expect([dentro.display, dentro.visibility, dentro.color, dentro.position, dentro.pointerEvents])
      .toEqual(['flex', 'visible', 'rgb(1, 2, 3)', 'sticky', 'none']);
    const solto = getComputedStyle(document.querySelector('p')!);
    expect([solto.display, solto.position]).toEqual(['block', '']);

    document.querySelector('p')!.className = 'outro alvo';
    expect(getComputedStyle(document.querySelector('p')!).visibility).toBe('hidden');
    document.head.innerHTML = '';
    document.body.innerHTML = '';
  });
});
