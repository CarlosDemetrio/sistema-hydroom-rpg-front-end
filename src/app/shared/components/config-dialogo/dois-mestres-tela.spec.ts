import { Directive, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormGroup } from '@angular/forms';
import { HttpErrorResponse, HttpInterceptorFn, HttpResponse, provideHttpClient, withInterceptors } from '@angular/common/http';
import { Router } from '@angular/router';
import { ConfirmationService } from 'primeng/api';
import { Observable, Subject, of, throwError } from 'rxjs';
import { map } from 'rxjs/operators';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { CurrentGameService } from '@core/services/current-game.service';
import { PresencaConfigService } from '@core/services/business/config';
import { mudouPorOutro } from '@core/services/business/config/edicao-atrasada';
import { RegrasJogoService } from '@core/services/regras/regras-jogo.service';
import { regrasMudaramInterceptor } from '@core/services/regras/regras-mudaram.interceptor';
import { TempoRealService } from '@core/services/tempo-real/tempo-real.service';
import { AuthService } from '@services/auth.service';
import { ToastService } from '@services/toast.service';
import { ConfigLoadState } from '@shared/components/base-config/config-load-state.service';
import { ConfigSimplesBase } from './config-simples.base';

type P = { id: number; jogoId: number; nome: string; descricao: string | null; ordemExibicao: number };
// O servidor de mentira: guarda o estado, responde o pacote com selo e as rotas
let banco: P[]; let versao: number; let selo: boolean; let negar: boolean;
let puts: string[]; let perder: boolean; let segurar: ((url: string, metodo: string) => boolean) | null;
let presos: (() => void)[]; let semRede: boolean; let pedidos: string[]; let mudo: boolean;

const servidor: HttpInterceptorFn = (req) => {
  let r: Observable<HttpResponse<unknown>>;
  pedidos.push(`${req.method} ${req.url.split('/').at(-1)}`);
  const copia = () => structuredClone(banco);
  if (semRede) return throwError(() => new HttpErrorResponse({ status: 0 }));
  if (mudo) return throwError(() => new Error('Timeout has occurred'));
  if (negar) r = throwError(() => new HttpErrorResponse({ status: 403 }));
  else if (req.method === 'PUT') {
    const id = Number(req.url.split('/').at(-1));
    puts.push(`${id}:${(req.body as P).nome}`);
    banco = banco.map((p) => (p.id === id ? { ...p, ...(req.body as P) } : p)); versao++;
    r = perder ? throwError(() => new HttpErrorResponse({ status: 0 })) : of(new HttpResponse({ body: copia().find((p) => p.id === id) }));
  } else if (req.url.endsWith('/pacote-regras')) {
    const corpo = { presencas: copia(), atributos: [], versao, papel: 'MESTRE' };
    r = of(new HttpResponse({ body: corpo }));
    if (selo) r = r.pipe(map((x) => x.clone({ headers: x.headers.set('X-Selo', `s${versao}`) })));
  } else r = of(new HttpResponse({ body: copia() }));
  if (!segurar?.(req.url, req.method)) return r;
  const sai = new Subject<HttpResponse<unknown>>();
  presos.push(() => r.subscribe(sai));
  return sai;
};
const outroMestre = (id: number, m: Partial<P>) => { banco = banco.map((p) => (p.id === id ? { ...p, ...m } : p)); versao++; };

@Directive()
class Tela extends ConfigSimplesBase<P, PresencaConfigService> {
  protected service = TestBed.inject(PresencaConfigService);
  protected buildForm(): FormGroup { return this.fb.group({ nome: [''], descricao: [''], ordemExibicao: [null] }); }
  protected getEntityName() { return 'Presença'; }
  protected getEntityNamePlural() { return 'Presenças'; }
}

