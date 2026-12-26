import { fireEvent } from '@testing-library/angular';

/** Lê e clica o paginador desenhado de um `p-table`, como a pessoa faz */
export function paginador(fixture: { detectChanges(): void; whenStable(): Promise<unknown>; nativeElement: HTMLElement }) {
  const el = fixture.nativeElement;
  const assentar = async () => {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };
  return {
    assentar,
    atual: () => el.querySelector('.p-paginator-page-selected')?.textContent?.trim() ?? null,
    linhas: (nome: RegExp) =>
      [...el.querySelectorAll('tbody tr')].map((tr) => tr.textContent!.match(nome)?.[0]).filter(Boolean),
    irPara: async (pagina: number) => {
      const botao = [...el.querySelectorAll<HTMLElement>('.p-paginator-page')].find(
        (b) => b.textContent!.trim() === String(pagina),
      )!;
      fireEvent.click(botao);
      await assentar();
    },
    digitar: async (seletor: string, texto: string) => {
      fireEvent.input(el.querySelector(seletor)!, { target: { value: texto } });
      await assentar();
    },
  };
}
