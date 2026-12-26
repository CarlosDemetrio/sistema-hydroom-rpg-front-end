import { Routes } from '@angular/router';
import { authGuard } from './guards/auth.guard';
import { adminGuard } from './guards/admin.guard';
import { roleGuard } from './guards/role.guard';
import { currentGameGuard } from './guards/current-game.guard';
import type { MuralPaginaComponent } from './features/mural/mural-pagina.component';
import { parteGuard } from './guards/parte.guard';
import { LoginComponent } from './pages/login/login.component';
import { DashboardComponent } from './pages/dashboard/dashboard.component';
import { ProfileComponent } from './pages/profile/profile.component';
import { NotFoundComponent } from './pages/not-found/not-found.component';
import { UnauthorizedComponent } from './pages/unauthorized/unauthorized.component';
import { IndisponivelComponent } from './pages/indisponivel/indisponivel.component';
import { OAuthCallbackComponent } from './pages/oauth-callback/oauth-callback.component';
import { MainLayoutComponent } from './shared/layout/main-layout.component';
import { AdminLayoutComponent } from './shared/layout/admin-layout.component';
import { sairDaCriacaoGuard } from './features/jogador/pages/ficha-form/sair-da-criacao.guard';
import type { FichaDetailComponent } from './features/jogador/pages/ficha-detail/ficha-detail.component';

import type { FichaRenascimentosAnterioresComponent } from './features/jogador/pages/ficha-renascimentos-anteriores/ficha-renascimentos-anteriores.component';
const sairDaFicha = (tela: FichaDetailComponent) => tela.podeSair();
const sairDoMural = (tela: MuralPaginaComponent) => tela.podeSair();

const telaRegras = () => import('./features/mestre/pages/config/configs/regras-config/regras-config.component').then(m => m.RegrasConfigComponent);

