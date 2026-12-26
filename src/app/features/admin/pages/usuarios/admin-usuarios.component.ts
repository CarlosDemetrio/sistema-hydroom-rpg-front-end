import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  inject,
  signal,
  computed,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { DatePipe } from '@angular/common';
import { Subject, catchError, debounceTime, distinctUntilChanged, finalize, of, switchMap } from 'rxjs';

import { PaginatorModule } from 'primeng/paginator';
import { IconFieldModule } from 'primeng/iconfield';
import { InputIconModule } from 'primeng/inputicon';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { TagModule } from 'primeng/tag';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { RadioButtonModule } from 'primeng/radiobutton';
import { FotoUsuarioComponent } from '@shared/components/foto-usuario/foto-usuario.component';
import { SkeletonModule } from 'primeng/skeleton';
import { ToastModule } from 'primeng/toast';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { MessageModule } from 'primeng/message';
import { ConfirmationService, MessageService } from 'primeng/api';

import { AuthService } from '@services/auth.service';
import { AdminApiService, UsuarioAdmin } from '@core/services/api/admin-api.service';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';
import { ultimaPagina } from '@shared/paginacao/primeira-linha';

interface TipoOption {
  label: string;
  value: string;
}

interface RoleOption {
  label: string;
  value: 'MESTRE' | 'JOGADOR';
}

interface TipoUsuarioOption {
  label: string;
  value: 'USUARIO' | 'ADMIN';
}

/**
 * AdminUsuariosComponent — Painel de gerenciamento de usuários (ADMIN only).
 *
 * Funcionalidades:
 * - Lista paginada no servidor (10, 20 ou 50 por página)
 * - Busca com debounce 400ms
 * - Filtro por tipo de usuário (TODOS, USUARIO, ADMIN)
 * - Alterar tipo/role de usuário via dialog
 * - Banir / desbanir com confirmação inline
 * - Botões desabilitados para o próprio usuário logado
 */
