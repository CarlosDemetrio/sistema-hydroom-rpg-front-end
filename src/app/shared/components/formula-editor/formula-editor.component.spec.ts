/**
 * FormulaEditorComponent — Spec
 *
 * NOTA JIT: em Vitest sem o plugin Angular, `input()` não registra entradas no
 * ɵcmp.inputs; o valor é definido direto no nó do signal (ɵSIGNAL).
 */

import { ɵSIGNAL as SIGNAL_SYM } from '@angular/core';
import { render } from '@testing-library/angular';
import { vi } from 'vitest';

import { FormulaEditorComponent, VariavelDinamica } from './formula-editor.component';
import { avaliarFormula } from './formula-parser';

// ============================================================
// Helper: seta o valor de um signal input diretamente via nó interno
// Necessário em JIT porque input() não é registrado em ɵcmp.inputs
// ============================================================

function setSignalInput<T>(component: unknown, inputName: string, value: T): void {
  const signalFn = (component as Record<string, unknown>)[inputName];
  if (signalFn && (signalFn as Record<symbol, unknown>)[SIGNAL_SYM as symbol]) {
    const node = (signalFn as Record<symbol, unknown>)[SIGNAL_SYM as symbol] as {
      applyValueToInputSignal: (node: unknown, v: T) => void;
    };
    node.applyValueToInputSignal(node, value);
  }
}

// ============================================================
// Helper: render
// ============================================================

async function criarFixture(overrides: {
  formula?: string;
  variaveisFixas?: string[];
  variaveisDinamicas?: VariavelDinamica[];
  label?: string;
  placeholder?: string;
  disabled?: boolean;
  valoresExemplo?: Record<string, number>;
  fraseResultado?: string;
  tabelaNiveis?: { variavel: string; ate: number };
  textoVazio?: string;
  arredondarParaCima?: boolean;
} = {}) {
  const result = await render(FormulaEditorComponent, { detectChangesOnRender: false });
  const component = result.fixture.componentInstance;

  const { formula, ...entradas } = overrides;
  for (const [nome, valor] of Object.entries(entradas)) {
    setSignalInput(component, nome, valor);
  }
  if (formula !== undefined) component.formula.set(formula);

  const atualizar = async () => {
    result.fixture.detectChanges();
    await result.fixture.whenStable();
    result.fixture.detectChanges();
  };
  await atualizar();

  const el = result.fixture.nativeElement as HTMLElement;
  const texto = () => (el.textContent ?? '').replace(/\s+/g, ' ').trim();
  const botoes = () => Array.from(el.querySelectorAll('[data-testid="variaveis"] button'));

  return { fixture: result.fixture, component, el, texto, botoes, atualizar };
}

// ============================================================
// Testes
// ============================================================