describe('Dois Mestres na tela (FE-89)', () => {
  const deFora = new Subject<unknown>();
  let aviso: ReturnType<typeof vi.fn>;
  const nome = (t: Tela, id: number) => t.items().find((i) => i.id === id)?.nome;
  const item = (t: Tela, id: number) => t.items().find((i) => i.id === id)!;
  function abrirTela() {
    TestBed.inject(RegrasJogoService).carregar(7).subscribe();
    const t = TestBed.runInInjectionContext(() => new Tela());
    t.ngOnInit();
    return t;
  }
  beforeEach(() => {
    localStorage.clear();
    banco = [1, 2].map((id) => ({ id, jogoId: 7, nome: `P${id}`, descricao: null, ordemExibicao: id }));
    versao = 1; selo = true; negar = false; puts = []; semRede = false; mudo = false; pedidos = []; perder = false; segurar = null; presos = []; aviso = vi.fn();
    TestBed.configureTestingModule({ providers: [
      ConfirmationService,
      provideHttpClient(withInterceptors([regrasMudaramInterceptor, servidor])),
      { provide: AuthService, useValue: { currentUser: signal({ id: 3, jogos: [{ jogoId: 7, roles: ['MESTRE'] }] }) } },
      { provide: ToastService, useValue: { error: vi.fn(), warning: aviso, success: vi.fn(), info: vi.fn() } },
      { provide: Router, useValue: { url: '/x', navigate: vi.fn() } },
      { provide: TempoRealService, useValue: { versoesDasRegras: () => deFora } },
      { provide: CurrentGameService, useValue: { currentGameId: signal(7), hasCurrentGame: () => true, currentGame: () => null } },
    ] });
  });

  it('controle: conflito simples é barrado e o digitado fica', () => {
    const t = abrirTela();
    t.openDrawer(item(t, 2)); outroMestre(2, { nome: 'Do outro' });
    t.form.patchValue({ descricao: 'minha' }); t.save();
    expect(puts).toEqual([]); expect(aviso).toHaveBeenCalledTimes(1);
    expect(t.form.value.descricao).toBe('minha');
  });

  it('A1: resposta atrasada de P1 não pode tirar a proteção de P2', () => {
    const t = abrirTela();
    t.openDrawer(item(t, 1)); t.form.patchValue({ descricao: 'um' });
    segurar = (_u, m) => m === 'PUT';
    t.save(); segurar = null;
    t.closeDrawer(); t.openDrawer(item(t, 2));
    presos.splice(0).forEach((s) => s());
    outroMestre(2, { nome: 'Do outro' });
    t.form.patchValue({ descricao: 'minha' }); t.save();
    expect(puts).toEqual(['1:P1']);
    expect(banco[1].nome).toBe('Do outro');
  });

  it('A2: sem aviso em tempo real, fechar e abrir de novo mostra o novo e deixa salvar', () => {
    const t = abrirTela();
    t.openDrawer(item(t, 2)); outroMestre(2, { nome: 'Do outro' });
    t.form.patchValue({ descricao: 'minha' }); t.save();
    t.closeDrawer(); TestBed.tick();
    t.openDrawer(item(t, 2));
    expect.soft(t.form.value.nome).toBe('Do outro');
    t.form.patchValue({ descricao: 'minha' }); t.save();
    expect(puts).toEqual(['2:Do outro']);
  });

  it('A3: gravou mas a resposta se perdeu: salvar de novo não acusa outra pessoa', () => {
    const t = abrirTela();
    t.openDrawer(item(t, 2)); t.form.patchValue({ descricao: 'minha' });
    perder = true; t.save(); perder = false;
    expect(banco[1].descricao).toBe('minha');
    t.save();
    expect(aviso).not.toHaveBeenCalled();
  });

  it('A4: 403 com guardado: a lista sai da tela', () => {
    TestBed.inject(RegrasJogoService).carregar(7).subscribe();
    negar = true;
    const t = TestBed.runInInjectionContext(() => new Tela());
    t.ngOnInit();
    expect.soft(localStorage.getItem('regras:3:7')).toBeNull();
    expect(t.items()).toEqual([]);
  });

  it.each([false])('A5: releitura calada atrasada não passa por cima do que foi salvo (selo=%s)', (comSelo) => {
    selo = comSelo;
    const t = abrirTela();
    segurar = (_u, m) => m === 'GET';
    deFora.next({ tipo: 'regras', jogoId: 7, v: 9 }); TestBed.tick();
    segurar = null;
    // a resposta velha foi montada antes de salvar
    const velha = presos.splice(0);
    const antes = banco;
    t.openDrawer(item(t, 2)); t.form.patchValue({ nome: 'Salvo' }); t.save();
    expect(nome(t, 2)).toBe('Salvo');
    const depois = banco; banco = antes; velha.forEach((s) => s()); banco = depois;
    expect(nome(t, 2)).toBe('Salvo');
  });

  it('controle A2: com o aviso em tempo real, fechar e abrir mostra o novo e salva', () => {
    const t = abrirTela();
    t.openDrawer(item(t, 2)); outroMestre(2, { nome: 'Do outro' });
    deFora.next({ tipo: 'regras', jogoId: 7, v: versao }); TestBed.tick();
    t.form.patchValue({ descricao: 'minha' }); t.save();
    t.closeDrawer(); TestBed.tick();
    t.openDrawer(item(t, 2)); t.form.patchValue({ descricao: 'minha' }); t.save();
    expect(puts).toEqual(['2:Do outro']);
  });

  it('A2x: excluído por outro, sem aviso: some da lista ao fechar', () => {
    const t = abrirTela();
    t.openDrawer(item(t, 2)); banco = banco.slice(0, 1); versao++;
    t.save(); t.closeDrawer(); TestBed.tick();
    expect(aviso).toHaveBeenCalledTimes(1);
    expect(item(t, 2)).toBeUndefined();
  });

  it('A3x: resposta perdida, fechar e abrir de novo deixa salvar outra mudança', () => {
    const t = abrirTela();
    t.openDrawer(item(t, 2)); t.form.patchValue({ descricao: 'minha' });
    perder = true; t.save(); perder = false;
    t.closeDrawer(); TestBed.tick();
    t.openDrawer(item(t, 2)); t.form.patchValue({ nome: 'Outro nome' }); t.save();
    expect(puts.length).toBe(2);
  });

  it('A8: conferência que saiu antes da mudança do outro não serve para liberar o PUT', () => {
    const t = abrirTela();
    segurar = (_u, m) => m === 'GET';
    t.loadData();
    segurar = null;
    const velha = presos.splice(0); const antes = banco;
    t.openDrawer(item(t, 2)); outroMestre(2, { nome: 'Do outro' });
    t.form.patchValue({ descricao: 'minha' }); t.save();
    // a resposta foi montada antes da mudança do outro e chega agora
    const depois = banco; banco = antes; versao--; velha.forEach((s) => s());
    if (!puts.length) banco = depois;
    expect(puts).toEqual([]);
  });

  it('A6: renomear o atributo exigido não é mudar a aptidão', () => {
    const r = (atributoNome: string) => ({ requisitos: [{ id: 1, tipo: 'ATRIBUTO', atributoId: 3, atributoNome, valorMinimo: 5 }] });
    expect(mudouPorOutro(r('Força'), r('Vigor'), { requisitos: [] })).toBe(false);
  });
  it('A7: vazio e nulo são a mesma coisa', () => {
    expect(mudouPorOutro({ descricao: null }, { descricao: '' }, { descricao: 'x' })).toBe(false);
  });

  const direto = () => {
    TestBed.inject(RegrasJogoService).preparar(7).subscribe();
    const t = TestBed.runInInjectionContext(() => new Tela());
    t.ngOnInit();
    return t;
  };
  const jaVisitou = () => { TestBed.inject(RegrasJogoService).preparar(7).subscribe(); pedidos = []; };

  it('N5: tentou salvar sem rede; a próxima tela ainda abre com o guardado', () => {
    const t = abrirTela();
    t.openDrawer(item(t, 2)); t.form.patchValue({ descricao: 'x' });
    semRede = true; t.save(); t.closeDrawer(); TestBed.tick();
    const outra = TestBed.runInInjectionContext(() => new Tela());
    outra.ngOnInit();
    expect(outra.items().length).toBe(2);
  });

  it('N6: 403 na entrada direta avisa uma vez só', () => {
    jaVisitou(); negar = true; segurar = () => true;
    const erro = TestBed.inject(ToastService).error as ReturnType<typeof vi.fn>;
    const t = direto();
    segurar = null; presos.splice(0).forEach((s) => s());
    expect.soft(t.items()).toEqual([]);
    expect.soft(pedidos).toEqual(['GET pacote-regras', 'GET presencas']);
    // o aviso da rota vem do interceptor, que aqui não está: o do serviço seria o segundo
    expect(erro).not.toHaveBeenCalled();
  });

  it('N7: falha sem status (prazo, resposta ilegivel) mantem o guardado', () => {
    jaVisitou(); mudo = true;
    let erros = 0; const vistos: unknown[] = [];
    TestBed.inject(PresencaConfigService).loadItems().subscribe({ next: (l) => vistos.push(l), error: () => erros++ });
    expect(vistos.length).toBe(1);
    expect(erros).toBe(0);
  });

  it('N9: perdeu o acesso na releitura calada: erro de carga, e não lista vazia', () => {
    const t = abrirTela();
    negar = true;
    deFora.next({ tipo: 'regras', jogoId: 7, v: 9 }); TestBed.tick();
    expect.soft(t.items()).toEqual([]);
    expect(TestBed.inject(ConfigLoadState).erroItens()).toBe(true);
  });
});
