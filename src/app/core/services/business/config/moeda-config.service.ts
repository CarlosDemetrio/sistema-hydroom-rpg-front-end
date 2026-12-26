import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { MoedaConfig, CreateMoedaDto, UpdateMoedaDto } from '@core/models/moeda-config.model';
import { BaseConfigService } from './base-config.service';

/** Moedas do jogo. Endpoint: /api/v1/configuracoes/moedas */
@Injectable({ providedIn: 'root' })
export class MoedaConfigService extends BaseConfigService<MoedaConfig> {
  protected override readonly noPacote = 'moedas';

  protected getEndpointName(): string {
    return 'Moedas';
  }

  protected getApiListMethod(): (jogoId: number) => Observable<MoedaConfig[]> {
    return (jogoId) => this.configApi.listMoedas(jogoId);
  }

  protected getApiCreateMethod(): (data: CreateMoedaDto) => Observable<MoedaConfig> {
    return (data) => this.configApi.createMoeda(data);
  }

  protected getApiUpdateMethod(): (id: number, data: UpdateMoedaDto) => Observable<MoedaConfig> {
    return (id, data) => this.configApi.updateMoeda(id, data);
  }

  protected getApiDeleteMethod(): (id: number) => Observable<void> {
    return (id) => this.configApi.deleteMoeda(id);
  }
}
