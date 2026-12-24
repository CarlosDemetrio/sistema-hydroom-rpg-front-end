import { TestBed } from '@angular/core/testing';
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router } from '@angular/router';
import { vi } from 'vitest';

import { errorInterceptor } from '../../../interceptors/error.interceptor';
import { ToastService } from '@services/toast.service';
import { emSilencio } from './leitura-calada';

describe('emSilencio', () => {
  it('releitura que ninguém pediu não vira toast; a pedida vira', () => {
    const toast = { error: vi.fn(), warning: vi.fn(), info: vi.fn() };
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
        { provide: ToastService, useValue: toast },
        { provide: Router, useValue: {} },
      ],
    });
    const http = TestBed.inject(HttpClient);
    const servidor = TestBed.inject(HttpTestingController);
    const falha = (url: string) => servidor.expectOne(url).flush(null, { status: 429, statusText: 'x' });

    http.get('/calada').pipe(emSilencio()).subscribe({ error: () => {} });
    falha('/calada');
    expect(toast.error).not.toHaveBeenCalled();

    http.get('/pedida').subscribe({ error: () => {} });
    falha('/pedida');
    expect(toast.error).toHaveBeenCalledTimes(1);
  });
});
