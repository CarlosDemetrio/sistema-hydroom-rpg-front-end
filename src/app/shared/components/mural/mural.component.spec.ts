import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { fireEvent, render, screen } from '@testing-library/angular';
import { Confirmation, ConfirmationService } from 'primeng/api';
import { EditorModule } from 'primeng/editor';
import { Component, EventEmitter, Input, Output, forwardRef } from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { Subject, of, throwError } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MuralComponent } from './mural.component';
import { EmptyStateComponent } from '@shared/components/empty-state.component';
import { EditorTextoComponent } from '../editor-texto/editor-texto.component';
import { MuralApiService } from '@core/services/api/mural.service';
import { MuralNovosService } from '@core/services/business/mural-novos.service';
import { TempoRealService } from '@core/services/tempo-real/tempo-real.service';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { ToastService } from '@services/toast.service';
import { Aviso } from '@models/aviso.model';
import { RecargaDeConta } from '@core/services/dono-da-aba';
import { FotoUsuarioComponent } from '@shared/components/foto-usuario/foto-usuario.component';
import { registrarInputs } from '@shared/components/distribuidor-pontos/signal-inputs.testing';

// JIT: sem isto o pai não passa valores aos input() das peças
registrarInputs(FotoUsuarioComponent, ['nome', 'foto', 'tamanho']);


// Ocupa o lugar do editor do PrimeNG.
@Component({
  // eslint-disable-next-line @angular-eslint/component-selector
  selector: 'p-editor',
  standalone: true,
  template: '',
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => EditorDuble), multi: true }],
})
class EditorDuble implements ControlValueAccessor {
  @Input() style: unknown;
  writeValue(): void {}
  registerOnChange(): void {}
  registerOnTouched(): void {}
}

@Component({
  selector: 'app-empty-state',
  standalone: true,
  template: `<p>{{ message }}</p><p>{{ description }}</p>
    @if (actionLabel) {
      <button type="button" (click)="action.emit()">{{ actionLabel }}</button>
    }`,
})
class VazioDuble {
  @Input() icon = '';
  @Input() message = '';
  @Input() description = '';
  @Input() actionLabel = '';
  @Output() action = new EventEmitter<void>();
}

const aviso = (dados: Partial<Aviso> & { id: number }): Aviso => ({
  titulo: `Aviso ${dados.id}`,
  conteudo: '<p>Texto</p>',
  fixado: false,
  autorNome: 'Glória',
  criadoEm: '2026-12-20T10:00:00',
  publicadoEm: '2026-12-20T10:00:00',
  novo: false,
  ...dados,
});

const LISTA = [
  aviso({ id: 1, titulo: 'Fixado antigo', fixado: true, publicadoEm: '2026-12-10T10:00:00' }),
  aviso({ id: 2, titulo: 'Recente', novo: true, publicadoEm: '2026-12-22T10:00:00.5' }),
  aviso({ id: 3, titulo: 'Velho', publicadoEm: '2026-12-22T10:00:00.073' }),
];

