import { render, screen, fireEvent, waitFor } from '@testing-library/angular';
import { ɵSIGNAL as SIGNAL_SYM, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { DialogModule } from '@openng/optimus-ui/dialog';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { AjudaComponent, preencher } from './ajuda.component';

// Em JIT o input() não entra em ɵcmp.inputs: o valor vai direto no nó do signal
function setInput(componente: unknown, nome: string, valor: unknown): void {
  const sinal = (componente as any)[nome];
  const no = sinal[SIGNAL_SYM as symbol];
  no.applyValueToInputSignal(no, valor);
}

function tela(celular: boolean): void {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: celular && query === '(max-width: 767px)',
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
  }));
}

async function montar(valores: Record<string, unknown> = {}, celular = false) {
  tela(celular);
  const resultado = await render(AjudaComponent, { detectChangesOnRender: false });
  setInput(resultado.fixture.componentInstance, 'chave', 'criacao.atributos');
  setInput(resultado.fixture.componentInstance, 'valores', valores);
  resultado.fixture.detectChanges();
  const gatilho = screen.getByRole('button', { name: 'Ajuda: Atributos' });
  const abrir = async () => {
    fireEvent.click(gatilho);
    resultado.fixture.detectChanges();
    await waitFor(() => expect(document.querySelector('.ajuda-conteudo')).toBeTruthy());
  };
  return { ...resultado, gatilho, abrir };
}

const conteudo = () => document.querySelector<HTMLElement>('.ajuda-conteudo');

describe('preencher', () => {
  it('usa o valor, o reserva ou nada, e nunca mostra chaves', () => {
    expect(preencher('Vida de {a|o atributo}.', { a: 'Vigor' })).toBe('Vida de Vigor.');
    expect(preencher('Vida de {a|o atributo}.', {})).toBe('Vida de o atributo.');
    expect(preencher('Vale {n}.', { n: 0 })).toBe('Vale 0.');
    expect(preencher('Vale {n}.', { n: null })).toBe('Vale .');
  });
});

