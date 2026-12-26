import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { CreateKitDto, KitConfig, UpdateKitDto } from '@core/models/kit-config.model';
import { BaseConfigService } from './base-config.service';

/** Business Service dos kits de aventureiro */
@Injectable({ providedIn: 'root' })
export class KitConfigService extends BaseConfigService<KitConfig> {

  protected getEndpointName(): string {
    return 'Kits de aventureiro';
  }

  protected getApiListMethod(): (jogoId: number) => Observable<KitConfig[]> {
    return (jogoId) => this.configApi.listKits(jogoId);
  }

  protected getApiCreateMethod(): (data: CreateKitDto) => Observable<KitConfig> {
    return (data) => this.configApi.createKit(data);
  }

  protected getApiUpdateMethod(): (id: number, data: UpdateKitDto) => Observable<KitConfig> {
    return (id, data) => this.configApi.updateKit(id, data);
  }

  protected getApiDeleteMethod(): (id: number) => Observable<void> {
    return (id) => this.configApi.deleteKit(id);
  }
}
