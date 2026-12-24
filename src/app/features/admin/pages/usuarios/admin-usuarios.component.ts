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
import { Subject, debounceTime, distinctUntilChanged } from 'rxjs';

import { TableModule, TableLazyLoadEvent } from 'primeng/table';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { TagModule } from 'primeng/tag';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { AvatarModule } from 'primeng/avatar';
import { SkeletonModule } from 'primeng/skeleton';
import { ToastModule } from 'primeng/toast';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { MessageModule } from 'primeng/message';
import { TooltipModule } from 'primeng/tooltip';
import { ConfirmationService, MessageService } from 'primeng/api';

import { AuthService } from '@services/auth.service';
import { AdminApiService, UsuarioAdmin } from '@core/services/api/admin-api.service';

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
 * - Tabela lazy com paginação (20 por página)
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
    FormsModule,
    DatePipe,
    TableModule,
    InputTextModule,
    SelectModule,
    TagModule,
    ButtonModule,
    DialogModule,
    AvatarModule,
    SkeletonModule,
    ToastModule,
    ConfirmDialogModule,
    MessageModule,
    TooltipModule,
  ],
  providers: [ConfirmationService, MessageService],
  template: `
    <p-toast></p-toast>
    <p-confirmDialog></p-confirmDialog>

    <div class="mb-4">
      <h1 class="text-3xl font-bold m-0 mb-1">Usuários</h1>
      <p class="text-color-secondary m-0">Gerencie os usuários cadastrados na plataforma</p>
    </div>

    <!-- Filtros -->
    <div class="flex flex-wrap gap-3 mb-4">
      <span class="p-input-icon-left flex-1" style="min-width: 16rem">
        <i class="pi pi-search"></i>
        <input
          pInputText
          type="text"
          [(ngModel)]="searchValue"
          (ngModelChange)="onSearchChange($event)"
          placeholder="Buscar por nome ou email..."
          class="w-full"
          aria-label="Buscar usuários"
        />
      </span>

      <p-select
        [(ngModel)]="tipoFiltro"
        [options]="tipoFiltroOptions"
        optionLabel="label"
        optionValue="value"
        (ngModelChange)="onFiltroChange()"
        placeholder="Filtrar por tipo"
        style="min-width: 12rem"
        aria-label="Filtrar por tipo de usuário"
      ></p-select>
    </div>

    <!-- Tabela lazy -->
    <p-table
      [value]="usuarios()"
      [lazy]="true"
      [loading]="loading()"
      [totalRecords]="totalRecords()"
      [rows]="pageSize"
      [paginator]="true"
      [rowsPerPageOptions]="[10, 20, 50]"
      (onLazyLoad)="onLazyLoad($event)"
      dataKey="id"
      styleClass="p-datatable-sm"
      [tableStyle]="{ 'min-width': '60rem' }"
    >
      <ng-template #header>
        <tr>
          <th style="width: 3.5rem"></th>
          <th pSortableColumn="nome">Nome <p-sortIcon field="nome"></p-sortIcon></th>
          <th>Email</th>
          <th style="width: 9rem">Tipo</th>
          <th style="width: 8rem">Role</th>
          <th style="width: 8rem">Status</th>
          <th style="width: 7rem">Criado em</th>
          <th style="width: 12rem" class="text-center">Ações</th>
        </tr>
      </ng-template>

      <ng-template #body let-usuario>
        @if (loading()) {
          <tr>
            @for (col of skeletonCols; track col) {
              <td><p-skeleton height="1.5rem"></p-skeleton></td>
            }
          </tr>
        } @else {
          <tr>
            <!-- Avatar -->
            <td>
              <p-avatar
                [image]="usuario.imagemUrl || undefined"
                [label]="getInitials(usuario.nome)"
                shape="circle"
                size="normal"
                [style]="{ 'background-color': usuario.imagemUrl ? 'transparent' : '#6366f1', 'color': '#fff' }"
              ></p-avatar>
            </td>

            <!-- Nome -->
            <td>
              <span class="font-semibold">{{ usuario.nome }}</span>
              @if (isCurrentUser(usuario.id)) {
                <span
                  class="ml-2 text-xs text-color-secondary border-round px-1 py-0"
                  style="background: var(--surface-200)"
                >Você</span>
              }
            </td>

            <!-- Email -->
            <td class="text-color-secondary text-sm">{{ usuario.email }}</td>

            <!-- Tipo -->
            <td>
              @if (usuario.tipoUsuario === 'ADMIN') {
                <p-tag value="ADMIN" severity="danger" [rounded]="true"></p-tag>
              } @else {
                <p-tag value="USUÁRIO" severity="secondary" [rounded]="true"></p-tag>
              }
            </td>

            <!-- Role -->
            <td>
              <p-tag
                [value]="usuario.role"
                [severity]="usuario.role === 'MESTRE' ? 'warn' : 'info'"
                [rounded]="true"
              ></p-tag>
            </td>

            <!-- Status -->
            <td>
              <p-tag
                [value]="usuario.status"
                [severity]="usuario.status === 'ATIVO' ? 'success' : 'danger'"
                [rounded]="true"
              ></p-tag>
            </td>

            <!-- Criado em -->
            <td class="text-sm text-color-secondary">
              {{ usuario.criadoEm | date: 'dd/MM/yyyy' }}
            </td>

            <!-- Ações -->
            <td class="text-center">
              <div class="flex gap-2 justify-content-center">
                <p-button
                  icon="pi pi-user-edit"
                  [text]="true"
                  [rounded]="true"
                  size="small"
                  severity="secondary"
                  pTooltip="Alterar tipo de usuário"
                  tooltipPosition="top"
                  [disabled]="isCurrentUser(usuario.id)"
                  (onClick)="abrirDialogAlterarTipo(usuario)"
                  aria-label="Alterar tipo do usuário"
                ></p-button>

                @if (usuario.status === 'ATIVO') {
                  <p-button
                    icon="pi pi-ban"
                    [text]="true"
                    [rounded]="true"
                    size="small"
                    severity="danger"
                    pTooltip="Banir usuário"
                    tooltipPosition="top"
                    [disabled]="isCurrentUser(usuario.id)"
                    (onClick)="confirmarBanir(usuario)"
                    aria-label="Banir usuário"
                  ></p-button>
                } @else {
                  <p-button
                    icon="pi pi-check-circle"
                    [text]="true"
                    [rounded]="true"
                    size="small"
                    severity="success"
                    pTooltip="Desbanir usuário"
                    tooltipPosition="top"
                    [disabled]="isCurrentUser(usuario.id)"
                    (onClick)="confirmarDesbanir(usuario)"
                    aria-label="Desbanir usuário"
                  ></p-button>
                }
              </div>
            </td>
          </tr>
        }
      </ng-template>

      <ng-template #emptymessage>
        <tr>
          <td colspan="8">
            <div class="flex flex-column align-items-center justify-content-center py-6 gap-3 text-color-secondary">
              <i class="pi pi-users text-4xl"></i>
              <span class="text-lg font-semibold">Nenhum usuário encontrado</span>
              @if (searchValue || tipoFiltro !== 'TODOS') {
                <span class="text-sm">Tente ajustar os filtros de busca</span>
              }
            </div>
          </td>
        </tr>
      </ng-template>
    </p-table>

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
            <p-avatar
              [image]="usuarioSelecionado()!.imagemUrl || undefined"
              [label]="getInitials(usuarioSelecionado()!.nome)"
              shape="circle"
              size="large"
              [style]="{ 'background-color': '#6366f1', 'color': '#fff' }"
            ></p-avatar>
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

          <div class="flex justify-content-end gap-2 pt-2">
            <p-button
              label="Cancelar"
              severity="secondary"
              [text]="true"
              (onClick)="fecharDialog()"
            ></p-button>
            <p-button
              label="Confirmar"
              icon="pi pi-check"
              [loading]="salvando()"
              [disabled]="!novoTipoSelecionado"
              (onClick)="confirmarAlterarTipo()"
            ></p-button>
          </div>
        </div>
      }
    </p-dialog>
  `,
})
export class AdminUsuariosComponent implements OnInit {
  private readonly adminApi = inject(AdminApiService);
  private readonly authService = inject(AuthService);
  private readonly confirmationService = inject(ConfirmationService);
  private readonly messageService = inject(MessageService);
  private readonly destroyRef = inject(DestroyRef);

