import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { AdminApiService, UsuarioAdmin, PageResponse } from './admin-api.service';

const BASE_URL = '/api/v1/admin/usuarios';

const usuarioStub: UsuarioAdmin = {
  id: 1,
  nome: 'Carlos Admin',
  email: 'carlos@test.com',
  tipoUsuario: 'ADMIN',
  role: 'MESTRE',
  status: 'ATIVO',
  criadoEm: '2024-01-15T10:00:00',
};

const pageStub: PageResponse<UsuarioAdmin> = {
  content: [usuarioStub],
  totalElements: 1,
  totalPages: 1,
  number: 0,
  size: 20,
};

describe('AdminApiService', () => {
  let service: AdminApiService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        AdminApiService,
      ],
    });

    service = TestBed.inject(AdminApiService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  // ============================================================
  // listar
  // ============================================================

  describe('listarPendentes', () => {
    it('pede só os pendentes, os 50 primeiros, com a busca', () => {
      service.listarPendentes(' ana ').subscribe();

      const req = httpMock.expectOne(r => r.url === BASE_URL);
      expect(req.request.params.get('status')).toBe('PENDENTE');
      expect(req.request.params.get('page')).toBe('0');
      expect(req.request.params.get('size')).toBe('50');
      expect(req.request.params.get('search')).toBe('ana');
      req.flush(pageStub);
    });
  });

  describe('listar', () => {
    it('deve fazer GET em /api/v1/admin/usuarios com parâmetros page e size', () => {
      service.listar(0, 20).subscribe();

      const req = httpMock.expectOne(r =>
        r.url === BASE_URL && r.params.get('page') === '0' && r.params.get('size') === '20',
      );
      expect(req.request.method).toBe('GET');
      req.flush(pageStub);
    });

    it('deve incluir parâmetro search quando fornecido', () => {
      service.listar(0, 20, 'carlos').subscribe();

      const req = httpMock.expectOne(r =>
        r.url === BASE_URL && r.params.get('search') === 'carlos',
      );
      expect(req.request.method).toBe('GET');
      req.flush(pageStub);
    });

    it('deve enviar o parâmetro tipo, o nome que o back lê, quando não for TODOS', () => {
      service.listar(0, 20, undefined, 'ADMIN').subscribe();

      const req = httpMock.expectOne(r =>
        r.url === BASE_URL && r.params.get('tipo') === 'ADMIN' && !r.params.has('tipoUsuario'),
      );
      expect(req.request.method).toBe('GET');
      req.flush(pageStub);
    });

    it('não deve incluir tipo quando for TODOS', () => {
      service.listar(0, 20, undefined, 'TODOS').subscribe();

      const req = httpMock.expectOne(r =>
        r.url === BASE_URL && !r.params.has('tipo'),
      );
      expect(req.request.method).toBe('GET');
      req.flush(pageStub);
    });

    it('não deve incluir search quando for string vazia', () => {
      service.listar(0, 20, '').subscribe();

      const req = httpMock.expectOne(r =>
        r.url === BASE_URL && !r.params.has('search'),
      );
      expect(req.request.method).toBe('GET');
      req.flush(pageStub);
    });

    it('deve retornar PageResponse com usuários', () => {
      let resultado: PageResponse<UsuarioAdmin> | undefined;
      service.listar(0, 20).subscribe(page => (resultado = page));

      httpMock.expectOne(r => r.url === BASE_URL).flush(pageStub);

      expect(resultado?.content).toHaveLength(1);
      expect(resultado?.content[0].nome).toBe('Carlos Admin');
      expect(resultado?.totalElements).toBe(1);
    });
  });

  // ============================================================
  // alterarTipoUsuario
  // ============================================================

  describe('alterarTipoUsuario', () => {
    it('deve fazer PUT em /api/v1/admin/usuarios/{id}/tipo-usuario', () => {
      service.alterarTipoUsuario(1, 'USUARIO').subscribe();

      const req = httpMock.expectOne(`${BASE_URL}/1/tipo-usuario`);
      expect(req.request.method).toBe('PUT');
      req.flush(usuarioStub);
    });

    it('deve enviar novoTipo no body', () => {
      service.alterarTipoUsuario(1, 'ADMIN').subscribe();

      const req = httpMock.expectOne(`${BASE_URL}/1/tipo-usuario`);
      expect(req.request.body).toEqual({ novoTipo: 'ADMIN' });
      req.flush(usuarioStub);
    });

    it('deve incluir novaRole quando fornecida', () => {
      service.alterarTipoUsuario(1, 'USUARIO', 'MESTRE').subscribe();

      const req = httpMock.expectOne(`${BASE_URL}/1/tipo-usuario`);
      expect(req.request.body).toEqual({ novoTipo: 'USUARIO', novaRole: 'MESTRE' });
      req.flush(usuarioStub);
    });

    it('não deve incluir novaRole quando não fornecida', () => {
      service.alterarTipoUsuario(1, 'ADMIN').subscribe();

      const req = httpMock.expectOne(`${BASE_URL}/1/tipo-usuario`);
      expect(req.request.body).not.toHaveProperty('novaRole');
      req.flush(usuarioStub);
    });

    it('deve retornar UsuarioAdmin atualizado', () => {
      let resultado: UsuarioAdmin | undefined;
      service.alterarTipoUsuario(1, 'USUARIO').subscribe(u => (resultado = u));

      httpMock.expectOne(`${BASE_URL}/1/tipo-usuario`).flush(usuarioStub);

      expect(resultado?.id).toBe(1);
      expect(resultado?.nome).toBe('Carlos Admin');
    });
  });

  // ============================================================
  // alterarStatus
  // ============================================================

  describe('alterarStatus', () => {
    it('deve fazer PUT em /api/v1/admin/usuarios/{id}/status', () => {
      service.alterarStatus(1, 'BANIDO').subscribe();

      const req = httpMock.expectOne(`${BASE_URL}/1/status`);
      expect(req.request.method).toBe('PUT');
      req.flush({ ...usuarioStub, status: 'BANIDO' });
    });

    it('deve enviar status no body', () => {
      service.alterarStatus(1, 'BANIDO').subscribe();

      const req = httpMock.expectOne(`${BASE_URL}/1/status`);
      expect(req.request.body).toEqual({ status: 'BANIDO' });
      req.flush({ ...usuarioStub, status: 'BANIDO' });
    });

    it('deve enviar ATIVO para desbanir', () => {
      service.alterarStatus(1, 'ATIVO').subscribe();

      const req = httpMock.expectOne(`${BASE_URL}/1/status`);
      expect(req.request.body).toEqual({ status: 'ATIVO' });
      req.flush(usuarioStub);
    });

    it('deve retornar UsuarioAdmin com status atualizado', () => {
      let resultado: UsuarioAdmin | undefined;
      service.alterarStatus(1, 'BANIDO').subscribe(u => (resultado = u));

      const banidoStub = { ...usuarioStub, status: 'BANIDO' as const };
      httpMock.expectOne(`${BASE_URL}/1/status`).flush(banidoStub);

      expect(resultado?.status).toBe('BANIDO');
    });
  });
});
