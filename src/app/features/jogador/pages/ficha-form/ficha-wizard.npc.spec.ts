import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import { of } from 'rxjs';
import { vi } from 'vitest';

import { FichaWizardComponent } from './ficha-wizard.component';
import { FichasApiService } from '@core/services/api/fichas-api.service';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { CurrentGameService } from '@core/services/current-game.service';
import { AuthService } from '@services/auth.service';
import { ToastService } from '@services/toast.service';

/** Cabeçalho do assistente quando o personagem é um NPC (só a classe, sem template) */
function montar({ id, npcRota = false, isNpc = false }: { id?: string; npcRota?: boolean; isNpc?: boolean }) {
  const vazio = vi.fn(() => of([]));
  TestBed.configureTestingModule({
    providers: [
      { provide: Router, useValue: { navigate: vi.fn() } },
      {
        provide: ActivatedRoute,
        useValue: {
          snapshot: {
            data: npcRota ? { npc: true } : {},
            paramMap: convertToParamMap(id ? { id } : {}),
            queryParamMap: convertToParamMap({}),
          },
        },
      },
      {
        provide: FichasApiService,
        useValue: { getFicha: () => of({ id: 7, nome: 'Goblin', isNpc }) },
      },
      {
        provide: ConfigApiService,
        useValue: { listGeneros: vazio, listRacas: vazio, listClasses: vazio, listIndoles: vazio, listPresencas: vazio },
      },
      {
        provide: CurrentGameService,
        useValue: { currentGame: () => null, currentGameId: () => 10, hasCurrentGame: () => true },
      },
      { provide: AuthService, useValue: { isMestre: () => true } },
      { provide: ToastService, useValue: {} },
    ],
  });
  const comp = TestBed.runInInjectionContext(() => new FichaWizardComponent());
  comp.ngOnInit();
  return comp;
}

describe('FichaWizardComponent: cabeçalho de NPC', () => {
  it('NPC que já existe: "Concluir NPC" e volta para os NPCs', () => {
    const comp = montar({ id: '7', isNpc: true });

    expect(comp.titulo()).toBe('Concluir NPC');
    expect(comp.rotaVoltar()).toBe('/mestre/npcs');
  });

  it('NPC novo pela rota: "Criar NPC" e volta para os NPCs', () => {
    const comp = montar({ npcRota: true });

    expect(comp.titulo()).toBe('Criar NPC');
    expect(comp.rotaVoltar()).toBe('/mestre/npcs');
  });

  it('personagem de jogador continua como era', () => {
    const comp = montar({ id: '7' });

    expect(comp.titulo()).toBe('Criar Personagem');
    expect(comp.rotaVoltar()).toBe('/jogador/fichas');
  });
});
