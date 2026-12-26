import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { BadalarConfig } from '@core/models/badalar-config.model';
import { BaseConfigService } from './base-config.service';

@Injectable({ providedIn: 'root' })
export class BadalarConfigService extends BaseConfigService<BadalarConfig> {
  protected override readonly noPacote = 'badalares';

  protected getEndpointName(): string {
    return 'Badalares';
  }

  protected getApiListMethod(): (jogoId: number) => Observable<BadalarConfig[]> {
    return (jogoId) => this.configApi.listBadalares(jogoId);
  }

  protected getApiCreateMethod(): (data: Partial<BadalarConfig>) => Observable<BadalarConfig> {
    return (data) => this.configApi.createBadalar(data);
  }

  protected getApiUpdateMethod(): (id: number, data: Partial<BadalarConfig>) => Observable<BadalarConfig> {
    return (id, data) => this.configApi.updateBadalar(id, data);
  }

  protected getApiDeleteMethod(): (id: number) => Observable<void> {
    return (id) => this.configApi.deleteBadalar(id);
  }
}
