/** O "voltar" do celular nas telas de tags, com o roteador e o histórico de verdade. */
import { BrowserPlatformLocation, LocationStrategy, PlatformLocation } from '@angular/common';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, RouterOutlet, withRouterConfig } from '@angular/router';
import { AutoComplete } from 'primeng/autocomplete';
import { MultiSelect } from 'primeng/multiselect';
import { beforeAll, describe, expect, it } from 'vitest';
import { OPCOES_DO_ROTEADOR } from '../../roteador.config';
import { EstrategiaDeRota } from '../voltar-fecha/estrategia-de-rota';
import { CampoTagsComponent } from './campo-tags.component';
import { FiltroTagsComponent } from './filtro-tags.component';
import { registrarTags } from './tags.testing';

registrarTags();

@Component({ template: 'inicio' })
class Inicio {}

/** Sem VOLTAR_FECHA aqui: vale só o que cada componente de tags importa */
@Component({ imports: [CampoTagsComponent, FiltroTagsComponent], template: '<app-campo-tags /><app-filtro-tags [opcoes]="tags" />' })
class Tela {
  tags = ['Porto', 'Cais'];
}

@Component({ imports: [RouterOutlet], template: '<router-outlet />' })
class Raiz {}

beforeAll(() => {
  Element.prototype.scrollIntoView ??= () => undefined;
  window.matchMedia ??= (() => ({ matches: false, addEventListener() {}, removeEventListener() {} })) as never;
});

async function montar() {
  window.history.replaceState(null, '', '/');
  TestBed.configureTestingModule({
    providers: [
      provideRouter(
        [{ path: 'inicio', component: Inicio }, { path: 'tela', component: Tela }],
        withRouterConfig(OPCOES_DO_ROTEADOR),
      ),
      { provide: PlatformLocation, useClass: BrowserPlatformLocation },
      { provide: LocationStrategy, useClass: EstrategiaDeRota },
    ],
  });
  const raiz = TestBed.createComponent(Raiz);
  const router = TestBed.inject(Router);
  router.initialNavigation();
  const assentar = async () => {
    for (let i = 0; i < 3; i++) {
      await new Promise((r) => setTimeout(r, 60));
      raiz.detectChanges();
    }
  };
  await router.navigateByUrl('/inicio');
  await router.navigateByUrl('/tela');
  await assentar();
  const de = <T>(tipo: new (...args: never[]) => T) =>
    raiz.debugElement.query((e) => e.componentInstance instanceof tipo).componentInstance as T;
  const voltar = async () => {
    window.history.back();
    await assentar();
  };
  return { raiz, router, assentar, voltar, de };
}

describe('Voltar do celular nas tags', () => {
  it('lista do filtro aberta pelo toque: o voltar fecha só ela, e o seguinte sai da tela', async () => {
    const { router, voltar, assentar, de } = await montar();
    const lista = de<MultiSelect>(MultiSelect);
    const gatilho = document.querySelector<HTMLElement>('p-multiselect')!;
    gatilho.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    gatilho.click();
    await assentar();
    expect(lista.overlayVisible).toBe(true);

    await voltar();
    expect(lista.overlayVisible).toBeFalsy();
    expect(router.url).toBe('/tela');
    await voltar();
    expect(router.url).toBe('/inicio');
  });

  it('sugestões do campo de tags, se abrirem, fecham no voltar sem sair da tela', async () => {
    const { router, voltar, assentar, de } = await montar();
    const campo = de<AutoComplete>(AutoComplete);
    campo.show();
    campo.cd.markForCheck();
    await assentar();
    expect(campo.overlayVisible).toBe(true);

    await voltar();
    expect(campo.overlayVisible).toBeFalsy();
    expect(router.url).toBe('/tela');
  });
});
