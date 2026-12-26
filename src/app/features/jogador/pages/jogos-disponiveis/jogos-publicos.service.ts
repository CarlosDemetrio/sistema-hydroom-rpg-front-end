import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '@env/environment';

/** Mesmo formato do JogoPublicoResponse do back. */
export interface JogoPublico {
  id: number;
  nome: string;
  descricao: string | null;
  nomeMestre: string | null;
  totalJogadores: number;
  /** Falso: conta liberada entra direto. Ausente em servidor antigo. */
  entradaComAprovacao?: boolean;
}

/** Jogos em que o usuário ainda não participa e pode pedir para entrar. */
@Injectable({ providedIn: 'root' })
export class JogosPublicosService {
  private http = inject(HttpClient);

  listar(): Observable<JogoPublico[]> {
    return this.http.get<JogoPublico[]>(`${environment.apiUrl}/jogos/publicos`);
  }
}
