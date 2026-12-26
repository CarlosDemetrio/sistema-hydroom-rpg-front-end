import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { CondicaoConfig } from '@core/models/condicao.model';
import { BaseConfigService } from './base-config.service';

@Injectable({ providedIn: 'root' })
export class CondicaoConfigService extends BaseConfigService<CondicaoConfig> {
  protected override readonly noPacote = 'condicoes';
  protected getEndpointName(): string {
    return 'Condições';
  }

  protected getApiListMethod(): (jogoId: number) => Observable<CondicaoConfig[]> {
    return (jogoId) => this.configApi.listCondicoes(jogoId);
  }

  protected getApiCreateMethod(): (data: Partial<CondicaoConfig>) => Observable<CondicaoConfig> {
    return (data) => this.configApi.createCondicao(data);
  }

  protected getApiUpdateMethod(): (id: number, data: Partial<CondicaoConfig>) => Observable<CondicaoConfig> {
    return (id, data) => this.configApi.updateCondicao(id, data);
  }

  protected getApiDeleteMethod(): (id: number) => Observable<void> {
    return (id) => this.configApi.deleteCondicao(id);
  }
}
