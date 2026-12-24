import { LOCALE_ID } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { PrimeNG } from 'primeng/config';
import { describe, it, expect, beforeEach } from 'vitest';
import { appConfig } from './app.config';

describe('appConfig', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: appConfig.providers });
  });

  it('usa pt-BR como locale padrão', () => {
    expect(TestBed.inject(LOCALE_ID)).toBe('pt-BR');
  });

  it('registra os dados de pt-BR, para o DecimalPipe não falhar', () => {
    const pipe = new DecimalPipe(TestBed.inject(LOCALE_ID));

    expect(pipe.transform(12345, '1.0-0', 'pt-BR')).toBe('12.345');
    expect(pipe.transform(1234.5, '1.1-1')).toBe('1.234,5');
  });
});
