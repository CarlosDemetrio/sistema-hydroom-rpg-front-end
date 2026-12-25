import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { FichasApiService } from '@core/services/api/fichas-api.service';
import { emSilencio } from '@core/services/tempo-real/leitura-calada';
import { CampoTagsComponent } from '@shared/tags/campo-tags.component';
import { tagsUsadas } from '@shared/tags/tags';

/** Tags de um NPC já criado. Só o Mestre chega aqui. */
@Component({
  selector: 'app-npc-tags',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonModule, CampoTagsComponent, ReactiveFormsModule],
  styles: `
    :host { display: block; }
    :host ::ng-deep .p-button { min-height: 44px; }
  `,
  template: `
    <div class="flex flex-column gap-2">
      <app-campo-tags [inputId]="inputId()" [formControl]="controle" [sugestoes]="sugestoes()"
        ajudaTexto="Só o Mestre vê." />
      <p-button class="align-self-start" label="Salvar tags" severity="secondary" [disabled]="!mudouAlgo()"
        [loading]="salvando()" (onClick)="salvar()" />
    </div>
  `,
})
export class NpcTagsComponent implements OnInit {
  private api = inject(FichasApiService);
  private destroyRef = inject(DestroyRef);

  fichaId = input.required<number>();
  jogoId = input.required<number>();
  tags = input<string[] | null | undefined>([]);
  inputId = input('npc-tags');
  mudou = output<string[]>();

  protected controle = new FormControl<string[]>([], { nonNullable: true });
  private valor = toSignal(this.controle.valueChanges, { initialValue: [] as string[] });
  protected sugestoes = signal<string[]>([]);
  protected salvando = signal(false);
  /** Por conteúdo: reler a ficha traz um array novo e apagaria o que ainda não foi salvo */
  private salvas = computed(() => JSON.stringify(this.tags() ?? []));

  protected mudouAlgo = computed(() => JSON.stringify(this.valor()) !== this.salvas());

  constructor() {
    effect(() => {
      const salvas = this.salvas();
      untracked(() => this.controle.setValue(JSON.parse(salvas)));
    });
  }

  ngOnInit(): void {
    this.api
      .listNpcs(this.jogoId())
      // Sem sugestões o campo continua valendo: falha não avisa
      .pipe(emSilencio(), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (npcs) => this.sugestoes.set(tagsUsadas(npcs)),
        error: () => undefined,
      });
  }

  protected salvar(): void {
    const id = this.fichaId();
    this.salvando.set(true);
    this.api
      .atualizarTags(id, this.controle.value)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (ficha) => {
          this.salvando.set(false);
          if (this.fichaId() === id) this.mudou.emit(ficha.tags ?? []);
        },
        // O aviso global já diz o que houve, e o texto fica no campo
        error: () => this.salvando.set(false),
      });
  }
}