describe('FormulaEditorComponent', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  // ----------------------------------------------------------
  // 1. Renderização básica (sem InputNumber no template)
  // ----------------------------------------------------------

  describe('renderização básica', () => {
    it('deve criar o componente sem erros', async () => {
      const { component } = await criarFixture();
      expect(component).toBeTruthy();
    });

    it('deve exibir o label padrão "Fórmula"', async () => {
      const { fixture } = await criarFixture();
      const label = fixture.nativeElement.querySelector('label');
      expect(label?.textContent?.trim()).toBe('Fórmula');
    });

    it('deve exibir o label customizado quando informado', async () => {
      const { fixture } = await criarFixture({ label: 'Fórmula de Ímpeto' });
      const label = fixture.nativeElement.querySelector('label');
      expect(label?.textContent?.trim()).toBe('Fórmula de Ímpeto');
    });

    it('deve renderizar o input com font-family monospace', async () => {
      const { fixture } = await criarFixture();
      const input = fixture.nativeElement.querySelector('input') as HTMLInputElement;
      expect(input).toBeTruthy();
      expect(input?.style.fontFamily).toContain('monospace');
    });

    it('deve exibir o placeholder informado', async () => {
      const { fixture } = await criarFixture({ placeholder: 'Ex: total / 10' });
      const input = fixture.nativeElement.querySelector('input') as HTMLInputElement;
      expect(input?.placeholder).toBe('Ex: total / 10');
    });

    it('deve iniciar com fórmula vazia por padrão', async () => {
      const { component } = await criarFixture();
      expect(component.formula()).toBe('');
    });

    it('deve refletir o valor inicial da fórmula setado via model.set()', async () => {
      const { component } = await criarFixture({ formula: 'total / 10' });
      expect(component.formula()).toBe('total / 10');
    });

    it('usa o rótulo visível como nome do campo', async () => {
      const { el } = await criarFixture({ label: 'Fórmula de Ímpeto' });
      const input = el.querySelector('input') as HTMLInputElement;
      expect(input.hasAttribute('aria-label')).toBe(false);
      expect(el.querySelector('label')!.getAttribute('for')).toBe(input.id);
    });

    it('liga a mensagem de erro ao campo', async () => {
      const { el, component, atualizar } = await criarFixture();
      const input = el.querySelector('input') as HTMLInputElement;
      expect(input.hasAttribute('aria-describedby')).toBe(false);

      component.formula.set('2 +');
      await atualizar();
      const id = input.getAttribute('aria-describedby')!;
      expect(el.querySelector(`#${id}`)?.textContent).toContain('Falta um número');
    });
  });

  // ----------------------------------------------------------
  // 2. Estado disabled
  // ----------------------------------------------------------

  describe('estado disabled', () => {
    it('deve desabilitar o input quando disabled=true', async () => {
      const { fixture } = await criarFixture({ disabled: true });
      const input = fixture.nativeElement.querySelector('input') as HTMLInputElement;
      expect(input.disabled).toBe(true);
    });

    it('não deve desabilitar o input quando disabled=false', async () => {
      const { fixture } = await criarFixture({ disabled: false });
      const input = fixture.nativeElement.querySelector('input') as HTMLInputElement;
      expect(input.disabled).toBe(false);
    });
  });

  // ----------------------------------------------------------
  // 3. Variáveis e funções como botões
  // ----------------------------------------------------------

  describe('botões de variáveis', () => {
    it('mostra o nome das variáveis fixas e sigla com nome das dinâmicas', async () => {
      const { botoes } = await criarFixture({
        variaveisFixas: ['total', 'nivel'],
        variaveisDinamicas: [{ sigla: 'FOR', label: 'Força' }],
      });
      expect(botoes().map((b) => b.textContent?.trim())).toEqual(['Total', 'Nível', 'FOR Força']);
    });

    it('insere a sigla ao tocar no botão', async () => {
      const { component, botoes } = await criarFixture({ variaveisFixas: ['nivel'] });
      (botoes()[0] as HTMLButtonElement).click();
      expect(component.formula()).toBe('nivel');
    });

    it('não repete botões quando não há variáveis', async () => {
      const { botoes } = await criarFixture();
      expect(botoes()).toHaveLength(0);
    });

    it('oferece só funções que o back calcula', async () => {
      const { el } = await criarFixture();
      const funcoes = Array.from(el.querySelectorAll('[data-testid="funcoes"] button'));
      expect(funcoes.map((b) => b.textContent?.trim())).toEqual(['min( , )', 'max( , )', 'floor( )']);
    });
  });

  // ----------------------------------------------------------
  // 4. Exemplo em frase e tabela por nível
  // ----------------------------------------------------------

  describe('exemplo', () => {
    it('aceita min(total / 20, 3) e mostra o resultado', async () => {
      const { texto } = await criarFixture({
        formula: 'min(total / 20, 3)',
        variaveisFixas: ['total'],
        valoresExemplo: { total: 80 },
        fraseResultado: 'o ímpeto é',
      });
      expect(texto()).toContain('Com total 80, o ímpeto é 3.');
      expect(texto()).toContain('Fórmula válida');
    });

    it('usa total 10, atributo 10 e nível 1 como valores iniciais', async () => {
      const { texto } = await criarFixture({
        formula: 'total + FOR + nivel',
        variaveisFixas: ['total', 'nivel'],
        variaveisDinamicas: [{ sigla: 'FOR', label: 'Força' }],
      });
      expect(texto()).toContain('Com total 10, FOR 10 e nível 1, o resultado é 21.');
    });

    it('muda a frase ao tocar em mais no valor de exemplo', async () => {
      const { texto, el, atualizar } = await criarFixture({
        formula: 'total / 10',
        variaveisFixas: ['total'],
      });
      (el.querySelector('button[aria-label="Aumentar total"]') as HTMLButtonElement).click();
      await atualizar();
      expect(texto()).toContain('Com total 11, o resultado é 1,1.');
    });

    it('aceita sigla em minúsculas e funções em maiúsculas, como o back', async () => {
      const { texto } = await criarFixture({
        formula: 'MAX(for, 2)',
        variaveisDinamicas: [{ sigla: 'FOR', label: 'Força' }],
      });
      expect(texto()).toContain('o resultado é 10.');
    });

    it('mostra 2, 4, 6 na tabela por nível', async () => {
      const { el } = await criarFixture({
        formula: 'nivel_vantagem * 2',
        variaveisFixas: ['nivel_vantagem'],
        tabelaNiveis: { variavel: 'nivel_vantagem', ate: 3 },
      });
      const linhas = Array.from(el.querySelectorAll('[data-testid="tabela-niveis"] li'));
      expect(linhas.map((l) => l.textContent?.replace(/\s+/g, ' ').trim())).toEqual([
        'Nível 1: 2',
        'Nível 2: 4',
        'Nível 3: 6',
      ]);
    });

    it('limita a tabela a 10 níveis', async () => {
      const { el } = await criarFixture({
        formula: 'nivel_vantagem',
        variaveisFixas: ['nivel_vantagem'],
        tabelaNiveis: { variavel: 'nivel_vantagem', ate: 25 },
      });
      expect(el.querySelectorAll('[data-testid="tabela-niveis"] li')).toHaveLength(10);
    });

    it('deixa o valor de exemplo vazio enquanto se digita outro', async () => {
      const { el, texto, atualizar } = await criarFixture({
        formula: 'total',
        variaveisFixas: ['total'],
      });
      const campo = el.querySelector('input[type="number"]') as HTMLInputElement;
      const digitar = async (valor: string) => {
        campo.value = valor;
        campo.dispatchEvent(new Event('input'));
        await atualizar();
      };

      await digitar('8');
      await digitar('');
      expect(campo.value).toBe('');
      await digitar('80');
      expect(campo.value).toBe('80');
      expect(texto()).toContain('Com total 80, o resultado é 80.');

      await digitar('');
      campo.dispatchEvent(new Event('blur'));
      await atualizar();
      expect(campo.value).toBe('10');
    });

    it('arredonda para cima no exemplo quando pedido', async () => {
      const exemplo = await criarFixture({
        formula: 'total / 3',
        variaveisFixas: ['total'],
        arredondarParaCima: true,
      });
      expect(exemplo.texto()).toContain('Com total 10, o resultado é 4.');
    });

    it('arredonda para cima na tabela quando pedido', async () => {
      const tabela = await criarFixture({
        formula: 'nivel_vantagem / 2',
        variaveisFixas: ['nivel_vantagem'],
        tabelaNiveis: { variavel: 'nivel_vantagem', ate: 3 },
        arredondarParaCima: true,
      });
      const linhas = Array.from(tabela.el.querySelectorAll('[data-testid="tabela-niveis"] strong'));
      expect(linhas.map((l) => l.textContent)).toEqual(['1', '1', '2']);
    });

    it('diz o efeito do campo vazio', async () => {
      const { texto } = await criarFixture({ textoVazio: 'Sem fórmula, este bônus vale 0.' });
      expect(texto()).toContain('Sem fórmula, este bônus vale 0.');
    });
  });

  // ----------------------------------------------------------
  // 5. Erros em português
  // ----------------------------------------------------------

  describe('erros', () => {
    const casos: [string, string][] = [
      ['FOR +', 'Falta um número depois do +.'],
      ['XYZ * 2', 'A sigla XYZ não existe neste jogo.'],
      ['nivel * 2', 'nivel não pode ser usado nesta fórmula.'],
      ['FOR / 0', 'Divide por zero.'],
      ['(FOR + 1', 'Falta fechar um parêntese.'],
      ['FOR 2', 'Falta um sinal entre FOR e 2. Para multiplicar, use *.'],
      ['2FOR', 'Falta um sinal entre 2 e FOR. Para multiplicar, use *.'],
      ['min(FOR)', 'min precisa de 2 valores separados por vírgula.'],
      ['FOR * 1,5', 'Use ponto nos números decimais (1.5), não vírgula.'],
      ['xpto(FOR)', 'A função xpto não existe. Use min, max, floor, ceil, abs ou sqrt.'],
    ];

    it.each(casos)('%s', async (formula, mensagem) => {
      const { texto, component } = await criarFixture({
        formula,
        variaveisDinamicas: [{ sigla: 'FOR', label: 'Força' }],
      });
      expect(texto()).toContain(mensagem);
      expect(texto()).not.toContain('Fórmula válida');
      expect(component).toBeTruthy();
    });

    it('avisa o pai quando a fórmula carregada de fora é inválida', async () => {
      const { component, atualizar } = await criarFixture({ variaveisFixas: ['total'] });
      const spy = vi.fn();
      component.validationChange.subscribe(spy);
      component.formula.set('total +');
      await atualizar();
      expect(spy).toHaveBeenLastCalledWith(false);
    });

    it('não acusa divisão por zero que depende do valor das variáveis', async () => {
      const { texto } = await criarFixture({
        formula: 'total / (nivel - 1)',
        variaveisFixas: ['total', 'nivel'],
      });
      expect(texto()).toContain('Fórmula válida');
      expect(texto()).toContain('Com esses valores, a conta divide por zero.');
    });
  });

  // ----------------------------------------------------------
  // 7. inserirVariavel
  // ----------------------------------------------------------

  describe('inserirVariavel', () => {
    it('deve inserir variável ao final da fórmula quando não há input nativo com cursor', async () => {
      const { component } = await criarFixture({ variaveisFixas: ['total'] });
       
      (component as any).inserirVariavel('total');
      expect(component.formula()).toContain('total');
    });

    it('não deve alterar a fórmula quando disabled=true', async () => {
      const { component } = await criarFixture({
        variaveisFixas: ['total'],
        disabled: true,
      });
       
      (component as any).inserirVariavel('total');
      expect(component.formula()).toBe('');
    });

    it('deve concatenar com separador quando fórmula não termina em espaço', async () => {
      const { component } = await criarFixture({
        variaveisFixas: ['total', 'nivel'],
      });
      component.formula.set('nivel');
       
      (component as any).inserirVariavel('total');
      const resultado = component.formula();
      expect(resultado).toContain('nivel');
      expect(resultado).toContain('total');
    });

    it('não deve inserir espaço duplo quando fórmula já termina com espaço', async () => {
      const { component } = await criarFixture({
        variaveisFixas: ['total'],
      });
      component.formula.set('nivel ');
       
      (component as any).inserirVariavel('total');
      expect(component.formula()).not.toContain('  ');
    });

    it('deve disparar validação após inserir variável', async () => {
      const { component } = await criarFixture({
        variaveisFixas: ['total'],
      });
      const validationSpy = vi.fn();
      component.validationChange.subscribe(validationSpy);

       
      (component as any).inserirVariavel('total');

      expect(validationSpy).toHaveBeenCalled();
    });
  });

  // ----------------------------------------------------------
  // 8. validarFormula
  // ----------------------------------------------------------

  describe('validarFormula', () => {
    it('deve emitir validationChange=true para fórmula vazia', async () => {
      const { component } = await criarFixture({ variaveisFixas: ['total'] });
      const spy = vi.fn();
      component.validationChange.subscribe(spy);

       
      (component as any).validarFormula('');

      expect(spy).toHaveBeenCalledWith(true);
    });

    it('deve emitir validationChange=true para fórmula válida', async () => {
      const { component } = await criarFixture({ variaveisFixas: ['total', 'nivel'] });
      const spy = vi.fn();
      component.validationChange.subscribe(spy);

       
      (component as any).validarFormula('(total + nivel) / 2');

      expect(spy).toHaveBeenCalledWith(true);
    });

    it('deve emitir validationChange=false para variável desconhecida', async () => {
      const { component } = await criarFixture({ variaveisFixas: ['total'] });
      const spy = vi.fn();
      component.validationChange.subscribe(spy);

       
      (component as any).validarFormula('DESCONHECIDA / 2');

      expect(spy).toHaveBeenCalledWith(false);
    });

    it('deve emitir validationChange=false para sintaxe inválida', async () => {
      const { component } = await criarFixture({ variaveisFixas: ['total'] });
      const spy = vi.fn();
      component.validationChange.subscribe(spy);

       
      (component as any).validarFormula('total ++ 2');

      expect(spy).toHaveBeenCalledWith(false);
    });

    it('deve setar validationError com a sigla desconhecida', async () => {
      const { component, fixture } = await criarFixture({ variaveisFixas: ['total'] });

       
      (component as any).validarFormula('XPTO / 2');
      fixture.detectChanges();

       
      const erro = (component as any).validationError();
      expect(erro).toContain('XPTO');
    });

    it('deve limpar validationError ao corrigir a fórmula', async () => {
      const { component, fixture } = await criarFixture({ variaveisFixas: ['total'] });

       
      (component as any).validarFormula('INVALIDA / 2');
       
      (component as any).validarFormula('total / 2');
      fixture.detectChanges();

       
      expect((component as any).validationError()).toBeNull();
    });
  });

  // ----------------------------------------------------------
  // 9. onFormulaInput + debounce
  // ----------------------------------------------------------

  describe('onFormulaInput com debounce', () => {
    // NOTA: vi.useFakeTimers() é chamado APÓS criarFixture() em cada teste,
    // porque fixture.whenStable() trava quando os timers já estão falsos
    // (Zone.js aguarda macrotasks que nunca resolvem com fake timers ativos).

    it('deve atualizar o signal formula imediatamente ao digitar', async () => {
      const { component } = await criarFixture({ variaveisFixas: ['total'] });
      vi.useFakeTimers();

       
      (component as any).onFormulaInput('total / 2');

      expect(component.formula()).toBe('total / 2');
    });

    it('deve disparar validação após 600ms de debounce', async () => {
      // Usa fórmula sem nomes de variáveis para que todasVariaveis().length === 0
      // e o bloco @if do preview NÃO renderize p-inputNumber (evita NG0303).
      const { component } = await criarFixture();
      vi.useFakeTimers();
      const spy = vi.fn();
      component.validationChange.subscribe(spy);

       
      (component as any).onFormulaInput('1 + 2');

      expect(spy).not.toHaveBeenCalled();

      vi.advanceTimersByTime(600);

      expect(spy).toHaveBeenCalledWith(true);
    });

    it('deve cancelar o timer anterior ao receber novo input antes de 600ms', async () => {
      // Usa fórmulas sem nomes de variáveis pelo mesmo motivo acima.
      const { component } = await criarFixture();
      vi.useFakeTimers();
      const spy = vi.fn();
      component.validationChange.subscribe(spy);

       
      (component as any).onFormulaInput('1 + 2');
      vi.advanceTimersByTime(300);

       
      (component as any).onFormulaInput('1 + 3');
      vi.advanceTimersByTime(600);

      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy).toHaveBeenCalledWith(true);
    });

    it('deve emitir validationChange=true imediatamente ao limpar a fórmula (sem aguardar debounce)', async () => {
      const { component } = await criarFixture({
        variaveisFixas: ['total'],
      });
      component.formula.set('total / 2');
      vi.useFakeTimers();
      const spy = vi.fn();
      component.validationChange.subscribe(spy);

       
      (component as any).onFormulaInput('');

      // Sem avançar timer — deve ter emitido imediatamente
      expect(spy).toHaveBeenCalledWith(true);
    });
  });

  // ----------------------------------------------------------
  // 10. Exibição de erro no template
  // ----------------------------------------------------------

  describe('mensagem de erro no template', () => {
    it('não deve exibir p-message quando não há erro', async () => {
      const { fixture } = await criarFixture({ variaveisFixas: ['total'] });
      const mensagem = fixture.nativeElement.querySelector('p-message');
      expect(mensagem).toBeNull();
    });

    it('deve exibir p-message quando há validationError', async () => {
      const { component, fixture } = await criarFixture({ variaveisFixas: ['total'] });

       
      (component as any).validarFormula('INVALIDA / 2');
      fixture.detectChanges();

      const mensagem = fixture.nativeElement.querySelector('p-message');
      expect(mensagem).not.toBeNull();
    });
  });
});

