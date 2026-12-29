import { fireEvent, render, screen } from '@testing-library/angular';
import { Subject, of } from 'rxjs';
import { vi } from 'vitest';

import { FichaTravadaComponent } from './ficha-travada.component';
import { FichaBusinessService } from '@core/services/business/ficha-business.service';
import { ImagemCardComponent } from '../imagem-card/imagem-card.component';
import { EmblemaComponent } from '@shared/components/tema/emblema.component';
import { setInput, registrarInputs, registrarOutputs } from '@shared/components/distribuidor-pontos/signal-inputs.testing';

registrarInputs(EmblemaComponent, ['chave', 'nome', 'foto', 'tamanho']);
registrarInputs(ImagemCardComponent, ['imagem']);
registrarOutputs(ImagemCardComponent, ['expandir']);

const imagem = (id: number) => ({
  id, fichaId: 3, url: `/api/v1/fichas/3/imagens/${id}/arquivo`,
  urlMiniatura: `/api/v1/fichas/3/imagens/${id}/arquivo?tamanho=miniatura`,
  titulo: null, tipoImagem: id === 9 ? 'AVATAR' : 'GALERIA', ordemExibicao: 0,
});

async function montar(imagens = [imagem(9), imagem(10)]) {
  const loadImagens = vi.fn(() => of(imagens));
  const tela = await render(FichaTravadaComponent, {
    detectChangesOnRender: false,
    providers: [{ provide: FichaBusinessService, useValue: { loadImagens } }],
  });
  setInput(tela.fixture.componentInstance, 'ficha', { id: 3, nome: 'Vilão', avatarImagemId: 9 });
  tela.fixture.detectChanges();
  const ampliada = () => document.querySelector<HTMLImageElement>('img.ampliada')?.getAttribute('src');
  const tocar = (alvo: Element) => {
    fireEvent.click(alvo);
    tela.fixture.detectChanges();
  };
  return { ...tela, loadImagens, ampliada, tocar };
}

describe('FichaTravadaComponent', () => {
  afterEach(() => (document.body.innerHTML = ''));

  it('mostra o nome e as imagens, sem aviso de bloqueio; voltar sai', async () => {
    const t = await montar();
    const voltar = vi.fn();
    t.fixture.componentInstance.voltar.subscribe(voltar);

    expect(screen.getByRole('heading', { level: 1 }).textContent!.trim()).toBe('Vilão');
    expect(t.loadImagens).toHaveBeenCalledWith(3);
    expect(t.container.querySelectorAll('app-imagem-card')).toHaveLength(2);
    expect(t.container.querySelector('.pi-lock')).toBeNull();
    expect(screen.queryByText(/liberou|bloquead/i)).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Voltar' }));
    expect(voltar).toHaveBeenCalledTimes(1);
  });

  it('amplia e passa pelos botões e pelo arrasto, dando a volta', async () => {
    const t = await montar();

    t.tocar(t.container.querySelector('app-imagem-card button')!);
    expect(t.ampliada()).toContain('/imagens/9/');
    expect(screen.getByText('1 de 2')).toBeTruthy();

    t.tocar(screen.getByRole('button', { name: 'Próxima imagem' }));
    expect(t.ampliada()).toContain('/imagens/10/');
    t.tocar(screen.getByRole('button', { name: 'Próxima imagem' }));
    expect(t.ampliada()).toContain('/imagens/9/');

    const palco = document.querySelector('.palco')!;
    fireEvent.touchStart(palco, { touches: [{ clientX: 200 }], changedTouches: [{ clientX: 200 }] });
    fireEvent.touchEnd(palco, { touches: [], changedTouches: [{ clientX: 100 }] });
    t.fixture.detectChanges();
    expect(t.ampliada()).toContain('/imagens/10/');
  });

  it('com dois dedos (pinça) não troca de imagem, nem ao soltar um de cada vez', async () => {
    const t = await montar();
    t.tocar(t.container.querySelector('app-imagem-card button')!);
    const palco = document.querySelector('.palco')!;
    const a = { clientX: 200 };
    const b = { clientX: 220 };

    fireEvent.touchStart(palco, { touches: [a], changedTouches: [a] });
    fireEvent.touchStart(palco, { touches: [a, b], changedTouches: [b] });
    fireEvent.touchEnd(palco, { touches: [b], changedTouches: [{ clientX: 80 }] });
    fireEvent.touchEnd(palco, { touches: [], changedTouches: [{ clientX: 340 }] });
    t.fixture.detectChanges();

    expect(t.ampliada()).toContain('/imagens/9/');
  });

  it('sem imagem, fica só o nome', async () => {
    const t = await montar([]);

    expect(t.container.querySelector('app-imagem-card')).toBeNull();
    expect(t.container.textContent!.replace(/\s+/g, ' ')).toContain('O Mestre ainda não mostrou imagens.');
  });

  it('a ficha relida relê as imagens', async () => {
    const t = await montar();

    setInput(t.fixture.componentInstance, 'ficha', { id: 3, nome: 'Vilão', avatarImagemId: 9 });
    t.fixture.detectChanges();

    expect(t.loadImagens).toHaveBeenCalledTimes(2);
  });

  it('com imagens, não diz que faltam', async () => {
    await montar();
    expect(screen.queryByText('O Mestre ainda não mostrou imagens.')).toBeNull();
  });

  it('enquanto carrega e quando falha, não diz que faltam', async () => {
    const resposta = new Subject<never>();
    const tela = await render(FichaTravadaComponent, {
      detectChangesOnRender: false,
      providers: [{ provide: FichaBusinessService, useValue: { loadImagens: () => resposta } }],
    });
    setInput(tela.fixture.componentInstance, 'ficha', { id: 3, nome: 'Vilão' });
    tela.fixture.detectChanges();
    expect(screen.queryByText('O Mestre ainda não mostrou imagens.')).toBeNull();

    resposta.error(new Error('sem rede'));
    tela.fixture.detectChanges();
    expect(screen.getByText('Não foi possível carregar as imagens.')).toBeTruthy();
    expect(screen.queryByText('O Mestre ainda não mostrou imagens.')).toBeNull();
  });
});
