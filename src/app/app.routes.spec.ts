import { TestBed } from '@angular/core/testing';
import { Component } from '@angular/core';
import { HttpErrorResponse, HttpInterceptorFn, HttpResponse, provideHttpClient, withInterceptors } from '@angular/common/http';
import { Route, Router, RouterOutlet, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { MessageService } from 'primeng/api';
import { delay, of, switchMap, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { CONFIG_ROUTES, routes } from './app.routes';
import { parteGuard } from './guards/parte.guard';
import { UserInfo } from '@services/auth.service';

@Component({ template: 'tela' })
class TelaComponent {}

@Component({ imports: [RouterOutlet], template: '<router-outlet />' })
class LayoutComponent {}

/** As rotas e os guards são os de verdade; só as telas viram componentes vazios. */
function semTelas(lista: Route[]): Route[] {
  return lista.map(rota => {
    const nova: Route = { ...rota };
    if (rota.loadComponent || rota.component) {
      delete nova.loadComponent;
      nova.component = rota.children ? LayoutComponent : TelaComponent;
    }
    if (rota.children) nova.children = semTelas(rota.children);
    return nova;
  });
}

const jogo = (jogoId: number, role: 'MESTRE' | 'JOGADOR', statusParticipacao = 'APROVADO') =>
  ({ jogoId, jogoNome: `Jogo ${jogoId}`, roles: [role], statusParticipacao });

const mestre: UserInfo = { nome: 'M', email: 'm@t', role: 'MESTRE', tipoUsuario: 'USUARIO', jogos: [jogo(1, 'MESTRE')] };
const mestreSemJogo: UserInfo = { ...mestre, jogos: [] };
const mestreJogandoEmOutro: UserInfo = { ...mestre, jogos: [jogo(2, 'JOGADOR')] };
const jogador: UserInfo = { nome: 'J', email: 'j@t', role: 'JOGADOR', tipoUsuario: 'USUARIO', jogos: [jogo(1, 'JOGADOR')] };
const jogadorSemJogo: UserInfo = { ...jogador, jogos: [jogo(1, 'JOGADOR', 'PENDENTE')] };
const admin: UserInfo = { nome: 'A', email: 'a@t', role: 'JOGADOR', tipoUsuario: 'ADMIN', jogos: [] };

describe('rotas — abrir direto pelo endereço (F5 ou link)', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  afterEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  async function abrir(usuario: UserInfo | null, url: string): Promise<string> {
    // Responde depois, como na rede: só assim aparece o guard que decide antes da hora.
    const back: HttpInterceptorFn = (req) => of(null).pipe(delay(1), switchMap(() => {
      if (req.url.endsWith('/usuarios/me')) {
        return usuario
          ? of(new HttpResponse({ body: usuario }))
          : throwError(() => new HttpErrorResponse({ status: 401 }));
      }
      const jogos = (usuario?.jogos ?? []).map(j => ({
        id: j.jogoId, nome: j.jogoNome, descricao: null, totalParticipantes: 1, ativo: true, meuRole: j.roles[0],
      }));
      return of(new HttpResponse({ body: jogos }));
    }));
    TestBed.configureTestingModule({
      providers: [provideRouter(semTelas(routes)), provideHttpClient(withInterceptors([back])), MessageService],
    });
    await RouterTestingHarness.create(url);
    return TestBed.inject(Router).url;
  }

  it.each([
    // QA-01: o authGuard precisa terminar antes do roleGuard e do adminGuard
    ['Mestre na configuração', mestre, '/mestre/config/classes', '/mestre/config/classes'],
    // No computador a própria tela inicial segue para Regras (config-inicio.component.spec)
    ['Mestre na raiz da configuração', mestre, '/mestre/config', '/mestre/config'],
    ['Admin nos usuários', admin, '/admin/usuarios', '/admin/usuarios'],
    ['Admin na raiz do admin', admin, '/admin', '/admin/usuarios'],
    ['Mestre no admin', mestre, '/admin/usuarios', '/unauthorized'],
    ['Jogador na configuração', jogador, '/mestre/config/classes', '/unauthorized'],
    ['sem sessão na configuração', null, '/mestre/config/classes', '/login'],
    ['sem sessão no admin', null, '/admin/usuarios', '/login'],
    // FX-01: telas liberadas sem jogo atual
    ['Mestre sem jogo em Meus jogos', mestreSemJogo, '/mestre/jogos', '/mestre/jogos'],
    ['Mestre sem jogo em /mestre', mestreSemJogo, '/mestre', '/mestre/jogos'],
    ['Mestre sem jogo em Criar jogo', mestreSemJogo, '/mestre/jogos/novo', '/mestre/jogos/novo'],
    ['Mestre jogando em outro jogo, em Meus jogos', mestreJogandoEmOutro, '/mestre/jogos', '/mestre/jogos'],
    ['Mestre jogando em outro jogo, em Criar jogo', mestreJogandoEmOutro, '/mestre/jogos/novo', '/mestre/jogos/novo'],
    ['Jogador em Meus jogos do Mestre', jogador, '/mestre/jogos', '/unauthorized'],
    ['Jogador sem jogo na busca de jogos', jogadorSemJogo, '/jogador/jogos', '/jogador/jogos'],
    ['Mestre na busca de jogos', mestre, '/jogador/jogos', '/jogador/jogos'],
    ['Mestre no detalhe do jogo', mestre, '/mestre/jogos/1', '/mestre/jogos/1'],
    // J08, J13 e J14: telas de ficha exigem jogo
    ['Jogador nas fichas', jogador, '/jogador/fichas', '/jogador/fichas'],
    ['Jogador na edição da ficha', jogador, '/jogador/fichas/9/edit', '/jogador/fichas/9/edit'],
    ['Mestre na edição da ficha', mestre, '/mestre/fichas/9/edit', '/mestre/fichas/9/edit'],
    ['Jogador sem jogo nas fichas', jogadorSemJogo, '/jogador/fichas', '/jogador/jogos'],
    ['Jogador sem jogo na criação', jogadorSemJogo, '/jogador/fichas/criar', '/jogador/jogos'],
    ['Jogador sem jogo no detalhe', jogadorSemJogo, '/jogador/fichas/9', '/jogador/jogos'],
    ['Jogador sem jogo na edição', jogadorSemJogo, '/jogador/fichas/9/edit', '/jogador/jogos'],
    ['Mestre sem jogo na edição da ficha', mestreSemJogo, '/mestre/fichas/9/edit', '/mestre/jogos'],
    // FE-86: páginas públicas
    ['sem sessão na privacidade', null, '/privacidade', '/privacidade'],
    ['sem sessão nos termos', null, '/termos', '/termos'],
    // FE-105: qualquer conta liberada abre; é a tela que diz se há jogo para conectar
    ['Mestre na autorização da IA', mestre, '/ia/autorizar?client_id=c&state=s', '/ia/autorizar?client_id=c&state=s'],
    ['Jogador na autorização da IA', jogador, '/ia/autorizar?client_id=c&state=s', '/ia/autorizar?client_id=c&state=s'],
    ['sem sessão na autorização da IA', null, '/ia/autorizar?client_id=c&state=s', '/login'],
    ['sem sessão na raiz', null, '/', '/login'],
    ['com sessão na raiz', jogador, '/', '/dashboard'],
    // FE-110: link de ficha no papel errado vai para a área certa, sem laço
    ['Mestre com o link de ficha do jogador', mestre, '/jogador/fichas/9', '/mestre/fichas/9'],
    ['Jogador com o link de ficha do mestre', jogador, '/mestre/fichas/9', '/jogador/fichas/9'],
    // J76
    ['endereço antigo de nova ficha', jogador, '/jogador/fichas/nova', '/jogador/fichas/criar'],
  ] as [string, UserInfo | null, string, string][])('%s', async (_caso, usuario, url, esperado) => {
    expect(await abrir(usuario, url)).toBe(esperado);
  });

  it('o código da tela Regras é buscado antes do ResolveEnd, quando as configurações pedem o pacote', async () => {
    const regras = CONFIG_ROUTES.find((r) => r.path === 'regras')!;
    const codigo = regras.resolve!['codigo'] as () => Promise<boolean>;
    expect(await codigo()).toBe(true);
  });

  it('não existe mais rota própria para criar NPC', () => {
    expect(JSON.stringify(routes)).not.toContain('criar-npc');
  });
});

describe('(FE-194) rotas de Conflitos', () => {
  it('a lista e o resultado são filhas do Mestre e saem com a parte desligada', () => {
    const mestre = routes.flatMap((r) => r.children ?? []).find((r) => r.path === 'mestre');
    const filhas = (mestre?.children ?? []).filter((r) => r.path?.startsWith('conflitos'));
    expect(filhas.map((r) => r.path)).toEqual(['conflitos', 'conflitos/:id']);
    for (const rota of filhas) {
      expect(rota.data?.['parte']).toBe('CONFLITO');
      expect(rota.canActivate).toContain(parteGuard);
    }
  });
});
