import { vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { HttpContext } from '@angular/common/http';
import { SKIP_ERROR_INTERCEPTOR } from '@core/tokens/skip-error.token';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { FichasApiService } from './fichas-api.service';
import { Ficha, FichaResumo, FichaVantagemResponse, AtualizarAtributoDto, FichaAtributoResponse } from '@core/models/ficha.model';
import { CreateFichaDto, UpdateFichaDto } from '@core/models/dtos/ficha.dto';

const BASE_URL = '/api/v1';

const fichaStub: Ficha = {
  id: 1,
  jogoId: 10,
  nome: 'Zephyra',
  jogadorId: 42,
  racaId: 2,
  racaNome: 'Élfico',
  classeId: 3,
  classeNome: 'Guerreiro',
  generoId: null,
  generoNome: null,
  indoleId: null,
  indoleNome: null,
  presencaId: null,
  presencaNome: null,
  nivel: 5,
  xp: 1200,
  renascimentos: 0,
  isNpc: false,
  descricao: null,
  status: 'RASCUNHO' as const,
  dataCriacao: '2024-01-01T00:00:00',
  dataUltimaAtualizacao: '2024-06-01T00:00:00',
};

const fichaResumoStub: FichaResumo = {
  id: 1,
  nome: 'Zephyra',
  nivel: 5,
  xp: 1200,
  racaNome: 'Élfico',
  classeNome: 'Guerreiro',
  atributosTotais: { FOR: 10, AGI: 12 },
  bonusTotais: {},
  vidaTotal: 80,
  vidaAtual: 80,
  essenciaTotal: 50,
  essenciaAtual: 50,
  ameacaTotal: 20,
  pontosVantagemDisponiveis: 0,
  pontosAtributoDisponiveis: 0,
  pontosAptidaoDisponiveis: 0,
};

describe('FichasApiService', () => {
  let service: FichasApiService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        FichasApiService,
      ],
    });

    service = TestBed.inject(FichasApiService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  describe('favoritarAptidao', () => {
    it('(FE-239) PUT na aptidão da ficha, sem o aviso global', () => {
      service.favoritarAptidao(1, 13, false).subscribe();
      const req = httpMock.expectOne(`${BASE_URL}/fichas/1/aptidoes/13/favorita`);
      expect(req.request.method).toBe('PUT');
      expect(req.request.body).toEqual({ favorita: false });
      expect(req.request.context.get(SKIP_ERROR_INTERCEPTOR)).toBe(true);
      req.flush(null);
    });
  });

  describe('listCompanheiros', () => {
    it('GET com o dono, sem o aviso global', () => {
      let lidos: Ficha[] | undefined;
      service.listCompanheiros(10, 1).subscribe((r) => (lidos = r));

      const req = httpMock.expectOne(`${BASE_URL}/jogos/10/companheiros?donoId=1`);
      expect(req.request.context.get(SKIP_ERROR_INTERCEPTOR)).toBe(true);
      req.flush([fichaStub]);
      expect(lidos).toEqual([fichaStub]);
    });

    it('servidor sem a rota: lista vazia, sem erro', () => {
      let lidos: Ficha[] | undefined;
      service.listCompanheiros(10).subscribe((r) => (lidos = r));

      httpMock.expectOne(`${BASE_URL}/jogos/10/companheiros`).flush(null, { status: 404, statusText: 'Not Found' });
      expect(lidos).toEqual([]);
    });

    it('outra falha continua sendo erro', () => {
      const erro = vi.fn();
      service.listCompanheiros(10).subscribe({ error: erro });

      httpMock.expectOne(`${BASE_URL}/jogos/10/companheiros`).flush(null, { status: 500, statusText: 'Erro' });
      expect(erro).toHaveBeenCalled();
    });
  });

  describe('criarCompanheiro', () => {
    it('POST na ficha do dono', () => {
      const dto = { nome: 'Íris', tipo: 'Águia' };
      service.criarCompanheiro(1, dto).subscribe();
      const req = httpMock.expectOne(`${BASE_URL}/fichas/1/companheiros`);
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual(dto);
      req.flush(fichaStub);
    });
  });

  // ============================================
  // listFichas
  // ============================================

  describe('listFichas', () => {
    it('deve fazer GET na URL correta sem filtros', () => {
      service.listFichas(10).subscribe();

      const req = httpMock.expectOne(`${BASE_URL}/jogos/10/fichas`);
      expect(req.request.method).toBe('GET');
      req.flush([fichaStub]);
    });

    it('deve incluir parâmetro "nome" na query string quando fornecido', () => {
      service.listFichas(10, { nome: 'Zephyra' }).subscribe();

      const req = httpMock.expectOne(r =>
        r.url === `${BASE_URL}/jogos/10/fichas` && r.params.get('nome') === 'Zephyra'
      );
      expect(req.request.method).toBe('GET');
      req.flush([fichaStub]);
    });

    it('deve incluir parâmetros "classeId", "racaId" e "nivel" quando fornecidos', () => {
      service.listFichas(10, { classeId: 3, racaId: 2, nivel: 5 }).subscribe();

      const req = httpMock.expectOne(r =>
        r.url === `${BASE_URL}/jogos/10/fichas` &&
        r.params.get('classeId') === '3' &&
        r.params.get('racaId') === '2' &&
        r.params.get('nivel') === '5'
      );
      expect(req.request.method).toBe('GET');
      req.flush([fichaStub]);
    });

    it('deve retornar array de fichas da resposta', () => {
      let resultado: Ficha[] = [];
      service.listFichas(10).subscribe(fichas => (resultado = fichas));

      const req = httpMock.expectOne(`${BASE_URL}/jogos/10/fichas`);
      req.flush([fichaStub]);

      expect(resultado).toHaveLength(1);
      expect(resultado[0].nome).toBe('Zephyra');
    });
  });

  // ============================================
  // getFicha
  // ============================================

  describe('getFicha', () => {
    it('deve fazer GET na URL correta com o ID da ficha', () => {
      service.getFicha(1).subscribe();

      const req = httpMock.expectOne(`${BASE_URL}/fichas/1`);
      expect(req.request.method).toBe('GET');
      req.flush(fichaStub);
    });

    it('deve retornar a ficha da resposta', () => {
      let resultado: Ficha | undefined;
      service.getFicha(1).subscribe(ficha => (resultado = ficha));

      const req = httpMock.expectOne(`${BASE_URL}/fichas/1`);
      req.flush(fichaStub);

      expect(resultado).toBeDefined();
      expect(resultado!.id).toBe(1);
      expect(resultado!.nome).toBe('Zephyra');
    });

    it('deve usar o ID correto na URL para diferentes fichas', () => {
      service.getFicha(99).subscribe();

      const req = httpMock.expectOne(`${BASE_URL}/fichas/99`);
      expect(req.request.method).toBe('GET');
      req.flush({ ...fichaStub, id: 99 });
    });
  });

  // ============================================
  // createFicha
  // ============================================

  describe('createFicha', () => {
    it('deve fazer POST na URL correta com o DTO no corpo', () => {
      const dto: CreateFichaDto = { jogoId: 10, nome: 'Nova Ficha' };
      service.createFicha(10, dto).subscribe();

      const req = httpMock.expectOne(`${BASE_URL}/jogos/10/fichas`);
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual(dto);
      req.flush(fichaStub);
    });

    it('deve retornar a ficha criada', () => {
      const dto: CreateFichaDto = { jogoId: 10, nome: 'Nova Ficha' };
      let resultado: Ficha | undefined;
      service.createFicha(10, dto).subscribe(ficha => (resultado = ficha));

      const req = httpMock.expectOne(`${BASE_URL}/jogos/10/fichas`);
      req.flush(fichaStub);

      expect(resultado!.nome).toBe('Zephyra');
    });
  });

  // ============================================
  // updateFicha
  // ============================================

  describe('updateFicha', () => {
    it('deve fazer PUT na URL correta com o DTO no corpo', () => {
      const dto: UpdateFichaDto = { nome: 'Nome Atualizado' };
      service.updateFicha(1, dto).subscribe();

      const req = httpMock.expectOne(`${BASE_URL}/fichas/1`);
      expect(req.request.method).toBe('PUT');
      expect(req.request.body).toEqual(dto);
      req.flush({ ...fichaStub, nome: 'Nome Atualizado' });
    });

    it('deve retornar a ficha atualizada', () => {
      const dto: UpdateFichaDto = { nome: 'Nome Atualizado' };
      let resultado: Ficha | undefined;
      service.updateFicha(1, dto).subscribe(ficha => (resultado = ficha));

      const req = httpMock.expectOne(`${BASE_URL}/fichas/1`);
      req.flush({ ...fichaStub, nome: 'Nome Atualizado' });

      expect(resultado!.nome).toBe('Nome Atualizado');
    });
  });

  // ============================================
  // atualizarAtributos
  // ============================================

  describe('atualizarAtributos', () => {
    it('deve fazer PUT na URL correta com o array de atributos', () => {
      const dto: AtualizarAtributoDto[] = [
        { atributoConfigId: 1, base: 10 },
        { atributoConfigId: 2, base: 12 },
      ];
      service.atualizarAtributos(1, dto).subscribe();

      const req = httpMock.expectOne(`${BASE_URL}/fichas/1/atributos`);
      expect(req.request.method).toBe('PUT');
      expect(req.request.body).toEqual(dto);
      req.flush([]);
    });

    it('deve retornar os atributos atualizados', () => {
      const dto: AtualizarAtributoDto[] = [{ atributoConfigId: 1, base: 10 }];
      const resposta: FichaAtributoResponse[] = [
        {
          id: 101,
          atributoConfigId: 1,
          atributoNome: 'Força',
          atributoAbreviacao: 'FOR',
          base: 10,
          nivel: 2,
          outros: 0,
          total: 12,
          impeto: 3,
        },
      ];
      let resultado: FichaAtributoResponse[] = [];
      service.atualizarAtributos(1, dto).subscribe(r => (resultado = r));

      const req = httpMock.expectOne(`${BASE_URL}/fichas/1/atributos`);
      req.flush(resposta);

      expect(resultado).toHaveLength(1);
      expect(resultado[0].atributoAbreviacao).toBe('FOR');
      expect(resultado[0].total).toBe(12);
    });
  });

  // ============================================
  // listVantagens
  // ============================================

  describe('listVantagens', () => {
    it('deve fazer GET na URL correta para listar vantagens', () => {
      service.listVantagens(1).subscribe();

      const req = httpMock.expectOne(`${BASE_URL}/fichas/1/vantagens`);
      expect(req.request.method).toBe('GET');
      req.flush([]);
    });

    it('deve retornar a lista de vantagens da ficha', () => {
      const vantagemStub: FichaVantagemResponse = {
        id: 50,
        vantagemConfigId: 5,
        nomeVantagem: 'Força Bruta',
        nivelAtual: 1,
        nivelMaximo: 3,
        custoPago: 10,
      };
      let resultado: FichaVantagemResponse[] = [];
      service.listVantagens(1).subscribe(v => (resultado = v));

      const req = httpMock.expectOne(`${BASE_URL}/fichas/1/vantagens`);
      req.flush([vantagemStub]);

      expect(resultado).toHaveLength(1);
      expect(resultado[0].nomeVantagem).toBe('Força Bruta');
    });
  });

  // ============================================
  // getFichaResumo
  // ============================================

  describe('getFichaResumo', () => {
    it('deve fazer GET na URL /resumo correta', () => {
      service.getFichaResumo(1).subscribe();

      const req = httpMock.expectOne(`${BASE_URL}/fichas/1/resumo`);
      expect(req.request.method).toBe('GET');
      req.flush(fichaResumoStub);
    });

    it('deve retornar o resumo calculado da ficha', () => {
      let resultado: FichaResumo | undefined;
      service.getFichaResumo(1).subscribe(r => (resultado = r));

      const req = httpMock.expectOne(`${BASE_URL}/fichas/1/resumo`);
      req.flush(fichaResumoStub);

      expect(resultado!.vidaTotal).toBe(80);
      expect(resultado!.nivel).toBe(5);
    });
  });

  // ============================================
  // deleteFicha
  // ============================================

  describe('deleteFicha', () => {
    it('deve fazer DELETE na URL correta', () => {
      service.deleteFicha(1).subscribe();

      const req = httpMock.expectOne(`${BASE_URL}/fichas/1`);
      expect(req.request.method).toBe('DELETE');
      req.flush(null);
    });
  });

  // ============================================
  // listMinhasFichas
  // ============================================

  describe('listMinhasFichas', () => {
    it('deve fazer GET na URL /minhas correta', () => {
      service.listMinhasFichas(10).subscribe();

      const req = httpMock.expectOne(`${BASE_URL}/jogos/10/fichas/minhas`);
      expect(req.request.method).toBe('GET');
      req.flush([fichaStub]);
    });
  });

  // ============================================
  // listNpcs
  // ============================================

  describe('listNpcs', () => {
    it('deve fazer GET na URL /npcs correta', () => {
      service.listNpcs(10).subscribe();

      const req = httpMock.expectOne(`${BASE_URL}/jogos/10/npcs`);
      expect(req.request.method).toBe('GET');
      req.flush([]);
    });
  });

  // ============================================
  // resetarEstado
  // ============================================

  describe('resetarEstado', () => {
    it('deve fazer POST na URL correta com body vazio', () => {
      service.resetarEstado(1).subscribe();

      const req = httpMock.expectOne(`${BASE_URL}/fichas/1/resetar-estado`);
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual({});
      req.flush(fichaResumoStub);
    });

    it('deve retornar FichaResumo atualizado apos o reset', () => {
      const resumoReset: FichaResumo = {
        ...fichaResumoStub,
        vidaAtual: fichaResumoStub.vidaTotal,
        essenciaAtual: fichaResumoStub.essenciaTotal,
      };

      let resultado: FichaResumo | undefined;
      service.resetarEstado(1).subscribe(r => (resultado = r));

      const req = httpMock.expectOne(`${BASE_URL}/fichas/1/resetar-estado`);
      req.flush(resumoReset);

      expect(resultado?.vidaAtual).toBe(fichaResumoStub.vidaTotal);
      expect(resultado?.essenciaAtual).toBe(fichaResumoStub.essenciaTotal);
    });

    it('deve usar fichaId corretamente na URL', () => {
      service.resetarEstado(42).subscribe();

      const req = httpMock.expectOne(`${BASE_URL}/fichas/42/resetar-estado`);
      expect(req.request.method).toBe('POST');
      req.flush(fichaResumoStub);
    });
  });

  describe('concederXp', () => {
    it('envia a quantidade no campo xp, como o back exige', () => {
      service.concederXp(1, 300).subscribe();

      const req = httpMock.expectOne(`${BASE_URL}/fichas/1/xp`);
      expect(req.request.method).toBe('PUT');
      expect(req.request.body).toEqual({ xp: 300 });
      req.flush(fichaResumoStub);
    });

    it('manda o motivo junto, e sem motivo não manda a chave', () => {
      service.concederXp(1, 300, 'Matou o chefe').subscribe();
      const com = httpMock.expectOne(`${BASE_URL}/fichas/1/xp`);
      expect(com.request.body).toEqual({ xp: 300, motivo: 'Matou o chefe' });
      com.flush(fichaResumoStub);

      service.concederXp(1, 300, '   ').subscribe();
      const sem = httpMock.expectOne(`${BASE_URL}/fichas/1/xp`);
      expect(sem.request.body).toStrictEqual({ xp: 300 });
      sem.flush(fichaResumoStub);
    });
  });

  describe('histórico de XP', () => {
    it('lê o histórico e envia a correção', () => {
      service.historicoXp(7).subscribe();
      const leitura = httpMock.expectOne(`${BASE_URL}/fichas/7/xp`);
      expect(leitura.request.method).toBe('GET');
      leitura.flush({ xp: 0, nivel: 1, xpSemRegistro: 0, lancamentos: [] });

      const correcao = { xp: -5, motivo: 'engano', corrigeId: 1, simular: true };
      service.corrigirXp(7, correcao).subscribe();
      const envio = httpMock.expectOne(`${BASE_URL}/fichas/7/xp/correcoes`);
      expect(envio.request.method).toBe('POST');
      expect(envio.request.body).toEqual(correcao);
      envio.flush({ xp: 0, nivelAntes: 1, nivelDepois: 1, avisos: [], lancamento: null });
    });
  });

  describe('atualizarStatus', () => {
    it('faz PUT em /status com o novo status', () => {
      service.atualizarStatus(7, 'MORTA').subscribe();

      const req = httpMock.expectOne(`${BASE_URL}/fichas/7/status`);
      expect(req.request.method).toBe('PUT');
      expect(req.request.body).toEqual({ status: 'MORTA' });
      req.flush({ ...fichaStub, status: 'MORTA' });
    });
  });

  describe('previewFicha', () => {
    it('envia os valores base por id e devolve a prévia', () => {
      let total: number | undefined;
      service
        .previewFicha(1, { atributoBase: { 11: 3 }, aptidaoBase: { 22: 1 } })
        .subscribe((p) => (total = p.vida.vidaTotal));

      const req = httpMock.expectOne(`${BASE_URL}/fichas/1/preview`);
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual({ atributoBase: { 11: 3 }, aptidaoBase: { 22: 1 } });
      req.flush({ fichaId: 1, vida: { vidaTotal: 90 } });

      expect(total).toBe(90);
    });

    it('aceita pedido vazio para tirar o retrato atual', () => {
      service.previewFicha(1, {}).subscribe();

      const req = httpMock.expectOne(`${BASE_URL}/fichas/1/preview`);
      expect(req.request.body).toEqual({});
      req.flush({});
    });
  });

  describe('listarVantagensDisponiveis', () => {
    it('faz GET em /vantagens/disponiveis', () => {
      service.listarVantagensDisponiveis(3).subscribe();

      const req = httpMock.expectOne(`${BASE_URL}/fichas/3/vantagens/disponiveis`);
      expect(req.request.method).toBe('GET');
      req.flush([]);
    });
  });

  describe('atualizarVida', () => {
    it('dano em membro vai sem vidaAtual nem essenciaAtual', () => {
      const dano = { membros: [{ membroCorpoConfigId: 2, danoRecebido: 5 }] };
      service.atualizarVida(1, dano).subscribe();

      const req = httpMock.expectOne(`${BASE_URL}/fichas/1/vida`);
      expect(req.request.body).toEqual(dano);
      req.flush(fichaResumoStub);
    });
  });

  describe('contexto opcional da chamada', () => {
    const ctx = new HttpContext().set(SKIP_ERROR_INTERCEPTOR, true);
    const npc = { jogoId: 10, nome: 'Goblin' };

    it('repassa o contexto em criarNpc, atualizarAtributos e completar', () => {
      service.criarNpc(10, npc, ctx).subscribe();
      service.atualizarAtributos(1, [], ctx).subscribe();
      service.completar(1, ctx).subscribe();

      for (const url of ['/jogos/10/npcs', '/fichas/1/atributos', '/fichas/1/completar']) {
        const req = httpMock.expectOne(`${BASE_URL}${url}`);
        expect(req.request.context.get(SKIP_ERROR_INTERCEPTOR)).toBe(true);
        req.flush({});
      }
    });

    it('sem contexto, o interceptor continua tratando o erro', () => {
      service.criarNpc(10, npc).subscribe();

      const req = httpMock.expectOne(`${BASE_URL}/jogos/10/npcs`);
      expect(req.request.context.get(SKIP_ERROR_INTERCEPTOR)).toBe(false);
      req.flush({});
    });
  });

  it('adicionarImagem envia arquivo, miniatura e tipo como formulário', () => {
    const arquivo = new File(['a'], 'foto.jpg', { type: 'image/jpeg' });
    const miniatura = new File(['m'], 'mini.jpg', { type: 'image/jpeg' });

    service.adicionarImagem(42, { arquivo, miniatura, tipoImagem: 'AVATAR' }).subscribe();

    const req = httpMock.expectOne(`${BASE_URL}/fichas/42/imagens`);
    const corpo = req.request.body as FormData;
    expect(corpo.get('arquivo')).toBeInstanceOf(File);
    expect((corpo.get('miniatura') as File).name).toBe('mini.jpg');
    expect(corpo.get('tipoImagem')).toBe('AVATAR');
    req.flush({});
  });

  it('adicionarImagem sem miniatura não manda o campo', () => {
    service
      .adicionarImagem(42, { arquivo: new File(['a'], 'foto.gif'), tipoImagem: 'GALERIA' })
      .subscribe();

    const req = httpMock.expectOne(`${BASE_URL}/fichas/42/imagens`);
    expect((req.request.body as FormData).has('miniatura')).toBe(false);
    req.flush({});
  });

  it('adicionarImagem só manda soDoMestre quando ligado', () => {
    const arquivo = new File(['a'], 'foto.gif');
    for (const soDoMestre of [true, undefined]) {
      service.adicionarImagem(42, { arquivo, tipoImagem: 'GALERIA', soDoMestre }).subscribe();
      const req = httpMock.expectOne(`${BASE_URL}/fichas/42/imagens`);
      expect((req.request.body as FormData).get('soDoMestre')).toBe(soDoMestre ? 'true' : null);
      req.flush({});
    }
  });

  it('getKitInicial e salvarKitInicial usam a mesma rota', () => {
    service.getKitInicial(42).subscribe();
    httpMock.expectOne({ method: 'GET', url: `${BASE_URL}/fichas/42/kit-inicial` }).flush({});

    service.salvarKitInicial(42, { pular: true }).subscribe();
    const req = httpMock.expectOne({ method: 'PUT', url: `${BASE_URL}/fichas/42/kit-inicial` });
    expect(req.request.body).toEqual({ pular: true });
    req.flush({});
  });

  it('condições: rede presa desiste em 15 s, para o diálogo poder fechar', () => {
    vi.useFakeTimers();
    const erros: string[] = [];
    const anotar = { error: (e: Error) => erros.push(e.name) };
    service.aplicarCondicao(1, { condicaoId: 2 }).subscribe(anotar);
    service.retirarCondicao(1, 3).subscribe(anotar);
    service.aplicarCondicaoEmLote(10, { condicaoId: 2, fichaIds: [1] }).subscribe(anotar);
    service.avancarRodada(10, { acaoId: 'abcdefgh', fichaIds: [1] }).subscribe(anotar);
    vi.advanceTimersByTime(15_000);
    expect(erros).toEqual(Array(4).fill('TimeoutError'));
    TestBed.inject(HttpTestingController).match(() => true);
    vi.useRealTimers();
  });
});