  readonly pageSize = 20;
  readonly skeletonCols = [1, 2, 3, 4, 5, 6, 7, 8];

  // ---- State ----
  usuarios = signal<UsuarioAdmin[]>([]);
  totalRecords = signal(0);
  loading = signal(false);
  salvando = signal(false);

  // ---- Filters ----
  searchValue = '';
  tipoFiltro = 'TODOS';
  private currentPage = 0;

  private searchSubject = new Subject<string>();

  // ---- Dialog ----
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
    this.searchSubject.pipe(
      debounceTime(400),
      distinctUntilChanged(),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(() => {
      this.currentPage = 0;
      this.carregarUsuarios();
    });

    this.carregarUsuarios();
  }

  onLazyLoad(event: TableLazyLoadEvent): void {
    this.currentPage = (event.first ?? 0) / (event.rows ?? this.pageSize);
    this.carregarUsuarios();
  }

  onSearchChange(value: string): void {
    this.searchSubject.next(value);
  }

  onFiltroChange(): void {
    this.currentPage = 0;
    this.carregarUsuarios();
  }

  isCurrentUser(id: number): boolean {
    const currentId = this.authService.currentUser()?.id;
    return currentId !== undefined && String(currentId) === String(id);
  }

  getInitials(nome: string): string {
    return nome
      .split(' ')
      .map(n => n[0])
      .join('')
      .toUpperCase()
      .substring(0, 2);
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
      message: `Deseja banir o usuário "${usuario.nome}"? Ele não poderá acessar a plataforma.`,
      header: 'Confirmar banimento',
      icon: 'pi pi-ban',
      acceptButtonProps: { label: 'Banir', severity: 'danger' },
      rejectButtonProps: { label: 'Cancelar', severity: 'secondary', outlined: true },
      accept: () => this.alterarStatus(usuario, 'BANIDO'),
    });
  }

  confirmarDesbanir(usuario: UsuarioAdmin): void {
    this.confirmationService.confirm({
      message: `Deseja desbanir o usuário "${usuario.nome}"? Ele voltará a ter acesso à plataforma.`,
      header: 'Confirmar desbanimeto',
      icon: 'pi pi-check-circle',
      acceptButtonProps: { label: 'Desbanir', severity: 'success' },
      rejectButtonProps: { label: 'Cancelar', severity: 'secondary', outlined: true },
      accept: () => this.alterarStatus(usuario, 'ATIVO'),
    });
  }

  private alterarStatus(usuario: UsuarioAdmin, status: 'ATIVO' | 'BANIDO'): void {
    this.adminApi.alterarStatus(usuario.id, status).subscribe({
      next: updated => {
        this.usuarios.update(list =>
          list.map(u => (u.id === updated.id ? updated : u)),
        );
        const acao = status === 'BANIDO' ? 'banido' : 'desbanido';
        this.messageService.add({
          severity: 'success',
          summary: 'Status atualizado',
          detail: `${updated.nome} foi ${acao} com sucesso.`,
        });
      },
    });
  }

  private carregarUsuarios(): void {
    this.loading.set(true);

    this.adminApi
      .listar(this.currentPage, this.pageSize, this.searchValue, this.tipoFiltro)
      .subscribe({
        next: page => {
          this.usuarios.set(page.content);
          this.totalRecords.set(page.totalElements);
          this.loading.set(false);
        },
        error: () => {
          this.loading.set(false);
        },
      });
  }
}
