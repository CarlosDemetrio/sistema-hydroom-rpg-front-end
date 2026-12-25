import { ChangeDetectionStrategy, Component, computed, input, model, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from '@openng/optimus-ui/button';
import { MultiSelectModule } from '@openng/optimus-ui/multiselect';

import { AjudaComponent } from '../../../../../../shared/ajuda/ajuda.component';
import { fraseQuemPode } from './quem-pode';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';

export interface OpcaoQuemPode {
  id: number;
  nome: string;
}

/** "Quem pode ter": nada marcado = todos. Só escolhe; quem grava é a tela. */
@Component({
  selector: 'app-quem-pode',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [VOLTAR_FECHA, FormsModule, RouterLink, ButtonModule, MultiSelectModule, AjudaComponent],
  template: `
    <div class="flex flex-column gap-3 border-1 surface-border border-round p-3">
      <div class="flex align-items-center gap-1">
        <h3 class="m-0 text-base font-semibold">Quem pode ter</h3>
        <app-ajuda chave="config.vantagem.quemPode" />
      </div>

      @if (!carregado()) {
        <div class="flex flex-column align-items-start gap-2">
          <small class="text-color-secondary" role="status">
            {{ falhou() ? 'Raças e classes não carregaram. A restrição salva continua valendo.' : 'Carregando raças e classes...' }}
          </small>
          @if (falhou()) {
            <p-button label="Tentar novamente" icon="pi pi-refresh" severity="secondary" [outlined]="true"
              (onClick)="tentarNovamente.emit()" />
          }
        </div>
      } @else {
      <div class="grid m-0">
        <div class="col-12 md:col-6 flex flex-column gap-1 p-0 md:pr-2 mb-2 md:mb-0">
          <label for="quem-racas" class="text-sm font-semibold">Raças</label>
          @if (racas().length) {
            <p-multiselect
              inputId="quem-racas"
              [options]="racas()"
              [ngModel]="racasMarcadas()"
              (ngModelChange)="racasMarcadas.set($event ?? [])"
              optionLabel="nome"
              optionValue="id"
              display="chip"
              placeholder="Qualquer raça"
              appendTo="body"
              [filter]="racas().length > 8"
              [showClear]="true"
              styleClass="w-full"
              class="w-full"
            />
          } @else {
            <small class="text-color-secondary">
              O jogo não tem raças.
              <a routerLink="/mestre/config/racas" class="font-semibold">Cadastrar raças</a>
            </small>
          }
        </div>
        <div class="col-12 md:col-6 flex flex-column gap-1 p-0 md:pl-2">
          <label for="quem-classes" class="text-sm font-semibold">Classes</label>
          @if (classes().length) {
            <p-multiselect
              inputId="quem-classes"
              [options]="classes()"
              [ngModel]="classesMarcadas()"
              (ngModelChange)="classesMarcadas.set($event ?? [])"
              optionLabel="nome"
              optionValue="id"
              display="chip"
              placeholder="Qualquer classe"
              appendTo="body"
              [filter]="classes().length > 8"
              [showClear]="true"
              styleClass="w-full"
              class="w-full"
            />
          } @else {
            <small class="text-color-secondary">
              O jogo não tem classes.
              <a routerLink="/mestre/config/classes" class="font-semibold">Cadastrar classes</a>
            </small>
          }
        </div>
      </div>

      <p class="m-0 font-semibold" aria-live="polite" data-testid="frase-quem-pode">{{ frase() }}</p>
      }
    </div>
  `,
})
export class QuemPodeComponent {
  racas = input<OpcaoQuemPode[]>([]);
  classes = input<OpcaoQuemPode[]>([]);
  racasMarcadas = model<number[]>([]);
  classesMarcadas = model<number[]>([]);
  /** Sem os dados de apoio não dá para afirmar que o jogo não tem raças */
  carregado = input(true);
  falhou = input(false);
  tentarNovamente = output<void>();

  protected frase = computed(() => {
    const nomes = (opcoes: OpcaoQuemPode[], ids: number[]) =>
      ids.map((id) => opcoes.find((o) => o.id === id)?.nome ?? '(excluído)');
    return fraseQuemPode(
      nomes(this.racas(), this.racasMarcadas()),
      nomes(this.classes(), this.classesMarcadas()),
    );
  });
}
