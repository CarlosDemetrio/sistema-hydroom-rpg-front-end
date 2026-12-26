import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { NpcDificuldadeConfig } from '@core/models/npc-dificuldade-config.model';
import { BaseConfigService } from './base-config.service';

/** Business Service das dificuldades de NPC */
@Injectable({ providedIn: 'root' })
export class NpcDificuldadeConfigService extends BaseConfigService<NpcDificuldadeConfig> {
  protected override readonly noPacote = 'npcDificuldades';

  protected getEndpointName(): string {
    return 'Dificuldades de NPC';
  }

  protected getApiListMethod(): (jogoId: number) => Observable<NpcDificuldadeConfig[]> {
    return (jogoId) => this.configApi.listNpcDificuldades(jogoId);
  }

  protected getApiCreateMethod(): (data: any) => Observable<NpcDificuldadeConfig> {
    return (data) => this.configApi.createNpcDificuldade(data);
  }

  protected getApiUpdateMethod(): (id: number, data: any) => Observable<NpcDificuldadeConfig> {
    return (id, data) => this.configApi.updateNpcDificuldade(id, data);
  }

  protected getApiDeleteMethod(): (id: number) => Observable<void> {
    return (id) => this.configApi.deleteNpcDificuldade(id);
  }
}
