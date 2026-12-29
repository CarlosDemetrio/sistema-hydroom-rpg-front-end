import { Component, Input, forwardRef } from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { TestBed } from '@angular/core/testing';
import { fireEvent, render, screen } from '@testing-library/angular';
import { InputNumberModule } from 'primeng/inputnumber';
import { of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';

import { FichasApiService } from '@core/services/api/fichas-api.service';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { AjudaComponent } from '@shared/ajuda';
import { FichaNumeroSorteComponent } from './ficha-numero-sorte.component';

// O Vitest daqui não compila input() e output(): o registro é feito à mão
for (const nome of ['fichaId', 'jogoId', 'numero', 'encerrada', 'podeTravar']) {
  Input({ isSignal: true, alias: nome } as Input)(FichaNumeroSorteComponent.prototype, nome);
}

@Component({ selector: 'app-ajuda', template: '' })
class AjudaStub {
  @Input() chave = '';
}

// O p-inputnumber entra em laço no jsdom
@Component({
  // eslint-disable-next-line @angular-eslint/component-selector
  selector: 'p-inputnumber',
  template: '<input aria-label="Número" (input)="mudou(+$any($event.target).value)" />',
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => CampoStub), multi: true }],
})
class CampoStub implements ControlValueAccessor {
  @Input() inputId = '';
  @Input() inputmode = '';
  @Input() min?: number;
  @Input() max?: number;
  mudou: (v: number) => void = () => undefined;
  writeValue(): void { return; }
  registerOnChange(fn: (v: number) => void): void { this.mudou = fn; }
  registerOnTouched(): void { return; }
}

async function montar({ numero = null as number | null, encerrada = false, faces = 20 as number | null, falha = false, travado = false, podeTravar = false } = {}) {
  const definirNumeroSorte = vi.fn(() =>
    falha ? throwError(() => ({ error: { message: 'Escolha um número de 1 a 20.' } })) : of({}));
  const mudou = vi.fn();
  TestBed.overrideComponent(FichaNumeroSorteComponent, {
    remove: { imports: [AjudaComponent, InputNumberModule] },
    add: { imports: [AjudaStub, CampoStub] },
  });
  const tela = await render(FichaNumeroSorteComponent, {
    inputs: { fichaId: 3, jogoId: 10, numero, encerrada, podeTravar },
    on: { mudou },
    providers: [
      { provide: FichasApiService, useValue: { definirNumeroSorte } },
      { provide: PartesJogoService, useValue: { dadoDosTestes: () => faces, numeroSorteTravado: () => travado } },
    ],
  });
  const tocar = (name: string) => {
    fireEvent.click(screen.getByRole('button', { name }));
    tela.fixture.detectChanges();
  };
  return { tela, tocar, definirNumeroSorte, mudou };
}

describe('FichaNumeroSorteComponent', () => {
  it('sem número: "Ainda não definido"; definir e salvar', async () => {
    const { tocar, definirNumeroSorte, mudou } = await montar();
    expect(screen.getByText('Ainda não definido')).toBeTruthy();
    tocar('Definir');
    expect(screen.queryByRole('button', { name: 'Tirar' })).toBeNull();
    fireEvent.input(screen.getByRole('textbox', { name: 'Número' }), { target: { value: '8' } });
    tocar('Salvar');
    expect(definirNumeroSorte).toHaveBeenCalledWith(3, 8);
    expect(mudou).toHaveBeenCalledOnce();
  });

  it('com número: mostra, muda e tira', async () => {
    const { tocar, definirNumeroSorte } = await montar({ numero: 8 });
    expect(screen.getByText('8')).toBeTruthy();
    tocar('Mudar');
    tocar('Tirar');
    expect(definirNumeroSorte).toHaveBeenCalledWith(3, null);
  });

  it('o erro do servidor fica no diálogo', async () => {
    const { tocar, mudou } = await montar({ numero: 8, falha: true });
    tocar('Mudar');
    tocar('Salvar');
    expect(screen.getByRole('alert').textContent).toContain('Escolha um número de 1 a 20.');
    expect(mudou).not.toHaveBeenCalled();
  });

  it('ficha encerrada só lê', async () => {
    await montar({ numero: 8, encerrada: true });
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('travado e já escolhido: o jogador só lê, e lê por quê', async () => {
    const { tela } = await montar({ numero: 8, travado: true, podeTravar: true });
    expect(screen.queryByRole('button')).toBeNull();
    expect(tela.container.textContent).toContain('Só o Mestre muda.');
  });

  it('travado, sem número: a primeira escolha passa, com o aviso', async () => {
    const { tocar } = await montar({ travado: true, podeTravar: true });
    tocar('Definir');
    expect(screen.getByText('Depois de salvar, só o Mestre muda.')).toBeTruthy();
  });

  it.each([
    ['o Mestre ou o rascunho', true, false],
    ['o jogo sem trava', false, true],
  ])('%s muda como antes, sem aviso', async (_caso, travado, podeTravar) => {
    const { tocar } = await montar({ numero: 8, travado, podeTravar });
    tocar('Mudar');
    expect(screen.queryByText('Depois de salvar, só o Mestre muda.')).toBeNull();
    expect(screen.queryByText('Só o Mestre muda.')).toBeNull();
  });

  it('dado desligado: nada aparece', async () => {
    const { tela } = await montar({ faces: null });
    expect(tela.container.textContent!.trim()).toBe('');
  });
});
