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
import { RegrasJogoService } from '@core/services/regras/regras-jogo.service';
import { regrasMudaramInterceptor } from '@core/services/regras/regras-mudaram.interceptor';
import { TempoRealService } from '@core/services/tempo-real/tempo-real.service';
import { AuthService } from '@services/auth.service';
import { ToastService } from '@services/toast.service';
import { ConfigSimplesBase } from './config-simples.base';

type P = { id: number; jogoId: number; nome: string; descricao: string | null; ordemExibicao: number };
// O servidor de mentira: guarda o estado, responde o pacote com selo e as rotas
let banco: P[]; let versao: number; let selo: boolean; let negar: boolean;
let puts: string[]; let perder: boolean; let segurar: ((url: string, metodo: string) => boolean) | null;
let presos: (() => void)[];

const servidor: HttpInterceptorFn = (req) => {
  let r: Observable<HttpResponse<unknown>>;
  const copia = () => structuredClone(banco);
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
    versao = 1; selo = true; negar = false; puts = []; perder = false; segurar = null; presos = []; aviso = vi.fn();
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

});