@Component({
  selector: 'app-admin-usuarios',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    VOLTAR_FECHA,
    FormsModule,
    DatePipe,
    PaginatorModule,
    IconFieldModule,
    InputIconModule,
    InputTextModule,
    SelectModule,
    TagModule,
    ButtonModule,
    DialogModule,
    RadioButtonModule,
    FotoUsuarioComponent,
    SkeletonModule,
    ToastModule,
    ConfirmDialogModule,
    MessageModule,
  ],
  providers: [ConfirmationService, MessageService],
  template: `
    <p-toast></p-toast>
    <p-confirmDialog></p-confirmDialog>

    <div class="p-3 md:p-4">
      <h1 class="text-2xl md:text-3xl font-bold m-0 mb-1">Usuários</h1>
      <p class="text-color-secondary mt-0 mb-3">Quem pode entrar no sistema e com qual papel</p>

      <div class="flex flex-column md:flex-row gap-2 mb-3">
        <p-iconfield class="flex-1">
          <p-inputicon class="pi pi-search" />
          <input
            pInputText
            type="search"
            class="w-full"
            placeholder="Buscar por nome ou e-mail"
            aria-label="Buscar usuários"
            [(ngModel)]="searchValue"
            (ngModelChange)="onSearchChange($event)"
          />
        </p-iconfield>
        <p-select
          class="md:w-15rem"
          ariaLabel="Filtrar por tipo de usuário"
          [(ngModel)]="tipoFiltro"
          [options]="tipoFiltroOptions"
          optionLabel="label"
          optionValue="value"
          (ngModelChange)="onFiltroChange()"
        />
      </div>

      @if (pendentes().length) {
        <section class="mb-4" aria-labelledby="titulo-pendentes">
          <h2 id="titulo-pendentes" class="text-2xl font-semibold m-0">
            Aguardando liberação ({{ totalPendentes() }})
          </h2>
          @for (usuario of pendentes(); track usuario.id) {
            <div class="flex flex-column md:flex-row md:align-items-center gap-3 py-3 border-bottom-1 surface-border">
              <div class="flex align-items-center gap-3 flex-1 min-w-0">
                <app-foto-usuario class="flex-shrink-0" [nome]="usuario.nome" [foto]="usuario.imagemUrl" />
                <div class="flex flex-column min-w-0">
                  <span class="font-semibold" style="overflow-wrap: anywhere">{{ usuario.nome }}</span>
                  <span class="text-sm text-color-secondary" style="overflow-wrap: anywhere">{{ usuario.email }}</span>
                  <span class="text-sm text-color-secondary">Pediu em {{ usuario.criadoEm | date: "dd/MM/yyyy 'às' HH:mm" }}</span>
                </div>
              </div>
              <div class="flex gap-2">
                <p-button
                  class="flex-1"
                  styleClass="w-full"
                  label="Aprovar"
                  icon="pi pi-check"
                  [ariaLabel]="'Aprovar ' + usuario.nome"
                  [style]="{ minHeight: '44px' }"
                  [loading]="enviando().has(usuario.id)"
                  [disabled]="enviando().has(usuario.id)"
                  (onClick)="aprovar(usuario)"
                />
                <p-button
                  class="flex-1"
                  styleClass="w-full"
                  label="Recusar"
                  icon="pi pi-times"
                  severity="secondary"
                  [outlined]="true"
                  [ariaLabel]="'Recusar ' + usuario.nome"
                  [style]="{ minHeight: '44px' }"
                  [disabled]="enviando().has(usuario.id)"
                  (onClick)="confirmarRecusar(usuario)"
                />
              </div>
            </div>
          }
          @if (totalPendentes() > pendentes().length) {
            <p class="text-sm text-color-secondary">Os mais antigos aparecem primeiro; os demais entram conforme você decide.</p>
          }
        </section>
      }

      @if (loading()) {
        <div class="flex flex-column gap-2">
          @for (linha of [1, 2, 3]; track linha) {
            <p-skeleton height="4rem" />
          }
        </div>
      } @else if (erroCarga()) {
        <div class="flex flex-column align-items-start gap-3">
          <p-message severity="error">Não foi possível carregar os usuários.</p-message>
          <p-button label="Tentar novamente" icon="pi pi-refresh" [outlined]="true" (onClick)="carregarUsuarios()" />
        </div>
      } @else {
        @for (usuario of usuarios(); track usuario.id) {
          <div class="flex flex-column md:flex-row md:align-items-center gap-2 py-3 border-bottom-1 surface-border">
            <div class="flex align-items-center gap-3 flex-1 min-w-0">
              <app-foto-usuario class="flex-shrink-0" [nome]="usuario.nome" [foto]="usuario.imagemUrl" />
              <div class="flex flex-column min-w-0">
                <span class="font-semibold" style="overflow-wrap: anywhere">
                  {{ usuario.nome }}{{ isCurrentUser(usuario.id) ? ' (você)' : '' }}
                </span>
                <span class="text-sm text-color-secondary" style="overflow-wrap: anywhere">{{ usuario.email }}</span>
                <span class="text-sm text-color-secondary">Criado em {{ usuario.criadoEm | date: 'dd/MM/yyyy' }}</span>
              </div>
            </div>
            <div class="flex flex-wrap align-items-center gap-2">
              @if (usuario.tipoUsuario === 'ADMIN') {
                <p-tag value="Administrador" severity="secondary" />
              }
              <p-tag
                [value]="usuario.role === 'MESTRE' ? 'Mestre' : 'Jogador'"
                severity="secondary"
              />
              @if (usuario.status === 'PENDENTE') {
                <p-tag value="Aguardando" severity="warn" />
              } @else {
                <p-tag
                  [value]="usuario.status === 'ATIVO' ? 'Ativo' : 'Banido'"
                  [severity]="usuario.status === 'ATIVO' ? 'success' : 'danger'"
                />
              }
            </div>
            <div class="flex gap-2">
              <p-button
                label="Alterar tipo"
                icon="pi pi-user-edit"
                severity="secondary"
                [outlined]="true"
                [disabled]="isCurrentUser(usuario.id)"
                (onClick)="abrirDialogAlterarTipo(usuario)"
              />
              @if (usuario.status === 'ATIVO') {
                <p-button
                  label="Banir"
                  icon="pi pi-ban"
                  severity="danger"
                  [outlined]="true"
                  [loading]="enviando().has(usuario.id)"
                  [disabled]="isCurrentUser(usuario.id) || enviando().has(usuario.id)"
                  (onClick)="confirmarBanir(usuario)"
                />
              } @else if (usuario.status === 'BANIDO') {
                <p-button
                  label="Desbanir"
                  icon="pi pi-check-circle"
                  [outlined]="true"
                  [loading]="enviando().has(usuario.id)"
                  [disabled]="isCurrentUser(usuario.id) || enviando().has(usuario.id)"
                  (onClick)="confirmarDesbanir(usuario)"
                />
              }
            </div>
            @if (isCurrentUser(usuario.id)) {
              <small class="text-color-secondary">Você não pode alterar a si mesmo</small>
            }
          </div>
        } @empty {
          <div class="flex flex-column align-items-center text-center py-6 gap-3 text-color-secondary">
            <i class="pi pi-users text-4xl" aria-hidden="true"></i>
            <span class="text-lg font-semibold">Nenhum usuário encontrado</span>
            @if (searchValue || tipoFiltro !== 'TODOS') {
              <span class="text-sm">Tente outra busca ou outro tipo.</span>
            }
          </div>
        }
      }

      @if (totalRecords() > 10) {
        <p-paginator
          [first]="primeiro()"
          [rows]="linhas()"
          [totalRecords]="totalRecords()"
          [rowsPerPageOptions]="[10, 20, 50]"
          (onPageChange)="onLazyLoad($event)"
        />
      }
    </div>

    <!-- Dialog: aprovar já com o papel -->
    <p-dialog
      [visible]="!!aprovando()"
      (visibleChange)="$event || aprovando.set(null)"
      [header]="'Aprovar ' + (aprovando()?.nome ?? '') + '?'"
      [modal]="true"
      [style]="{ width: '30rem', maxWidth: '95vw' }"
      [draggable]="false"
      [resizable]="false"
    >
      <div class="flex flex-column gap-2" role="radiogroup" aria-label="Papel da conta">
        @for (papel of papeisDaAprovacao; track papel.value) {
          <label class="flex align-items-center gap-3 py-2 cursor-pointer" style="min-height: 44px" [for]="'papel-' + papel.value">
            <p-radiobutton name="papel" [inputId]="'papel-' + papel.value" [value]="papel.value" [(ngModel)]="papelDaAprovacao" />
            <span class="flex flex-column">
              <span class="font-semibold">{{ papel.label }}</span>
              <span class="text-sm text-color-secondary">{{ papel.faz }}</span>
            </span>
          </label>
        }
      </div>
      <ng-template #footer>
        <p-button label="Cancelar" severity="secondary" [outlined]="true" [style]="{ minHeight: '44px' }"
          (onClick)="aprovando.set(null)" />
        <p-button label="Aprovar" [style]="{ minHeight: '44px' }" (onClick)="confirmarAprovacao()" />
      </ng-template>
    </p-dialog>

    <!-- Dialog: alterar tipo -->
    <p-dialog
      [(visible)]="dialogVisible"
      [header]="dialogTitulo()"
      [modal]="true"
      [style]="{ width: '30rem' }"
      [draggable]="false"
      [resizable]="false"
      (onHide)="fecharDialog()"
    >
      @if (usuarioSelecionado()) {
        <div class="flex flex-column gap-4">
          <div class="flex align-items-center gap-3 p-3 surface-100 border-round">
            <app-foto-usuario tamanho="large" [nome]="usuarioSelecionado()!.nome" [foto]="usuarioSelecionado()!.imagemUrl" />
            <div>
              <p class="m-0 font-semibold">{{ usuarioSelecionado()!.nome }}</p>
              <p class="m-0 text-sm text-color-secondary">{{ usuarioSelecionado()!.email }}</p>
            </div>
          </div>

          <div class="flex flex-column gap-2">
            <label class="font-semibold text-sm">Tipo de usuário</label>
            <p-select
              [(ngModel)]="novoTipoSelecionado"
              [options]="tipoUsuarioOptions"
              optionLabel="label"
              optionValue="value"
              placeholder="Selecionar tipo"
              class="w-full"
            ></p-select>
          </div>

          @if (novoTipoSelecionado === 'ADMIN') {
            <p-message
              severity="warn"
              text="Atenção: este usuário terá acesso irrestrito ao painel de administração."
            ></p-message>
          }

          @if (novoTipoSelecionado === 'USUARIO') {
            <div class="flex flex-column gap-2">
              <label class="font-semibold text-sm">Role padrão</label>
              <p-select
                [(ngModel)]="novaRoleSelecionada"
                [options]="roleOptions"
                optionLabel="label"
                optionValue="value"
                placeholder="Selecionar role"
                class="w-full"
              ></p-select>
            </div>
          }

          @if (perdeChavesDeIa()) {
            <p-message
              severity="warn"
              text="As chaves de IA desta conta são canceladas de vez. Para usar de novo, será preciso criar outras."
            ></p-message>
          }

        </div>
      }
      <ng-template #footer>
        <div class="flex justify-content-between gap-2 w-full">
          <p-button label="Cancelar" severity="secondary" [text]="true" (onClick)="fecharDialog()" />
          <p-button
            label="Confirmar"
            icon="pi pi-check"
            [loading]="salvando()"
            [disabled]="!novoTipoSelecionado"
            (onClick)="confirmarAlterarTipo()"
          />
        </div>
      </ng-template>
    </p-dialog>
  `,
})
export class AdminUsuariosComponent implements OnInit {
  private readonly adminApi = inject(AdminApiService);
  private readonly authService = inject(AuthService);
  private readonly confirmationService = inject(ConfirmationService);
  private readonly messageService = inject(MessageService);
  private readonly destroyRef = inject(DestroyRef);

