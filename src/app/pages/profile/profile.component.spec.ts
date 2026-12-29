import { describe, it, expect, vi, beforeEach } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { By } from '@angular/platform-browser';
import { TrocarFotoComponent } from './trocar-foto.component';
import { ProfileComponent } from './profile.component';
import { AuthService } from '@services/auth.service';
import { ToastService } from '@services/toast.service';
import { ConfirmationService, MessageService } from 'primeng/api';
import { PREPARAR_FOTO } from '@shared/imagem/preparar-imagem';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { FotoUsuarioComponent } from '@shared/components/foto-usuario/foto-usuario.component';
import { registrarInputs, registrarOutputs } from '@shared/components/distribuidor-pontos/signal-inputs.testing';

// JIT: sem isto o pai não passa valores aos input() das peças
registrarInputs(FotoUsuarioComponent, ['nome', 'foto', 'tamanho']);
registrarInputs(TrocarFotoComponent, ['nome', 'foto', 'propria']);
registrarOutputs(TrocarFotoComponent, ['mudou']);

const mockUsuario = {
  id: 1,
  nome: 'Carlos Demétrio',
  email: 'carlos@test.com',
  fotoPerfil: undefined,
  role: 'MESTRE' as const,
  ativo: true,
  dataCriacao: '2024-01-15T10:00:00',
  dataUltimaAtualizacao: '2024-06-01T12:00:00',
};

