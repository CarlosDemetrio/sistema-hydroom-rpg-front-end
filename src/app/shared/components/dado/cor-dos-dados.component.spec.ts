import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { fireEvent, render, screen } from '@testing-library/angular';

import { PreferenciasDaContaService } from '@core/services/preferencias-da-conta.service';
import { AuthService } from '@services/auth.service';
import { AparenciaDoDado, PADRAO } from './aparencia-do-dado';
import { CorDosDadosComponent } from './cor-dos-dados.component';

const AVISO = 'O número quase não aparece nesta cor.';

describe('CorDosDadosComponent', () => {
  beforeEach(() => localStorage.clear());

  async function abrir() {
    const tela = await render(CorDosDadosComponent, {
      providers: [{ provide: AuthService, useValue: { currentUser: signal({ id: 1 }) } }],
    });
    const servico = TestBed.inject(AparenciaDoDado);
    const esperar = async () => { await tela.fixture.whenStable(); tela.fixture.detectChanges(); };
    return { ...tela, servico, esperar };
  }

  it('cada modelo é uma opção com nome, e um toque escolhe', async () => {
    const { servico, esperar } = await abrir();
    for (const nome of ['Osso', 'Pedra', 'Metal', 'Madeira', 'Sangue', 'Noite', 'Esmeralda', 'Minha cor']) {
      expect(screen.getByRole('radio', { name: nome })).toBeTruthy();
    }
    fireEvent.click(screen.getByRole('radio', { name: 'Noite' }));
    await esperar();
    expect(servico.escolha().modelo).toBe('noite');
  });

  it('número ilegível avisa e "Ajustar número" resolve, sem bloquear', async () => {
    const { servico, esperar, fixture } = await abrir();
    fireEvent.click(screen.getByRole('radio', { name: 'Minha cor' }));
    await esperar();
    expect(screen.queryByText(AVISO)).toBeNull();

    servico.escolher({ modelo: 'minha', corDado: '#203040', corNumero: '#283848' });
    await esperar();
    expect(screen.getByText(AVISO)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Ajustar número' }));
    fixture.detectChanges();
    await esperar();
    expect(screen.queryByText(AVISO)).toBeNull();
    expect(servico.escolha().corDado).toBe('#203040');
    expect(servico.escolha().corNumero).not.toBe('#283848');
  });

  it('a cor do seletor vale logo depois, uma vez só', async () => {
    const { servico, esperar, fixture } = await abrir();
    fireEvent.click(screen.getByRole('radio', { name: 'Minha cor' }));
    await esperar();
    const escolher = vi.spyOn(servico, 'escolher');
    vi.useFakeTimers();
    const c = fixture.componentInstance as unknown as { pintar(campo: string, valor: string): void };
    c.pintar('corDado', 'FF0000');
    c.pintar('corDado', '00FF00');
    vi.advanceTimersByTime(200);
    vi.useRealTimers();
    expect(escolher).toHaveBeenCalledTimes(1);
    expect(servico.escolha().corDado).toBe('#00ff00');
  });

  it('"Voltar ao padrão"', async () => {
    const { servico, esperar } = await abrir();
    fireEvent.click(screen.getByRole('radio', { name: 'Metal' }));
    await esperar();
    fireEvent.click(screen.getByRole('button', { name: 'Voltar ao padrão' }));
    await esperar();
    expect(servico.escolha()).toEqual(PADRAO);
  });

  it('fechar logo depois de mexer no seletor não perde a cor', async () => {
    const { servico, fixture } = await abrir();
    servico.escolher({ modelo: 'minha', corDado: '#111111', corNumero: '#ffffff' });
    (fixture.componentInstance as unknown as { pintar(campo: string, valor: string): void }).pintar('corDado', '#00ff00');
    fixture.destroy();
    expect(servico.escolha().corDado).toBe('#00ff00');
  });

  it('(FE-245) com o dado diferente da conta, oferece usar o da conta', async () => {
    const diferencas = signal({ dado: { modelo: 'noite', corDado: '#0c1026', corNumero: '#ffffff' } });
    const usarDaConta = vi.fn(() => diferencas.set({} as never));
    const { fixture } = await render(CorDosDadosComponent, {
      providers: [
        { provide: AuthService, useValue: { currentUser: signal({ id: 1 }) } },
        { provide: PreferenciasDaContaService, useValue: { diferencas, usarDaConta } },
      ],
    });
    expect(screen.getByText('Este aparelho está diferente da sua conta.')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Usar a da conta' }));
    fixture.detectChanges();

    expect(usarDaConta).toHaveBeenCalledWith(['dado']);
    expect(screen.queryByText('Este aparelho está diferente da sua conta.')).toBeNull();
  });
});
