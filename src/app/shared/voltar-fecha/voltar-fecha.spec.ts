/**
 * O "voltar" do celular com o Router e o histórico de verdade (o do jsdom, sem simulação).
 */
import { BrowserPlatformLocation, LocationStrategy, PlatformLocation } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, RouterOutlet, withRouterConfig } from '@angular/router';
import { ConfirmationService } from 'primeng/api';
import { ConfirmDialog } from 'primeng/confirmdialog';
import { Dialog } from 'primeng/dialog';
import { Drawer } from 'primeng/drawer';

import { OPCOES_DO_ROTEADOR } from '../../roteador.config';
import { VOLTAR_FECHA } from './voltar-fecha';
import { EstrategiaDeRota } from './estrategia-de-rota';

@Component({ template: 'inicio' })
class Inicio {}

@Component({
  imports: [Dialog, Drawer, ConfirmDialog, VOLTAR_FECHA],
  providers: [ConfirmationService],
  template: `
    <p-dialog header="Um" [visible]="um()" (visibleChange)="um.set($event)">texto</p-dialog>
    <p-dialog header="Dois" [visible]="dois()" (visibleChange)="dois.set($event)">texto</p-dialog>
    <p-drawer [visible]="gaveta()" (visibleChange)="gaveta.set($event)">menu</p-drawer>
    <p-dialog [visible]="editor()" [closable]="false">
      <ng-template #header><button aria-label="Fechar" (click)="pedir()">x</button></ng-template>
      editor
    </p-dialog>
    <p-confirmDialog />
  `,
})
class Tela {
  um = signal(false);
  dois = signal(false);
  gaveta = signal(false);
  editor = signal(false);
  pedidos = 0;
  recusas = 0;

  private readonly confirmacao = inject(ConfirmationService);

  pedir(): void {
    this.pedidos++;
    this.confirmacao.confirm({ message: 'Descartar?', reject: () => this.recusas++ });
  }
}

@Component({ imports: [RouterOutlet], template: '<router-outlet />' })
class Raiz {}

const esperar = () => new Promise((r) => setTimeout(r, 60));

async function montar() {
  window.history.replaceState(null, '', '/');
  TestBed.configureTestingModule({
    providers: [
      provideRouter(
        [
          { path: 'inicio', component: Inicio },
          { path: 'tela', component: Tela },
          { path: 'outra', component: Inicio },
        ],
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
      await esperar();
      raiz.detectChanges();
    }
  };
  await router.navigateByUrl('/inicio');
  await router.navigateByUrl('/tela');
  await assentar();
  const tela = raiz.debugElement.query((e) => e.componentInstance instanceof Tela)
    .componentInstance as Tela;
  const voltar = async () => {
    window.history.back();
    await assentar();
  };
  const abrir = async (acao: () => void) => {
    acao();
    await assentar();
  };
  const pergunta = () => raiz.debugElement.query((e) => e.componentInstance instanceof ConfirmDialog)
    .componentInstance as ConfirmDialog;
  return { tela, router, voltar, abrir, assentar, pergunta };
}

describe('Voltar do celular', () => {
  it('fecha só o diálogo e o voltar seguinte sai da tela', async () => {
    const { tela, router, voltar, abrir } = await montar();
    await abrir(() => tela.um.set(true));

    await voltar();
    expect(tela.um()).toBe(false);
    expect(router.url).toBe('/tela');

    await voltar();
    expect(router.url).toBe('/inicio');
  });

  it('diálogo sobre diálogo fecha um por vez', async () => {
    const { tela, router, voltar, abrir } = await montar();
    await abrir(() => tela.um.set(true));
    await abrir(() => tela.dois.set(true));

    await voltar();
    expect([tela.um(), tela.dois()]).toEqual([true, false]);
    await voltar();
    expect([tela.um(), tela.dois()]).toEqual([false, false]);
    expect(router.url).toBe('/tela');
    await voltar();
    expect(router.url).toBe('/inicio');
  });

  it('gaveta fecha pelo voltar', async () => {
    const { tela, router, voltar, abrir } = await montar();
    await abrir(() => tela.gaveta.set(true));

    await voltar();
    expect(tela.gaveta()).toBe(false);
    expect(router.url).toBe('/tela');
  });

  it('fechar pelo X não deixa entrada sobrando', async () => {
    const { tela, router, voltar, abrir } = await montar();
    await abrir(() => tela.um.set(true));
    await abrir(() => tela.um.set(false));

    await voltar();
    expect(router.url).toBe('/inicio');
  });

  it('navegar com o diálogo aberto toma o lugar da entrada dele', async () => {
    const { tela, router, voltar, abrir, assentar } = await montar();
    await abrir(() => tela.um.set(true));
    await router.navigateByUrl('/outra');
    await assentar();
    expect(router.url).toBe('/outra');

    await voltar();
    expect(router.url).toBe('/tela');
    await voltar();
    expect(router.url).toBe('/inicio');
  });

  it('sem X próprio, pergunta como o botão de fechar; o voltar seguinte fecha só a pergunta', async () => {
    const { tela, router, voltar, abrir, pergunta } = await montar();
    await abrir(() => tela.editor.set(true));

    await voltar();
    expect(tela.pedidos).toBe(1);
    expect(pergunta().visible).toBe(true);
    expect(tela.editor()).toBe(true);

    await voltar();
    expect(pergunta().visible).toBeFalsy();
    expect(tela.recusas).toBe(1);
    expect(tela.editor()).toBe(true);
    expect(router.url).toBe('/tela');
  });
});