describe('ProfileComponent', () => {
  let http: Record<'get' | 'put' | 'post' | 'delete', ReturnType<typeof vi.fn>>;
  let preparar: ReturnType<typeof vi.fn>;
  let router: { navigate: ReturnType<typeof vi.fn> };
  let authService: { mudancasPorEnviar: () => number; logout: ReturnType<typeof vi.fn>; currentUser: ReturnType<typeof vi.fn>;
    setCurrentUser: ReturnType<typeof vi.fn>; getUserInfo: ReturnType<typeof vi.fn>; isMestre: ReturnType<typeof vi.fn> };
  let toastService: { success: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    http = { get: vi.fn(), put: vi.fn(), post: vi.fn(), delete: vi.fn() };
    URL.createObjectURL = vi.fn(() => 'blob:previa');
    URL.revokeObjectURL = vi.fn();
    preparar = vi.fn(async (arquivo: File) => ({ arquivo, miniatura: new File(['m'], 'mini.jpg') }));
    router = { navigate: vi.fn() };
    authService = {
      isMestre: vi.fn().mockReturnValue(true),
      mudancasPorEnviar: () => 0,
      logout: vi.fn().mockReturnValue(of(null)),
      currentUser: vi.fn().mockReturnValue({ id: 1, nome: 'Carlos Demétrio', email: 'carlos@test.com', imagemUrl: 'https://g/a.png' }),
      setCurrentUser: vi.fn(),
      getUserInfo: vi.fn(),
    };
    toastService = { success: vi.fn(), error: vi.fn() };

    http.get.mockReturnValue(of(mockUsuario));

    TestBed.configureTestingModule({
      imports: [ProfileComponent, NoopAnimationsModule],
      providers: [
        { provide: HttpClient, useValue: http },
        { provide: Router, useValue: router },
        { provide: AuthService, useValue: authService },
        { provide: ToastService, useValue: toastService },
        MessageService,
        { provide: PREPARAR_FOTO, useValue: preparar },
      ],
    });
  });

  // ---------------------------------------------------------------------------
  // Carregamento do perfil
  // ---------------------------------------------------------------------------

  it('carrega o perfil via GET /usuarios/me ao inicializar', () => {
    const fixture = TestBed.createComponent(ProfileComponent);
    fixture.detectChanges();

    expect(http.get).toHaveBeenCalledWith(
      expect.stringContaining('/usuarios/me'),
      expect.objectContaining({ withCredentials: true })
    );
  });

  it('exibe o nome do usuário após carregar', () => {
    const fixture = TestBed.createComponent(ProfileComponent);
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    expect(element.textContent).toContain('Carlos Demétrio');
  });

  it('exibe o email do usuário', () => {
    const fixture = TestBed.createComponent(ProfileComponent);
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    expect(element.textContent).toContain('carlos@test.com');
  });

  it('diz que a foto é a da conta Google quando não há foto própria', () => {
    http.get.mockReturnValue(of({ ...mockUsuario, fotoPerfil: 'https://g/a.png', fotoPropria: false }));
    const fixture = TestBed.createComponent(ProfileComponent);
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Foto da sua conta Google');
  });

  it('navega para /dashboard se o carregamento do perfil falhar', () => {
    http.get.mockReturnValue(throwError(() => new Error('403')));

    const fixture = TestBed.createComponent(ProfileComponent);
    fixture.detectChanges();

    expect(router.navigate).toHaveBeenCalledWith(['/dashboard']);
  });

  // ---------------------------------------------------------------------------
  // Edição de nome — iniciar / cancelar
  // ---------------------------------------------------------------------------

  it('inicia edição de nome ao chamar iniciarEdicaoNome()', () => {
    const fixture = TestBed.createComponent(ProfileComponent);
    fixture.detectChanges();

    fixture.componentInstance.iniciarEdicaoNome();
    fixture.detectChanges();

    expect(fixture.componentInstance.editandoNome()).toBe(true);
    expect(fixture.componentInstance.nomeEditavel).toBe('Carlos Demétrio');
  });

  it('cancela edição de nome ao chamar cancelarEdicaoNome()', () => {
    const fixture = TestBed.createComponent(ProfileComponent);
    fixture.detectChanges();

    fixture.componentInstance.iniciarEdicaoNome();
    fixture.componentInstance.cancelarEdicaoNome();
    fixture.detectChanges();

    expect(fixture.componentInstance.editandoNome()).toBe(false);
    expect(fixture.componentInstance.nomeEditavel).toBe('');
  });

  // ---------------------------------------------------------------------------
  // Salvar nome — caminho feliz
  // ---------------------------------------------------------------------------

  it('chama PUT /usuarios/me com o novo nome ao salvar', () => {
    const usuarioAtualizado = { ...mockUsuario, nome: 'Carlos Novo' };
    http.put.mockReturnValue(of(usuarioAtualizado));

    const fixture = TestBed.createComponent(ProfileComponent);
    fixture.detectChanges();

    fixture.componentInstance.iniciarEdicaoNome();
    fixture.componentInstance.nomeEditavel = 'Carlos Novo';
    fixture.componentInstance.salvarNome();
    fixture.detectChanges();

    expect(http.put).toHaveBeenCalledWith(
      expect.stringContaining('/usuarios/me'),
      { nome: 'Carlos Novo' },
      expect.objectContaining({ withCredentials: true })
    );
  });

  it('atualiza o nome exibido após salvar com sucesso', () => {
    const usuarioAtualizado = { ...mockUsuario, nome: 'Carlos Novo' };
    http.put.mockReturnValue(of(usuarioAtualizado));

    const fixture = TestBed.createComponent(ProfileComponent);
    fixture.detectChanges();

    fixture.componentInstance.iniciarEdicaoNome();
    fixture.componentInstance.nomeEditavel = 'Carlos Novo';
    fixture.componentInstance.salvarNome();
    fixture.detectChanges();

    expect(fixture.componentInstance.usuario()?.nome).toBe('Carlos Novo');
    expect(fixture.componentInstance.editandoNome()).toBe(false);
  });

  it('exibe toast de sucesso após salvar nome', () => {
    http.put.mockReturnValue(of({ ...mockUsuario, nome: 'Carlos Novo' }));

    const fixture = TestBed.createComponent(ProfileComponent);
    fixture.detectChanges();

    fixture.componentInstance.iniciarEdicaoNome();
    fixture.componentInstance.nomeEditavel = 'Carlos Novo';
    fixture.componentInstance.salvarNome();

    expect(toastService.success).toHaveBeenCalledWith('Nome atualizado com sucesso.');
  });

  // ---------------------------------------------------------------------------
  // Salvar nome — validação client-side
  // ---------------------------------------------------------------------------

  it('não chama PUT se o nome tiver menos de 2 caracteres', () => {
    const fixture = TestBed.createComponent(ProfileComponent);
    fixture.detectChanges();

    fixture.componentInstance.iniciarEdicaoNome();
    fixture.componentInstance.nomeEditavel = 'A';
    fixture.componentInstance.salvarNome();

    expect(http.put).not.toHaveBeenCalled();
  });

  it('não chama PUT se o nome estiver em branco (só espaços)', () => {
    const fixture = TestBed.createComponent(ProfileComponent);
    fixture.detectChanges();

    fixture.componentInstance.iniciarEdicaoNome();
    fixture.componentInstance.nomeEditavel = '   ';
    fixture.componentInstance.salvarNome();

    expect(http.put).not.toHaveBeenCalled();
  });

  // ---------------------------------------------------------------------------
  // Salvar nome — erro HTTP (sem toast duplicado — interceptor cuida disso)
  // ---------------------------------------------------------------------------

  it('desativa salvandoNome ao receber erro HTTP', () => {
    http.put.mockReturnValue(throwError(() => ({ status: 500 })));

    const fixture = TestBed.createComponent(ProfileComponent);
    fixture.detectChanges();

    fixture.componentInstance.iniciarEdicaoNome();
    fixture.componentInstance.nomeEditavel = 'Carlos Novo';
    fixture.componentInstance.salvarNome();
    fixture.detectChanges();

    expect(fixture.componentInstance.salvandoNome()).toBe(false);
  });

  it('não chama toastService.error no handler de erro (interceptor cuida dos toasts de erro)', () => {
    http.put.mockReturnValue(throwError(() => ({ status: 500 })));

    const fixture = TestBed.createComponent(ProfileComponent);
    fixture.detectChanges();

    fixture.componentInstance.iniciarEdicaoNome();
    fixture.componentInstance.nomeEditavel = 'Carlos Novo';
    fixture.componentInstance.salvarNome();

    expect(toastService.error).not.toHaveBeenCalled();
  });

  // ---------------------------------------------------------------------------
  // Logout
  // ---------------------------------------------------------------------------

  it('chama authService.logout() e navega para /login', () => {
    const fixture = TestBed.createComponent(ProfileComponent);
    fixture.detectChanges();

    fixture.componentInstance.logout();

    expect(authService.logout).toHaveBeenCalled();
    expect(router.navigate).toHaveBeenCalledWith(['/login']);
  });

  // ---------------------------------------------------------------------------
  // Helpers
  // ---------------------------------------------------------------------------

  it('getRoleLabel() retorna "Mestre" para role MESTRE', () => {
    const fixture = TestBed.createComponent(ProfileComponent);
    fixture.detectChanges();

    expect(fixture.componentInstance.getRoleLabel()).toBe('Mestre');
  });

  it('formatDate() formata data no padrão pt-BR', () => {
    const fixture = TestBed.createComponent(ProfileComponent);
    fixture.detectChanges();

    const resultado = fixture.componentInstance.formatDate('2024-01-15T10:00:00');
    expect(resultado).toContain('2024');
    expect(resultado).toContain('15');
  });

  it('formatDate() retorna string vazia para entrada undefined', () => {
    const fixture = TestBed.createComponent(ProfileComponent);
    fixture.detectChanges();

    expect(fixture.componentInstance.formatDate(undefined)).toBe('');
  });

  // ---------------------------------------------------------------------------
  // Celular (desenho TELAS-2 4.4)
  // ---------------------------------------------------------------------------

  function montar() {
    const fixture = TestBed.createComponent(ProfileComponent);
    fixture.detectChanges();
    return fixture;
  }

  it('usa os rótulos "E-mail", "Tipo de conta" e "Situação"', () => {
    const texto = (montar().nativeElement as HTMLElement).textContent;

    expect(texto).toContain('E-mail');
    expect(texto).toContain('Tipo de conta');
    expect(texto).toContain('Situação');
  });

  it('o jogador não vê "Situação" nem "Última atualização"; o perfil termina em "Membro desde"', () => {
    authService['isMestre'].mockReturnValue(false);
    http.get.mockReturnValue(of({ ...mockUsuario, dataUltimaAtualizacao: '2024-02-01T10:00:00' }));
    const texto = (montar().nativeElement as HTMLElement).textContent;

    expect(texto).toContain('Membro desde');
    expect(texto).not.toContain('Situação');
    expect(texto).not.toContain('Última atualização');
  });

  it('o Mestre continua vendo "Última atualização"', () => {
    http.get.mockReturnValue(of({ ...mockUsuario, dataUltimaAtualizacao: '2024-02-01T10:00:00' }));
    expect((montar().nativeElement as HTMLElement).textContent).toContain('Última atualização');
  });

  it('deixa o e-mail longo quebrar em vez de estourar a tela', () => {
    const email = 'nome.sobrenome.muito.comprido1@provedor-de-email.exemplo.com';
    expect(email.length).toBeGreaterThanOrEqual(60);
    http.get.mockReturnValue(of({ ...mockUsuario, email }));
    const element = montar().nativeElement as HTMLElement;

    const quebraveis = Array.from(element.querySelectorAll('.quebra')).map(e => e.textContent?.trim());
    expect(quebraveis).toContain(email);
  });

  it('na edição, o campo tem autocomplete de nome e os botões têm texto', async () => {
    const fixture = montar();
    fixture.componentInstance.iniciarEdicaoNome();
    fixture.detectChanges();
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;

    expect(element.querySelector('#perfil-nome')?.getAttribute('autocomplete')).toBe('name');
    const textos = Array.from(element.querySelectorAll('button')).map(b => b.textContent?.trim());
    expect(textos).toContain('Salvar');
    expect(textos).toContain('Cancelar');
  });

  it('mantém o texto digitado quando salvar falha', () => {
    http.put.mockReturnValue(throwError(() => ({ status: 500 })));
    const fixture = montar();

    fixture.componentInstance.iniciarEdicaoNome();
    fixture.componentInstance.nomeEditavel = 'Carlos Novo';
    fixture.componentInstance.salvarNome();

    expect(fixture.componentInstance.editandoNome()).toBe(true);
    expect(fixture.componentInstance.nomeEditavel).toBe('Carlos Novo');
  });

  // ---------------------------------------------------------------------------
  // Foto (FE-101)
  // ---------------------------------------------------------------------------

  describe('foto', () => {
    const propria = '/api/v1/usuarios/1/foto/arquivo?v=2';
    const arquivo = new File(['x'], 'eu.jpg', { type: 'image/jpeg' });

    function tela(dados: object = {}) {
      http.get.mockReturnValue(of({ ...mockUsuario, ...dados }));
      const fixture = montar();
      const el = fixture.nativeElement as HTMLElement;
      const botao = (rotulo: string) =>
        [...el.querySelectorAll('button')].find((b) => b.textContent!.trim() === rotulo);
      const atualizar = async () => {
        await new Promise((r) => setTimeout(r));
        fixture.detectChanges();
      };
      const foto = () => fixture.debugElement.query(By.directive(TrocarFotoComponent)).componentInstance;
      const escolher = async (f = arquivo) => {
        foto().aoEscolher({ files: [f] });
        await atualizar();
      };
      const src = () => el.querySelector('app-foto-usuario img')?.getAttribute('src');
      return { fixture, el, botao, atualizar, escolher, src };
    }

    it('sem foto própria só oferece "Trocar foto"', () => {
      const t = tela({ fotoPropria: false });
      expect(t.botao('Trocar foto')).toBeDefined();
      expect(t.botao('Usar a do Google')).toBeUndefined();
    });

    it('escolher mostra a prévia e não envia nada até "Salvar foto"', async () => {
      const t = tela({ fotoPropria: false });

      await t.escolher();

      expect(preparar).toHaveBeenCalledWith(arquivo);
      expect(t.src()).toBe('blob:previa');
      expect(t.botao('Salvar foto')).toBeDefined();
      expect(http.post).not.toHaveBeenCalled();
    });

    it('"Cancelar" volta à foto de antes', async () => {
      const t = tela({ fotoPerfil: 'https://g/a.png', fotoPropria: false });
      await t.escolher();

      t.botao('Cancelar')!.click();
      await t.atualizar();

      expect(t.src()).toBe('https://g/a.png');
      expect(t.botao('Salvar foto')).toBeUndefined();
      expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:previa');
    });

    it('salvar envia arquivo e miniatura, e o cabeçalho muda na hora', async () => {
      http.post.mockReturnValue(of({ url: propria, urlMiniatura: propria + '&tamanho=miniatura' }));
      const t = tela({ fotoPropria: false });
      await t.escolher();

      t.botao('Salvar foto')!.click();
      await t.atualizar();

      const [url, corpo] = http.post.mock.calls[0];
      expect(url).toBe('/api/v1/usuarios/me/foto');
      expect((corpo as FormData).has('arquivo')).toBe(true);
      expect((corpo as FormData).has('miniatura')).toBe(true);
      expect(authService.setCurrentUser).toHaveBeenCalledWith(expect.objectContaining({ id: 1, imagemUrl: propria }));
      expect(t.src()).toBe(propria);
      expect(t.botao('Usar a do Google')).toBeDefined();
    });

    it('falha no envio mostra o motivo e mantém a prévia', async () => {
      http.post.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 0 })));
      const t = tela();
      await t.escolher();

      t.botao('Salvar foto')!.click();
      await t.atualizar();

      expect(t.el.textContent).toContain('Sem conexão com o servidor.');
      expect(t.src()).toBe('blob:previa');
      expect(t.botao('Salvar foto')).toBeDefined();
    });

    it('arquivo acima de 40 MB é recusado sem preparar', async () => {
      const t = tela();
      const grande = new File(['x'], 'g.jpg', { type: 'image/jpeg' });
      Object.defineProperty(grande, 'size', { value: 41 * 1024 * 1024 });

      await t.escolher(grande);

      expect(preparar).not.toHaveBeenCalled();
      expect(t.el.textContent).toContain('A imagem passa de 40 MB');
    });

    it('foto que não abre é recusada: nada de prévia nem de envio', async () => {
      preparar.mockRejectedValue(new Error('não abre'));
      const t = tela({ fotoPerfil: 'https://g/a.png' });

      await t.escolher();

      expect(t.el.textContent).toContain('Não foi possível abrir essa imagem');
      expect(t.botao('Salvar foto')).toBeUndefined();
      expect(t.src()).toBe('https://g/a.png');
      expect(http.post).not.toHaveBeenCalled();
    });

    it('"Usar a do Google" confirma, apaga e relê quem sou', async () => {
      http.delete.mockReturnValue(of(undefined));
      authService.getUserInfo.mockReturnValue(of({ ...mockUsuario, imagemUrl: 'https://g/a.png' }));
      const t = tela({ fotoPerfil: propria, fotoPropria: true });
      const confirmar = vi
        .spyOn(t.fixture.debugElement.query(By.directive(TrocarFotoComponent)).injector.get(ConfirmationService), 'confirm')
        .mockImplementation(function (this: ConfirmationService, c) {
          c.accept!();
          return this;
        });

      t.botao('Usar a do Google')!.click();
      await t.atualizar();

      expect(confirmar).toHaveBeenCalled();
      expect(http.delete).toHaveBeenCalledWith('/api/v1/usuarios/me/foto', expect.anything());
      expect(authService.getUserInfo).toHaveBeenCalled();
      expect(t.src()).toBe('https://g/a.png');
      expect(t.botao('Usar a do Google')).toBeUndefined();
    });
  });
});
