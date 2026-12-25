import { ApplicationConfig, LOCALE_ID, inject, provideAppInitializer } from '@angular/core';
import { LocationStrategy, registerLocaleData } from '@angular/common';
import localePt from '@angular/common/locales/pt';
import { provideRouter, withNavigationErrorHandler, withRouterConfig } from '@angular/router';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { providePrimeNG } from 'primeng/config';
import { Translation } from 'primeng/api';
import { TEMA_PADRAO } from './theme/temas';
import { escuroGuardado, TEMA_ABERTURA, TemaDeAbertura } from './services/theme.service';

import { routes } from './app.routes';
import { clienteIdInterceptor } from '@core/services/tempo-real/cliente-id.interceptor';
import { OPCOES_DO_ROTEADOR } from './roteador.config';
import { EstrategiaDeRota } from '@shared/voltar-fecha/estrategia-de-rota';
import { authInterceptor } from './interceptors/auth.interceptor';
import { acordarInterceptor } from './interceptors/acordar.interceptor';
import { InstalarService } from '@core/services/instalar.service';
import { VersaoNovaService } from '@core/services/versao-nova.service';
import { ServidorService } from '@core/services/servidor.service';
import { loadingInterceptor } from './interceptors/loading.interceptor';
import { errorInterceptor } from './interceptors/error.interceptor';
import { reordenacaoInterceptor } from './shared/components/base-config/reordenacao.interceptor';
import { regrasMudaramInterceptor } from '@core/services/regras/regras-mudaram.interceptor';
import { MessageService } from 'primeng/api';

// Sem estes dados, qualquer pipe que peça pt-BR lança erro e derruba a tela.
registerLocaleData(localePt, 'pt-BR');

/** Textos padrão do PrimeNG. `aria` substitui o bloco inteiro, por isso vem completo. */
const TRADUCAO_PRIMENG: Translation = {
  startsWith: 'Começa com',
  contains: 'Contém',
  notContains: 'Não contém',
  endsWith: 'Termina com',
  equals: 'Igual a',
  notEquals: 'Diferente de',
  noFilter: 'Sem filtro',
  lt: 'Menor que',
  lte: 'Menor ou igual a',
  gt: 'Maior que',
  gte: 'Maior ou igual a',
  is: 'É',
  isNot: 'Não é',
  before: 'Antes de',
  after: 'Depois de',
  dateIs: 'Data igual a',
  dateIsNot: 'Data diferente de',
  dateBefore: 'Data antes de',
  dateAfter: 'Data depois de',
  clear: 'Limpar',
  apply: 'Aplicar',
  matchAll: 'Atender a todos',
  matchAny: 'Atender a qualquer um',
  addRule: 'Adicionar regra',
  removeRule: 'Remover regra',
  accept: 'Sim',
  reject: 'Não',
  choose: 'Escolher',
  completed: 'Concluído',
  upload: 'Enviar',
  cancel: 'Cancelar',
  pending: 'Pendente',
  dayNames: ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'],
  dayNamesShort: ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'],
  dayNamesMin: ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'],
  monthNames: ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'],
  monthNamesShort: ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'],
  chooseYear: 'Escolher ano',
  chooseMonth: 'Escolher mês',
  chooseDate: 'Escolher data',
  prevDecade: 'Década anterior',
  nextDecade: 'Próxima década',
  prevYear: 'Ano anterior',
  nextYear: 'Próximo ano',
  prevMonth: 'Mês anterior',
  nextMonth: 'Próximo mês',
  prevHour: 'Hora anterior',
  nextHour: 'Próxima hora',
  prevMinute: 'Minuto anterior',
  nextMinute: 'Próximo minuto',
  prevSecond: 'Segundo anterior',
  nextSecond: 'Próximo segundo',
  dateFormat: 'dd/mm/yy',
  today: 'Hoje',
  weekHeader: 'Sem',
  weak: 'Fraca',
  medium: 'Média',
  strong: 'Forte',
  passwordPrompt: 'Digite uma senha',
  emptyMessage: 'Nenhum item disponível',
  searchMessage: 'Há resultados disponíveis',
  selectionMessage: '{0} itens selecionados',
  emptySelectionMessage: 'Nenhum item selecionado',
  emptySearchMessage: 'Nenhum resultado encontrado',
  emptyFilterMessage: 'Nenhum resultado encontrado',
  fileChosenMessage: 'Arquivos',
  noFileChosenMessage: 'Nenhum arquivo escolhido',
  aria: {
    trueLabel: 'Verdadeiro',
    falseLabel: 'Falso',
    nullLabel: 'Não selecionado',
    star: '1 estrela',
    stars: '{star} estrelas',
    selectAll: 'Todos os itens selecionados',
    unselectAll: 'Nenhum item selecionado',
    close: 'Fechar',
    previous: 'Anterior',
    next: 'Próximo',
    navigation: 'Navegação',
    scrollTop: 'Voltar ao topo',
    moveTop: 'Mover para o início',
    moveUp: 'Mover para cima',
    moveDown: 'Mover para baixo',
    moveBottom: 'Mover para o fim',
    moveToTarget: 'Mover para o destino',
    moveToSource: 'Mover para a origem',
    moveAllToTarget: 'Mover todos para o destino',
    moveAllToSource: 'Mover todos para a origem',
    pageLabel: 'Página {page}',
    firstPageLabel: 'Primeira página',
    lastPageLabel: 'Última página',
    nextPageLabel: 'Próxima página',
    prevPageLabel: 'Página anterior',
    rowsPerPageLabel: 'Linhas por página',
    previousPageLabel: 'Página anterior',
    jumpToPageDropdownLabel: 'Escolher a página',
    jumpToPageInputLabel: 'Digitar a página',
    selectRow: 'Linha selecionada',
    unselectRow: 'Linha não selecionada',
    expandRow: 'Linha expandida',
    collapseRow: 'Linha recolhida',
    showFilterMenu: 'Mostrar filtros',
    hideFilterMenu: 'Esconder filtros',
    filterOperator: 'Operador do filtro',
    filterConstraint: 'Condição do filtro',
    editRow: 'Editar linha',
    saveEdit: 'Salvar edição',
    cancelEdit: 'Cancelar edição',
    listView: 'Ver em lista',
    gridView: 'Ver em grade',
    slide: 'Slide',
    slideNumber: '{slideNumber}',
    zoomImage: 'Ampliar imagem',
    zoomIn: 'Aproximar',
    zoomOut: 'Afastar',
    rotateRight: 'Girar para a direita',
    rotateLeft: 'Girar para a esquerda',
    listLabel: 'Lista de opções',
    selectColor: 'Escolher uma cor',
    removeLabel: 'Remover',
    browseFiles: 'Procurar arquivos',
    maximizeLabel: 'Maximizar',
    minimizeLabel: 'Minimizar'
  }
};

