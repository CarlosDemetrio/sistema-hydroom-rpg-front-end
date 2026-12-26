import { render, screen } from '@testing-library/angular';
import { of, Subject } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { FichasApiService } from '@core/services/api/fichas-api.service';
import { registrarInputs, registrarOutputs, setInput } from '@shared/components/distribuidor-pontos/signal-inputs.testing';
import { registrarTags } from '@shared/tags/tags.testing';
import { NpcTagsComponent } from './npc-tags.component';

registrarTags();
registrarInputs(NpcTagsComponent, ['fichaId', 'jogoId', 'tags', 'inputId', 'entregarDepois']);
registrarOutputs(NpcTagsComponent, ['mudou']);

async function montar(tags: string[] | null = ['Porto']) {
  const api = {
    listNpcs: vi.fn(() => of([{ tags: ['Cidade X'] }, { tags: null }])),
    atualizarTags: vi.fn((_id: number, novas: string[]) => of({ tags: novas })),
  };
  const r = await render(NpcTagsComponent, {
    providers: [{ provide: FichasApiService, useValue: api }],
    detectChangesOnRender: false,
  });
  const c = r.fixture.componentInstance;
  setInput(c, 'fichaId', 7);
  setInput(c, 'jogoId', 10);
  setInput(c, 'tags', tags);
  const mudou = vi.fn();
  c.mudou.subscribe(mudou);
  const atualizar = async () => {
    r.fixture.detectChanges();
    await r.fixture.whenStable();
    r.fixture.detectChanges();
  };
  await atualizar();
  const botao = () => screen.getByRole('button', { name: 'Salvar tags' }) as HTMLButtonElement;
  return { ...r, api, c, mudou, atualizar, botao };
}

describe('NpcTagsComponent', () => {
  it('sugere as tags dos NPCs do jogo e diz que só o Mestre vê', async () => {
    const t = await montar();
    expect(t.api.listNpcs).toHaveBeenCalledWith(10);
    expect(t.fixture.nativeElement.textContent).toContain('Cidade X');
    expect(t.fixture.nativeElement.textContent).toContain('Ex.: Cidade de Pedravale, Clã do Norte, Família Dorn.');
    expect(t.fixture.nativeElement.textContent).toContain('Só o Mestre vê.');
  });

  it('sem mudança o botão fica desligado; o Mestre muda e salva', async () => {
    const t = await montar();
    expect(t.botao().disabled).toBe(true);
    (t.c as any).controle.setValue(['Porto', 'Cais']);
    await t.atualizar();
    expect(t.botao().disabled).toBe(false);
    t.botao().click();
    expect(t.api.atualizarTags).toHaveBeenCalledWith(7, ['Porto', 'Cais']);
    expect(t.mudou).toHaveBeenCalledWith(['Porto', 'Cais']);
  });

  it('releitura da ficha com as mesmas tags não apaga o que ainda não foi salvo', async () => {
    const t = await montar();
    (t.c as any).controle.setValue(['Porto', 'Cais']);
    setInput(t.c, 'tags', ['Porto']);
    await t.atualizar();
    expect((t.c as any).controle.value).toEqual(['Porto', 'Cais']);

    setInput(t.c, 'tags', ['Torre']);
    await t.atualizar();
    expect((t.c as any).controle.value).toEqual(['Torre']);
  });

  async function comEnvioNoAr() {
    const t = await montar();
    const resposta = new Subject<{ tags: string[] }>();
    t.api.atualizarTags.mockReturnValue(resposta);
    const entregar = vi.fn();
    setInput(t.c, 'entregarDepois', entregar);
    (t.c as any).controle.setValue(['Porto', 'Cais']);
    await t.atualizar();
    t.botao().click();
    await t.atualizar();
    return { ...t, resposta, entregar };
  }

  it('fechar com o envio no ar não cancela o pedido e entrega a resposta a quem hospeda', async () => {
    const t = await comEnvioNoAr();
    t.fixture.destroy();
    expect(t.resposta.observed).toBe(true);
    t.resposta.next({ tags: ['Porto', 'Cais'] });
    expect(t.entregar).toHaveBeenCalledWith(7, ['Porto', 'Cais']);
    expect(t.mudou).not.toHaveBeenCalled();
  });

  it('o campo fica desligado durante o envio e volta, com o texto, se falhar', async () => {
    const t = await comEnvioNoAr();
    const caixa = () => t.fixture.nativeElement.querySelector('input') as HTMLInputElement;
    expect(caixa().disabled).toBe(true);
    t.resposta.error(new Error('falhou'));
    await t.atualizar();
    expect(caixa().disabled).toBe(false);
    expect((t.c as any).controle.value).toEqual(['Porto', 'Cais']);
  });
});