/** Rotas filhas do ConfigLayoutComponent — reutilizadas na entrada raiz independente */
export const CONFIG_ROUTES: Routes = [
  {
    path: '',
    pathMatch: 'full',
    loadComponent: () => import('./features/mestre/pages/config/config-inicio.component').then(m => m.ConfigInicioComponent)
  },
  {
    path: 'regras',
    // O código chega antes do ResolveEnd, quando o layout pede o pacote: a tela nasce com o pedido no ar
    resolve: { codigo: () => telaRegras().then(() => true) },
    loadComponent: telaRegras
  },
  {
    path: 'atributos',
    loadComponent: () => import('./features/mestre/pages/config/configs/atributos-config/atributos-config.component').then(m => m.AtributosConfigComponent)
  },
  {
    path: 'aptidoes',
    canActivate: [parteGuard],
    data: { parte: 'APTIDOES' },
    loadComponent: () => import('./features/mestre/pages/config/configs/aptidoes-config/aptidoes-config.component').then(m => m.AptidoesConfigComponent)
  },
  {
    path: 'niveis',
    loadComponent: () => import('./features/mestre/pages/config/configs/niveis-config/niveis-config.component').then(m => m.NiveisConfigComponent)
  },
  {
    path: 'companheiro-modelos',
    loadComponent: () => import('./features/mestre/pages/config/configs/companheiro-modelos-config/companheiro-modelos-config.component').then(m => m.CompanheiroModelosConfigComponent)
  },
  {
    path: 'npc-dificuldades',
    loadComponent: () => import('./features/mestre/pages/config/configs/npc-dificuldades-config/npc-dificuldades-config.component').then(m => m.NpcDificuldadesConfigComponent)
  },
  {
    path: 'pontos-vantagem',
    loadComponent: () => import('./features/mestre/pages/config/configs/pontos-vantagem-config/pontos-vantagem-config.component').then(m => m.PontosVantagemConfigComponent)
  },
  {
    path: 'categorias-vantagem',
    loadComponent: () => import('./features/mestre/pages/config/configs/categorias-vantagem-config/categorias-vantagem-config.component').then(m => m.CategoriaVantagemConfigComponent)
  },
  {
    path: 'tipos-aptidao',
    canActivate: [parteGuard],
    data: { parte: 'APTIDOES' },
    loadComponent: () => import('./features/mestre/pages/config/configs/tipos-aptidao-config/tipos-aptidao-config.component').then(m => m.TiposAptidaoConfigComponent)
  },
  {
    path: 'classes',
    loadComponent: () => import('./features/mestre/pages/config/configs/classes-config/classes-config.component').then(m => m.ClassesConfigComponent)
  },
  {
    path: 'vantagens',
    loadComponent: () => import('./features/mestre/pages/config/configs/vantagens-config/vantagens-config.component').then(m => m.VantagensConfigComponent)
  },
  {
    path: 'racas',
    loadComponent: () => import('./features/mestre/pages/config/configs/racas-config/racas-config.component').then(m => m.RacasConfigComponent)
  },
  {
    path: 'prospeccao',
    canActivate: [parteGuard],
    data: { parte: 'PROSPECCAO' },
    loadComponent: () => import('./features/mestre/pages/config/configs/prospeccao-config/prospeccao-config.component').then(m => m.ProspeccaoConfigComponent)
  },
  {
    path: 'presencas',
    loadComponent: () => import('./features/mestre/pages/config/configs/presencas-config/presencas-config.component').then(m => m.PresencasConfigComponent)
  },
  {
    path: 'generos',
    loadComponent: () => import('./features/mestre/pages/config/configs/generos-config/generos-config.component').then(m => m.GenerosConfigComponent)
  },
  {
    path: 'indoles',
    loadComponent: () => import('./features/mestre/pages/config/configs/indoles-config/indoles-config.component').then(m => m.IndolesConfigComponent)
  },
  {
    path: 'membros-corpo',
    canActivate: [parteGuard],
    data: { parte: 'DANO_MEMBRO' },
    loadComponent: () => import('./features/mestre/pages/config/configs/membros-corpo-config/membros-corpo-config.component').then(m => m.MembrosCorpoConfigComponent)
  },
  {
    path: 'bonus',
    loadComponent: () => import('./features/mestre/pages/config/configs/bonus-config/bonus-config.component').then(m => m.BonusConfigComponent)
  },
  {
    path: 'moedas',
    loadComponent: () => import('./features/mestre/pages/config/configs/moedas-config/moedas-config.component').then(m => m.MoedasConfigComponent)
  },
  {
    path: 'raridades-item',
    loadComponent: () => import('./features/mestre/pages/config/configs/raridades-item-config/raridades-item-config.component').then(m => m.RaridadesItemConfigComponent)
  },
  {
    path: 'tipos-item',
    loadComponent: () => import('./features/mestre/pages/config/configs/tipos-item-config/tipos-item-config.component').then(m => m.TiposItemConfigComponent)
  },
  {
    path: 'kits',
    loadComponent: () => import('./features/mestre/pages/config/configs/kits-config/kits-config.component').then(m => m.KitsConfigComponent)
  },
  {
    path: 'itens',
    loadComponent: () => import('./features/mestre/pages/config/configs/itens-config/itens-config.component').then(m => m.ItensConfigComponent)
  },
  {
    path: 'habilidades',
    canActivate: [parteGuard],
    data: { parte: 'HABILIDADES' },
    loadComponent: () => import('./features/mestre/pages/config/configs/habilidades-config/habilidades-config.component').then(m => m.HabilidadesConfigComponent)
  },
  {
    path: 'badalares',
    canActivate: [parteGuard],
    data: { parte: 'BADALARES' },
    loadComponent: () => import('./features/mestre/pages/config/configs/badalares-config/badalares-config.component').then(m => m.BadalaresConfigComponent)
  },
  {
    path: 'condicoes',
    canActivate: [parteGuard],
    data: { parte: 'CONDICOES' },
    loadComponent: () => import('./features/mestre/pages/config/configs/condicoes-config/condicoes-config.component').then(m => m.CondicoesConfigComponent)
  }
];

