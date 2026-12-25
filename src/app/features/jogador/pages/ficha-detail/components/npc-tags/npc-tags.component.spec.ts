import { render, screen } from '@testing-library/angular';
import { of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { FichasApiService } from '@core/services/api/fichas-api.service';
import { registrarInputs, registrarOutputs, setInput } from '@shared/components/distribuidor-pontos/signal-inputs.testing';
import { registrarTags } from '@shared/tags/tags.testing';
import { NpcTagsComponent } from './npc-tags.component';

registrarTags();
registrarInputs(NpcTagsComponent, ['fichaId', 'jogoId', 'tags', 'inputId']);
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
});
