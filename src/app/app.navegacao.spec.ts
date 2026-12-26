import { TestBed } from '@angular/core/testing';
import { Location } from '@angular/common';
import { Component, OnInit, inject } from '@angular/core';
import { HttpErrorResponse, HttpInterceptorFn, HttpResponse, provideHttpClient, withInterceptors } from '@angular/common/http';
import { ActivatedRoute, Route, Router, RouterOutlet, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { MessageService } from 'primeng/api';
import { delay, finalize, of, switchMap, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { routes } from './app.routes';
import { errorInterceptor } from './interceptors/error.interceptor';
import { MainLayoutComponent } from '@shared/layout/main-layout.component';
import { HeaderComponent } from '@shared/layout/header.component';
import { SidebarComponent } from '@shared/layout/sidebar.component';
import { DashboardComponent } from './pages/dashboard/dashboard.component';
import { GuiaService } from '@shared/ajuda/guia.service';
import { AuthService, UserInfo } from '@services/auth.service';
import { ContextService } from '@core/services/context.service';
import { CurrentGameService } from '@core/services/current-game.service';

/** Uma linha por tela criada, com o :id e o jogo atual que ela viu ao nascer. */
const nasceu: string[] = [];

@Component({ template: 'tela' })
class TelaComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly jogo = inject(CurrentGameService);
  ngOnInit() {
    nasceu.push(`id=${this.route.snapshot.paramMap.get('id')} jogo=${this.jogo.currentGameId()}`);
  }
}

@Component({ imports: [RouterOutlet], template: '<router-outlet />' })
class LayoutComponent {}

@Component({ selector: 'app-header', template: '' })
class CabecalhoStub {}

@Component({ selector: 'app-sidebar', template: '' })
class MenuStub {}

/** Como a tela de login de verdade: quem ainda consta como conectado vai para a home. */
@Component({ template: 'login' })
class LoginStub implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  ngOnInit() {
    if (this.auth.isAuthenticated()) this.router.navigate(['/dashboard']);
  }
}

/** Rotas, guards e layout principal são os de verdade; só as telas viram componentes vazios. */
function semTelas(lista: Route[]): Route[] {
  return lista.map(rota => {
    const nova: Route = { ...rota };
    if (rota.path === 'login') {
      nova.component = LoginStub;
    } else if (rota.component === DashboardComponent) {
      return nova; // a home decide para onde ir: é a de verdade
    } else if (rota.component !== MainLayoutComponent && (rota.loadComponent || rota.component)) {
      delete nova.loadComponent;
      nova.component = rota.children ? LayoutComponent : TelaComponent;
    }
    if (rota.children) nova.children = semTelas(rota.children);
    return nova;
  });
}

const participacao = (jogoId: number, role: 'MESTRE' | 'JOGADOR', statusParticipacao = 'APROVADO') =>
  ({ jogoId, jogoNome: `Jogo ${jogoId}`, roles: [role], statusParticipacao });

const mestreNoCadastro = (...jogos: ReturnType<typeof participacao>[]): UserInfo =>
  ({ id: 1, nome: 'M', email: 'm@t', role: 'MESTRE', tipoUsuario: 'USUARIO', status: 'ATIVO', jogos });

