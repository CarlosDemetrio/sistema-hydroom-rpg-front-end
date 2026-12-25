import { TestBed } from '@angular/core/testing';
import { Component, EventEmitter, Output } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { By } from '@angular/platform-browser';
import { Drawer } from '@openng/optimus-ui/drawer';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MainLayoutComponent } from './main-layout.component';
import { HeaderComponent } from './header.component';
import { SidebarComponent } from './sidebar.component';
import { CurrentGameService } from '@core/services/current-game.service';

@Component({ selector: 'app-header', template: '' })
class CabecalhoStub {
  // Decorator: o Vitest compila em JIT e não reconhece output().
  @Output() menuToggle = new EventEmitter<void>();
}
@Component({ selector: 'app-sidebar', template: 'menu' })
class MenuStub {}
@Component({ template: '' })
class TelaStub {
  static nascidas = 0;
  segura = false;
  constructor() { TelaStub.nascidas++; }
  seguraTela(): boolean { return this.segura; }
}

describe('MainLayoutComponent', () => {
  beforeEach(() => {
    TestBed.overrideComponent(MainLayoutComponent, {
      remove: { imports: [HeaderComponent, SidebarComponent] },
      add: { imports: [CabecalhoStub, MenuStub] },
    });
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideRouter([{
        path: '', component: MainLayoutComponent,
        children: [
          { path: 'a', component: TelaStub },
          { path: 'b', component: TelaStub },
          { path: 'presa', component: TelaStub },
        ],
      }])],
    });
  });

  async function abrirMenu(inicio = '/a') {
    const harness = await RouterTestingHarness.create(inicio);
    const layout = harness.fixture.debugElement;
    layout.query(By.directive(CabecalhoStub)).componentInstance.menuToggle.emit();
    harness.detectChanges();
    const gaveta = () => layout.query(By.directive(Drawer)).componentInstance as Drawer;
    expect(gaveta().visible).toBe(true);
    return { harness, layout, gaveta };
  }

  it('tem o menu fixo no computador, para todos os papéis', async () => {
    const harness = await RouterTestingHarness.create('/a');

    const lateral = harness.fixture.debugElement.query(By.css('aside'));
    expect(lateral.query(By.directive(MenuStub))).toBeTruthy();
    expect(lateral.nativeElement.classList.contains('hidden')).toBe(true);
    expect(lateral.nativeElement.classList.contains('lg:block')).toBe(true);
  });

  it.each(['/b', '/a'])('no celular, o menu fecha ao tocar em um item (indo de /a para %s)', async (url) => {
    const { harness, gaveta } = await abrirMenu();

    await TestBed.inject(Router).navigateByUrl(url);
    harness.detectChanges();

    expect(gaveta().visible).toBe(false);
  });

  it('saída recusada pela tela ("Continuar aqui") também fecha o menu', async () => {
    TestBed.inject(Router).config[0].children![2].canDeactivate = [() => false];
    const { harness, gaveta } = await abrirMenu('/presa');

    await TestBed.inject(Router).navigateByUrl('/b');
    harness.detectChanges();

    expect(gaveta().visible).toBe(false);
  });

  it.each([[false, 1], [true, 0]])(
    '(FE-67) jogo do topo mudou e a tela segura um texto = %s: recriada %i vez', async (segura, recriadas) => {
      localStorage.clear();
      const harness = await RouterTestingHarness.create('/a');
      const tela = harness.fixture.debugElement.query(By.directive(TelaStub)).componentInstance as TelaStub;
      tela.segura = segura;
      const antes = TelaStub.nascidas;

      TestBed.inject(CurrentGameService).selectGame(99);
      // o mesmo endereço, como o evento que o fechamento de um diálogo gera
      await TestBed.inject(Router).navigateByUrl('/a');
      harness.detectChanges();

      expect(TelaStub.nascidas - antes).toBe(recriadas);
    });

  describe('girar o tablet', () => {
    afterEach(() => vi.unstubAllGlobals());

    it('passando ao menu fixo com a gaveta aberta, ela fecha de verdade', async () => {
      const consulta = Object.assign(new EventTarget(), { matches: false });
      const matchMedia = vi.fn(() => consulta);
      vi.stubGlobal('matchMedia', matchMedia);
      const { harness, gaveta } = await abrirMenu();
      expect(matchMedia).toHaveBeenCalledWith('(min-width: 992px)');

      consulta.dispatchEvent(Object.assign(new Event('change'), { matches: true }));
      harness.detectChanges();

      expect(gaveta().visible).toBe(false);
    });
  });
});