describe('AjudaComponent', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    // Máscaras e overlays vão para o body e sobram de um teste para o outro
    document.body.innerHTML = '';
  });

  it('não põe o conteúdo no DOM antes do toque', async () => {
    const { gatilho } = await montar();

    expect(conteudo()).toBeNull();
    expect(gatilho.getAttribute('aria-expanded')).toBe('false');
    expect(gatilho.getAttribute('type')).toBe('button');
  });

  it('abre no toque com título e texto, e leva o foco ao conteúdo', async () => {
    const { gatilho, abrir } = await montar();

    await abrir();

    expect(conteudo()!.textContent).toContain('Distribua os pontos');
    expect(screen.getByText('Atributos')).toBeTruthy();
    expect(gatilho.getAttribute('aria-expanded')).toBe('true');
    await waitFor(() => expect(document.activeElement).toBe(conteudo()));
  });

  it('usa popover no computador', async () => {
    const { fixture, abrir } = await montar();

    await abrir();

    expect(fixture.nativeElement.querySelector('p-popover')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('p-drawer')).toBeNull();
  });

  it('usa drawer de baixo no celular, com diálogo nomeado e "Entendi"', async () => {
    const { fixture, abrir } = await montar({}, true);

    await abrir();

    expect(fixture.nativeElement.querySelector('p-drawer')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('p-popover')).toBeNull();
    expect(conteudo()!.getAttribute('role')).toBe('dialog');
    expect(screen.getByRole('button', { name: 'Entendi' }).style.minHeight).toBe('44px');
  });

  it.each([false, true])('Esc fecha, devolve o foco e não vaza (celular=%s)', async (celular) => {
    const { gatilho, abrir } = await montar({}, celular);
    const noDocumento = vi.fn();
    document.addEventListener('keydown', noDocumento);
    await abrir();

    fireEvent.keyDown(conteudo()!, { key: 'Escape' });

    await waitFor(() => expect(document.activeElement).toBe(gatilho));
    expect(gatilho.getAttribute('aria-expanded')).toBe('false');
    expect(noDocumento).not.toHaveBeenCalled();
    document.removeEventListener('keydown', noDocumento);
  });

  it.each([false, true])('Esc na ajuda não fecha o p-dialog aberto (celular=%s)', async (celular) => {
    tela(celular);
    const visivel = signal(true);
    const dialogo = await render(
      `<p-dialog [visible]="visivel()" (visibleChange)="visivel.set($event)" [modal]="true">
         <input aria-label="campo" />
       </p-dialog>`,
      { imports: [DialogModule], componentProperties: { visivel } },
    );
    await waitFor(() => expect(screen.getByLabelText('campo')).toBeTruthy());
    const ajuda = TestBed.createComponent(AjudaComponent);
    setInput(ajuda.componentInstance, 'chave', 'criacao.atributos');
    ajuda.detectChanges();

    fireEvent.click(ajuda.nativeElement.querySelector('button'));
    ajuda.detectChanges();
    await waitFor(() => expect(document.activeElement).toBe(conteudo()));
    fireEvent.keyDown(conteudo()!, { key: 'Escape', keyCode: 27, which: 27 });
    await dialogo.fixture.whenStable();

    expect(visivel()).toBe(true);
    expect(ajuda.componentInstance['aberto']()).toBe(false);
  });

  it('"Entendi" fecha e devolve o foco', async () => {
    const { gatilho, abrir } = await montar({}, true);
    await abrir();

    fireEvent.click(screen.getByRole('button', { name: 'Entendi' }));

    await waitFor(() => expect(document.activeElement).toBe(gatilho));
    expect(gatilho.getAttribute('aria-expanded')).toBe('false');
  });

  it('toque fora fecha e devolve o foco (celular)', async () => {
    const { gatilho, abrir } = await montar({}, true);
    await abrir();
    await waitFor(() => expect(document.activeElement).toBe(conteudo()));

    fireEvent.click(document.querySelector('.p-drawer-mask')!);

    await waitFor(() => expect(document.activeElement).toBe(gatilho));
  });

  it('toque fora fecha e devolve o foco (computador)', async () => {
    const { gatilho, abrir } = await montar();
    await abrir();
    await waitFor(() => expect(document.activeElement).toBe(conteudo()));

    fireEvent.click(document.body);

    await waitFor(() => expect(document.activeElement).toBe(gatilho));
    expect(gatilho.getAttribute('aria-expanded')).toBe('false');
  });

  it('tocar direto em um campo fecha sem roubar o cursor', async () => {
    const { gatilho, abrir } = await montar();
    const campo = document.body.appendChild(document.createElement('input'));
    await abrir();
    await waitFor(() => expect(document.activeElement).toBe(conteudo()));

    campo.focus();
    fireEvent.click(campo);

    await waitFor(() => expect(conteudo()).toBeNull());
    expect(gatilho.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(campo);
  });

  it('no celular, o X se chama "Fechar", devolve o foco e a folha interna não prende o leitor', async () => {
    const { gatilho, abrir } = await montar({}, true);
    await abrir();

    expect(conteudo()!.hasAttribute('aria-modal')).toBe(false);
    const x = screen.getByRole('button', { name: 'Fechar' });
    x.focus();
    fireEvent.click(x);

    await waitFor(() => expect(document.activeElement).toBe(gatilho));
  });

  it('abrir outro "?" fecha o anterior', async () => {
    const primeiro = await montar();
    await primeiro.abrir();
    const segundo = TestBed.createComponent(AjudaComponent);
    setInput(segundo.componentInstance, 'chave', 'ficha.vida');
    segundo.detectChanges();

    fireEvent.click(segundo.nativeElement.querySelector('button'));
    primeiro.fixture.detectChanges();

    expect(primeiro.gatilho.getAttribute('aria-expanded')).toBe('false');
  });

  it('não mostra o exemplo quando falta um valor', async () => {
    const { fixture } = await montar();
    setInput(fixture.componentInstance, 'chave', 'ficha.nivel');
    fixture.detectChanges();
    const gatilho = screen.getByRole('button', { name: 'Ajuda: Nível e XP' });

    fireEvent.click(gatilho);
    fixture.detectChanges();
    await waitFor(() => expect(conteudo()).toBeTruthy());

    expect(document.querySelector('.ajuda-exemplo')).toBeNull();
    expect(document.body.textContent).not.toMatch(/[{}]|undefined|null/);
  });

  it('mostra o exemplo com o nome que o jogo usa, inclusive o valor 0', async () => {
    const { fixture } = await montar({ atributoVida: 'Constituição', xp: 0, xpProximo: 1000 });
    setInput(fixture.componentInstance, 'chave', 'ficha.vida');
    fixture.detectChanges();

    fireEvent.click(screen.getByRole('button', { name: 'Ajuda: De onde vem a vida' }));
    fixture.detectChanges();
    await waitFor(() => expect(conteudo()).toBeTruthy());

    expect(conteudo()!.textContent).toContain('Soma Constituição, o nível');
    expect(document.querySelector('.ajuda-exemplo')!.textContent).toContain('Ex.: 18 + 5');
    setInput(fixture.componentInstance, 'chave', 'ficha.nivel');
    fixture.detectChanges();
    expect(document.querySelector('.ajuda-exemplo')!.textContent).toContain('você tem 0 XP');
  });

  it('não envia o formulário nem deixa o toque subir', async () => {
    const { gatilho } = await montar();
    const evento = new MouseEvent('click', { bubbles: true, cancelable: true });
    const noDocumento = vi.fn();
    document.addEventListener('click', noDocumento);

    gatilho.dispatchEvent(evento);

    expect(evento.defaultPrevented).toBe(true);
    expect(noDocumento).not.toHaveBeenCalled();
    document.removeEventListener('click', noDocumento);
  });

  it('dentro de um formulário, o toque não envia o formulário', async () => {
    const { fixture, gatilho } = await montar();
    const form = document.createElement('form');
    const envio = vi.fn((e: Event) => e.preventDefault());
    form.addEventListener('submit', envio);
    document.body.appendChild(form);
    form.appendChild(fixture.nativeElement);

    gatilho.click();

    expect(envio).not.toHaveBeenCalled();
  });
});