describe('navegação dentro do app', () => {
  /** O que o back responde; `null` é sessão expirada. */
  let sessao: UserInfo | null;
  /** A lista de jogos falha por rede. */
  let listaFora: boolean;
  /** O /usuarios/me falha no servidor. */
  let meFora: boolean;
  let harness: RouterTestingHarness;
  /** Pedidos ao back ainda sem resposta. */
  let pendentes: number;

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    nasceu.length = 0;
    listaFora = false;
    meFora = false;
    pendentes = 0;
  });

  afterEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  /** Folga de máquina lenta: é o limite, não a espera. */
  const LIMITE = { timeout: 5000, interval: 10 };

  /** Tenta até a condição valer. */
  async function ate(conferir: () => void) {
    await vi.waitFor(() => {
      harness.detectChanges();
      conferir();
    }, LIMITE);
  }

  /**
   * Espera o app parar: sem navegação e sem pedido em aberto por algumas voltas seguidas,
   * porque um efeito pode começar outra logo depois. É o que permite provar que algo não houve.
   */
  async function assentar() {
    const router = TestBed.inject(Router);
    let voltasParado = 0;
    await ate(() => {
      voltasParado = pendentes === 0 && !router.currentNavigation() ? voltasParado + 1 : 0;
      expect(voltasParado).toBeGreaterThanOrEqual(5);
    });
  }

  /** Espera chegar ao endereço e o que vem junto terminar. */
  async function chegar(endereco: string) {
    const router = TestBed.inject(Router);
    await ate(() => expect(router.url).toBe(endereco));
    await assentar();
  }

  async function abrir(url: string) {
    // Responde depois, como na rede: só assim aparece o guard que decide antes da hora.
    const back: HttpInterceptorFn = (req) => (pendentes++, of(null).pipe(delay(1), switchMap(() => {
      if (listaFora && req.url.endsWith('/jogos')) return throwError(() => new HttpErrorResponse({ status: 0 }));
      if (meFora && req.url.endsWith('/usuarios/me')) return throwError(() => new HttpErrorResponse({ status: 503 }));
      if (!sessao) return throwError(() => new HttpErrorResponse({ status: 401 }));
      if (req.url.endsWith('/usuarios/me')) return of(new HttpResponse({ body: { ...sessao } }));
      return of(new HttpResponse({
        body: (sessao.jogos ?? []).map(j => ({
          id: j.jogoId, nome: j.jogoNome, descricao: null, totalParticipantes: 1, ativo: true, meuRole: j.roles[0],
        })),
      }));
    }), finalize(() => pendentes--)));
    TestBed.overrideComponent(MainLayoutComponent, {
      remove: { imports: [HeaderComponent, SidebarComponent] },
      add: { imports: [CabecalhoStub, MenuStub] },
    });
    TestBed.configureTestingModule({
      providers: [
        provideRouter(semTelas(routes)),
        provideHttpClient(withInterceptors([errorInterceptor, back])),
        MessageService,
      ],
    });
    harness = await RouterTestingHarness.create(url);
    return {
      router: TestBed.inject(Router),
      contexto: TestBed.inject(ContextService),
      jogoAtual: TestBed.inject(CurrentGameService),
    };
  }

  it('Mestre no jogo 1 e jogador no 2 (atual): "Gerenciar" abre o jogo 1 e o torna o atual', async () => {
    sessao = mestreNoCadastro(participacao(1, 'MESTRE'), participacao(2, 'JOGADOR'));
    localStorage.setItem('currentGameId', '2');
    const { router, jogoAtual, contexto } = await abrir('/jogador/jogos');

    await router.navigate(['/mestre/jogos', 1]);

    expect(router.url).toBe('/mestre/jogos/1');
    expect(jogoAtual.currentGameId()).toBe(1);
    expect(contexto.activeRole()).toBe('MESTRE');
  });

  it('jogador no jogo do endereço não o gerencia, e o jogo atual não muda', async () => {
    sessao = mestreNoCadastro(participacao(1, 'MESTRE'), participacao(2, 'JOGADOR'));
    localStorage.setItem('currentGameId', '1');
    const { router, jogoAtual } = await abrir('/mestre/dashboard');

    await router.navigate(['/mestre/jogos', 2]);

    expect(router.url).toBe('/unauthorized');
    expect(jogoAtual.currentGameId()).toBe(1);
  });

  it('recém-aprovado como jogador em outro jogo: "Entrar" abre as fichas', async () => {
    sessao = mestreNoCadastro(participacao(1, 'MESTRE'), participacao(2, 'JOGADOR', 'PENDENTE'));
    localStorage.setItem('currentGameId', '1');
    const { router, jogoAtual } = await abrir('/jogador/jogos');
    sessao = mestreNoCadastro(participacao(1, 'MESTRE'), participacao(2, 'JOGADOR'));

    jogoAtual.selectGame(2);
    await router.navigate(['/jogador/fichas']);

    expect(router.url).toBe('/jogador/fichas');
  });

  it('no Painel, trocar de jogo recria a tela com o jogo novo', async () => {
    sessao = mestreNoCadastro(participacao(1, 'MESTRE'), participacao(3, 'MESTRE'));
    localStorage.setItem('currentGameId', '1');
    const { contexto } = await abrir('/mestre/dashboard');

    contexto.switchContext('3-MESTRE');
    await ate(() => expect(nasceu.length).toBeGreaterThanOrEqual(2));
    await assentar();

    expect(nasceu).toEqual(['id=null jogo=1', 'id=null jogo=3']);
  });

  it('ir para outra tela com outro jogo cria a tela uma vez só', async () => {
    sessao = mestreNoCadastro(participacao(1, 'MESTRE'), participacao(3, 'MESTRE'));
    localStorage.setItem('currentGameId', '1');
    const { contexto } = await abrir('/mestre/npcs');

    contexto.switchContext('3-MESTRE');
    await ate(() => expect(nasceu.length).toBeGreaterThanOrEqual(2));
    await assentar();

    expect(nasceu).toEqual(['id=null jogo=1', 'id=null jogo=3']);
  });

  it('do jogo 1 para o 3 no mesmo endereço, a tela passa a ser a do 3', async () => {
    sessao = mestreNoCadastro(participacao(1, 'MESTRE'), participacao(3, 'MESTRE'));
    localStorage.setItem('currentGameId', '3');
    const { router } = await abrir('/mestre/jogos/1');

    await router.navigateByUrl('/mestre/jogos/3');
    await chegar('/mestre/jogos/3');

    expect(router.url).toBe('/mestre/jogos/3');
    expect(nasceu).toEqual(['id=1 jogo=1', 'id=3 jogo=3']);
  });

  it('administrador que não participa dos jogos também troca de tela ao trocar o :id', async () => {
    sessao = { ...mestreNoCadastro(), tipoUsuario: 'ADMIN' };
    const { router } = await abrir('/mestre/jogos/1');

    await router.navigateByUrl('/mestre/jogos/3');
    await ate(() => expect(nasceu.length).toBeGreaterThanOrEqual(2));
    await assentar();

    expect(nasceu).toEqual(['id=1 jogo=null', 'id=3 jogo=null']);
  });

  it('sessão expira ao abrir uma tela: guarda o destino e o jogo atual', async () => {
    sessao = mestreNoCadastro(participacao(1, 'MESTRE'), participacao(3, 'MESTRE'));
    localStorage.setItem('currentGameId', '3');
    const { router } = await abrir('/mestre/dashboard');

    sessao = null;
    await router.navigateByUrl('/mestre/config/classes');
    await chegar('/login');

    expect(router.url).toBe('/login');
    expect(JSON.parse(sessionStorage.getItem('REDIRECT_URL')!)).toEqual({ destino: '/mestre/config/classes', usuario: 1 });
    expect(TestBed.inject(AuthService).isAuthenticated()).toBe(false);
    expect(localStorage.getItem('currentGameId')).toBe('3');
  });

  it('sessão expira dentro do layout principal: guarda a tela pedida, não a anterior', async () => {
    sessao = mestreNoCadastro(participacao(1, 'MESTRE'));
    const { router } = await abrir('/mestre/dashboard');

    sessao = null;
    await router.navigateByUrl('/mestre/npcs');
    await chegar('/login');

    expect(router.url).toBe('/login');
    expect(JSON.parse(sessionStorage.getItem('REDIRECT_URL')!)).toEqual({ destino: '/mestre/npcs', usuario: 1 });
  });

  it('jogo guardado não existe mais e sobra um em que é jogador: não abre o Painel do Mestre', async () => {
    sessao = mestreNoCadastro(participacao(2, 'JOGADOR'));
    localStorage.setItem('currentGameId', '99');
    const { router, contexto } = await abrir('/mestre/dashboard');
    await chegar('/unauthorized');

    expect(contexto.activeRole()).toBe('JOGADOR');
    expect(router.url).toBe('/unauthorized');
  });

  it('jogo guardado não existe mais e sobra um em que é jogador: abre as fichas dele', async () => {
    sessao = mestreNoCadastro(participacao(2, 'JOGADOR'));
    localStorage.setItem('currentGameId', '99');
    const { router } = await abrir('/jogador/fichas');

    expect(router.url).toBe('/jogador/fichas');
  });

  it('a lista de jogos falha com um jogo já carregado: a pessoa segue para a tela pedida', async () => {
    sessao = mestreNoCadastro(participacao(1, 'MESTRE'));
    const { router } = await abrir('/mestre/dashboard');

    listaFora = true;
    await router.navigateByUrl('/mestre/npcs');

    expect(router.url).toBe('/mestre/npcs');
  });

  it('a lista de jogos falha: o papel continua sendo conferido', async () => {
    sessao = { ...mestreNoCadastro(participacao(1, 'JOGADOR')), role: 'JOGADOR' };
    const { router } = await abrir('/jogador/fichas');

    listaFora = true;
    await router.navigateByUrl('/mestre/npcs');

    expect(router.url).toBe('/unauthorized');
  });

  it.each([
    ['jogador para Mestre', '2', '/jogador/fichas', '1-MESTRE', '/mestre/dashboard'],
    ['Mestre para jogador', '1', '/mestre/npcs', '2-JOGADOR', '/jogador/fichas'],
  ])('trocou de %s e tocou em voltar: fica no início do papel atual', async (_c, jogo, tela, troca, inicio) => {
    sessao = mestreNoCadastro(participacao(1, 'MESTRE'), participacao(2, 'JOGADOR'));
    localStorage.setItem('currentGameId', jogo);
    const { router, contexto } = await abrir(tela);
    router.initialNavigation(); // liga o roteador ao botão de voltar
    contexto.switchContext(troca);
    await chegar(inicio);
    expect(router.url).toBe(inicio);

    TestBed.inject(Location).back();
    await chegar(inicio);

    expect(router.url).toBe(inicio);
  });

  // O back sempre devolve a pessoa à raiz depois do login.
  describe('destino guardado antes do login', () => {
    const guardado = () => sessionStorage.getItem('REDIRECT_URL');
    const guardar = (destino: string, usuario?: number) =>
      sessionStorage.setItem('REDIRECT_URL', JSON.stringify({ destino, usuario }));
    beforeEach(() => localStorage.setItem('guia-visto-1-mestre', '1'));

    it.each(['/mestre/npcs', '/mestre/config/racas', '/mestre/jogos/1?aba=fichas', '/ia/propostas/12'])('entrar pela raiz abre %s, uma vez só', async (destino) => {
      guardar(destino);
      sessao = mestreNoCadastro(participacao(1, 'MESTRE'));
      const { router } = await abrir('/');
      await chegar(destino);
      expect(router.url).toBe(destino);
      expect(guardado()).toBeNull();

      await router.navigateByUrl('/');
      await chegar('/mestre/dashboard');
      expect(router.url).toBe('/mestre/dashboard');
    });

    it('o link da IA aberto sem sessão volta à proposta depois do login, mesmo sem jogo atual', async () => {
      sessao = null;
      const { router } = await abrir('/ia/propostas/12');
      await chegar('/login');

      sessao = mestreNoCadastro(participacao(1, 'MESTRE'), participacao(2, 'MESTRE'));
      await router.navigateByUrl('/');
      await chegar('/ia/propostas/12');
      expect(guardado()).toBeNull();
      expect(TestBed.inject(CurrentGameService).currentGameId()).toBeNull();
    });

    it('o destino passa pelos guards', async () => {
      guardar('/mestre/npcs');
      sessao = { ...mestreNoCadastro(participacao(1, 'JOGADOR')), role: 'JOGADOR' };
      const { router } = await abrir('/');
      await chegar('/unauthorized');

      expect(router.url).toBe('/unauthorized');
      expect(guardado()).toBeNull();
    });

    it.each(['https://outro.site/x', '//outro.site/x', '/\\outro.site', 'javascript:alert(1)', '/', '/dashboard', '/login'])(
      'destino %s é descartado: vai ao painel', async (destino) => {
        guardar(destino);
        sessao = mestreNoCadastro(participacao(1, 'MESTRE'));
        const { router } = await abrir('/');
        await chegar('/mestre/dashboard');

        expect(router.url).toBe('/mestre/dashboard');
        expect(guardado()).toBeNull();
      });

    it('quem abre outra tela fica nela, e o destino antigo não aparece depois', async () => {
      guardar('/mestre/config/racas');
      sessao = mestreNoCadastro(participacao(1, 'MESTRE'));
      const { router } = await abrir('/mestre/npcs');
      await chegar('/mestre/npcs');

      expect(router.url).toBe('/mestre/npcs');
      expect(guardado()).toBeNull();
    });

    it('sem sessão na raiz, o destino continua guardado para depois do login', async () => {
      guardar('/mestre/config/racas');
      sessao = null;
      const { router } = await abrir('/');
      await chegar('/login');

      expect(router.url).toBe('/login');
      expect(JSON.parse(guardado()!).destino).toBe('/mestre/config/racas');
    });
  });

  describe('destino guardado e quem entra depois', () => {
    const guardado = () => sessionStorage.getItem('REDIRECT_URL');
    const outraPessoa = (): UserInfo => ({ ...mestreNoCadastro(participacao(1, 'MESTRE')), id: 2 });
    beforeEach(() => {
      localStorage.setItem('guia-visto-1-mestre', '1');
      localStorage.setItem('guia-visto-2-mestre', '1');
    });

    /** A sessão da pessoa 1 expira em /mestre/config/racas. */
    async function expirar() {
      sessao = mestreNoCadastro(participacao(1, 'MESTRE'));
      const app = await abrir('/mestre/npcs');
      sessao = null;
      await app.router.navigateByUrl('/mestre/config/racas');
      await chegar('/login');
      expect(app.router.url).toBe('/login');
      return app;
    }

    it('a mesma pessoa volta para a tela em que estava', async () => {
      const { router } = await expirar();

      sessao = mestreNoCadastro(participacao(1, 'MESTRE'));
      await router.navigateByUrl('/');
      await chegar('/mestre/config/racas');

      expect(router.url).toBe('/mestre/config/racas');
    });

    it('outra pessoa na mesma aba vai ao painel dela, e o destino some', async () => {
      const { router } = await expirar();

      sessao = outraPessoa();
      await router.navigateByUrl('/');
      await chegar('/mestre/dashboard');

      expect(router.url).toBe('/mestre/dashboard');
      expect(guardado()).toBeNull();
    });

    it('voltar do navegador na tela de login não apaga de quem era o destino', async () => {
      const { router } = await expirar();
      await router.navigateByUrl('/mestre/npcs');
      await assentar();

      sessao = outraPessoa();
      await router.navigateByUrl('/');
      await chegar('/mestre/dashboard');

      expect(router.url).toBe('/mestre/dashboard');
    });

    it('conta banida gasta o destino: ele não fica para a próxima pessoa', async () => {
      const { router } = await expirar();

      sessao = { ...mestreNoCadastro(participacao(1, 'MESTRE')), status: 'BANIDO' };
      await router.navigateByUrl('/');
      await chegar('/unauthorized');

      expect(router.url).toBe('/unauthorized');
      expect(guardado()).toBeNull();
    });

    describe('o servidor falha na volta do login', () => {
      async function voltarComFalha() {
        const { router } = await expirar();
        meFora = true;
        await router.navigateByUrl('/');
        await assentar();
        const destino = router.routerState.snapshot.root.queryParamMap.get('destino');
        meFora = false;
        return { router, destino };
      }

      it('tentar de novo abre a tela em que a pessoa estava', async () => {
        const { router, destino } = await voltarComFalha();
        expect(destino).toBe('/mestre/config/racas');

        sessao = mestreNoCadastro(participacao(1, 'MESTRE'));
        await router.navigateByUrl(destino!);
        await chegar('/mestre/config/racas');

        expect(router.url).toBe('/mestre/config/racas');
        expect(guardado()).toBeNull();
      });

      it('outra pessoa que tenta de novo vai ao painel dela', async () => {
        const { router, destino } = await voltarComFalha();

        sessao = outraPessoa();
        await router.navigateByUrl(destino!);
        await chegar('/mestre/dashboard');

        expect(router.url).toBe('/mestre/dashboard');
        expect(guardado()).toBeNull();
      });
    });
  });

  describe('guia de primeiros passos', () => {
    const botao = (nome: string) =>
      Array.from(document.querySelectorAll('.p-dialog button')).find(b => b.getAttribute('aria-label') === nome) as HTMLButtonElement;

    it('primeira visita sem jogo escolhido: o guia sobrevive à escolha automática do jogo', async () => {
      sessao = mestreNoCadastro(participacao(1, 'MESTRE'));
      const { router } = await abrir('/dashboard');
      await ate(() => expect(botao('Fechar o guia')).toBeTruthy());
      await assentar();
      expect(botao('Fechar o guia')).toBeTruthy();
      expect(router.url).toBe('/dashboard');

      botao('Fechar o guia').click();
      await chegar('/mestre/dashboard');

      expect(router.url).toBe('/mestre/dashboard');
    });

    it('"Ir" abre o passo escolhido, e não o painel', async () => {
      sessao = mestreNoCadastro(participacao(1, 'MESTRE'));
      const { router } = await abrir('/dashboard');
      await ate(() => expect(botao('Ir: Convide os jogadores')).toBeTruthy());
      await assentar();

      botao('Ir: Convide os jogadores').click();
      await chegar('/mestre/jogos');

      expect(router.url).toBe('/mestre/jogos');
    });

    it('aberto antes de chegar à home, aparece nela', async () => {
      sessao = mestreNoCadastro(participacao(1, 'MESTRE'));
      const { router } = await abrir('/mestre/npcs');

      TestBed.inject(GuiaService).abrir('mestre');
      await router.navigate(['/dashboard']);
      await chegar('/dashboard');

      await ate(() => expect(botao('Fechar o guia')).toBeTruthy());

      expect(router.url).toBe('/dashboard');
      expect(botao('Fechar o guia')).toBeTruthy();
    });
  });
});
