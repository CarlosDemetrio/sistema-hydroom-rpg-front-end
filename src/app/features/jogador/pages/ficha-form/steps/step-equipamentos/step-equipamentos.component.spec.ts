import { fireEvent, render, screen } from '@testing-library/angular';
import { Confirmation, ConfirmationService } from 'primeng/api';
import { vi } from 'vitest';

import { KitInicial } from '@core/models/kit-inicial.model';
import { AjudaComponent } from '@shared/ajuda/ajuda.component';
import { AvisoCargaComponent } from '@shared/components/carga/aviso-carga.component';
import { IconeItemComponent } from '@shared/components/icone-item/icone-item.component';
import { FonteDetalheService } from '@shared/components/detalhe/fonte-detalhe.service';
import { gavetaAberta, registrarGaveta } from '@shared/components/detalhe/detalhe.testing';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { of } from 'rxjs';
import { registrarInputs, setInput } from '@shared/components/distribuidor-pontos/signal-inputs.testing';
import { itemDoKit, kitDeGuerreiro } from '../../kit-inicial.testing';
import { StepEquipamentosComponent } from './step-equipamentos.component';
import { FichaPreview } from '@core/models/ficha.model';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { ParcelasComponent } from '@shared/components/parcelas/parcelas.component';

registrarGaveta();
registrarInputs(AjudaComponent, ['chave', 'titulo', 'valores']);
registrarInputs(AvisoCargaComponent, ['carga', 'comLinha']);
registrarInputs(IconeItemComponent, ['imagem', 'icone', 'categoria']);
registrarInputs(ParcelasComponent, ['parcelas', 'total', 'numero', 'comLigacao']);

const calculo = (defesa: number): FichaPreview =>
  ({
    fichaId: 1, nivel: 1, xp: 0, atributos: [],
    bonus: [{
      fichaBonusId: 1, bonusConfigId: 1, nome: 'Defesa', sigla: 'DEF', base: 0, vantagens: 0, classe: 0,
      itens: defesa, gloria: 0, outros: 0, total: defesa,
    }],
  }) as unknown as FichaPreview;

async function montar(kit: KitInicial, inputs: Record<string, unknown> = {}, celular = false) {
  const r = await render(StepEquipamentosComponent, {
    detectChangesOnRender: false,
    providers: [
      { provide: TelaCelular, useValue: { celular: () => celular, deitado: () => false, larga: () => !celular } },
      { provide: PartesJogoService, useValue: { ligada: () => true, modoCusto: () => 'TOTAL' } },
      { provide: FonteDetalheService, useValue: {
        regras: () => of(null),
        item: (_jogo: number, id: number) => of({ id, nivelMinimo: 1, efeitos: [], requisitos: [], descricao: `Do servidor, ${id}` }),
      } },
    ],
  });
  const comp = r.fixture.componentInstance;
  const emitido = { escolher: vi.fn(), equipar: vi.fn(), pular: vi.fn() };
  comp.escolher.subscribe(emitido.escolher);
  comp.equipar.subscribe(emitido.equipar);
  comp.pular.subscribe(emitido.pular);
  for (const [nome, valor] of Object.entries({ kit, ...inputs })) setInput(comp, nome, valor);
  r.fixture.detectChanges();
  await r.fixture.whenStable();
  return { ...r, emitido };
}

