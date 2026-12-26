import { LOGIN_NO_401 } from '@core/tokens/skip-error.token';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { ConfigApiService } from './config-api.service';
import { environment } from '../../../../environments/environment';
import { AtributoConfig, CreateAtributoDto, UpdateAtributoDto } from '@core/models/atributo-config.model';
import { AptidaoConfig } from '@core/models/aptidao-config.model';
import {
  NivelConfig,
  ClassePersonagem,
  ClasseBonusConfig,
  ClasseAptidaoBonus,
  Raca,
  RacaBonusAtributo,
  RacaClassePermitida,
  ReordenarRequest,
} from '@core/models/config.models';

const CONFIG_URL = '/api/v1/configuracoes';

// ============================================================
// Stubs
// ============================================================

const atributoStub: AtributoConfig = {
  id: 1,
  jogoId: 10,
  nome: 'Força',
  abreviacao: 'FOR',
  descricao: null,
  formulaImpeto: 'FOR * 5',
  descricaoImpeto: null,
  valorMinimo: 1,
  valorMaximo: 20,
  ordemExibicao: 1,
  dataCriacao: '2024-01-01',
  dataUltimaAtualizacao: '2024-01-01',
};

const aptidaoStub: AptidaoConfig = {
  id: 1,
  jogoId: 10,
  nome: 'Acrobacia',
  descricao: null,
  tipoAptidaoId: 5,
  tipoAptidaoNome: 'Físico',
  ordemExibicao: 1,
  dataCriacao: '2024-01-01',
  dataUltimaAtualizacao: '2024-01-01',
};

const nivelStub: NivelConfig = {
  id: 1,
  jogoId: 10,
  nivel: 1,
  xpNecessaria: 0,
  pontosAtributo: 5,
  pontosAptidao: 3,
  limitadorAtributo: 10,
  permitirRenascimento: false,
  dataCriacao: '2024-01-01',
  dataUltimaAtualizacao: '2024-01-01',
};

const classeStub: ClassePersonagem = {
  id: 1,
  jogoId: 10,
  nome: 'Guerreiro',
  descricao: null,
  ordemExibicao: 1,
  bonusConfig: [],
  aptidaoBonus: [],
  pontosConfig: [],
  vantagensPreDefinidas: [],
  dataCriacao: '2024-01-01',
  dataUltimaAtualizacao: '2024-01-01',
};

const racaStub: Raca = {
  id: 1,
  jogoId: 10,
  nome: 'Humano',
  descricao: null,
  ordemExibicao: 1,
  bonusAtributos: [],
  classesPermitidas: [],
  dataCriacao: '2024-01-01',
  dataUltimaAtualizacao: '2024-01-01',
};

// ============================================================
// Testes
// ============================================================

