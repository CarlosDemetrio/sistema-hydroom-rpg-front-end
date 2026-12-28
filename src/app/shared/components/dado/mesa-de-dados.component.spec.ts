import { TestBed } from '@angular/core/testing';
import { ComponentFixture } from '@angular/core/testing';
import { signal } from '@angular/core';

import type { DadoRolado } from '@core/calculo/sorteio';
import { ThemeService } from '@services/theme.service';
import { AparenciaDoDado, PADRAO, desenhoDe } from './aparencia-do-dado';
import { MesaDeDadosComponent } from './mesa-de-dados.component';

const falso = vi.hoisted(() => ({
  tem3d: true,
  semArquivo: false,
  mesas: 0,
  rolar: vi.fn(),
  pular: vi.fn(),
  fecha: vi.fn(),
}));

vi.mock('./desenho-dados', () => ({
  get TEM_3D() {
    if (falso.semArquivo) throw new Error('arquivo não baixou');
    return falso.tem3d;
  },
  MesaA: class {
    constructor() { falso.mesas++; }
    rolar = falso.rolar;
    pular = falso.pular;
    fecha = falso.fecha;
  },
}));

const dado = (faces: number, valor = 1): DadoRolado => ({ faces, valor, fora: false });

describe('MesaDeDadosComponent', () => {
  let fixture: ComponentFixture<MesaDeDadosComponent>;
  let mesa: MesaDeDadosComponent;
  const temaId = signal('escama');
  const escolha = signal(PADRAO);
  let reduzido = false;
  const vibrar = vi.fn();

  beforeEach(() => {
    Object.assign(falso, { tem3d: true, semArquivo: false, mesas: 0 });
    for (const f of [falso.rolar, falso.pular, falso.fecha, vibrar]) f.mockReset();
    falso.rolar.mockResolvedValue(undefined);
    reduzido = false;
    temaId.set('escama');
    escolha.set(PADRAO);
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: reduzido && q.includes('reduced-motion') }));
    Object.defineProperty(navigator, 'vibrate', { value: vibrar, configurable: true });
    TestBed.configureTestingModule({
      providers: [
        { provide: ThemeService, useValue: { temaId, isDarkMode: signal(true) } },
        { provide: AparenciaDoDado, useValue: { escolha } },
      ],
    });
    fixture = TestBed.createComponent(MesaDeDadosComponent);
    fixture.detectChanges();
    mesa = fixture.componentInstance;
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('passa os números exatamente como foram sorteados e vibra no fim', async () => {
    const dados = [dado(20, 17), dado(100, 100), dado(10, 10)];
    await mesa.rolar(dados);
    expect(falso.rolar).toHaveBeenCalledWith(dados, 'escama', false, desenhoDe(PADRAO));
    expect(vibrar).toHaveBeenCalledWith(12);
    expect(mesa.rolando).toBe(false);
  });

  it('usa a mesma mesa em duas rolagens', async () => {
    await mesa.rolar([dado(6)]);
    await mesa.rolar([dado(8)]);
    expect(falso.mesas).toBe(1);
    expect(falso.rolar).toHaveBeenCalledTimes(2);
  });

  it('com movimento reduzido pede o resultado direto, sem vibrar', async () => {
    reduzido = true;
    await mesa.rolar([dado(6)]);
    expect(falso.rolar.mock.calls[0][2]).toBe(true);
    expect(vibrar).not.toHaveBeenCalled();
  });

  it('resolve sem desenhar quando não há WebGL2', async () => {
    falso.tem3d = false;
    await mesa.rolar([dado(6)]);
    expect(falso.mesas).toBe(0);
  });

  it('resolve quando o arquivo não baixa', async () => {
    falso.semArquivo = true;
    await mesa.rolar([dado(6)]);
    expect(falso.mesas).toBe(0);
    expect(mesa.rolando).toBe(false);
  });

  it('resolve quando a biblioteca dá erro', async () => {
    falso.rolar.mockRejectedValue(new Error('quebrou'));
    await mesa.rolar([dado(6)]);
    expect(mesa.rolando).toBe(false);
  });

  it('não desenha 13 peças (d100 conta duas) nem um d37, e limpa a mesa', async () => {
    await mesa.rolar([dado(6)]);
    await mesa.rolar([...Array.from({ length: 11 }, () => dado(6)), dado(100)]);
    await mesa.rolar([dado(6), dado(37)]);
    expect(falso.rolar).toHaveBeenCalledTimes(1);
    expect(falso.fecha).toHaveBeenCalledTimes(2);
  });

  it('desenha 12 peças', async () => {
    await mesa.rolar([...Array.from({ length: 10 }, () => dado(6)), dado(100)]);
    expect(falso.rolar).toHaveBeenCalledTimes(1);
  });

  it('pular durante o download resolve já, e o dado aparece parado quando chega', async () => {
    const promessa = mesa.rolar([dado(6)]);
    mesa.pular();
    expect(mesa.rolando).toBe(false);
    await promessa;
    await vi.waitFor(() => expect(falso.rolar).toHaveBeenCalled());
    expect(falso.rolar.mock.calls[0][2]).toBe(true);
    expect(vibrar).not.toHaveBeenCalled();
  });

  it('resolve depois de 4 segundos mesmo que o desenho nunca termine', async () => {
    falso.rolar.mockReturnValue(new Promise(() => undefined));
    vi.useFakeTimers();
    let resolvido = false;
    void mesa.rolar([dado(6)]).then(() => { resolvido = true; });
    await vi.advanceTimersByTimeAsync(3999);
    expect(resolvido).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(resolvido).toBe(true);
    expect(mesa.rolando).toBe(false);
  });

  it('resolve ao ser destruída no meio e fecha o desenho', async () => {
    falso.rolar.mockReturnValue(new Promise(() => undefined));
    const promessa = mesa.rolar([dado(6)]);
    await vi.waitFor(() => expect(falso.rolar).toHaveBeenCalled());
    fixture.destroy();
    await promessa;
    expect(falso.fecha).toHaveBeenCalled();
  });

  it('resolve quando a aba do navegador some', async () => {
    falso.rolar.mockReturnValue(new Promise(() => undefined));
    const promessa = mesa.rolar([dado(6)]);
    await vi.waitFor(() => expect(falso.rolar).toHaveBeenCalled());
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
    document.dispatchEvent(new Event('visibilitychange'));
    await promessa;
    expect(falso.pular).toHaveBeenCalled();
    vi.restoreAllMocks();
  });

  it('redesenha parado, com o mesmo número, quando o tema muda', async () => {
    const dados = [dado(20, 7)];
    await mesa.rolar(dados);
    temaId.set('runa');
    fixture.detectChanges();
    await vi.waitFor(() => expect(falso.rolar).toHaveBeenCalledTimes(2));
    expect(falso.rolar.mock.calls[1]).toEqual([dados, 'runa', true, desenhoDe(PADRAO)]);
  });

  it('trocar a cor redesenha parado, com o mesmo número', async () => {
    const dados = [dado(20, 7)];
    await mesa.rolar(dados);
    const noite = { modelo: 'noite' as const, corDado: '#151a3a', corNumero: '#cfe0ff' };
    escolha.set(noite);
    fixture.detectChanges();
    await vi.waitFor(() => expect(falso.rolar).toHaveBeenCalledTimes(2));
    expect(falso.rolar.mock.calls[1]).toEqual([dados, 'escama', true, desenhoDe(noite)]);
  });

  it('a prévia mostra um d20 parado e depois devolve o que estava na mesa', async () => {
    const dados = [dado(6, 3), dado(8, 5)];
    await mesa.rolar(dados);
    mesa.previa(true);
    await vi.waitFor(() => expect(falso.rolar).toHaveBeenCalledTimes(2));
    expect(falso.rolar.mock.calls[1][0]).toEqual([{ faces: 20, valor: 20, fora: false }]);
    expect(falso.rolar.mock.calls[1][2]).toBe(true);
    mesa.previa(false);
    await vi.waitFor(() => expect(falso.rolar).toHaveBeenCalledTimes(3));
    expect(falso.rolar.mock.calls[2][0]).toEqual(dados);
  });

  it('fechar a prévia com a mesa vazia deixa a mesa vazia', async () => {
    mesa.previa(true);
    await vi.waitFor(() => expect(falso.rolar).toHaveBeenCalledTimes(1));
    mesa.previa(false);
    expect(falso.fecha).toHaveBeenCalled();
    expect(falso.rolar).toHaveBeenCalledTimes(1);
  });

  it('o d1000 são três peças no limite da mesa', async () => {
    const seis = (n: number) => Array.from({ length: n }, () => dado(6));
    await mesa.rolar([...seis(10), dado(1000, 347)]);
    expect(falso.rolar).not.toHaveBeenCalled();
    await mesa.rolar([...seis(9), dado(1000, 347)]);
    expect(falso.rolar).toHaveBeenCalledTimes(1);
  });

  it('abrir a cor antes de o 3D carregar: ao fechar volta o dado rolado', async () => {
    const dados = [dado(6, 3)];
    const rolagem = mesa.rolar(dados);
    mesa.previa(true);
    await rolagem;
    await vi.waitFor(() => expect(falso.rolar).toHaveBeenCalled());
    mesa.previa(false);
    await vi.waitFor(() => expect(falso.rolar.mock.calls.at(-1)![0]).toEqual(dados));
    expect(falso.fecha).not.toHaveBeenCalled();
  });

  it('(FE-230B) limpar fecha o 3D, resolve a rolagem em curso e a seguinte abre de novo', async () => {
    falso.rolar.mockReturnValue(new Promise(() => undefined));
    const promessa = mesa.rolar([dado(6)]);
    await vi.waitFor(() => expect(falso.rolar).toHaveBeenCalled());
    expect(mesa.temDado).toBe(true);
    mesa.limpar();
    await promessa;
    expect(mesa.rolando).toBe(false);
    expect(mesa.temDado).toBe(false);
    expect(falso.fecha).toHaveBeenCalledTimes(1);

    falso.rolar.mockResolvedValue(undefined);
    await mesa.rolar([dado(8)]);
    expect(falso.rolar).toHaveBeenCalledTimes(2);
    expect(mesa.temDado).toBe(true);
  });

  it('(FE-230B) pulada durante o download, `desenhado` espera o dado aparecer', async () => {
    const promessa = mesa.rolar([dado(6)]);
    mesa.pular();
    await promessa;
    await expect(mesa.desenhado()).resolves.toBe(true);
  });

  it('(FE-230B) sem 3D não há dado', async () => {
    falso.tem3d = false;
    await mesa.rolar([dado(6)]);
    await expect(mesa.desenhado()).resolves.toBe(false);
    expect(mesa.temDado).toBe(false);
  });

  describe('(FE-235) no centro da mesa, quando o pano muda de tamanho', () => {
    let mudou: () => void;
    let palco: HTMLElement;
    const medir = (w: number, h: number) => {
      Object.defineProperty(palco, 'clientWidth', { value: w, configurable: true });
      Object.defineProperty(palco, 'clientHeight', { value: h, configurable: true });
    };

    beforeEach(() => {
      vi.stubGlobal('ResizeObserver', class {
        constructor(aviso: () => void) { mudou = aviso; }
        observe(): void {}
        disconnect(): void {}
      });
      fixture = TestBed.createComponent(MesaDeDadosComponent);
      mesa = fixture.componentInstance;
      mesa.lugar = 'centro';
      fixture.detectChanges();
      palco = fixture.nativeElement.querySelector('.palco');
      medir(166, 150);
    });

    it('o dado parado é desenhado de novo, parado, uma vez só', async () => {
      await mesa.rolar([dado(6, 3)]);
      vi.useFakeTimers();
      mudou();
      await vi.advanceTimersByTimeAsync(500);
      expect(falso.rolar).toHaveBeenCalledTimes(1);

      medir(280, 160);
      mudou();
      medir(290, 170);
      mudou();
      await vi.advanceTimersByTimeAsync(500);
      expect(falso.fecha).toHaveBeenCalledTimes(1);
      expect(falso.rolar).toHaveBeenCalledTimes(2);
      expect(falso.rolar.mock.calls[1].slice(0, 3)).toEqual([[dado(6, 3)], 'escama', true]);
    });

    it('a jogada seguinte já abre no tamanho novo', async () => {
      await mesa.rolar([dado(6, 3)]);
      medir(290, 170);
      mudou();
      await mesa.rolar([dado(8, 5)]);
      expect(falso.fecha).toHaveBeenCalledTimes(1);
      await new Promise((r) => setTimeout(r, 300));
      expect(falso.rolar).toHaveBeenCalledTimes(2);
    });
  });
});
