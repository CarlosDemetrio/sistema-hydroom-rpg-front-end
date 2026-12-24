import { Component, ChangeDetectionStrategy, inject, signal, OnInit, DestroyRef } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, ActivatedRoute } from '@angular/router';
import { FormBuilder, FormGroup, Validators, ReactiveFormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { JogoManagementFacadeService } from '@features/mestre/services/jogo-management-facade.service';
import { Textarea } from 'primeng/textarea';
import {FormFieldErrorComponent, PageHeaderComponent} from '@shared/components';
import { ToastService } from '@services/toast.service';
import { UpdateJogoDto } from '@core/models/dtos/jogo.dto';
import { CarregandoComponent } from '@shared/components/estados/carregando.component';
import { EmptyStateComponent } from '@shared/components/empty-state.component';

/**
 * Jogo Form Component (Create/Edit)
 *
 * Formulário para criar ou editar jogos
 * SMART COMPONENT - usa JogoManagementFacadeService e reactive forms
 */
@Component({
  selector: 'app-jogo-form',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CarregandoComponent,
    EmptyStateComponent,
    ReactiveFormsModule,
    ButtonModule,
    InputTextModule,
    Textarea,
    FormFieldErrorComponent,
    PageHeaderComponent,
    MessageModule,
  ],
  template: `
    <app-page-header
      [title]="isEditMode() ? 'Editar jogo' : 'Novo jogo'"
      backRoute="/mestre/jogos"
    />

    <div class="p-3 md:p-4 mx-auto" style="max-width: 38rem">

      @if (carregando()) {
        <app-carregando rotulo="Carregando o jogo" />
      } @else if (erroCarga()) {
        <div role="alert">
          <app-empty-state
            icon="pi pi-exclamation-triangle"
            message="Não foi possível carregar o jogo"
            description="Confira a conexão e tente de novo."
            actionLabel="Tentar novamente"
            actionIcon="pi pi-refresh"
            (action)="loadJogo(jogoId()!)"
          />
        </div>
      } @else if (souSoJogador()) {
        <div class="flex flex-column align-items-start gap-3">
          <p-message severity="info">Neste jogo você é jogador, não o Mestre.</p-message>
          <p-button label="Ir para a visão de jogador" icon="pi pi-arrow-right" (onClick)="abrirVisaoDeJogador()" />
        </div>
      } @else {
        <form [formGroup]="jogoForm" (ngSubmit)="onSubmit()" class="flex flex-column gap-3">
          <div class="flex flex-column gap-2">
            <label for="nome" class="font-semibold">Nome do jogo *</label>
            <input id="nome" pInputText formControlName="nome" class="w-full" autocomplete="off"
              placeholder="Ex.: A Queda de Klayrah" />
            <app-form-field-error
              [errors]="jogoForm.get('nome')?.errors || null"
              [touched]="jogoForm.get('nome')?.touched || false"
            />
          </div>

          <div class="flex flex-column gap-2">
            <label for="descricao" class="font-semibold">Descrição</label>
            <textarea id="descricao" pTextarea formControlName="descricao" rows="5" class="w-full"
              placeholder="Do que trata a campanha"></textarea>
            <app-form-field-error
              [errors]="jogoForm.get('descricao')?.errors || null"
              [touched]="jogoForm.get('descricao')?.touched || false"
            />
          </div>

          <div class="flex justify-content-between gap-2">
            <p-button label="Cancelar" [text]="true" severity="secondary" (onClick)="cancel()" />
            <p-button
              [label]="isEditMode() ? 'Salvar' : 'Criar jogo'"
              icon="pi pi-check"
              type="submit"
              [loading]="isSaving()"
            />
          </div>
        </form>
      }
    </div>
  `
})
export class JogoFormComponent implements OnInit {
  private jogoFacade = inject(JogoManagementFacadeService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private fb = inject(FormBuilder);
  private toastService = inject(ToastService);
  private destroyRef = inject(DestroyRef);

  isEditMode = signal(false);
  jogoId = signal<number | null>(null);
  isSaving = signal(false);
  carregando = signal(false);
  erroCarga = signal(false);
  souSoJogador = signal(false);
  /** O formulário não edita datas; sem reenviá-las o servidor as apaga */
  private datas: { dataInicio?: string | null; dataFim?: string | null } = {};

  jogoForm: FormGroup = this.fb.group({
    nome: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(100), Validators.pattern(/.*\S.*/)]],
    descricao: ['', [Validators.maxLength(500)]]
  });

  ngOnInit() {
    // Check if edit mode
    const id = this.route.snapshot.paramMap.get('id');
    if (id) {
      this.isEditMode.set(true);
      this.jogoId.set(Number(id));
      this.loadJogo(Number(id));
    }
  }

  loadJogo(id: number) {
    this.carregando.set(true);
    this.erroCarga.set(false);
    this.jogoFacade.getJogo(id).pipe(
      takeUntilDestroyed(this.destroyRef)
    ).subscribe({
      next: (jogo) => {
        this.souSoJogador.set(jogo.meuRole === 'JOGADOR');
        this.datas = { dataInicio: jogo.dataInicio, dataFim: jogo.dataFim };
        this.jogoForm.patchValue({
          nome: jogo.nome,
          descricao: jogo.descricao || ''
        });
        this.carregando.set(false);
      },
      error: () => {
        this.erroCarga.set(true);
        this.carregando.set(false);
      },
    });
  }

  onSubmit() {
    if (this.isSaving()) return;
    if (this.jogoForm.invalid) {
      this.jogoForm.markAllAsTouched();
      return;
    }

    this.isSaving.set(true);
    const { nome, descricao } = this.jogoForm.value;
    const id = this.jogoId();
    const editando = this.isEditMode() && id !== null;
    const pedido = editando
      ? this.jogoFacade.updateJogo(id, { nome: nome.trim(), descricao, ...this.datas } as UpdateJogoDto)
      : this.jogoFacade.createJogo({ nome: nome.trim(), descricao });

    pedido.pipe(
      takeUntilDestroyed(this.destroyRef)
    ).subscribe({
      next: (jogo) => {
        this.toastService.success(editando ? 'Jogo atualizado' : 'Jogo criado');
        this.router.navigate(editando ? ['/mestre/jogos'] : ['/mestre/jogos', jogo.id]);
      },
      // O aviso vem do interceptor
      error: () => this.isSaving.set(false),
    });
  }

  abrirVisaoDeJogador() {
    this.router.navigate(['/jogador/jogos']);
  }

  cancel() {
    this.router.navigate(['/mestre/jogos']);
  }
}
