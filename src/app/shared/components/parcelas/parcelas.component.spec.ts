import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { fireEvent, render, screen } from '@testing-library/angular';
import { describe, expect, it, vi } from 'vitest';

import { VoltarFechaService } from '@shared/voltar-fecha/voltar-fecha.service';
import { setInput } from '@shared/components/distribuidor-pontos/signal-inputs.testing';
import { Parcela } from './parcelas';
import { ParcelasComponent } from './parcelas.component';

const lista: Parcela[] = [
  { rotulo: 'Seus pontos', valor: 1, origem: 'PONTOS' },
  { rotulo: 'Raça: Serra', valor: 2, origem: 'RACA', nomeDaOrigem: 'Serra' },
  { rotulo: 'Atributos', valor: 3, origem: 'FORMULA', conta: 'VIG / 3' },
];

async function montar(comLigacao: boolean) {
  const r = await render(ParcelasComponent, { providers: [provideRouter([])], detectChangesOnRender: false });
  const comp = r.fixture.componentInstance;
  setInput(comp, 'parcelas', lista);
  setInput(comp, 'total', 6);
  setInput(comp, 'numero', 'Defesa');
  setInput(comp, 'comLigacao', comLigacao);
  r.fixture.detectChanges();
  const html = () => (r.fixture.nativeElement as HTMLElement).innerHTML.replace(/<!--.*?-->/g, '').replace(/ _ng\w+-[\w-]+=""/g, '');
  return { ...r, html };
}

describe('ParcelasComponent', () => {
  it('sem comLigacao não há link, seta nem classe nova', async () => {
    const t = await montar(false);
    expect(screen.queryByRole('link')).toBeNull();
    expect(t.html()).not.toContain('pi-angle-right');
    expect(t.html()).not.toContain('com-ligacao');
    expect(t.html()).toContain('<dt class="min-w-0"> Raça: Serra </dt>');
  });

  it('com ela, cada linha com destino é um link com endereço e nome', async () => {
    await montar(true);
    const links = screen.getAllByRole('link');
    expect(links.map((a) => [a.getAttribute('aria-label'), a.getAttribute('href')])).toEqual([
      ['Raça: Serra, +2. Abrir em Configurações', '/mestre/config/racas?busca=Serra'],
      ['Atributos, +3. Abrir em Configurações', '/mestre/config/bonus?busca=Defesa'],
    ]);
  });

  it('tocar fecha o que está por cima antes de navegar; Ctrl+clique fica com o navegador', async () => {
    await montar(true);
    const router = TestBed.inject(Router);
    const voltar = TestBed.inject(VoltarFechaService);
    const ordem: string[] = [];
    vi.spyOn(voltar, 'fecharTudo').mockImplementation(() => { ordem.push('fechou'); });
    vi.spyOn(voltar, 'depois').mockImplementation((fazer) => { ordem.push('depois'); fazer(); });
    const navegar = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    const link = screen.getByRole('link', { name: /^Raça/ });

    fireEvent.click(link, { ctrlKey: true });
    expect(navegar).not.toHaveBeenCalled();
    fireEvent.click(link);
    expect(ordem).toEqual(['fechou', 'depois']);
    expect(String(navegar.mock.calls[0][0])).toBe('/mestre/config/racas?busca=Serra');
  });
});