  primeiro = signal(0);
  linhas = signal(20);
  erroCarga = signal(false);

  // ---- State ----
  usuarios = signal<UsuarioAdmin[]>([]);
  pendentes = signal<UsuarioAdmin[]>([]);
  totalPendentes = signal(0);
  totalRecords = signal(0);
  loading = signal(false);
  salvando = signal(false);

  // ---- Filters ----
  searchValue = '';
  tipoFiltro = 'TODOS';

  private searchSubject = new Subject<string>();

  // ---- Dialog ----
  /** Uma consulta por vez: a nova cancela a anterior, que podia chegar depois */
  private readonly consulta$ = new Subject<void>();
  private readonly consultaPendentes$ = new Subject<void>();

  /** Usuários com Banir ou Desbanir a caminho */
  enviando = signal<ReadonlySet<number>>(new Set<number>());

  dialogVisible = false;
  usuarioSelecionado = signal<UsuarioAdmin | null>(null);
  novoTipoSelecionado: 'USUARIO' | 'ADMIN' | null = null;
  novaRoleSelecionada: 'MESTRE' | 'JOGADOR' | null = null;

  dialogTitulo = computed(() =>
    this.usuarioSelecionado()
      ? `Alterar tipo — ${this.usuarioSelecionado()!.nome}`
      : 'Alterar tipo de usuário',
  );

