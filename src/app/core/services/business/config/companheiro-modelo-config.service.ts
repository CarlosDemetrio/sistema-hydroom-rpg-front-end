import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { CompanheiroModeloConfig } from '@core/models/companheiro-modelo-config.model';
import { BaseConfigService } from './base-config.service';

/** Business Service dos modelos de companheiro */
@Injectable({ providedIn: 'root' })
export class CompanheiroModeloConfigService extends BaseConfigService<CompanheiroModeloConfig> {

  protected getEndpointName(): string {
    return 'Modelos de companheiro';
  }

  protected getApiListMethod(): (jogoId: number) => Observable<CompanheiroModeloConfig[]> {
    return (jogoId) => this.configApi.listCompanheiroModelos(jogoId);
  }

  protected getApiCreateMethod(): (data: any) => Observable<CompanheiroModeloConfig> {
    return (data) => this.configApi.createCompanheiroModelo(data);
  }

  protected getApiUpdateMethod(): (id: number, data: any) => Observable<CompanheiroModeloConfig> {
    return (id, data) => this.configApi.updateCompanheiroModelo(id, data);
  }

  protected getApiDeleteMethod(): (id: number) => Observable<void> {
    return (id) => this.configApi.deleteCompanheiroModelo(id);
  }
}
