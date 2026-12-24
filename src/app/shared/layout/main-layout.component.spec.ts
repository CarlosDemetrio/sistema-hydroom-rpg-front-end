import { TestBed } from '@angular/core/testing';
import { Component, EventEmitter, Output } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { By } from '@angular/platform-browser';
import { Drawer } from 'primeng/drawer';
import { beforeEach, describe, expect, it } from 'vitest';
import { MainLayoutComponent } from './main-layout.component';
import { HeaderComponent } from './header.component';
import { SidebarComponent } from './sidebar.component';

@Component({ selector: 'app-header', template: '' })
class CabecalhoStub {
  // Decorator: o Vitest compila em JIT e não reconhece output().
  @Output() menuToggle = new EventEmitter<void>();
}
@Component({ selector: 'app-sidebar', template: 'menu' })
class MenuStub {}
@Component({ template: '' })
class TelaStub {}

describe('MainLayoutComponent', () => {
  beforeEach(() => {
    TestBed.overrideComponent(MainLayoutComponent, {
      remove: { imports: [HeaderComponent, SidebarComponent] },
      add: { imports: [CabecalhoStub, MenuStub] },
    });
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideRouter([{
        path: '', component: MainLayoutComponent,
        children: [{ path: 'a', component: TelaStub }, { path: 'b', component: TelaStub }],
      }])],
    });
  });

  async function abrirMenu() {
    const harness = await RouterTestingHarness.create('/a');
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
});