describe('avaliarFormula (parser)', () => {
  const vars = { total: 10, nivel: 3, FOR: 5 };

  it.each<[string, number]>([
    ['total + nivel', 13],
    ['(total + nivel) / 2', 6.5],
    ['total + nivel * 2', 16],
    ['-2 ^ 2', -4],
    ['2 ^ 3 ^ 2', 512],
    ['2 * -1', -2],
    ['total % nivel', 1],
    ['total / 3', 3.33],
    ['ceil(total / 3) + floor(total / 3)', 7],
    ['sqrt(abs(-16))', 4],
    ['min(FOR, nivel) + max(FOR, nivel)', 8],
  ])('%s = %s', (formula, esperado) => {
    expect(avaliarFormula(formula, vars)).toEqual({ ok: true, resultado: esperado });
  });

  it('acusa divisão por zero causada pelos valores', () => {
    expect(avaliarFormula('total / nivel', { total: 10, nivel: 0 })).toEqual({
      ok: false,
      erro: 'Divide por zero.',
    });
  });

  it.each(['min(1 / (nivel - 3), 3)', '1 / (1 / (nivel - 3))', 'total % (nivel - 3)'])(
    'não engole a divisão por zero de %s',
    (formula) => {
      expect(avaliarFormula(formula, vars)).toEqual({ ok: false, erro: 'Divide por zero.' });
    },
  );

  it('devolve 0 para conta sem resultado, como o back', () => {
    expect(avaliarFormula('sqrt(-1)', vars)).toEqual({ ok: true, resultado: 0 });
  });

  it('não chama de divisão por zero o que é grande demais', () => {
    expect(avaliarFormula('log(0)', vars).erro).toBe('O resultado é grande demais.');
  });

  it.each<[string, number]>([
    ['pow(2, 3)', 8],
    ['log(exp(2))', 2],
    ['log10(100) + log2(8) + log1p(0)', 5],
    ['cbrt(27) + signum(-4) + expm1(0)', 2],
    ['sin(0) + cos(0) + tan(0)', 1],
    ['asin(0) + acos(1) + atan(0)', 0],
    ['sinh(0) + cosh(0) + tanh(0)', 1],
    ['cot(1)', 0.64],
  ])('aceita a função do back em %s', (formula, esperado) => {
    expect(avaliarFormula(formula, vars)).toEqual({ ok: true, resultado: esperado });
  });

  it.each(['total ++ 2', 'Min(1, 2)', 'alert(1)', 'total.constructor', '()', '2 )'])(
    'recusa %s',
    (formula) => {
      expect(avaliarFormula(formula, vars).ok).toBe(false);
    },
  );
});
