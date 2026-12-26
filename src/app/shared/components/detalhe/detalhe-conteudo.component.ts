import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { SkeletonModule } from 'primeng/skeleton';
import { DetalheCadastroComponent } from '../detalhe-cadastro/detalhe-cadastro.component';
import { IconeItemComponent } from '@shared/components/icone-item/icone-item.component';
import { PrecoComponent } from '@shared/preco/preco.component';
import { Detalhe, Ligacao } from './detalhe.model';

/** Só desenha o detalhe: imagem, descrição e seções. */
@Component({
  selector: 'app-detalhe-conteudo',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DetalheCadastroComponent, IconeItemComponent, PrecoComponent, SkeletonModule],
  styles: `
    :host { display: block; overflow-wrap: anywhere; }
    .ligacao {
      background: none;
      border: 0;
      padding: 0;
      min-height: 44px;
      font: inherit;
      color: inherit;
      text-align: left;
      cursor: pointer;
    }
    .ligacao:focus-visible { outline: 2px solid var(--p-primary-color); outline-offset: 2px; }
    th, td { text-align: left; padding: 0.25rem 1rem 0.25rem 0; font-variant-numeric: tabular-nums; }
  `,
  template: `
    @if (detalhe(); as d) {
      <div class="flex flex-column gap-3">
        @if (d.desenho && !d.imagem) {
          <app-icone-item class="align-self-center" style="width: 64px; height: 64px"
            [icone]="d.desenho.icone" [categoria]="d.desenho.categoria" />
        }
        <app-detalhe-cadastro [nome]="d.nome" [imagem]="d.imagem" [descricao]="d.descricao" />

        @for (secao of d.secoes; track secao.titulo) {
          <section class="flex flex-column gap-2">
            <h3 class="text-xl font-semibold m-0">{{ secao.titulo }}</h3>
            @for (linha of secao.linhas; track $index) {
              @if (comLigacoes() && linha.ligacao; as ligacao) {
                <button type="button" class="ligacao flex align-items-center gap-2 w-full" (click)="abrir.emit(ligacao)">
                  @if (linha.desenho; as desenho) {
                    <app-icone-item [imagem]="desenho.imagem" [icone]="desenho.icone" />
                  }
                  <span class="flex-1">{{ linha.texto }}</span>
                  <i class="pi pi-angle-right" aria-hidden="true"></i>
                </button>
              } @else if (linha.titulo) {
                <h4 class="text-base font-semibold m-0">{{ linha.texto }}</h4>
              } @else if (linha.preco; as preco) {
                <p class="m-0">{{ preco.rotulo }}: <app-preco [valor]="preco.valor" [moedas]="preco.moedas" /></p>
              } @else if (linha.desenho; as desenho) {
                <p class="m-0 flex align-items-center gap-2">
                  <app-icone-item [imagem]="desenho.imagem" [icone]="desenho.icone" />
                  <span class="flex-1">{{ linha.texto }}</span>
                </p>
              } @else {
                <p class="m-0">{{ linha.texto }}</p>
              }
            }
            @if (secao.carregando) {
              <p-skeleton height="1.5rem" />
            }
            @if (secao.tabela; as tabela) {
              <table class="border-collapse">
                <thead>
                  <tr>
                    @for (coluna of tabela.colunas; track coluna) {
                      <th scope="col" class="text-sm text-color-secondary font-semibold">{{ coluna }}</th>
                    }
                  </tr>
                </thead>
                <tbody>
                  @for (linha of tabela.valores; track $index) {
                    <tr>
                      @for (valor of linha; track $index) {
                        <td>{{ valor }}</td>
                      }
                    </tr>
                  }
                </tbody>
              </table>
            }
          </section>
        }
      </div>
    }
  `,
})
export class DetalheConteudoComponent {
  detalhe = input<Detalhe | null>(null);
  comLigacoes = input(false);
  abrir = output<Ligacao>();
}