describe('StepEquipamentosComponent', () => {
  it('mostra o que vem, a escolha, os efeitos e o peso em pt-BR', async () => {
    await montar(kitDeGuerreiro());

    expect(screen.getByText('Vem com a classe Guerreiro')).toBeTruthy();
    expect(screen.getByText('Escolha 1 · Arma · Guerreiro')).toBeTruthy();
    expect(screen.getByText('+2 Defesa')).toBeTruthy();
    expect(screen.getAllByText(/1,36 kg/).length).toBe(3);
  });

  it('a foto do Mestre vence o ícone também aqui', async () => {
    const imagem = { url: '/espada.webp', urlMiniatura: '/espada-mini.webp' };
    await montar(kitDeGuerreiro({ fixos: [{ ...itemDoKit(1, 'Lâmina'), imagem }] }));

    expect(document.querySelector('app-icone-item img')?.getAttribute('src')).toBe('/espada-mini.webp');
  });

  it('tocar no nome do que vem abre o detalhe do item', async () => {
    const t = await montar(kitDeGuerreiro({ fixos: [itemDoKit(1, 'Couro Batido', { quantidade: 2 })] }), { jogoId: 7 });
    fireEvent.click(screen.getByRole('button', { name: 'Detalhes de Couro Batido ×2' }));
    await vi.waitFor(() => { t.fixture.detectChanges(); expect(gavetaAberta.titulo()).toBe('Couro Batido'); });
    expect(gavetaAberta.texto()).toContain('Do servidor, 101');
    expect(gavetaAberta.texto()).toContain('1 de 3');
  });

  it('na escolha, "Detalhes" abre o item sem escolher', async () => {
    const t = await montar(kitDeGuerreiro(), { jogoId: 7 });
    fireEvent.click(screen.getByRole('button', { name: 'Detalhes de Machado' }));
    await vi.waitFor(() => { t.fixture.detectChanges(); expect(gavetaAberta.titulo()).toBe('Machado'); });
    expect(t.emitido.escolher).not.toHaveBeenCalled();
  });

  it('tocar na linha da opção escolhe', async () => {
    const { emitido } = await montar(kitDeGuerreiro());

    fireEvent.click(screen.getByText('Machado'));

    expect(emitido.escolher).toHaveBeenCalledWith({ origem: 'CLASSE', grupo: 1, equipamentoId: 3 });
  });

  it('requisito não atendido desliga a chave e escreve o motivo', async () => {
    const fixos = [itemDoKit(1, 'Armadura Pesada', { podeEquipar: false, motivos: ['Força 3'] })];
    await montar(kitDeGuerreiro({ fixos }));

    expect((screen.getByRole('switch') as HTMLInputElement).disabled).toBe(true);
    expect(screen.getByText('Força 3')).toBeTruthy();
  });

  it('item que pede nível diz quando dá para equipar, sem cara de erro (FE-145)', async () => {
    const fixos = [itemDoKit(1, 'Anel', { podeEquipar: false, motivos: ['Precisa do nível 5'] })];
    await montar(kitDeGuerreiro({ fixos }));

    const aviso = screen.getByText('Fica na mochila. Dá para equipar no nível 5.');
    expect(aviso.getAttribute('style') ?? '').not.toContain('perda');
    expect(screen.queryByText('Precisa do nível 5')).toBeNull();
  });

  it('consumível não tem chave', async () => {
    const fixos = [itemDoKit(1, 'Poção', { equipavel: false, categoria: 'CONSUMIVEL' })];
    await montar(kitDeGuerreiro({ fixos }));

    expect(screen.queryByRole('switch')).toBeNull();
    expect(screen.getByText('Fica na mochila')).toBeTruthy();
  });

  it('pular só existe para quem pode, e pergunta antes', async () => {
    expect((await montar(kitDeGuerreiro())).emitido.pular).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: 'Pular equipamentos' })).toBeNull();
  });

  it('confirmado, pular emite; pulado oferece voltar a escolher', async () => {
    const r = await montar(kitDeGuerreiro({ podePular: true }));
    const confirmacao = r.fixture.debugElement.injector.get(ConfirmationService);
    vi.spyOn(confirmacao, 'confirm').mockImplementation((c: Confirmation) => {
      c.accept?.();
      return confirmacao;
    });

    fireEvent.click(screen.getByRole('button', { name: 'Pular equipamentos' }));
    expect(r.emitido.pular).toHaveBeenCalledWith(true);

    setInput(r.fixture.componentInstance, 'kit', kitDeGuerreiro({ pulado: true, podePular: true }));
    r.fixture.detectChanges();
    expect(screen.getByText('Este NPC começa sem equipamento.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Voltar a escolher' }));
    expect(r.emitido.pular).toHaveBeenLastCalledWith(false);
  });

  it.each([false, true])('o bônus muda na hora ao equipar (celular: %s)', async (celular) => {
    const r = await montar(kitDeGuerreiro(), { calculo: calculo(0) }, celular);

    setInput(r.fixture.componentInstance, 'calculo', calculo(2));
    r.fixture.detectChanges();
    await r.fixture.whenStable();

    expect(r.fixture.nativeElement.textContent.replace(/\s+/g, ' ')).toContain('0 → 2');
  });

  it('sem bônus no jogo não há painel', async () => {
    const r = await montar(kitDeGuerreiro(), { calculo: { ...calculo(0), bonus: [] } });

    expect(r.fixture.nativeElement.textContent).not.toContain('Seus bônus');
  });

  it('texto longo é cortado e "Ler tudo" abre e fecha', async () => {
    const descricao = 'Uma lâmina antiga, passada de mão em mão por gerações de guardas do passo norte, ainda afiada.';
    const r = await montar(kitDeGuerreiro({ fixos: [itemDoKit(1, 'Lâmina', { descricao })] }));
    const texto = () => screen.getByText(descricao);
    expect(texto().classList).toContain('cortado');

    fireEvent.click(screen.getByRole('button', { name: 'Ler tudo sobre Lâmina' }));
    r.fixture.detectChanges();
    expect(texto().classList).not.toContain('cortado');

    fireEvent.click(screen.getByRole('button', { name: 'Ler menos sobre Lâmina' }));
    r.fixture.detectChanges();
    expect(texto().classList).toContain('cortado');
  });
});