export const routes: Routes = [
  {
    path: 'login',
    component: LoginComponent
  },
  {
    path: 'oauth2/callback',
    component: OAuthCallbackComponent
  },
  // Sem guard e fora dos layouts: a conta pendente não tem menu nem chamada a fazer
  {
    path: 'aguardando',
    loadComponent: () => import('./pages/aguardando/aguardando.component').then(m => m.AguardandoComponent)
  },
  // Abrem sem login: são os endereços informados ao Google
  {
    path: 'privacidade',
    loadComponent: () => import('./pages/legal/privacidade.component').then(m => m.PrivacidadeComponent)
  },
  {
    path: 'termos',
    loadComponent: () => import('./pages/legal/termos.component').then(m => m.TermosComponent)
  },
  // Fora dos layouts: a folha impressa não tem menu nem topo para esconder
  {
    path: 'jogos/:jogoId/ficha-vazia',
    canActivate: [authGuard],
    loadComponent: () => import('./features/jogador/pages/ficha-imprimir/ficha-vazia.component').then(m => m.FichaVaziaComponent)
  },
  {
    path: 'fichas/vazia',
    canActivate: [authGuard],
    loadComponent: () => import('./features/jogador/pages/ficha-imprimir/ficha-vazia.component').then(m => m.FichaVaziaComponent)
  },
  {
    path: 'fichas/:id/imprimir',
    canActivate: [authGuard],
    loadComponent: () => import('./features/jogador/pages/ficha-imprimir/ficha-imprimir.component').then(m => m.FichaImprimirComponent)
  },
  // Fora dos layouts: a pessoa vem da IA dela e volta para lá
  {
    path: 'ia/autorizar',
    canActivate: [authGuard],
    loadComponent: () => import('./features/ia/autorizar-ia.component').then(m => m.AutorizarIaComponent)
  },
  {
    path: '',
    component: MainLayoutComponent,
    canActivate: [authGuard],
    children: [
      {
        path: '',
        redirectTo: 'dashboard',
        pathMatch: 'full'
      },
      {
        path: 'dashboard',
        component: DashboardComponent
      },
      {
        path: 'profile',
        component: ProfileComponent
      },
      {
        path: 'dados',
        canActivate: [parteGuard],
        data: { parte: 'ROLAR_DADOS' },
        loadComponent: () => import('./features/dados/dados.component').then(m => m.DadosComponent)
      },
      // Fora do currentGameGuard: a lista junta as IAs de todos os jogos da pessoa
      {
        path: 'ia/conectadas',
        loadComponent: () => import('./features/ia/ias-conectadas.component').then(m => m.IasConectadasComponent)
      },
      // É o link que a IA dá: a proposta pode ser de outro jogo, e quem confere o Mestre é o servidor
      {
        path: 'ia/propostas/:id',
        loadComponent: () => import('./features/ia/proposta-ia.component').then(m => m.PropostaIaComponent)
      },
      {
        path: 'ia/propostas',
        canActivate: [currentGameGuard],
        data: { roles: ['MESTRE'] },
        loadComponent: () => import('./features/ia/propostas-ia.component').then(m => m.PropostasIaComponent)
      },

      // Valem para o papel do cadastro, com qualquer jogo atual ou nenhum:
      // sem elas o Mestre não cria o primeiro jogo nem o Jogador encontra um.
      {
        path: 'mestre/jogos',
        pathMatch: 'full',
        canActivate: [roleGuard],
        data: { roleCadastro: 'MESTRE' },
        loadComponent: () => import('./features/mestre/pages/jogos-list/jogos-list.component').then(m => m.JogosListComponent)
      },
      {
        path: 'mestre/jogos/novo',
        canActivate: [roleGuard],
        data: { roleCadastro: 'MESTRE' },
        loadComponent: () => import('./features/mestre/pages/jogo-form/jogo-form.component').then(m => m.JogoFormComponent)
      },
      {
        path: 'jogador/jogos',
        loadComponent: () => import('./features/jogador/pages/jogos-disponiveis/jogos-disponiveis.component').then(m => m.JogosDisponiveisComponent)
      },

      // Mestre Routes
      {
        path: 'mestre',
        canActivate: [currentGameGuard],
        // Confere a cada navegação, também entre as telas do grupo.
        runGuardsAndResolvers: 'always',
        data: { roles: ['MESTRE'] },
        children: [
          {
            path: '',
            redirectTo: '/mestre/jogos',
            pathMatch: 'full'
          },

          {
            path: 'jogos/:id',
            data: { jogoDoEndereco: true },
            loadComponent: () => import('./features/mestre/pages/jogo-detail/jogo-detail.component').then(m => m.JogoDetailComponent)
          },
          {
            path: 'jogos/:id/edit',
            data: { jogoDoEndereco: true },
            loadComponent: () => import('./features/mestre/pages/jogo-form/jogo-form.component').then(m => m.JogoFormComponent)
          },
          {
            path: 'dashboard',
            loadComponent: () => import('./features/mestre/pages/dashboard/dashboard-mestre.component').then(m => m.DashboardMestreComponent)
          },
          {
            path: 'mural',
            data: { podeEscrever: true },
            canDeactivate: [sairDoMural],
            loadComponent: () => import('./features/mural/mural-pagina.component').then(m => m.MuralPaginaComponent)
          },
          {
            path: 'npcs',
            loadComponent: () => import('./features/mestre/pages/npcs/npcs.component').then(m => m.NpcsComponent)
          },
          {
            path: 'anotacoes',
            loadComponent: () => import('./features/mestre/pages/busca-anotacoes/busca-anotacoes.component').then(m => m.BuscaAnotacoesComponent)
          },
          {
            path: 'influencia',
            canActivate: [parteGuard],
            data: { parte: 'INFLUENCIA' },
            loadComponent: () => import('./features/mestre/pages/influencia/influencia.component').then(m => m.InfluenciaComponent)
          },
          {
            path: 'conflitos',
            canActivate: [parteGuard],
            data: { parte: 'CONFLITO' },
            loadComponent: () => import('./features/mestre/pages/conflitos/conflitos.component').then(m => m.ConflitosComponent)
          },
          {
            path: 'conflitos/:id',
            canActivate: [parteGuard],
            data: { parte: 'CONFLITO' },
            loadComponent: () => import('./features/mestre/pages/conflitos/conflito.component').then(m => m.ConflitoComponent)
          },
          {
            path: 'prospeccao-pendentes',
            canActivate: [parteGuard],
            data: { parte: 'PROSPECCAO' },
            loadComponent: () => import('./features/mestre/pages/prospeccao-pendentes/prospeccao-pendentes.component').then(m => m.ProspeccaoPendentesComponent)
          },
          {
            path: 'fichas/criar',
            canDeactivate: [sairDaCriacaoGuard],
            loadComponent: () => import('./features/jogador/pages/ficha-form/ficha-wizard.component').then(m => m.FichaWizardComponent)
          },
          {
            path: 'fichas/:id/renascimentos-anteriores',
            data: { jogoDaFicha: true },
            canDeactivate: [(tela: FichaRenascimentosAnterioresComponent) => tela.podeSair()],
            loadComponent: () => import('./features/jogador/pages/ficha-renascimentos-anteriores/ficha-renascimentos-anteriores.component').then(m => m.FichaRenascimentosAnterioresComponent)
          },
          {
            path: 'fichas/:id',
            data: { jogoDaFicha: true },
            loadComponent: () => import('./features/jogador/pages/ficha-detail/ficha-detail.component').then(m => m.FichaDetailComponent),
            canDeactivate: [sairDaFicha]
          },
          {
            path: 'fichas/:id/edit',
            canDeactivate: [sairDaCriacaoGuard],
            loadComponent: () => import('./features/jogador/pages/ficha-form/ficha-wizard.component').then(m => m.FichaWizardComponent)
          },

        ]
      },

      // Jogador Routes
      {
        path: 'jogador',
        canActivate: [currentGameGuard],
        // Confere a cada navegação, também entre as telas do grupo.
        runGuardsAndResolvers: 'always',
        data: { roles: ['JOGADOR'] },
        children: [
          {
            path: '',
            redirectTo: 'fichas',
            pathMatch: 'full'
          },
          {
            path: 'fichas',
            loadComponent: () => import('./features/jogador/pages/fichas-list/fichas-list.component').then(m => m.FichasListComponent)
          },
          {
            path: 'fichas/nova',
            redirectTo: 'fichas/criar'
          },
          {
            path: 'fichas/criar',
            canDeactivate: [sairDaCriacaoGuard],
            loadComponent: () => import('./features/jogador/pages/ficha-form/ficha-wizard.component').then(m => m.FichaWizardComponent)
          },
          {
            path: 'fichas/:id',
            data: { jogoDaFicha: true },
            loadComponent: () => import('./features/jogador/pages/ficha-detail/ficha-detail.component').then(m => m.FichaDetailComponent),
            canDeactivate: [sairDaFicha]
          },
          {
            path: 'fichas/:id/edit',
            canDeactivate: [sairDaCriacaoGuard],
            loadComponent: () => import('./features/jogador/pages/ficha-form/ficha-wizard.component').then(m => m.FichaWizardComponent)
          },
          {
            path: 'mural',
            loadComponent: () => import('./features/mural/mural-pagina.component').then(m => m.MuralPaginaComponent)
          },
          // A tela saiu: as habilidades estão na ficha. Há quem tenha o endereço salvo.
          { path: 'habilidades', redirectTo: '/jogador/fichas' }
        ]
      }
    ]
  },

  // Rota raiz independente para mestre/config — bypassa MainLayoutComponent
  // para que o ConfigLayoutComponent ocupe 100% da viewport sem layout global
  {
    path: 'mestre/config',
    // Guards do mesmo array rodam em paralelo: o authGuard fica um nível acima para o
    // usuário já estar carregado quando os outros decidirem (F5 e link direto).
    canActivate: [authGuard],
    children: [
      {
        path: '',
        loadComponent: () => import('./features/mestre/pages/config/config-layout.component').then(m => m.ConfigLayoutComponent),
        canActivate: [currentGameGuard],
        data: { roles: ['MESTRE'] },
        children: CONFIG_ROUTES
      }
    ]
  },

  // Admin Routes — fora do MainLayoutComponent para usar AdminLayoutComponent próprio
  {
    path: 'admin',
    canActivate: [authGuard],
    children: [
      {
        path: '',
        component: AdminLayoutComponent,
        canActivate: [adminGuard],
        children: [
          {
            path: '',
            redirectTo: 'usuarios',
            pathMatch: 'full'
          },
          {
            path: 'usuarios',
            loadComponent: () =>
              import('./features/admin/pages/usuarios/admin-usuarios.component').then(
                m => m.AdminUsuariosComponent,
              ),
          },
          {
            path: 'ia',
            loadComponent: () => import('./features/admin/pages/ia/admin-ia.component').then(m => m.AdminIaComponent),
          },
        ],
      },
    ],
  },

  {
    path: 'unauthorized',
    component: UnauthorizedComponent
  },
  {
    path: 'indisponivel',
    component: IndisponivelComponent
  },
  {
    path: '404',
    component: NotFoundComponent
  },
  {
    path: '**',
    redirectTo: '/404'
  }
];
