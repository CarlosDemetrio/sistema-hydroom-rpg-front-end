import { ConfirmationService } from 'primeng/api';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { confirmarSaida } from '@shared/confirmar-saida';
import { Component, inject, signal, OnInit, ChangeDetectionStrategy } from '@angular/core';
import { Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { AvatarModule } from 'primeng/avatar';
import { DividerModule } from 'primeng/divider';
import { TagModule } from 'primeng/tag';
import { InputTextModule } from 'primeng/inputtext';
import { AuthService } from '@services/auth.service';
import { ToastService } from '@services/toast.service';
import { HttpClient } from '@angular/common/http';
import { environment } from '@env/environment';

interface UsuarioDetalhado {
  id: number;
  nome: string;
  email: string;
  fotoPerfil?: string;
  role: 'MESTRE' | 'JOGADOR';
  ativo: boolean;
  dataCriacao: string;
  dataUltimaAtualizacao?: string;
}

import { VoltarDaTelaDirective } from '@shared/components/instalar/voltar-da-tela';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';
@Component({
  selector: 'app-profile',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [ConfirmationService],
  imports: [VOLTAR_FECHA, VoltarDaTelaDirective, ConfirmDialogModule, ButtonModule, AvatarModule, DividerModule, TagModule, InputTextModule, FormsModule],
  template: `
    <p-confirmDialog key="saida" />
    <div class="flex justify-content-center p-3">
      <div class="perfil w-full flex flex-column gap-4">
        <div class="flex flex-column align-items-center gap-2">
          <p-avatar
            [image]="usuario()?.fotoPerfil"
            [label]="getInitials()"
            size="xlarge"
            shape="circle"
            class="surface-100"
          ></p-avatar>
          <span class="text-xs text-color-secondary">Foto gerenciada pelo Google</span>
        </div>

        <!-- Nome com edição inline -->
        <div class="flex flex-column gap-2">
          <label for="perfil-nome" class="text-sm font-semibold text-color-secondary">Nome</label>
          @if (editandoNome()) {
            <input
              pInputText
              id="perfil-nome"
              autocomplete="name"
              [(ngModel)]="nomeEditavel"
              [maxlength]="100"
              placeholder="Nome (mínimo 2 caracteres)"
              class="w-full"
              (keydown.enter)="salvarNome()"
              (keydown.escape)="cancelarEdicaoNome()"
            />
            @if (nomeEditavel.trim().length < 2) {
              <small class="text-red-500" role="alert">O nome precisa de pelo menos 2 letras.</small>
            }
            <p-button
              label="Salvar"
              icon="pi pi-check"
              [fluid]="true"
              [loading]="salvandoNome()"
              (onClick)="salvarNome()"
            ></p-button>
            <p-button
              label="Cancelar"
              icon="pi pi-times"
              severity="secondary"
              [outlined]="true"
              [fluid]="true"
              [disabled]="salvandoNome()"
              (onClick)="cancelarEdicaoNome()"
            ></p-button>
          } @else {
            <div class="flex align-items-center gap-2">
              <span class="quebra text-xl font-bold text-color flex-1">{{ usuario()?.nome }}</span>
              <p-button
                icon="pi pi-pencil"
                severity="secondary"
                [text]="true"
                (onClick)="iniciarEdicaoNome()"
                ariaLabel="Editar nome"
              ></p-button>
            </div>
          }
        </div>

        <div class="flex flex-column gap-2">
          <span class="text-sm font-semibold text-color-secondary">E-mail</span>
          <div class="quebra text-color">{{ usuario()?.email }}</div>
        </div>

        <div class="flex flex-column gap-2">
          <span class="text-sm font-semibold text-color-secondary">Tipo de conta</span>
          <div>
            <p-tag [value]="getRoleLabel()" [severity]="getRoleSeverity()" [icon]="getRoleIcon()"></p-tag>
          </div>
        </div>

        <div class="flex flex-column gap-2">
          <span class="text-sm font-semibold text-color-secondary">Situação</span>
          <div>
            <p-tag
              [value]="usuario()?.ativo ? 'Ativo' : 'Inativo'"
              [severity]="usuario()?.ativo ? 'success' : 'secondary'"
              [icon]="usuario()?.ativo ? 'pi pi-check' : 'pi pi-times'"
            ></p-tag>
          </div>
        </div>

        <p-divider></p-divider>

        <div class="flex flex-column gap-2">
          <span class="text-sm font-semibold text-color-secondary">Membro desde</span>
          <div class="text-color">{{ formatDate(usuario()?.dataCriacao) }}</div>
        </div>

        @if (usuario()?.dataUltimaAtualizacao) {
          <div class="flex flex-column gap-2">
            <span class="text-sm font-semibold text-color-secondary">Última atualização</span>
            <div class="text-color">{{ formatDate(usuario()?.dataUltimaAtualizacao) }}</div>
          </div>
        }

        <div class="flex gap-2 justify-content-end">
          <p-button appVoltarDaTela label="Voltar" icon="pi pi-arrow-left" [outlined]="true" (onClick)="goBack()"></p-button>
          <p-button label="Sair" icon="pi pi-sign-out" (onClick)="logout()"></p-button>
        </div>
      </div>
    </div>
  `,
  styles: `
    .perfil { max-width: 30rem; }
    .quebra { min-width: 0; overflow-wrap: anywhere; }

    /* Moldura só a partir do tablet */
    @media (min-width: 768px) {
      .perfil {
        padding: 1.5rem;
        background: var(--app-surface-card);
        border-radius: 16px;
        box-shadow: var(--app-shadow-card);
      }
    }
  `
})
export class ProfileComponent implements OnInit {
  private readonly confirmacao = inject(ConfirmationService);
  private authService = inject(AuthService);
  private http = inject(HttpClient);
  private router = inject(Router);
  private toastService = inject(ToastService);
  private apiUrl = environment.apiUrl;

  usuario = signal<UsuarioDetalhado | null>(null);
  editandoNome = signal(false);
  salvandoNome = signal(false);
  nomeEditavel = '';

  ngOnInit() {
    this.loadUserProfile();
  }

  loadUserProfile() {
    this.http.get<UsuarioDetalhado>(`${this.apiUrl}/usuarios/me`, { withCredentials: true })
      .subscribe({
        next: (data) => this.usuario.set(data),
        error: () => {
          this.router.navigate(['/dashboard']);
        }
      });
  }

  iniciarEdicaoNome(): void {
    this.nomeEditavel = this.usuario()?.nome ?? '';
    this.editandoNome.set(true);
  }

  cancelarEdicaoNome(): void {
    this.editandoNome.set(false);
    this.nomeEditavel = '';
  }

  salvarNome(): void {
    const nome = this.nomeEditavel.trim();
    if (nome.length < 2) return;

    this.salvandoNome.set(true);
    this.http.put<UsuarioDetalhado>(`${this.apiUrl}/usuarios/me`, { nome }, { withCredentials: true })
      .subscribe({
        next: (atualizado) => {
          this.usuario.set(atualizado);
          this.editandoNome.set(false);
          this.nomeEditavel = '';
          this.salvandoNome.set(false);
          this.toastService.success('Nome atualizado com sucesso.');
        },
        error: () => {
          this.salvandoNome.set(false);
        }
      });
  }

  getInitials(): string {
    const nome = this.usuario()?.nome || '';
    return nome.split(' ').map(n => n[0]).join('').toUpperCase().substring(0, 2);
  }

  getRoleLabel(): string {
    return this.usuario()?.role === 'MESTRE' ? 'Mestre' : 'Jogador';
  }

  getRoleSeverity(): 'secondary' {
    return 'secondary';
  }

  getRoleIcon(): string {
    return this.usuario()?.role === 'MESTRE' ? 'pi pi-crown' : 'pi pi-user';
  }

  formatDate(dateString?: string): string {
    if (!dateString) return '';
    const date = new Date(dateString);
    return date.toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' });
  }

  goBack() {
    this.router.navigate(['/dashboard']);
  }

  logout() {
    confirmarSaida(this.confirmacao, this.authService.mudancasPorEnviar(), () => {
      this.authService.logout().subscribe(() => {
        this.router.navigate(['/login']);
      });
    });
  }
}