async function montar(o: { escrever?: boolean; lista?: Aviso[]; falha?: boolean; ativo?: boolean; resposta?: Subject<Aviso[]> } = {}) {
  const api = {
    listar: vi.fn(() => o.resposta ?? (o.falha ? throwError(() => ({ status: 500 })) : of(o.lista ?? LISTA))),
    marcarLido: vi.fn(() => of(undefined)),
    publicar: vi.fn((_j: number, d: object) => of(aviso({ id: 9, ...(d as Partial<Aviso>) }))),
    editar: vi.fn((_j: number, id: number, d: object) => of(aviso({ id, ...(d as Partial<Aviso>) }))),
    fixar: vi.fn((_j: number, id: number, fixado: boolean) => of(aviso({ id, fixado }))),
    apagar: vi.fn(() => of(undefined)),
  };
  const novos = { zerar: vi.fn(), novos: () => 0, carregar: vi.fn() };
  const eventos = new Subject<void>();
  const toast = { success: vi.fn(), error: vi.fn() };
  const tela = await render(MuralComponent, {
    componentInputs: { jogoId: 7, podeEscrever: !!o.escrever, ativo: o.ativo ?? true },
    configureTestBed: (tb) => {
      tb.overrideComponent(EditorTextoComponent, {
        remove: { imports: [EditorModule] },
        add: { imports: [EditorDuble] },
      });
      tb.overrideComponent(MuralComponent, { remove: { imports: [EmptyStateComponent] }, add: { imports: [VazioDuble] } });
    },
    providers: [
      { provide: MuralApiService, useValue: api },
      { provide: MuralNovosService, useValue: novos },
      { provide: TempoRealService, useValue: { mural: () => eventos } },
      { provide: ToastService, useValue: toast },
      { provide: TelaCelular, useValue: { celular: signal(false), deitado: signal(false) } },
    ],
  });
  const atualizar = () => tela.fixture.detectChanges();
  const comp = tela.fixture.componentInstance as unknown as Record<string, any>;
  const tocar = (nome: string | RegExp) => {
    fireEvent.click(screen.getByRole('button', { name: nome }));
    atualizar();
  };
  /** Escolhe um item do menu "Ações" do aviso, como o PrimeNG faria. */
  const agir = (titulo: string, rotulo: string) => {
    tocar(`Ações de ${titulo}`);
    comp['acoes']().find((i: { label?: string }) => i.label === rotulo).command({});
    atualizar();
  };
  return { ...tela, api, novos, eventos, toast, comp, atualizar, tocar, agir };
}

