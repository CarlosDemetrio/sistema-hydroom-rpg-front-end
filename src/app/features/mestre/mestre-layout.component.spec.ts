import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { describe, expect, it } from 'vitest';
import { MestreLayoutComponent } from './mestre-layout.component';

describe('MestreLayoutComponent', () => {
  it('só dá lugar às telas: o menu é o do layout principal', () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(MestreLayoutComponent);
    fixture.detectChanges();

    const filhos = Array.from((fixture.nativeElement as HTMLElement).children).map(e => e.tagName);
    expect(filhos).toEqual(['ROUTER-OUTLET']);
  });
});