describe('ConfigApiService', () => {
  let service: ConfigApiService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        ConfigApiService,
      ],
    });

    service = TestBed.inject(ConfigApiService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  // ============================================================
  // Atributos
  // ============================================================

  describe('Atributos', () => {
    it('listAtributos — deve fazer GET com jogoId como query param', () => {
      service.listAtributos(10).subscribe();

      const req = httpMock.expectOne(r =>
        r.url === `${CONFIG_URL}/atributos` && r.params.get('jogoId') === '10'
      );
      expect(req.request.method).toBe('GET');
      req.flush([atributoStub]);
    });

    it('listAtributos — deve incluir parâmetro "nome" quando fornecido', () => {
      service.listAtributos(10, 'Força').subscribe();

      const req = httpMock.expectOne(r =>
        r.url === `${CONFIG_URL}/atributos` &&
        r.params.get('jogoId') === '10' &&
        r.params.get('nome') === 'Força'
      );
      expect(req.request.method).toBe('GET');
      req.flush([atributoStub]);
    });

    it('getAtributo — deve fazer GET em /atributos/{id}', () => {
      service.getAtributo(1).subscribe();

      const req = httpMock.expectOne(`${CONFIG_URL}/atributos/1`);
      expect(req.request.method).toBe('GET');
      req.flush(atributoStub);
    });

    it('createAtributo — deve fazer POST com DTO correto', () => {
      const dto: CreateAtributoDto = {
        jogoId: 10,
        nome: 'Força',
        abreviacao: 'FOR',
      };
      service.createAtributo(dto).subscribe();

      const req = httpMock.expectOne(`${CONFIG_URL}/atributos`);
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual(dto);
      req.flush(atributoStub);
    });

    it('updateAtributo — deve fazer PUT em /atributos/{id}', () => {
      const dto: UpdateAtributoDto = { nome: 'Força Bruta' };
      service.updateAtributo(1, dto).subscribe();

      const req = httpMock.expectOne(`${CONFIG_URL}/atributos/1`);
      expect(req.request.method).toBe('PUT');
      expect(req.request.body).toEqual(dto);
      req.flush({ ...atributoStub, nome: 'Força Bruta' });
    });

    it('deleteAtributo — deve fazer DELETE em /atributos/{id}', () => {
      service.deleteAtributo(1).subscribe();

      const req = httpMock.expectOne(`${CONFIG_URL}/atributos/1`);
      expect(req.request.method).toBe('DELETE');
      req.flush(null);
    });

    it('reordenarAtributos — deve fazer PUT em /atributos/reordenar com jogoId e request', () => {
      const reordenarRequest: ReordenarRequest = { itens: [{ id: 1, ordemExibicao: 2 }] };
      service.reordenarAtributos(10, reordenarRequest).subscribe();

      const req = httpMock.expectOne(`${CONFIG_URL}/atributos/reordenar?jogoId=10`);
      expect(req.request.method).toBe('PUT');
      expect(req.request.body).toEqual(reordenarRequest);
      req.flush(null);
    });
  });

  // ============================================================
  // Aptidões
  // ============================================================

  describe('Aptidões', () => {
    it('listAptidoes — deve fazer GET com jogoId', () => {
      service.listAptidoes(10).subscribe();

      const req = httpMock.expectOne(r =>
        r.url === `${CONFIG_URL}/aptidoes` && r.params.get('jogoId') === '10'
      );
      expect(req.request.method).toBe('GET');
      req.flush([aptidaoStub]);
    });

    it('createAptidao — deve fazer POST com DTO correto', () => {
      const dto = { jogoId: 10, nome: 'Acrobacia', tipoAptidaoId: 5 };
      service.createAptidao(dto).subscribe();

      const req = httpMock.expectOne(`${CONFIG_URL}/aptidoes`);
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual(dto);
      req.flush(aptidaoStub);
    });

    it('updateAptidao — deve fazer PUT em /aptidoes/{id}', () => {
      const dto = { nome: 'Salto' };
      service.updateAptidao(1, dto).subscribe();

      const req = httpMock.expectOne(`${CONFIG_URL}/aptidoes/1`);
      expect(req.request.method).toBe('PUT');
      req.flush({ ...aptidaoStub, nome: 'Salto' });
    });

    it('deleteAptidao — deve fazer DELETE em /aptidoes/{id}', () => {
      service.deleteAptidao(1).subscribe();

      const req = httpMock.expectOne(`${CONFIG_URL}/aptidoes/1`);
      expect(req.request.method).toBe('DELETE');
      req.flush(null);
    });
  });

  // ============================================================
  // Níveis
  // ============================================================

  describe('Níveis', () => {
    it('listNiveis — deve fazer GET com jogoId', () => {
      service.listNiveis(10).subscribe();

      const req = httpMock.expectOne(r =>
        r.url === `${CONFIG_URL}/niveis` && r.params.get('jogoId') === '10'
      );
      expect(req.request.method).toBe('GET');
      req.flush([nivelStub]);
    });

    it('createNivel — deve fazer POST com DTO correto', () => {
      const dto = {
        jogoId: 10,
        nivel: 1,
        xpNecessaria: 0,
        pontosAtributo: 5,
        pontosAptidao: 3,
        limitadorAtributo: 10,
      };
      service.createNivel(dto).subscribe();

      const req = httpMock.expectOne(`${CONFIG_URL}/niveis`);
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual(dto);
      req.flush(nivelStub);
    });

    it('updateNivel — deve fazer PUT em /niveis/{id}', () => {
      const dto = { xpNecessaria: 500 };
      service.updateNivel(1, dto).subscribe();

      const req = httpMock.expectOne(`${CONFIG_URL}/niveis/1`);
      expect(req.request.method).toBe('PUT');
      req.flush({ ...nivelStub, xpNecessaria: 500 });
    });

    it('deleteNivel — deve fazer DELETE em /niveis/{id}', () => {
      service.deleteNivel(1).subscribe();

      const req = httpMock.expectOne(`${CONFIG_URL}/niveis/1`);
      expect(req.request.method).toBe('DELETE');
      req.flush(null);
    });
  });

  // ============================================================
  // Classes
  // ============================================================

  describe('Classes', () => {
    it('listClasses — deve fazer GET com jogoId', () => {
      service.listClasses(10).subscribe();

      const req = httpMock.expectOne(r =>
        r.url === `${CONFIG_URL}/classes` && r.params.get('jogoId') === '10'
      );
      expect(req.request.method).toBe('GET');
      req.flush([classeStub]);
    });

    it('createClasse — deve fazer POST com DTO correto', () => {
      const dto = { jogoId: 10, nome: 'Guerreiro' };
      service.createClasse(dto).subscribe();

      const req = httpMock.expectOne(`${CONFIG_URL}/classes`);
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual(dto);
      req.flush(classeStub);
    });

    it('deleteClasse — deve fazer DELETE em /classes/{id}', () => {
      service.deleteClasse(1).subscribe();

      const req = httpMock.expectOne(`${CONFIG_URL}/classes/1`);
      expect(req.request.method).toBe('DELETE');
      req.flush(null);
    });
  });

  // ============================================================
  // Raças
  // ============================================================

  describe('Raças', () => {
    it('listRacas — deve fazer GET com jogoId', () => {
      service.listRacas(10).subscribe();

      const req = httpMock.expectOne(r =>
        r.url === `${CONFIG_URL}/racas` && r.params.get('jogoId') === '10'
      );
      expect(req.request.method).toBe('GET');
      req.flush([racaStub]);
    });

    it('createRaca — deve fazer POST com DTO correto', () => {
      const dto = { jogoId: 10, nome: 'Elfo' };
      service.createRaca(dto).subscribe();

      const req = httpMock.expectOne(`${CONFIG_URL}/racas`);
      expect(req.request.method).toBe('POST');
      req.flush(racaStub);
    });

    it('deleteRaca — deve fazer DELETE em /racas/{id}', () => {
      service.deleteRaca(1).subscribe();

      const req = httpMock.expectOne(`${CONFIG_URL}/racas/1`);
      expect(req.request.method).toBe('DELETE');
      req.flush(null);
    });
  });

  // ============================================================
  // Categorias de Vantagem (URL diferente: sem /v1/)
  // ============================================================

  describe('Categorias de Vantagem', () => {
    it('listCategoriasVantagem — deve usar URL /api/jogos/{jogoId}/config/categorias-vantagem', () => {
      service.listCategoriasVantagem(10).subscribe();

      const req = httpMock.expectOne('/api/jogos/10/config/categorias-vantagem');
      expect(req.request.method).toBe('GET');
      req.flush([]);
    });

    it('createCategoriaVantagem — deve fazer POST com DTO correto', () => {
      const dto = { nome: 'Combate', descricao: 'Vantagens de combate' };
      service.createCategoriaVantagem(10, dto).subscribe();

      const req = httpMock.expectOne('/api/jogos/10/config/categorias-vantagem');
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual(dto);
      req.flush({ id: 1, jogoId: 10, ...dto, cor: null, ordemExibicao: 1, dataCriacao: '', dataUltimaAtualizacao: '' });
    });

    it('deleteCategoriaVantagem — deve fazer DELETE na URL correta', () => {
      service.deleteCategoriaVantagem(10, 1).subscribe();

      const req = httpMock.expectOne('/api/jogos/10/config/categorias-vantagem/1');
      expect(req.request.method).toBe('DELETE');
      req.flush(null);
    });
  });

  // ============================================================
  // Sub-recursos de ClassePersonagem
  // ============================================================

  describe('Sub-recursos de ClassePersonagem', () => {
    const classeBonusStub: ClasseBonusConfig = {
      id: 10,
      bonusId: 2,
      bonusNome: 'B.B.A',
      valorPorNivel: 0.5,
    };

    const classeAptidaoBonusStub: ClasseAptidaoBonus = {
      id: 20,
      aptidaoId: 5,
      aptidaoNome: 'Furtividade',
      bonus: 2,
    };

    describe('listClasseBonus', () => {
      it('deve fazer GET em /classes/{classeId}/bonus', () => {
        service.listClasseBonus(1).subscribe();

        const req = httpMock.expectOne(`${CONFIG_URL}/classes/1/bonus`);
        expect(req.request.method).toBe('GET');
        req.flush([classeBonusStub]);
      });
    });

    describe('addClasseBonus', () => {
      it('deve enviar POST com bonusId e valorPorNivel', () => {
        const dto = { bonusId: 2, valorPorNivel: 0.5 };
        service.addClasseBonus(1, dto).subscribe();

        const req = httpMock.expectOne(`${CONFIG_URL}/classes/1/bonus`);
        expect(req.request.method).toBe('POST');
        expect(req.request.body).toEqual(dto);
        req.flush(classeBonusStub);
      });

      it('deve enviar valorPorNivel fracionário corretamente', () => {
        const dto = { bonusId: 3, valorPorNivel: 0.25 };
        let result: ClasseBonusConfig | undefined;
        service.addClasseBonus(1, dto).subscribe((r) => (result = r));

        const req = httpMock.expectOne(`${CONFIG_URL}/classes/1/bonus`);
        expect(req.request.body.valorPorNivel).toBe(0.25);
        req.flush({ ...classeBonusStub, bonusId: 3, valorPorNivel: 0.25 });

        expect(result?.valorPorNivel).toBe(0.25);
      });
    });

    describe('removeClasseBonus', () => {
      it('deve fazer DELETE em /classes/{classeId}/bonus/{bonusId}', () => {
        service.removeClasseBonus(1, 10).subscribe();

        const req = httpMock.expectOne(`${CONFIG_URL}/classes/1/bonus/10`);
        expect(req.request.method).toBe('DELETE');
        req.flush(null);
      });
    });

    describe('listClasseAptidaoBonus', () => {
      it('deve fazer GET em /classes/{classeId}/aptidao-bonus', () => {
        service.listClasseAptidaoBonus(1).subscribe();

        const req = httpMock.expectOne(`${CONFIG_URL}/classes/1/aptidao-bonus`);
        expect(req.request.method).toBe('GET');
        req.flush([classeAptidaoBonusStub]);
      });
    });

    describe('addClasseAptidaoBonus', () => {
      it('deve enviar POST com aptidaoId e bonus', () => {
        const dto = { aptidaoId: 5, bonus: 2 };
        service.addClasseAptidaoBonus(1, dto).subscribe();

        const req = httpMock.expectOne(`${CONFIG_URL}/classes/1/aptidao-bonus`);
        expect(req.request.method).toBe('POST');
        expect(req.request.body).toEqual(dto);
        req.flush(classeAptidaoBonusStub);
      });

      it('deve enviar bonus zero corretamente', () => {
        const dto = { aptidaoId: 5, bonus: 0 };
        service.addClasseAptidaoBonus(1, dto).subscribe();

        const req = httpMock.expectOne(`${CONFIG_URL}/classes/1/aptidao-bonus`);
        expect(req.request.body.bonus).toBe(0);
        req.flush({ ...classeAptidaoBonusStub, bonus: 0 });
      });
    });

    describe('removeClasseAptidaoBonus', () => {
      it('deve fazer DELETE em /classes/{classeId}/aptidao-bonus/{id}', () => {
        service.removeClasseAptidaoBonus(1, 20).subscribe();

        const req = httpMock.expectOne(`${CONFIG_URL}/classes/1/aptidao-bonus/20`);
        expect(req.request.method).toBe('DELETE');
        req.flush(null);
      });
    });
  });

  // ============================================================
  // Sub-recursos de Raça
  // ============================================================

  describe('Sub-recursos de Raça', () => {
    const racaBonusAtributoStub: RacaBonusAtributo = {
      id: 30,
      atributoId: 3,
      atributoNome: 'Vigor',
      bonus: 2,
    };

    const racaClassePermitidaStub: RacaClassePermitida = {
      id: 40,
      classeId: 7,
      classeNome: 'Mago',
    };

    describe('listRacaBonusAtributos', () => {
      it('deve fazer GET em /racas/{racaId}/bonus-atributos', () => {
        service.listRacaBonusAtributos(1).subscribe();

        const req = httpMock.expectOne(`${CONFIG_URL}/racas/1/bonus-atributos`);
        expect(req.request.method).toBe('GET');
        req.flush([racaBonusAtributoStub]);
      });
    });

    describe('addRacaBonusAtributo', () => {
      it('deve enviar POST com atributoId e bonus positivo', () => {
        const dto = { atributoId: 3, bonus: 2 };
        service.addRacaBonusAtributo(1, dto).subscribe();

        const req = httpMock.expectOne(`${CONFIG_URL}/racas/1/bonus-atributos`);
        expect(req.request.method).toBe('POST');
        expect(req.request.body).toEqual(dto);
        req.flush(racaBonusAtributoStub);
      });

      it('deve enviar bonus negativo (penalidade) corretamente', () => {
        const dto = { atributoId: 3, bonus: -1 };
        let result: RacaBonusAtributo | undefined;
        service.addRacaBonusAtributo(1, dto).subscribe((r) => (result = r));

        const req = httpMock.expectOne(`${CONFIG_URL}/racas/1/bonus-atributos`);
        expect(req.request.body.bonus).toBe(-1);
        req.flush({ ...racaBonusAtributoStub, bonus: -1 });

        expect(result?.bonus).toBe(-1);
      });
    });

    describe('removeRacaBonusAtributo', () => {
      it('deve fazer DELETE em /racas/{racaId}/bonus-atributos/{id}', () => {
        service.removeRacaBonusAtributo(1, 30).subscribe();

        const req = httpMock.expectOne(`${CONFIG_URL}/racas/1/bonus-atributos/30`);
        expect(req.request.method).toBe('DELETE');
        req.flush(null);
      });
    });

    describe('listRacaClassesPermitidas', () => {
      it('deve fazer GET em /racas/{racaId}/classes-permitidas', () => {
        service.listRacaClassesPermitidas(1).subscribe();

        const req = httpMock.expectOne(`${CONFIG_URL}/racas/1/classes-permitidas`);
        expect(req.request.method).toBe('GET');
        req.flush([racaClassePermitidaStub]);
      });
    });

    describe('addRacaClassePermitida', () => {
      it('deve enviar POST com classeId', () => {
        const dto = { classeId: 7 };
        service.addRacaClassePermitida(1, dto).subscribe();

        const req = httpMock.expectOne(`${CONFIG_URL}/racas/1/classes-permitidas`);
        expect(req.request.method).toBe('POST');
        expect(req.request.body).toEqual(dto);
        req.flush(racaClassePermitidaStub);
      });
    });

    describe('removeRacaClassePermitida', () => {
      it('deve fazer DELETE em /racas/{racaId}/classes-permitidas/{id}', () => {
        service.removeRacaClassePermitida(1, 40).subscribe();

        const req = httpMock.expectOne(`${CONFIG_URL}/racas/1/classes-permitidas/40`);
        expect(req.request.method).toBe('DELETE');
        req.flush(null);
      });
    });
  });

  // ============================================================
  // Tipos de Aptidão
  // ============================================================

  describe('Tipos de Aptidão', () => {
    it('listTiposAptidao — deve fazer GET com jogoId', () => {
      service.listTiposAptidao(10).subscribe();

      const req = httpMock.expectOne(r =>
        r.url === `${CONFIG_URL}/tipos-aptidao` && r.params.get('jogoId') === '10'
      );
      expect(req.request.method).toBe('GET');
      req.flush([]);
    });

    it('createTipoAptidao — deve fazer POST com DTO correto', () => {
      const dto = { jogoId: 10, nome: 'Físico' };
      service.createTipoAptidao(dto).subscribe();

      const req = httpMock.expectOne(`${CONFIG_URL}/tipos-aptidao`);
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual(dto);
      req.flush({ id: 1, jogoId: 10, nome: 'Físico', descricao: null, ordemExibicao: 1, dataCriacao: '', dataUltimaAtualizacao: '' });
    });
  });

  // ============================================================
  // BUG-010: listNpcDificuldades — URL correta
  // ============================================================

  describe('listNpcDificuldades', () => {
    it('deve fazer GET em /api/v1/configuracoes/npc-dificuldades com jogoId como query param', () => {
      service.listNpcDificuldades(10).subscribe();

      const req = httpMock.expectOne(r =>
        r.url === `${CONFIG_URL}/npc-dificuldades` && r.params.get('jogoId') === '10'
      );
      expect(req.request.method).toBe('GET');
      req.flush([]);
    });

    it('URL não deve conter jogoId no path (padrão correto: query param)', () => {
      service.listNpcDificuldades(5).subscribe();

      const req = httpMock.expectOne(r =>
        r.url === `${CONFIG_URL}/npc-dificuldades` && r.params.get('jogoId') === '5'
      );
      // A URL não deve ter /api/jogos/{id}/config/... no path
      expect(req.request.url).not.toContain('/api/jogos/');
      expect(req.request.url).not.toContain('/config/');
      req.flush([]);
    });
  });

  // ============================================================
  // CT-08: rotas /api/jogos/... precisam do host da API em produção
  // ============================================================

  describe('rotas por jogo com a API em outro host', () => {
    const apiUrlOriginal = environment.apiUrl;
    let publicado: ConfigApiService;

    beforeEach(() => {
      environment.apiUrl = 'https://api.exemplo.test/api/v1';
      publicado = TestBed.runInInjectionContext(() => new ConfigApiService());
    });

    afterEach(() => (environment.apiUrl = apiUrlOriginal));

    for (const [nome, chamar, recurso] of [
      ['categorias de vantagem', (s: ConfigApiService) => s.listCategoriasVantagem(10), 'categorias-vantagem'],
      ['pontos de vantagem', (s: ConfigApiService) => s.listPontosVantagem(10), 'pontos-vantagem'],
      ['habilidades', (s: ConfigApiService) => s.listHabilidades(10), 'habilidades'],
    ] as const) {
      it(`${nome} usa o host da API`, () => {
        (chamar(publicado) as { subscribe(): unknown }).subscribe();

        httpMock.expectOne(`https://api.exemplo.test/api/jogos/10/config/${recurso}`).flush([]);
      });
    }
  });

  describe('equipamentos iniciais', () => {
    it.each([
      ['classe', 'classes'],
      ['raca', 'racas'],
    ] as const)('o kit de %s usa a rota de %s', (dono, rota) => {
      const base = `${CONFIG_URL}/${rota}/7/equipamentos-iniciais`;
      const dto = { itemConfigId: 1, obrigatorio: true, grupoEscolha: null, quantidade: 1 };

      service.listEquipamentosIniciais(dono, 7).subscribe();
      expect(httpMock.expectOne(base).request.method).toBe('GET');
      service.addEquipamentoInicial(dono, 7, dto).subscribe();
      expect(httpMock.expectOne(base).request.body).toEqual(dto);
      service.removeEquipamentoInicial(dono, 7, 3).subscribe();
      expect(httpMock.expectOne(`${base}/3`).request.method).toBe('DELETE');
    });
  });

  it('efeito de item do catálogo: o erro fica no formulário, mas o 401 pede o login', () => {
    service.addItemEfeito(5, {} as never).subscribe();
    const req = httpMock.expectOne(`${CONFIG_URL}/itens/5/efeitos`);
    expect(req.request.context.get(LOGIN_NO_401)).toBe(true);
    req.flush({});
  });

  describe('imagem de raça e de item', () => {
    const arquivo = new File(['a'], 'foto.jpg', { type: 'image/jpeg' });
    const miniatura = new File(['m'], 'mini.jpg', { type: 'image/jpeg' });

    it.each(['racas', 'itens'] as const)('%s: envia arquivo e miniatura sem definir Content-Type', (cadastro) => {
      service.enviarImagem(cadastro, 5, { arquivo, miniatura }).subscribe();

      const req = httpMock.expectOne(`${CONFIG_URL}/${cadastro}/5/imagem`);
      expect(req.request.method).toBe('POST');
      expect(req.request.headers.has('Content-Type')).toBe(false);
      const corpo = req.request.body as FormData;
      expect((corpo.get('arquivo') as File).name).toBe('foto.jpg');
      expect((corpo.get('miniatura') as File).name).toBe('mini.jpg');
      req.flush({ url: '/u', urlMiniatura: '/m' });
    });

    it('tira com DELETE na mesma rota', () => {
      service.tirarImagem('itens', 5).subscribe();

      const req = httpMock.expectOne(`${CONFIG_URL}/itens/5/imagem`);
      expect(req.request.method).toBe('DELETE');
      req.flush(null);
    });
  });
});
