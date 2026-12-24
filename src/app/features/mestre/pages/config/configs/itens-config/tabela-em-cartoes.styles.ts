/**
 * Para as p-table próprias destas telas: abaixo de 768 px cada linha vira um cartão.
 * A célula com `data-label` mostra o rótulo à esquerda do valor.
 */
export const TABELA_EM_CARTOES = `
  .caixa {
    background: var(--app-surface-100);
  }

  @media (max-width: 767px) {
    :host ::ng-deep .p-datatable-table,
    :host ::ng-deep .p-datatable-tbody,
    :host ::ng-deep .p-datatable-tbody > tr,
    :host ::ng-deep .p-datatable-tbody > tr > td {
      display: block;
      width: 100%;
      min-width: 0;
    }

    :host ::ng-deep .p-datatable-thead {
      display: none;
    }

    :host ::ng-deep .p-datatable-tbody > tr {
      border-bottom: 1px solid var(--app-surface-border);
      padding: 0.5rem 0;
    }

    :host ::ng-deep .p-datatable-tbody > tr > td {
      border: 0;
      padding: 0.25rem 0.5rem;
      text-align: left;
      overflow-wrap: anywhere;
    }

    :host ::ng-deep .p-datatable-tbody > tr > td[data-label] {
      display: flex;
      justify-content: space-between;
      gap: 1rem;
      text-align: right;
    }

    td[data-label]::before {
      content: attr(data-label);
      font-weight: 600;
      text-align: left;
      color: var(--app-text-secondary);
    }
  }
`;