// Claro ou escuro já certo antes de o Angular subir; o ThemeService segue daí.
if (typeof document !== 'undefined') {
  document.documentElement.classList.toggle('app-dark', escuroGuardado());
}

/** `tema` é o que o main.ts baixou: o PrimeNG já nasce com ele, sem piscar o padrão. */
export const configurarApp = (tema: TemaDeAbertura = TEMA_PADRAO): ApplicationConfig => ({
  providers: [
    { provide: LOCALE_ID, useValue: 'pt-BR' },
    provideRouter(
      routes,
      withRouterConfig(OPCOES_DO_ROTEADOR),
      // Versão nova publicada com o site aberto: o pedaço antigo não vem e a tela não abre
      withNavigationErrorHandler((falha) => void inject(VersaoNovaService).aoFalhar(falha)),
    ),
    // Navegar com diálogo aberto não deixa a entrada dele sobrando no histórico
    { provide: LocationStrategy, useClass: EstrategiaDeRota },
    provideAppInitializer(() => inject(VersaoNovaService).iniciar()),
    provideHttpClient(
      withInterceptors([
        loadingInterceptor,  // Loading automático
        errorInterceptor,    // Error handling automático
        acordarInterceptor,  // Repete enquanto o servidor não responde (depois do erro: só avisa o final)
        authInterceptor,     // Auth (já existente)
        reordenacaoInterceptor, // Só observa: ordem recusada pelo servidor
        regrasMudaramInterceptor, // Gravou configuração: o guardado precisa ser conferido
        clienteIdInterceptor // Identifica a aba nos eventos de tempo real
      ])
    ),
    // Lê o servidor já na abertura, sem segurar a tela pela resposta
    provideAppInitializer(() => inject(ServidorService).iniciar()),
    // O navegador oferece a instalação logo na abertura, uma vez só
    provideAppInitializer(() => inject(InstalarService).iniciar()),
    providePrimeNG({
      theme: {
        preset: tema.preset,
        options: {
          // Selector usado para ativar dark mode — deve coincidir com o que o ThemeService usa
          darkModeSelector: '.app-dark',
          cssLayer: false
        }
      },
      translation: TRADUCAO_PRIMENG,
      ripple: true,
      inputStyle: 'outlined',
      // Sem isto a lista abre dentro do cartão e sai cortada pela borda dele
      overlayAppendTo: 'body'
    }),
    { provide: TEMA_ABERTURA, useValue: tema.id },
    MessageService
  ]
});

export const appConfig = configurarApp();