  // ---- Options ----
  /** Conta cuja aprovação está sendo confirmada */
  aprovando = signal<UsuarioAdmin | null>(null);
  papelDaAprovacao: 'MESTRE' | 'JOGADOR' = 'JOGADOR';
  readonly papeisDaAprovacao = [
    { value: 'JOGADOR', label: 'Jogador', faz: 'Joga e cria personagens' },
    { value: 'MESTRE', label: 'Mestre', faz: 'Também cria e conduz jogos' },
  ];

  readonly tipoFiltroOptions: TipoOption[] = [
    { label: 'Todos', value: 'TODOS' },
    { label: 'Usuário', value: 'USUARIO' },
    { label: 'Admin', value: 'ADMIN' },
  ];

  readonly tipoUsuarioOptions: TipoUsuarioOption[] = [
    { label: 'Usuário (padrão)', value: 'USUARIO' },
    { label: 'Administrador', value: 'ADMIN' },
  ];

  readonly roleOptions: RoleOption[] = [
    { label: 'Mestre', value: 'MESTRE' },
    { label: 'Jogador', value: 'JOGADOR' },
  ];

  ngOnInit(): void {
    this.consulta$.pipe(
      switchMap(() => this.adminApi
        .listar(this.primeiro() / this.linhas(), this.linhas(), this.searchValue, this.tipoFiltro)
        .pipe(catchError(() => of(null)))),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(page => {
      this.loading.set(false);
      if (!page) {
        this.erroCarga.set(true);
        return;
      }
      this.totalRecords.set(page.totalElements);
      // A lista encolheu e a página pedida deixou de existir: pede a última que existe
      const ultima = ultimaPagina(page.totalElements, this.linhas()) * this.linhas();
      // Só recua: pedir de novo a mesma página entraria em laço
      if (!page.content.length && ultima < this.primeiro()) {
        this.primeiro.set(ultima);
        this.loading.set(true);
        this.consulta$.next();
        return;
      }
      this.usuarios.set(page.content);
    });

    this.consultaPendentes$.pipe(
      // A falha da tela é avisada pela lista geral; aqui fica o que já se via
      switchMap(() => this.adminApi.listarPendentes(this.searchValue).pipe(catchError(() => of(null)))),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(page => {
      if (!page) return;
      this.pendentes.set(page.content);
      this.totalPendentes.set(page.totalElements);
    });

    this.searchSubject.pipe(
      debounceTime(400),
      distinctUntilChanged(),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(() => {
      this.primeiro.set(0);
      this.carregarUsuarios();
    });

    this.carregarUsuarios();
  }

  onLazyLoad(event: { first?: number; rows?: number }): void {
    this.primeiro.set(event.first ?? 0);
    this.linhas.set(event.rows ?? this.linhas());
    this.carregarUsuarios();
  }

  onSearchChange(value: string): void {
    this.searchSubject.next(value);
  }

  onFiltroChange(): void {
    this.primeiro.set(0);
    this.carregarUsuarios();
  }

  isCurrentUser(id: number): boolean {
    const currentId = this.authService.currentUser()?.id;
    return currentId !== undefined && String(currentId) === String(id);
  }

  abrirDialogAlterarTipo(usuario: UsuarioAdmin): void {
    this.usuarioSelecionado.set(usuario);
    this.novoTipoSelecionado = usuario.tipoUsuario ?? 'USUARIO';
    this.novaRoleSelecionada = usuario.role ?? null;
    this.dialogVisible = true;
  }

  fecharDialog(): void {
    this.dialogVisible = false;
    this.usuarioSelecionado.set(null);
    this.novoTipoSelecionado = null;
    this.novaRoleSelecionada = null;
  }

  /** Rebaixar cancela as chaves no servidor: Administrador, Mestre e Jogador, nesta ordem. */
  perdeChavesDeIa(): boolean {
    const usuario = this.usuarioSelecionado();
    if (!usuario) return false;
    const altura = (tipo: string | null | undefined, role: string | null | undefined) =>
      (tipo === 'ADMIN' ? 2 : role === 'MESTRE' ? 1 : 0);
    return altura(this.novoTipoSelecionado, this.novaRoleSelecionada) < altura(usuario.tipoUsuario, usuario.role);
  }

  confirmarAlterarTipo(): void {
    const usuario = this.usuarioSelecionado();
    if (!usuario || !this.novoTipoSelecionado) return;

    this.salvando.set(true);

    const role =
      this.novoTipoSelecionado === 'USUARIO' && this.novaRoleSelecionada
        ? this.novaRoleSelecionada
        : undefined;

    this.adminApi
      .alterarTipoUsuario(usuario.id, this.novoTipoSelecionado, role)
      .subscribe({
        next: updated => {
          this.usuarios.update(list =>
            list.map(u => (u.id === updated.id ? updated : u)),
          );
          this.messageService.add({
            severity: 'success',
            summary: 'Tipo alterado',
            detail: `O tipo de ${updated.nome} foi atualizado com sucesso.`,
          });
          this.salvando.set(false);
          this.fecharDialog();
        },
        error: () => {
          this.salvando.set(false);
        },
      });
  }

  confirmarBanir(usuario: UsuarioAdmin): void {
    this.confirmationService.confirm({
      message: `Deseja banir o usuário "${usuario.nome}"? Ele não poderá acessar a plataforma. As chaves de IA da conta são canceladas de vez, mesmo que ele seja desbanido depois.`,
      header: 'Confirmar banimento',
      icon: 'pi pi-ban',
      acceptButtonProps: { label: 'Banir', severity: 'danger' },
      rejectButtonProps: { label: 'Cancelar', severity: 'secondary', outlined: true },
      accept: () => this.alterarStatus(usuario, 'BANIDO'),
    });
  }

  aprovar(usuario: UsuarioAdmin): void {
    this.papelDaAprovacao = 'JOGADOR';
    this.aprovando.set(usuario);
  }

  confirmarAprovacao(): void {
    const usuario = this.aprovando();
    if (!usuario) return;
    this.aprovando.set(null);
    this.alterarStatus(usuario, 'ATIVO', 'liberado', this.papelDaAprovacao);
  }

  confirmarRecusar(usuario: UsuarioAdmin): void {
    this.confirmationService.confirm({
      message: `Recusar a entrada de "${usuario.nome}" (${usuario.email})? A conta fica sem acesso.`,
      header: 'Recusar conta',
      icon: 'pi pi-times',
      acceptButtonProps: { label: 'Recusar', severity: 'danger' },
      rejectButtonProps: { label: 'Cancelar', severity: 'secondary', outlined: true },
      accept: () => this.alterarStatus(usuario, 'BANIDO', 'recusado'),
    });
  }

  confirmarDesbanir(usuario: UsuarioAdmin): void {
    this.confirmationService.confirm({
      message: `Deseja desbanir o usuário "${usuario.nome}"? Ele voltará a ter acesso à plataforma.`,
      header: 'Confirmar desbanimento',
      icon: 'pi pi-check-circle',
      acceptButtonProps: { label: 'Desbanir' },
      rejectButtonProps: { label: 'Cancelar', severity: 'secondary', outlined: true },
      accept: () => this.alterarStatus(usuario, 'ATIVO'),
    });
  }

  private alterarStatus(
    usuario: UsuarioAdmin, status: 'ATIVO' | 'BANIDO', feito?: string, papel?: 'MESTRE' | 'JOGADOR',
  ): void {
    if (this.enviando().has(usuario.id)) return;
    this.enviando.update(ids => new Set(ids).add(usuario.id));
    this.adminApi.alterarStatus(usuario.id, status, ...(papel ? [papel] as const : [])).pipe(
      finalize(() => this.enviando.update(ids => new Set([...ids].filter(i => i !== usuario.id)))),
    ).subscribe({
      next: updated => {
        this.usuarios.update(list =>
          list.map(u => (u.id === updated.id ? updated : u)),
        );
        const acao = feito ?? (status === 'BANIDO' ? 'banido' : 'desbanido');
        // Saiu da fila de espera: só o que mudou, sem o esqueleto na tela toda
        if (usuario.status === 'PENDENTE') {
          this.pendentes.update(list => list.filter(u => u.id !== updated.id));
          this.totalPendentes.update(total => total - 1);
          this.consultaPendentes$.next(); // completa o bloco se havia mais de 50
          this.adminApi.atualizarPendentes();
        }
        // Servidor antigo ignora o papel e aprova como Jogador, sem dizer nada
        const nomeDe = (r: string) => (r === 'MESTRE' ? 'Mestre' : 'Jogador');
        const outroPapel = !!papel && updated.role !== papel;
        this.messageService.add(outroPapel
          ? {
              severity: 'warn',
              summary: 'Papel diferente do escolhido',
              detail: `${updated.nome} foi liberado como ${nomeDe(updated.role ?? '')}, e não como ${nomeDe(papel)}. Troque em "Alterar tipo".`,
              sticky: true,
            }
          : {
              severity: 'success',
              summary: 'Status atualizado',
              detail: `${updated.nome} foi ${acao} com sucesso.`,
            });
      },
    });
  }

  carregarUsuarios(): void {
    this.loading.set(true);
    this.erroCarga.set(false);
    this.consultaPendentes$.next();
    this.adminApi.atualizarPendentes();
    this.consulta$.next();
  }
}