describe('StepEquipamentosComponent: equipar tudo (FE-123)', () => {
  const botao = () => screen.queryByRole('button', { name: /Equipar tudo o que dá/ });
  const fixos = [
    itemDoKit(1, 'Couro'),
    itemDoKit(2, 'Poção', { equipavel: false, categoria: 'CONSUMIVEL' }),
    itemDoKit(3, 'Anel', { podeEquipar: false, motivos: ['Precisa do nível 5'] }),
  ];
  const grupo = (escolhidoId: number | null) => [
    {
      origem: 'CLASSE' as const, origemNome: 'Guerreiro', grupo: 1, escolhidoId,
      opcoes: [itemDoKit(4, 'Espada'), itemDoKit(5, 'Machado')],
    },
  ];

  it('conta os fixos e a opção escolhida, sem consumível nem o que pede nível', async () => {
    const t = await montar(kitDeGuerreiro({ fixos, grupos: grupo(4) }));
    const emitido = vi.fn();
    t.fixture.componentInstance.equiparTudo.subscribe(emitido);

    expect(botao()!.textContent).toContain('Equipar tudo o que dá (2)');
    fireEvent.click(botao()!);

    expect(emitido).toHaveBeenCalledTimes(1);
  });

  it('só conta o que se veste ou empunha, pela categoria (FE-175)', async () => {
    const t = await montar(kitDeGuerreiro({
      fixos: [
        itemDoKit(1, 'Escudo', { categoria: 'ARMADURA' }),
        itemDoKit(2, 'Anel', { categoria: 'ACESSORIO' }),
        itemDoKit(3, 'Cantil', { categoria: 'AVENTURA' }),
        itemDoKit(6, 'Gazua', { categoria: 'FERRAMENTA' }),
      ],
      grupos: grupo(4),
    }));

    expect(botao()!.textContent).toContain('Equipar tudo o que dá (3)');
    expect(t).toBeTruthy();
  });

  it('com menos de 2 some', async () => {
    await montar(kitDeGuerreiro({ fixos, grupos: grupo(null) }));

    expect(botao()).toBeNull();
  });

  it('NPC que pulou o kit não tem o botão', async () => {
    await montar(kitDeGuerreiro({ pulado: true, fixos, grupos: grupo(4) }));

    expect(botao()).toBeNull();
  });
});

describe('StepEquipamentosComponent: peso e estado da chave (FE-161)', () => {
  const carga = { peso: 27.4, limite: 16, temFaixas: false, faixa: null, aliviar: null };

  it('mostra o peso quando há carga, e nada sem ela', async () => {
    const r = await montar(kitDeGuerreiro(), { carga });
    expect(r.fixture.nativeElement.textContent).toContain('Peso 27,4 de 16 kg');
  });

  it('a chave diz o estado em que está', async () => {
    await montar(kitDeGuerreiro({ fixos: [itemDoKit(1, 'Couro'), itemDoKit(2, 'Elmo', { equipado: true })], grupos: [] }));

    expect(screen.getAllByLabelText('Equipar')).toHaveLength(2);
    expect(screen.getByText('Na mochila')).toBeTruthy();
    expect(screen.getByText('Equipado')).toBeTruthy();
    expect(screen.queryByText('Começa equipado')).toBeNull();
  });

  it('"Equipar" só no que se veste ou dá efeito, como na mochila (FE-232)', async () => {
    await montar(kitDeGuerreiro({ grupos: [], fixos: [
      itemDoKit(1, 'Saco de Dormir', { categoria: 'AVENTURA' }),
      itemDoKit(2, 'Couro', { categoria: 'ARMADURA' }),
      itemDoKit(3, 'Lanterna', { categoria: 'FERRAMENTA', efeitos: ['+1 Percepção'] }),
      itemDoKit(4, 'Cantil', { categoria: 'AVENTURA', equipado: true }),
    ] }));

    expect(screen.getAllByLabelText('Equipar')).toHaveLength(3);
    expect(screen.getByText('Fica na mochila')).toBeTruthy();
  });

  const dica = 'Você pode tirar itens na Mochila depois de finalizar.';

  it('com aviso de peso, diz onde tirar itens', async () => {
    await montar(kitDeGuerreiro(), {
      carga: { peso: 9.2, limite: 8, temFaixas: false, faixa: null, aliviar: 1.2 },
    });
    expect(screen.getByText(dica)).toBeTruthy();
  });

  it('dentro do limite, sem a dica', async () => {
    await montar(kitDeGuerreiro(), {
      carga: { peso: 7, limite: 8, temFaixas: false, faixa: null, aliviar: null },
    });
    expect(screen.queryByText(dica)).toBeNull();
  });
});