describe('Mural do grupo', () => {
  afterEach(() => {
    TestBed.resetTestingModule();
    document.body.innerHTML = '';
  });

  it('mostra na ordem do servidor, com "Novo" só nos novos e "Fixado" no fixado', async () => {
    await montar();

    const titulos = screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent?.trim());
    expect(titulos).toEqual(['Fixado antigo', 'Recente', 'Velho']);
    expect(screen.getAllByText('Novo')).toHaveLength(1);
    expect(screen.getByText('Novo').closest('li')?.textContent).toContain('Recente');
    const fixado = screen.getByText('Fixado');
    expect(fixado.closest('li')?.textContent).toContain('Fixado antigo');
    // FE-172: o ponto entre os dois é desenhado, e só quando dividem a linha
    expect(fixado.closest('li')?.textContent).not.toContain('·');
    expect(fixado.closest('.assinatura')?.textContent).toContain(', 10/12');
  });

  it('marca lido com o maior publicadoEm, zera o número e mantém as etiquetas', async () => {
    const tela = await montar();

    expect(tela.api.marcarLido).toHaveBeenCalledExactlyOnceWith(7, '2026-12-22T10:00:00.5');
    expect(tela.novos.zerar).toHaveBeenCalledWith(7);
    expect(screen.getByText('Novo')).toBeTruthy();

    tela.api.listar.mockReturnValue(of(LISTA.map((a) => ({ ...a, novo: false }))));
    tela.eventos.next();
    tela.atualizar();
    expect(screen.getByText('Novo')).toBeTruthy();
  });

  it('não marca quando a carga falha e oferece tentar de novo', async () => {
    const tela = await montar({ falha: true });

    expect(tela.api.marcarLido).not.toHaveBeenCalled();
    tela.api.listar.mockReturnValue(of(LISTA));
    tela.tocar('Tentar novamente');
    expect(screen.getByText('Recente')).toBeTruthy();
    expect(tela.api.marcarLido).toHaveBeenCalledTimes(1);
  });

  it('escondido (outra aba do Diário) não marca; ao voltar, relê e marca', async () => {
    const tela = await montar({ ativo: false });
    expect(tela.api.marcarLido).not.toHaveBeenCalled();

    tela.fixture.componentRef.setInput('ativo', true);
    tela.atualizar();

    expect(tela.api.listar).toHaveBeenCalledTimes(2);
    expect(tela.api.marcarLido).toHaveBeenCalledTimes(1);
  });

  it('jogador não publica nem mexe', async () => {
    await montar();

    expect(screen.queryByRole('button', { name: 'Novo aviso' })).toBeNull();
    expect(screen.queryByRole('button', { name: /Ações/ })).toBeNull();
  });

  it.each([
    [false, 'O Mestre ainda não publicou nada.'],
    [true, 'Nenhum aviso ainda. Publique o que o grupo precisa saber.'],
  ])('vazio (escreve: %s)', async (escrever, texto) => {
    await montar({ escrever, lista: [] });

    expect(screen.getByText(texto)).toBeTruthy();
  });

  it('o HTML do aviso é limpo pelo Angular', async () => {
    const { container } = await montar({
      lista: [aviso({ id: 1, conteudo: '<p>Oi<img src=x onerror="alert(1)"><script>alert(2)</script></p>' })],
    });

    const texto = container.querySelector('.texto-anotacao')!;
    expect(texto.textContent).toContain('Oi');
    expect(texto.innerHTML).not.toContain('onerror');
    expect(texto.querySelector('script')).toBeNull();
  });

  it('Mestre publica: sem título ou texto não envia; depois envia com "Fixar no topo"', async () => {
    const tela = await montar({ escrever: true });
    tela.tocar('Novo aviso');

    tela.tocar('Publicar aviso');
    expect(screen.getByText('Dê um título ao aviso.')).toBeTruthy();
    expect(screen.getByText('Escreva alguma coisa antes de salvar.')).toBeTruthy();
    expect(tela.api.publicar).not.toHaveBeenCalled();

    tela.comp['titulo'].set(' Sábado ');
    tela.comp['conteudo'].set('<p>19h</p>');
    tela.comp['fixarNovo'].set(true);
    tela.atualizar();
    tela.tocar('Publicar aviso');

    expect(tela.api.publicar).toHaveBeenCalledWith(7, { titulo: 'Sábado', conteudo: '<p>19h</p>', fixado: true });
    expect(tela.comp['aberto']()).toBe(false);
    expect(tela.api.listar).toHaveBeenCalledTimes(2);
  });

  it('erro ao salvar: o diálogo continua com o texto; com o envio em curso não fecha', async () => {
    const tela = await montar({ escrever: true });
    const resposta = new Subject<Aviso>();
    tela.api.publicar.mockReturnValue(resposta);
    tela.tocar('Novo aviso');
    tela.comp['titulo'].set('Sábado');
    tela.comp['conteudo'].set('<p>19h</p>');
    tela.tocar('Publicar aviso');

    tela.comp['pedirFechar']();
    expect(tela.comp['aberto']()).toBe(true);

    resposta.error({ status: 500 });
    tela.atualizar();
    expect(tela.comp['aberto']()).toBe(true);
    expect(tela.comp['titulo']()).toBe('Sábado');
  });

  it('destruído antes de a lista chegar não marca como lido', async () => {
    const resposta = new Subject<Aviso[]>();
    const tela = await montar({ resposta });

    tela.fixture.destroy();
    resposta.next(LISTA);

    expect(tela.api.marcarLido).not.toHaveBeenCalled();
    expect(tela.novos.zerar).not.toHaveBeenCalled();
  });

  async function enviando() {
    const tela = await montar({ escrever: true });
    const resposta = new Subject<Aviso>();
    tela.api.publicar.mockReturnValue(resposta);
    const confirmacao = tela.fixture.debugElement.injector.get(ConfirmationService);
    const perguntar = vi.spyOn(confirmacao, 'confirm').mockReturnValue(confirmacao);
    const agora = vi.spyOn(Date, 'now').mockReturnValue(1_000);
    tela.tocar('Novo aviso');
    tela.comp['titulo'].set('Sábado');
    tela.comp['conteudo'].set('<p>19h</p>');
    tela.tocar('Publicar aviso');
    const pergunta = () => perguntar.mock.calls.at(-1)![0] as Confirmation;
    return { ...tela, resposta, perguntar, pergunta, agora };
  }

  it('sair durante o envio fica na tela, sem oferecer descartar; se falhar, volta a perguntar', async () => {
    const tela = await enviando();

    expect(tela.comp['podeSair']()).toBe(false);
    expect(tela.perguntar).not.toHaveBeenCalled();
    expect(tela.comp['titulo']()).toBe('Sábado');

    tela.resposta.error({ status: 500 });
    const sai = tela.comp['podeSair']();
    expect(tela.pergunta().message).toBe('Descartar o que você escreveu?');
    tela.pergunta().accept!();
    expect(await sai).toBe(true);
    tela.agora.mockRestore();
  });

  it('envio demorado não prende: pergunta avisando que o aviso ainda pode ser publicado', async () => {
    const tela = await enviando();
    tela.agora.mockReturnValue(21_000);

    const fica = tela.comp['podeSair']();
    expect(tela.pergunta().message).toContain('ainda pode ser publicado');
    tela.pergunta().reject!();
    expect(await fica).toBe(false);
    expect(tela.comp['titulo']()).toBe('Sábado');

    const sai = tela.comp['podeSair']();
    tela.pergunta().accept!();
    expect(await sai).toBe(true);
    tela.agora.mockRestore();
  });

  it('fechar ou sair com alteração pergunta antes; sem alteração, não', async () => {
    const tela = await montar({ escrever: true });
    const confirmacao = tela.fixture.debugElement.injector.get(ConfirmationService);
    const perguntar = vi.spyOn(confirmacao, 'confirm').mockReturnValue(confirmacao);

    tela.tocar('Novo aviso');
    tela.comp['pedirFechar']();
    expect(perguntar).not.toHaveBeenCalled();
    expect(tela.comp['podeSair']()).toBe(true);

    tela.tocar('Novo aviso');
    tela.comp['titulo'].set('Rascunho');
    expect(tela.comp['textoNaoSalvo']()).toBe('Rascunho');
    tela.comp['pedirFechar']();
    expect(tela.comp['aberto']()).toBe(true);
    (perguntar.mock.calls[0][0] as Confirmation).accept!();
    expect(tela.comp['aberto']()).toBe(false);
  });

  it('(FE-110) na recarga por troca de conta, o navegador não pergunta', async () => {
    const tela = await montar({ escrever: true });
    tela.tocar('Novo aviso');
    tela.comp['titulo'].set('Rascunho');
    TestBed.inject(RecargaDeConta).emCurso = true;
    const evento = new Event('beforeunload', { cancelable: true });

    window.dispatchEvent(evento);

    expect(evento.defaultPrevented).toBe(false);
  });

  it('Mestre edita, fixa e apaga com confirmação', async () => {
    const tela = await montar({ escrever: true });
    const confirmacao = tela.fixture.debugElement.injector.get(ConfirmationService);
    const perguntar = vi.spyOn(confirmacao, 'confirm').mockReturnValue(confirmacao);

    tela.agir('Recente', 'Editar');
    expect(screen.getByText('Se mudar o texto, os jogadores verão como novo.')).toBeTruthy();
    expect(screen.queryByText('Fixar no topo')).toBeNull();
    tela.comp['titulo'].set('Outro');
    tela.atualizar();
    tela.tocar('Salvar aviso');
    expect(tela.api.editar).toHaveBeenCalledWith(7, 2, { titulo: 'Outro', conteudo: '<p>Texto</p>' });

    tela.agir('Recente', 'Fixar');
    expect(tela.api.fixar).toHaveBeenCalledWith(7, 2, true);
    tela.agir('Fixado antigo', 'Desafixar');
    expect(tela.api.fixar).toHaveBeenCalledWith(7, 1, false);

    tela.agir('Velho', 'Apagar');
    expect(tela.api.apagar).not.toHaveBeenCalled();
    (perguntar.mock.calls.at(-1)![0] as Confirmation).accept!();
    expect(tela.api.apagar).toHaveBeenCalledWith(7, 3);
  });

  it('cada aviso leva o avatar de quem publicou', async () => {
    const tela = await montar();
    const avatares = (tela.fixture.nativeElement as HTMLElement).querySelectorAll('app-foto-usuario');

    expect(avatares).toHaveLength(LISTA.length);
    expect(avatares[0].textContent!.trim()).toBe('G');
  });
});
